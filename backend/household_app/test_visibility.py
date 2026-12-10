"""A child sees only their own progress; a parent sees the household's.

These pin the own-only rule across every surface that exposes per-member
data, so a later change can't quietly widen it.
"""

from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from achievement_app.engine import evaluate_member
from household_app.models import Household
from mission_app.models import Mission
from user_app.models import User
from xp_app.models import XPEvent
from xp_app.services import record_xp

PASSWORD = "Str0ng!Passw0rd123"


def make_user(username, household=None, role="parent", **extra):
    user = User.objects.create_user(username=username, password=PASSWORD, **extra)
    user.household = household
    user.role = role
    user.save()
    return user


class OwnOnlyVisibilityTests(APITestCase):
    def setUp(self):
        self.household = Household.objects.create(name="The Lawsons")
        self.parent = make_user("dad", self.household, "parent")
        self.child = make_user("maya", self.household, "child", first_name="Maya")
        self.sibling = make_user("leo", self.household, "child", first_name="Leo")

        self.mine = Mission.objects.create(
            household=self.household, title="Mine", assignee=self.child, xp_value=10
        )
        self.theirs = Mission.objects.create(
            household=self.household, title="Theirs", assignee=self.sibling, xp_value=10
        )
        self.unassigned = Mission.objects.create(
            household=self.household, title="Pool", xp_value=10
        )

        record_xp(self.child, 100, "mine", XPEvent.ADJUSTMENT)
        record_xp(self.sibling, 200, "theirs", XPEvent.ADJUSTMENT)
        evaluate_member(self.child)
        evaluate_member(self.sibling)

    # --- missions ---

    def test_child_sees_own_and_unassigned_missions_only(self):
        self.client.force_authenticate(self.child)
        data = self.client.get(reverse("mission-list")).data
        self.assertEqual(
            sorted(m["title"] for m in data["results"]), ["Mine", "Pool"]
        )

    def test_child_cannot_retrieve_a_siblings_mission(self):
        self.client.force_authenticate(self.child)
        response = self.client.get(reverse("mission-detail", args=[self.theirs.id]))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_parent_sees_every_mission(self):
        self.client.force_authenticate(self.parent)
        data = self.client.get(reverse("mission-list")).data
        self.assertEqual(data["count"], 3)

    # --- xp ledger ---

    def test_child_sees_only_their_own_ledger(self):
        self.client.force_authenticate(self.child)
        data = self.client.get(reverse("xpevent-list")).data
        self.assertEqual(data["count"], 1)
        self.assertEqual(data["results"][0]["member"], self.child.id)

    def test_child_cannot_filter_the_ledger_to_a_sibling(self):
        self.client.force_authenticate(self.child)
        data = self.client.get(
            reverse("xpevent-list"), {"member": self.sibling.id}
        ).data
        self.assertEqual(data["count"], 0)

    def test_parent_sees_the_whole_ledger(self):
        self.client.force_authenticate(self.parent)
        data = self.client.get(reverse("xpevent-list")).data
        self.assertEqual(data["count"], 2)

    # --- member xp summary ---

    def test_child_can_read_their_own_xp(self):
        self.client.force_authenticate(self.child)
        response = self.client.get(reverse("member-xp", args=[self.child.id]))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["xp_lifetime"], 100)

    def test_child_cannot_read_a_siblings_xp(self):
        self.client.force_authenticate(self.child)
        response = self.client.get(reverse("member-xp", args=[self.sibling.id]))
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(response.data["code"], "own_progress_only")

    def test_parent_can_read_any_members_xp(self):
        self.client.force_authenticate(self.parent)
        response = self.client.get(reverse("member-xp", args=[self.child.id]))
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    # --- achievements ---

    def test_child_cannot_read_a_siblings_achievements(self):
        self.client.force_authenticate(self.child)
        response = self.client.get(
            reverse("member-achievements", args=[self.sibling.id])
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_child_can_read_their_own_achievements(self):
        self.client.force_authenticate(self.child)
        response = self.client.get(
            reverse("member-achievements", args=[self.child.id])
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_child_cannot_query_the_catalog_for_a_sibling(self):
        self.client.force_authenticate(self.child)
        data = self.client.get(
            reverse("achievement-list"), {"member": self.sibling.id}
        ).data
        self.assertTrue(all(b["earned"] is False for b in data["results"]))
        self.assertTrue(all(b["progress"] is None for b in data["results"]))

    def test_parent_can_query_the_catalog_for_a_child(self):
        self.client.force_authenticate(self.parent)
        data = self.client.get(
            reverse("achievement-list"), {"member": self.child.id}
        ).data
        self.assertTrue(any(b["earned"] for b in data["results"]))

    # --- member list ---

    def test_child_sees_names_but_not_a_siblings_xp(self):
        self.client.force_authenticate(self.child)
        data = self.client.get(
            reverse("household-members", args=[self.household.id])
        ).data
        by_name = {m["username"]: m for m in data}

        self.assertEqual(by_name["leo"]["display_name"], "Leo")
        self.assertIsNone(by_name["leo"]["xp_total"])
        self.assertIsNone(by_name["leo"]["xp_balance"])
        self.assertIsNone(by_name["leo"]["level"])

        self.assertEqual(by_name["maya"]["xp_total"], 100)
        self.assertIsNotNone(by_name["maya"]["level"])

    def test_parent_sees_every_members_xp(self):
        self.client.force_authenticate(self.parent)
        data = self.client.get(
            reverse("household-members", args=[self.household.id])
        ).data
        by_name = {m["username"]: m for m in data}
        self.assertEqual(by_name["maya"]["xp_total"], 100)
        self.assertEqual(by_name["leo"]["xp_total"], 200)

    def test_a_child_still_sees_their_own_xp_on_me(self):
        self.client.force_authenticate(self.child)
        data = self.client.get(reverse("me")).data
        self.assertEqual(data["xp_total"], 100)
        self.assertEqual(data["xp_balance"], 100)
