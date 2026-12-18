from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from household_app.models import Household
from user_app.models import User
from xp_app.models import XPEvent

from .models import Mission

PASSWORD = "Str0ng!Passw0rd123"


def make_user(username, household=None, role="parent", **extra):
    user = User.objects.create_user(username=username, password=PASSWORD, **extra)
    user.household = household
    user.role = role
    user.save()
    return user


class MissionTestBase(APITestCase):
    def setUp(self):
        self.household = Household.objects.create(name="The Lawsons")
        self.other = Household.objects.create(name="Someone Else")
        self.parent = make_user("dad", self.household, "parent")
        self.parent2 = make_user("mom", self.household, "parent")
        self.child = make_user("maya", self.household, "child", first_name="Maya")
        self.outsider = make_user("stranger", self.other, "parent")

    def make_mission(self, **kwargs):
        defaults = {
            "household": self.household,
            "title": "Take out the recycling",
            "assignee": self.child,
            "xp_value": 25,
            "created_by": self.parent,
        }
        defaults.update(kwargs)
        return Mission.objects.create(**defaults)

    def complete_url(self, m):
        return reverse("mission-complete", args=[m.id])

    def approve_url(self, m):
        return reverse("mission-approve", args=[m.id])

    def reject_url(self, m):
        return reverse("mission-reject", args=[m.id])


class MissionCrudTests(MissionTestBase):
    def test_parent_can_create_a_mission(self):
        self.client.force_authenticate(self.parent)
        response = self.client.post(
            reverse("mission-list"),
            {"title": "Dishes", "assignee": self.child.id, "xp_value": 20},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        mission = Mission.objects.get(title="Dishes")
        self.assertEqual(mission.household_id, self.household.id)
        self.assertEqual(mission.created_by_id, self.parent.id)
        self.assertEqual(mission.status, Mission.ASSIGNED)

    def test_child_cannot_create_a_mission(self):
        self.client.force_authenticate(self.child)
        response = self.client.post(
            reverse("mission-list"), {"title": "Free XP", "xp_value": 500}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertFalse(Mission.objects.filter(title="Free XP").exists())

    def test_household_in_body_is_ignored(self):
        self.client.force_authenticate(self.parent)
        self.client.post(
            reverse("mission-list"),
            {"title": "Dishes", "xp_value": 10, "household": self.other.id},
            format="json",
        )
        self.assertEqual(Mission.objects.get(title="Dishes").household_id, self.household.id)

    def test_xp_value_is_capped(self):
        self.client.force_authenticate(self.parent)
        response = self.client.post(
            reverse("mission-list"), {"title": "Too rich", "xp_value": 501}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("xp_value", response.data)

    def test_cannot_assign_to_another_household(self):
        self.client.force_authenticate(self.parent)
        response = self.client.post(
            reverse("mission-list"),
            {"title": "Nope", "assignee": self.outsider.id, "xp_value": 10},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_mission_object_shape(self):
        mission = self.make_mission()
        self.client.force_authenticate(self.child)
        data = self.client.get(reverse("mission-detail", args=[mission.id])).data
        for key in [
            "id", "title", "description", "assignee", "assignee_name", "xp_value",
            "status", "due_at", "completed_at", "approved_at", "approved_by",
            "rejection_note", "created_by",
        ]:
            self.assertIn(key, data)
        self.assertEqual(data["assignee_name"], "Maya")

    def test_status_cannot_be_set_by_patch(self):
        """The rule that stops XP being awarded by a direct field write."""
        mission = self.make_mission()
        self.client.force_authenticate(self.parent)
        self.client.patch(
            reverse("mission-detail", args=[mission.id]),
            {"status": Mission.APPROVED},
            format="json",
        )
        mission.refresh_from_db()
        self.assertEqual(mission.status, Mission.ASSIGNED)
        self.assertEqual(XPEvent.objects.count(), 0)

    def test_child_cannot_patch_a_mission(self):
        mission = self.make_mission()
        self.client.force_authenticate(self.child)
        response = self.client.patch(
            reverse("mission-detail", args=[mission.id]),
            {"xp_value": 500},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_child_cannot_delete_a_mission(self):
        mission = self.make_mission()
        self.client.force_authenticate(self.child)
        response = self.client.delete(reverse("mission-detail", args=[mission.id]))
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_other_household_mission_is_404(self):
        theirs = Mission.objects.create(
            household=self.other, title="Theirs", xp_value=10
        )
        self.client.force_authenticate(self.parent)
        response = self.client.get(reverse("mission-detail", args=[theirs.id]))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_list_is_scoped_to_the_household(self):
        self.make_mission(title="Ours")
        Mission.objects.create(household=self.other, title="Theirs", xp_value=10)
        self.client.force_authenticate(self.parent)
        data = self.client.get(reverse("mission-list")).data
        titles = [m["title"] for m in data["results"]]
        self.assertEqual(titles, ["Ours"])


class MissionFilterTests(MissionTestBase):
    def test_filter_by_status(self):
        self.make_mission(title="Open")
        self.make_mission(title="Done", status=Mission.PENDING_APPROVAL)
        self.client.force_authenticate(self.parent)
        data = self.client.get(reverse("mission-list"), {"status": "assigned"}).data
        self.assertEqual([m["title"] for m in data["results"]], ["Open"])

    def test_filter_by_assignee(self):
        self.make_mission(title="Maya's", assignee=self.child)
        self.make_mission(title="Dad's", assignee=self.parent)
        self.client.force_authenticate(self.parent)
        data = self.client.get(
            reverse("mission-list"), {"assignee": self.child.id}
        ).data
        self.assertEqual([m["title"] for m in data["results"]], ["Maya's"])

    def test_filter_by_assignee_me(self):
        self.make_mission(title="Maya's", assignee=self.child)
        self.make_mission(title="Dad's", assignee=self.parent)
        self.client.force_authenticate(self.child)
        data = self.client.get(reverse("mission-list"), {"assignee": "me"}).data
        self.assertEqual([m["title"] for m in data["results"]], ["Maya's"])

    def test_filter_by_due_before(self):
        soon = timezone.now() + timezone.timedelta(days=1)
        later = timezone.now() + timezone.timedelta(days=10)
        self.make_mission(title="Soon", due_at=soon)
        self.make_mission(title="Later", due_at=later)
        self.client.force_authenticate(self.parent)
        cutoff = (timezone.now() + timezone.timedelta(days=5)).isoformat()
        data = self.client.get(reverse("mission-list"), {"due_before": cutoff}).data
        self.assertEqual([m["title"] for m in data["results"]], ["Soon"])


class MissionLifecycleTests(MissionTestBase):
    def test_assignee_can_complete(self):
        mission = self.make_mission()
        self.client.force_authenticate(self.child)
        response = self.client.post(self.complete_url(mission))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        mission.refresh_from_db()
        self.assertEqual(mission.status, Mission.PENDING_APPROVAL)
        self.assertIsNotNone(mission.completed_at)
        self.assertEqual(mission.completed_by_id, self.child.id)

    def test_completing_awards_no_xp_yet(self):
        mission = self.make_mission()
        self.client.force_authenticate(self.child)
        self.client.post(self.complete_url(mission))
        self.child.refresh_from_db()
        self.assertEqual(self.child.xp_total, 0)
        self.assertEqual(XPEvent.objects.count(), 0)

    def test_another_child_cannot_complete_someone_elses_mission(self):
        """A sibling's mission is invisible, so this 404s rather than 403s --
        the API must not leak that another child's mission exists."""
        sibling = make_user("leo", self.household, "child")
        mission = self.make_mission()
        self.client.force_authenticate(sibling)
        response = self.client.post(self.complete_url(mission))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        mission.refresh_from_db()
        self.assertEqual(mission.status, Mission.ASSIGNED)

    def test_a_parent_completing_for_a_child_is_still_blocked_from_approving(self):
        """A parent can mark work done, but then cannot approve their own
        completion -- the self-approval rule keys off the completer."""
        mission = self.make_mission()
        self.client.force_authenticate(self.parent)
        self.client.post(self.complete_url(mission))
        response = self.client.post(self.approve_url(mission))
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(response.data["code"], "self_approval_forbidden")

    def test_double_complete_is_409(self):
        mission = self.make_mission()
        self.client.force_authenticate(self.child)
        self.client.post(self.complete_url(mission))
        response = self.client.post(self.complete_url(mission))
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)

    def test_approve_awards_xp_and_writes_the_ledger(self):
        mission = self.make_mission(xp_value=25)
        self.client.force_authenticate(self.child)
        self.client.post(self.complete_url(mission))

        self.client.force_authenticate(self.parent)
        response = self.client.post(self.approve_url(mission))
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        self.assertEqual(response.data["xp_awarded"], 25)
        self.assertEqual(response.data["member_xp_total"], 25)
        self.assertEqual(response.data["level"], 1)
        self.assertEqual(response.data["mission"]["status"], Mission.APPROVED)
        # The achievements engine runs on approval; a first mission unlocks
        # First Steps. See achievement_app.tests for the engine itself.
        self.assertEqual(
            [a["slug"] for a in response.data["achievements_unlocked"]],
            ["first-steps"],
        )

        event = XPEvent.objects.get()
        self.assertEqual(event.delta, 25)
        self.assertEqual(event.source, XPEvent.MISSION)
        self.assertEqual(event.member_id, self.child.id)
        self.assertEqual(event.mission_id, mission.id)

        self.child.refresh_from_db()
        self.assertEqual(self.child.xp_total, 25)
        self.assertEqual(self.child.xp_balance, 25)

    def test_approve_sets_approver_and_timestamp(self):
        mission = self.make_mission()
        self.client.force_authenticate(self.child)
        self.client.post(self.complete_url(mission))
        self.client.force_authenticate(self.parent)
        self.client.post(self.approve_url(mission))
        mission.refresh_from_db()
        self.assertEqual(mission.approved_by_id, self.parent.id)
        self.assertIsNotNone(mission.approved_at)

    def test_double_approve_is_409_and_awards_xp_once(self):
        """A double-tap on a slow connection must not award XP twice."""
        mission = self.make_mission(xp_value=25)
        self.client.force_authenticate(self.child)
        self.client.post(self.complete_url(mission))
        self.client.force_authenticate(self.parent)
        self.client.post(self.approve_url(mission))
        response = self.client.post(self.approve_url(mission))

        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(response.data["code"], "already_approved")
        self.assertEqual(XPEvent.objects.count(), 1)
        self.child.refresh_from_db()
        self.assertEqual(self.child.xp_total, 25)

    def test_cannot_approve_a_mission_that_was_never_completed(self):
        mission = self.make_mission()
        self.client.force_authenticate(self.parent)
        response = self.client.post(self.approve_url(mission))
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(response.data["code"], "not_pending_approval")
        self.assertEqual(XPEvent.objects.count(), 0)

    def test_child_cannot_approve(self):
        mission = self.make_mission()
        self.client.force_authenticate(self.child)
        self.client.post(self.complete_url(mission))
        response = self.client.post(self.approve_url(mission))
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(XPEvent.objects.count(), 0)

    def test_parent_cannot_approve_their_own_work(self):
        """The integrity rule the whole XP economy rests on."""
        mission = self.make_mission(assignee=self.parent)
        self.client.force_authenticate(self.parent)
        self.client.post(self.complete_url(mission))
        response = self.client.post(self.approve_url(mission))

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(response.data["code"], "self_approval_forbidden")
        self.assertEqual(XPEvent.objects.count(), 0)
        mission.refresh_from_db()
        self.assertEqual(mission.status, Mission.PENDING_APPROVAL)

    def test_a_second_parent_can_approve_the_first_parents_work(self):
        mission = self.make_mission(assignee=self.parent)
        self.client.force_authenticate(self.parent)
        self.client.post(self.complete_url(mission))
        self.client.force_authenticate(self.parent2)
        response = self.client.post(self.approve_url(mission))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.parent.refresh_from_db()
        self.assertEqual(self.parent.xp_total, 25)

    def test_reject_sends_it_back_with_a_note(self):
        mission = self.make_mission()
        self.client.force_authenticate(self.child)
        self.client.post(self.complete_url(mission))

        self.client.force_authenticate(self.parent)
        response = self.client.post(
            self.reject_url(mission), {"note": "The bin's still full."}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["status"], Mission.ASSIGNED)
        self.assertEqual(response.data["rejection_note"], "The bin's still full.")

        mission.refresh_from_db()
        self.assertIsNone(mission.completed_at)
        self.assertEqual(XPEvent.objects.count(), 0)

    def test_reject_requires_a_note(self):
        mission = self.make_mission()
        self.client.force_authenticate(self.child)
        self.client.post(self.complete_url(mission))
        self.client.force_authenticate(self.parent)
        response = self.client.post(self.reject_url(mission), {}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_child_cannot_reject(self):
        mission = self.make_mission()
        self.client.force_authenticate(self.child)
        self.client.post(self.complete_url(mission))
        response = self.client.post(
            self.reject_url(mission), {"note": "nope"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_rejected_mission_can_be_completed_and_approved_again(self):
        mission = self.make_mission(xp_value=25)
        self.client.force_authenticate(self.child)
        self.client.post(self.complete_url(mission))
        self.client.force_authenticate(self.parent)
        self.client.post(self.reject_url(mission), {"note": "redo"}, format="json")

        self.client.force_authenticate(self.child)
        self.client.post(self.complete_url(mission))
        self.client.force_authenticate(self.parent)
        response = self.client.post(self.approve_url(mission))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        mission.refresh_from_db()
        self.assertIsNone(mission.rejection_note)
        self.assertEqual(XPEvent.objects.count(), 1)

    def test_outsider_cannot_act_on_our_mission(self):
        mission = self.make_mission()
        self.client.force_authenticate(self.outsider)
        self.assertEqual(
            self.client.post(self.complete_url(mission)).status_code,
            status.HTTP_404_NOT_FOUND,
        )
        self.assertEqual(
            self.client.post(self.approve_url(mission)).status_code,
            status.HTTP_404_NOT_FOUND,
        )

    def test_zero_xp_mission_writes_no_ledger_row(self):
        mission = self.make_mission(xp_value=0)
        self.client.force_authenticate(self.child)
        self.client.post(self.complete_url(mission))
        self.client.force_authenticate(self.parent)
        response = self.client.post(self.approve_url(mission))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["xp_awarded"], 0)
        self.assertEqual(XPEvent.objects.count(), 0)


class MissionExpirationTests(MissionTestBase):
    def past(self, days=1):
        return timezone.now() - timezone.timedelta(days=days)

    def future(self, days=1):
        return timezone.now() + timezone.timedelta(days=days)

    def test_overdue_assigned_mission_expires(self):
        from .services import expire_overdue_missions

        mission = self.make_mission(due_at=self.past())
        self.assertEqual(expire_overdue_missions(), 1)
        mission.refresh_from_db()
        self.assertEqual(mission.status, Mission.EXPIRED)

    def test_overdue_rejected_mission_expires(self):
        from .services import expire_overdue_missions

        mission = self.make_mission(due_at=self.past(), status=Mission.REJECTED)
        expire_overdue_missions()
        mission.refresh_from_db()
        self.assertEqual(mission.status, Mission.EXPIRED)

    def test_future_mission_is_left_alone(self):
        from .services import expire_overdue_missions

        mission = self.make_mission(due_at=self.future())
        self.assertEqual(expire_overdue_missions(), 0)
        mission.refresh_from_db()
        self.assertEqual(mission.status, Mission.ASSIGNED)

    def test_mission_without_a_due_date_never_expires(self):
        from .services import expire_overdue_missions

        mission = self.make_mission(due_at=None)
        expire_overdue_missions()
        mission.refresh_from_db()
        self.assertEqual(mission.status, Mission.ASSIGNED)

    def test_work_already_done_is_not_expired(self):
        """Completed, approved and rejected-but-settled work is left alone."""
        from .services import expire_overdue_missions

        pending = self.make_mission(
            due_at=self.past(), status=Mission.PENDING_APPROVAL
        )
        approved = self.make_mission(due_at=self.past(), status=Mission.APPROVED)
        expire_overdue_missions()
        pending.refresh_from_db()
        approved.refresh_from_db()
        self.assertEqual(pending.status, Mission.PENDING_APPROVAL)
        self.assertEqual(approved.status, Mission.APPROVED)

    def test_sweep_can_be_scoped_to_one_household(self):
        from .services import expire_overdue_missions

        ours = self.make_mission(due_at=self.past())
        theirs = Mission.objects.create(
            household=self.other, title="Theirs", due_at=self.past()
        )
        self.assertEqual(expire_overdue_missions(household=self.household), 1)
        ours.refresh_from_db()
        theirs.refresh_from_db()
        self.assertEqual(ours.status, Mission.EXPIRED)
        self.assertEqual(theirs.status, Mission.ASSIGNED)

    def test_expired_mission_cannot_be_completed(self):
        mission = self.make_mission(status=Mission.EXPIRED)
        self.client.force_authenticate(self.child)
        response = self.client.post(self.complete_url(mission))
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(response.data["code"], "mission_expired")

    def test_expired_mission_awards_no_xp(self):
        from xp_app.models import XPEvent

        mission = self.make_mission(status=Mission.EXPIRED)
        self.client.force_authenticate(self.parent)
        response = self.client.post(self.approve_url(mission))
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(XPEvent.objects.count(), 0)

    def test_management_command_runs_and_reports(self):
        from io import StringIO

        from django.core.management import call_command

        self.make_mission(due_at=self.past())
        out = StringIO()
        call_command("expire_missions", stdout=out)
        self.assertIn("Expired 1 mission", out.getvalue())

    def test_management_command_dry_run_changes_nothing(self):
        from io import StringIO

        from django.core.management import call_command

        mission = self.make_mission(due_at=self.past())
        out = StringIO()
        call_command("expire_missions", "--dry-run", stdout=out)
        self.assertIn("Would expire 1 mission", out.getvalue())
        mission.refresh_from_db()
        self.assertEqual(mission.status, Mission.ASSIGNED)

    def test_sweep_is_idempotent(self):
        from .services import expire_overdue_missions

        self.make_mission(due_at=self.past())
        self.assertEqual(expire_overdue_missions(), 1)
        self.assertEqual(expire_overdue_missions(), 0)


class MissionTagTests(MissionTestBase):
    def test_parent_can_tag_a_mission(self):
        self.client.force_authenticate(self.parent)
        response = self.client.post(
            reverse("mission-list"),
            {"title": "Recycling", "xp_value": 10, "tag": "recycling"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Mission.objects.get().tag, "recycling")

    def test_tag_defaults_to_blank(self):
        self.assertEqual(self.make_mission().tag, "")


class CompletedByVisibilityTests(APITestCase):
    """`completed_by` is part of the payload, not just the database.

    The approve endpoint refuses self-approval on
    (completed_by or assignee). A client that cannot see completed_by
    cannot work out which missions a parent may approve, so it offers a
    button that comes back 403. These pin the field in the contract.
    """

    def setUp(self):
        self.household = Household.objects.create(name="The Lawsons")
        self.mum = make_user("mum", self.household, "parent")
        self.dad = make_user("dad", self.household, "parent")
        self.child = make_user("maya", self.household, "child")
        self.mission = Mission.objects.create(
            household=self.household,
            title="Dishes",
            xp_value=20,
            assignee=self.child,
            created_by=self.mum,
        )

    def test_completed_by_is_null_before_completion(self):
        self.client.force_authenticate(self.mum)
        data = self.client.get(
            reverse("mission-detail", args=[self.mission.id])
        ).data
        self.assertIn("completed_by", data)
        self.assertIsNone(data["completed_by"])

    def test_completed_by_names_whoever_pressed_done(self):
        self.client.force_authenticate(self.mum)
        data = self.client.post(
            reverse("mission-complete", args=[self.mission.id])
        ).data
        self.assertEqual(data["completed_by"], self.mum.id)

    def test_it_distinguishes_the_parent_who_may_not_approve(self):
        """The exact case the field exists for."""
        self.client.force_authenticate(self.mum)
        completed = self.client.post(
            reverse("mission-complete", args=[self.mission.id])
        ).data

        # Assignee alone would say "not you", which is wrong for mum.
        self.assertNotEqual(completed["assignee"], self.mum.id)
        self.assertEqual(completed["completed_by"], self.mum.id)

        refused = self.client.post(
            reverse("mission-approve", args=[self.mission.id])
        )
        self.assertEqual(refused.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(refused.data["code"], "self_approval_forbidden")

        self.client.force_authenticate(self.dad)
        allowed = self.client.post(
            reverse("mission-approve", args=[self.mission.id])
        )
        self.assertEqual(allowed.status_code, status.HTTP_200_OK)

    def test_completed_by_cannot_be_written_directly(self):
        self.client.force_authenticate(self.mum)
        self.client.patch(
            reverse("mission-detail", args=[self.mission.id]),
            {"completed_by": self.child.id},
            format="json",
        )
        self.mission.refresh_from_db()
        self.assertIsNone(self.mission.completed_by_id)
