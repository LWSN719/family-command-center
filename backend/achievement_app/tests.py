from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from household_app.models import Household
from mission_app.models import Mission
from user_app.models import User
from xp_app.models import XPEvent
from xp_app.services import record_xp

from .catalog import CATALOG
from .engine import evaluate_member, progress_for
from .models import Achievement, MemberAchievement

PASSWORD = "Str0ng!Passw0rd123"


def make_user(username, household=None, role="parent", **extra):
    user = User.objects.create_user(username=username, password=PASSWORD, **extra)
    user.household = household
    user.role = role
    user.save()
    return user


class CatalogTests(APITestCase):
    def test_catalog_is_seeded_by_migration(self):
        self.assertEqual(Achievement.objects.count(), len(CATALOG))

    def test_slugs_are_unique(self):
        slugs = [entry["slug"] for entry in CATALOG]
        self.assertEqual(len(slugs), len(set(slugs)))

    def test_every_badge_has_a_criteria_type_the_engine_knows(self):
        known = {"mission_count", "lifetime_xp", "level", "streak"}
        for achievement in Achievement.objects.all():
            self.assertIn(achievement.criteria.get("type"), known, achievement.slug)
            self.assertGreater(achievement.criteria.get("threshold", 0), 0)


class EngineBase(APITestCase):
    def setUp(self):
        self.household = Household.objects.create(name="The Lawsons")
        self.other = Household.objects.create(name="Someone Else")
        self.parent = make_user("dad", self.household, "parent")
        self.child = make_user("maya", self.household, "child", first_name="Maya")
        self.outsider = make_user("stranger", self.other, "parent")

    def badge(self, slug):
        return Achievement.objects.get(slug=slug)

    def approved_mission(self, tag="", approved_at=None, xp=0):
        mission = Mission.objects.create(
            household=self.household,
            title="Chore",
            assignee=self.child,
            xp_value=xp,
            tag=tag,
            status=Mission.APPROVED,
            approved_at=approved_at or timezone.now(),
            approved_by=self.parent,
        )
        return mission

    def give(self, member, amount):
        record_xp(member, amount, "seed", XPEvent.ADJUSTMENT, created_by=self.parent)


class EngineTests(EngineBase):
    def test_mission_count_badge_unlocks(self):
        self.approved_mission()
        unlocked = evaluate_member(self.child)
        self.assertIn("first-steps", [a.slug for a in unlocked])

    def test_badge_is_awarded_only_once(self):
        self.approved_mission()
        evaluate_member(self.child)
        second = evaluate_member(self.child)
        self.assertEqual([a.slug for a in second], [])
        self.assertEqual(
            MemberAchievement.objects.filter(
                member=self.child, achievement=self.badge("first-steps")
            ).count(),
            1,
        )

    def test_tagged_badge_counts_only_that_tag(self):
        for _ in range(10):
            self.approved_mission(tag="kitchen")
        unlocked = {a.slug for a in evaluate_member(self.child)}
        self.assertIn("getting-the-hang-of-it", unlocked)
        self.assertIn("kitchen-hand", unlocked)
        self.assertNotIn("recycling-champion", unlocked)

    def test_tag_match_is_case_insensitive(self):
        for _ in range(10):
            self.approved_mission(tag="Recycling")
        unlocked = {a.slug for a in evaluate_member(self.child)}
        self.assertIn("recycling-champion", unlocked)

    def test_unapproved_missions_do_not_count(self):
        for _ in range(5):
            Mission.objects.create(
                household=self.household,
                title="Not done",
                assignee=self.child,
                status=Mission.PENDING_APPROVAL,
            )
        self.assertEqual(evaluate_member(self.child), [])

    def test_lifetime_xp_badge_unlocks(self):
        self.give(self.child, 100)
        unlocked = {a.slug for a in evaluate_member(self.child)}
        self.assertIn("first-hundred", unlocked)

    def test_level_badge_unlocks(self):
        # Level 5 starts at 550 lifetime XP.
        self.give(self.child, 550)
        unlocked = {a.slug for a in evaluate_member(self.child)}
        self.assertIn("level-five", unlocked)

    def test_spending_xp_does_not_revoke_a_badge(self):
        """Lifetime drives badges, so a redemption can't take one away."""
        self.give(self.child, 600)
        evaluate_member(self.child)
        earned_before = set(
            MemberAchievement.objects.filter(member=self.child).values_list(
                "achievement__slug", flat=True
            )
        )
        self.assertIn("level-five", earned_before)

        record_xp(self.child, -600, "spent it all", XPEvent.REDEMPTION)
        evaluate_member(self.child)
        earned_after = set(
            MemberAchievement.objects.filter(member=self.child).values_list(
                "achievement__slug", flat=True
            )
        )
        self.assertEqual(earned_before, earned_after)

    def test_streak_counts_consecutive_days(self):
        today = timezone.now()
        for offset in (2, 1, 0):
            self.approved_mission(approved_at=today - timezone.timedelta(days=offset))
        unlocked = {a.slug for a in evaluate_member(self.child)}
        self.assertIn("three-day-streak", unlocked)

    def test_a_gap_breaks_the_streak(self):
        today = timezone.now()
        for offset in (5, 3, 0):
            self.approved_mission(approved_at=today - timezone.timedelta(days=offset))
        unlocked = {a.slug for a in evaluate_member(self.child)}
        self.assertNotIn("three-day-streak", unlocked)

    def test_two_missions_in_one_day_are_one_streak_day(self):
        today = timezone.now()
        for _ in range(3):
            self.approved_mission(approved_at=today)
        progress = progress_for(self.child, self.badge("three-day-streak"))
        self.assertEqual(progress["current"], 1)

    def test_progress_is_reported_for_unearned_badges(self):
        for _ in range(7):
            self.approved_mission()
        progress = progress_for(self.child, self.badge("getting-the-hang-of-it"))
        self.assertEqual(progress, {"current": 7, "target": 10})

    def test_another_members_missions_do_not_count(self):
        sibling = make_user("leo", self.household, "child")
        for _ in range(10):
            self.approved_mission()
        progress = progress_for(sibling, self.badge("getting-the-hang-of-it"))
        self.assertEqual(progress["current"], 0)

    def test_evaluate_handles_a_member_with_nothing(self):
        self.assertEqual(evaluate_member(self.child), [])

    def test_evaluate_tolerates_none(self):
        self.assertEqual(evaluate_member(None), [])


class ApprovalIntegrationTests(EngineBase):
    def test_approving_a_mission_unlocks_and_returns_the_badge(self):
        mission = Mission.objects.create(
            household=self.household,
            title="Take out the recycling",
            assignee=self.child,
            xp_value=25,
            created_by=self.parent,
        )
        self.client.force_authenticate(self.child)
        self.client.post(reverse("mission-complete", args=[mission.id]))
        self.client.force_authenticate(self.parent)
        response = self.client.post(reverse("mission-approve", args=[mission.id]))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        slugs = [a["slug"] for a in response.data["achievements_unlocked"]]
        self.assertIn("first-steps", slugs)
        for badge in response.data["achievements_unlocked"]:
            self.assertEqual(set(badge), {"id", "slug", "name"})

    def test_a_badge_is_reported_unlocked_only_once(self):
        self.client.force_authenticate(self.parent)
        slugs_seen = []
        for i in range(3):
            mission = Mission.objects.create(
                household=self.household,
                title=f"Chore {i}",
                assignee=self.child,
                xp_value=5,
                created_by=self.parent,
            )
            self.client.force_authenticate(self.child)
            self.client.post(reverse("mission-complete", args=[mission.id]))
            self.client.force_authenticate(self.parent)
            response = self.client.post(reverse("mission-approve", args=[mission.id]))
            slugs_seen += [a["slug"] for a in response.data["achievements_unlocked"]]
        self.assertEqual(slugs_seen.count("first-steps"), 1)

    def test_xp_from_the_mission_counts_toward_xp_badges(self):
        mission = Mission.objects.create(
            household=self.household,
            title="Big one",
            assignee=self.child,
            xp_value=100,
            created_by=self.parent,
        )
        self.client.force_authenticate(self.child)
        self.client.post(reverse("mission-complete", args=[mission.id]))
        self.client.force_authenticate(self.parent)
        response = self.client.post(reverse("mission-approve", args=[mission.id]))
        slugs = [a["slug"] for a in response.data["achievements_unlocked"]]
        self.assertIn("first-hundred", slugs)


class AchievementApiTests(EngineBase):
    def test_catalog_lists_for_a_member(self):
        self.client.force_authenticate(self.child)
        data = self.client.get(reverse("achievement-list")).data
        self.assertEqual(data["count"], len(CATALOG))

    def test_object_has_the_documented_shape(self):
        self.approved_mission()
        evaluate_member(self.child)
        self.client.force_authenticate(self.child)
        data = self.client.get(reverse("achievement-list")).data
        badge = next(b for b in data["results"] if b["slug"] == "first-steps")
        self.assertEqual(
            set(badge),
            {
                "id", "slug", "name", "description", "icon", "tier",
                "criteria", "earned", "earned_at", "progress",
            },
        )
        self.assertTrue(badge["earned"])
        self.assertIsNotNone(badge["earned_at"])
        self.assertEqual(badge["progress"], {"current": 1, "target": 1})

    def test_unearned_badges_still_carry_progress(self):
        for _ in range(7):
            self.approved_mission()
        self.client.force_authenticate(self.child)
        data = self.client.get(reverse("achievement-list")).data
        badge = next(
            b for b in data["results"] if b["slug"] == "getting-the-hang-of-it"
        )
        self.assertFalse(badge["earned"])
        self.assertEqual(badge["progress"], {"current": 7, "target": 10})

    def test_member_filter_shows_that_members_state(self):
        self.approved_mission()
        evaluate_member(self.child)
        self.client.force_authenticate(self.parent)
        data = self.client.get(
            reverse("achievement-list"), {"member": self.child.id}
        ).data
        badge = next(b for b in data["results"] if b["slug"] == "first-steps")
        self.assertTrue(badge["earned"])

    def test_member_filter_cannot_reach_another_household(self):
        self.client.force_authenticate(self.parent)
        data = self.client.get(
            reverse("achievement-list"), {"member": self.outsider.id}
        ).data
        self.assertTrue(all(b["earned"] is False for b in data["results"]))
        self.assertTrue(all(b["progress"] is None for b in data["results"]))

    def test_detail_route(self):
        badge = self.badge("first-steps")
        self.client.force_authenticate(self.child)
        response = self.client.get(reverse("achievement-detail", args=[badge.id]))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["slug"], "first-steps")

    def test_catalog_is_read_only(self):
        badge = self.badge("first-steps")
        self.client.force_authenticate(self.parent)
        self.assertEqual(
            self.client.post(reverse("achievement-list"), {}, format="json").status_code,
            status.HTTP_405_METHOD_NOT_ALLOWED,
        )
        self.assertEqual(
            self.client.delete(reverse("achievement-detail", args=[badge.id])).status_code,
            status.HTTP_405_METHOD_NOT_ALLOWED,
        )

    def test_requires_a_household(self):
        loner = make_user("loner")
        self.client.force_authenticate(loner)
        self.assertEqual(
            self.client.get(reverse("achievement-list")).status_code,
            status.HTTP_403_FORBIDDEN,
        )


class MemberAchievementsRouteTests(EngineBase):
    def url(self, member):
        return reverse("member-achievements", args=[member.id])

    def test_lists_only_earned_badges(self):
        self.approved_mission()
        evaluate_member(self.child)
        self.client.force_authenticate(self.child)
        data = self.client.get(self.url(self.child)).data
        self.assertEqual([b["slug"] for b in data], ["first-steps"])
        self.assertTrue(data[0]["earned"])

    def test_empty_for_a_member_with_none(self):
        self.client.force_authenticate(self.parent)
        self.assertEqual(self.client.get(self.url(self.child)).data, [])

    def test_a_member_can_read_a_siblings_badges(self):
        self.approved_mission()
        evaluate_member(self.child)
        self.client.force_authenticate(self.parent)
        self.assertEqual(
            self.client.get(self.url(self.child)).status_code, status.HTTP_200_OK
        )

    def test_cannot_read_another_households_badges(self):
        self.client.force_authenticate(self.parent)
        self.assertEqual(
            self.client.get(self.url(self.outsider)).status_code,
            status.HTTP_404_NOT_FOUND,
        )
