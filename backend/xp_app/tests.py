from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from household_app.models import Household
from mission_app.models import Mission
from user_app.models import User

from .models import XPEvent
from .services import computed_totals, member_xp_summary, record_xp

PASSWORD = "Str0ng!Passw0rd123"


def make_user(username, household=None, role="parent", **extra):
    user = User.objects.create_user(username=username, password=PASSWORD, **extra)
    user.household = household
    user.role = role
    user.save()
    return user


class LedgerBase(APITestCase):
    def setUp(self):
        self.household = Household.objects.create(name="The Lawsons")
        self.other = Household.objects.create(name="Someone Else")
        self.parent = make_user("dad", self.household, "parent")
        self.child = make_user("maya", self.household, "child", first_name="Maya")
        self.outsider = make_user("stranger", self.other, "parent")

    def award(self, member, delta, reason="test", source=XPEvent.ADJUSTMENT):
        return record_xp(
            member=member,
            delta=delta,
            reason=reason,
            source=source,
            created_by=self.parent,
        )


class LedgerMathTests(LedgerBase):
    def test_lifetime_counts_only_awards_balance_counts_everything(self):
        self.award(self.child, 100)
        self.award(self.child, 50)
        self.award(self.child, -30, source=XPEvent.REDEMPTION)
        lifetime, balance = computed_totals(self.child)
        self.assertEqual(lifetime, 150)
        self.assertEqual(balance, 120)

    def test_spending_never_costs_a_level(self):
        """The reason lifetime and balance are tracked separately."""
        self.award(self.child, 480)
        before = member_xp_summary(self.child)["level"]
        self.award(self.child, -400, source=XPEvent.REDEMPTION)
        after = member_xp_summary(self.child)
        self.assertEqual(after["level"], before)
        self.assertEqual(after["xp_lifetime"], 480)
        self.assertEqual(after["xp_balance"], 80)

    def test_summary_matches_the_documented_example(self):
        self.award(self.child, 480)
        self.award(self.child, -250, source=XPEvent.REDEMPTION)
        summary = member_xp_summary(self.child)
        self.assertEqual(summary["xp_balance"], 230)
        self.assertEqual(summary["xp_lifetime"], 480)
        self.assertEqual(summary["level"], 4)
        self.assertEqual(summary["xp_into_level"], 80)
        self.assertEqual(summary["xp_for_next_level"], 150)
        self.assertEqual(summary["member_name"], "Maya")

    def test_cached_totals_always_match_the_ledger(self):
        """User.xp_total/xp_balance are caches; this is the invariant."""
        for delta in (10, 25, -5, 100, -60, 3):
            self.award(self.child, delta)
            self.child.refresh_from_db()
            lifetime, balance = computed_totals(self.child)
            self.assertEqual(self.child.xp_total, lifetime)
            self.assertEqual(self.child.xp_balance, balance)

    def test_balance_may_go_negative_but_lifetime_may_not(self):
        self.award(self.child, 10)
        self.award(self.child, -50)
        self.child.refresh_from_db()
        self.assertEqual(self.child.xp_balance, -40)
        self.assertEqual(self.child.xp_total, 10)

    def test_a_member_with_no_events_reads_zero(self):
        summary = member_xp_summary(self.child)
        self.assertEqual(summary["xp_balance"], 0)
        self.assertEqual(summary["xp_lifetime"], 0)
        self.assertEqual(summary["level"], 1)

    def test_ledger_rows_do_not_leak_across_members(self):
        self.award(self.child, 100)
        self.award(self.parent, 999)
        self.assertEqual(computed_totals(self.child)[0], 100)


class XPEventApiTests(LedgerBase):
    def test_parent_can_make_an_adjustment(self):
        self.client.force_authenticate(self.parent)
        response = self.client.post(
            reverse("xpevent-list"),
            {
                "member": self.child.id,
                "delta": 50,
                "reason": "Helped a neighbor shovel snow",
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        event = XPEvent.objects.get()
        self.assertEqual(event.delta, 50)
        self.assertEqual(event.source, XPEvent.ADJUSTMENT)
        self.assertEqual(event.created_by_id, self.parent.id)
        self.assertEqual(event.household_id, self.household.id)
        self.child.refresh_from_db()
        self.assertEqual(self.child.xp_total, 50)

    def test_a_penalty_is_a_negative_delta(self):
        self.client.force_authenticate(self.parent)
        self.award(self.child, 100)
        response = self.client.post(
            reverse("xpevent-list"),
            {"member": self.child.id, "delta": -20, "reason": "Broke a window"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.child.refresh_from_db()
        self.assertEqual(self.child.xp_balance, 80)
        self.assertEqual(self.child.xp_total, 100)

    def test_child_cannot_adjust_xp(self):
        self.client.force_authenticate(self.child)
        response = self.client.post(
            reverse("xpevent-list"),
            {"member": self.child.id, "delta": 500, "reason": "I am great"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(XPEvent.objects.count(), 0)

    def test_reason_is_required(self):
        self.client.force_authenticate(self.parent)
        response = self.client.post(
            reverse("xpevent-list"),
            {"member": self.child.id, "delta": 50},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("reason", response.data)

    def test_blank_reason_is_rejected(self):
        self.client.force_authenticate(self.parent)
        response = self.client.post(
            reverse("xpevent-list"),
            {"member": self.child.id, "delta": 50, "reason": "   "},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_zero_delta_is_rejected(self):
        self.client.force_authenticate(self.parent)
        response = self.client.post(
            reverse("xpevent-list"),
            {"member": self.child.id, "delta": 0, "reason": "nothing"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_cannot_adjust_a_member_of_another_household(self):
        self.client.force_authenticate(self.parent)
        response = self.client.post(
            reverse("xpevent-list"),
            {"member": self.outsider.id, "delta": 50, "reason": "nope"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(XPEvent.objects.count(), 0)

    def test_ledger_is_append_only(self):
        """No PUT, PATCH or DELETE -- a correction is a new opposite row."""
        event = self.award(self.child, 100)
        self.client.force_authenticate(self.parent)
        url = reverse("xpevent-detail", args=[event.id])
        for method in (self.client.put, self.client.patch, self.client.delete):
            response = method(url, {"delta": 9999}, format="json")
            self.assertEqual(
                response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED
            )
        event.refresh_from_db()
        self.assertEqual(event.delta, 100)

    def test_list_is_scoped_to_the_household(self):
        self.award(self.child, 10)
        record_xp(self.outsider, 999, "theirs", XPEvent.ADJUSTMENT)
        self.client.force_authenticate(self.parent)
        data = self.client.get(reverse("xpevent-list")).data
        self.assertEqual(len(data["results"]), 1)
        self.assertEqual(data["results"][0]["delta"], 10)

    def test_filter_by_member(self):
        self.award(self.child, 10)
        self.award(self.parent, 20)
        self.client.force_authenticate(self.parent)
        data = self.client.get(
            reverse("xpevent-list"), {"member": self.child.id}
        ).data
        self.assertEqual([e["delta"] for e in data["results"]], [10])

    def test_filter_by_member_me(self):
        self.award(self.child, 10)
        self.award(self.parent, 20)
        self.client.force_authenticate(self.child)
        data = self.client.get(reverse("xpevent-list"), {"member": "me"}).data
        self.assertEqual([e["delta"] for e in data["results"]], [10])

    def test_filter_by_since(self):
        from django.utils import timezone

        self.award(self.child, 10)
        cutoff = timezone.now() + timezone.timedelta(seconds=1)
        self.client.force_authenticate(self.parent)
        data = self.client.get(
            reverse("xpevent-list"), {"since": cutoff.isoformat()}
        ).data
        self.assertEqual(data["results"], [])

    def test_child_can_read_the_ledger(self):
        self.award(self.child, 10)
        self.client.force_authenticate(self.child)
        response = self.client.get(reverse("xpevent-list"))
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_ledger_requires_a_household(self):
        loner = make_user("loner")
        self.client.force_authenticate(loner)
        response = self.client.get(reverse("xpevent-list"))
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)


class MemberXpEndpointTests(LedgerBase):
    def url(self, member):
        return reverse("member-xp", args=[member.id])

    def test_returns_the_documented_shape(self):
        self.award(self.child, 480)
        self.award(self.child, -250, source=XPEvent.REDEMPTION)
        self.client.force_authenticate(self.child)
        data = self.client.get(self.url(self.child)).data
        self.assertEqual(
            set(data),
            {
                "member", "member_name", "xp_balance", "xp_lifetime",
                "level", "xp_into_level", "xp_for_next_level",
            },
        )
        self.assertEqual(data["xp_balance"], 230)
        self.assertEqual(data["level"], 4)

    def test_a_member_can_read_a_siblings_xp(self):
        self.award(self.child, 100)
        self.client.force_authenticate(self.parent)
        response = self.client.get(self.url(self.child))
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_cannot_read_xp_of_another_household(self):
        self.client.force_authenticate(self.parent)
        response = self.client.get(self.url(self.outsider))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)


class MissionToLedgerIntegrationTests(LedgerBase):
    def test_approved_missions_accumulate_into_level_and_balance(self):
        """Four 25 XP missions put Maya at 100 lifetime, i.e. level 2."""
        for i in range(4):
            mission = Mission.objects.create(
                household=self.household,
                title=f"Mission {i}",
                assignee=self.child,
                xp_value=25,
                created_by=self.parent,
            )
            self.client.force_authenticate(self.child)
            self.client.post(reverse("mission-complete", args=[mission.id]))
            self.client.force_authenticate(self.parent)
            self.client.post(reverse("mission-approve", args=[mission.id]))

        self.assertEqual(XPEvent.objects.count(), 4)
        summary = member_xp_summary(self.child)
        self.assertEqual(summary["xp_lifetime"], 100)
        self.assertEqual(summary["xp_balance"], 100)
        self.assertEqual(summary["level"], 2)

        self.child.refresh_from_db()
        self.assertEqual(self.child.xp_total, 100)

    def test_every_point_is_traceable_to_its_mission(self):
        mission = Mission.objects.create(
            household=self.household,
            title="Recycling",
            assignee=self.child,
            xp_value=25,
            created_by=self.parent,
        )
        self.client.force_authenticate(self.child)
        self.client.post(reverse("mission-complete", args=[mission.id]))
        self.client.force_authenticate(self.parent)
        self.client.post(reverse("mission-approve", args=[mission.id]))

        event = XPEvent.objects.get()
        self.assertEqual(event.mission_id, mission.id)
        self.assertEqual(event.source, XPEvent.MISSION)
        self.assertIn("Recycling", event.reason)
        self.assertEqual(event.created_by_id, self.parent.id)
