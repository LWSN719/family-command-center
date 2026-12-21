from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from user_app.models import User

from .models import Household, generate_invite_code
from .permissions import would_leave_household_without_a_parent

PASSWORD = "Str0ng!Passw0rd123"


def make_user(username, household=None, role="parent", **extra):
    user = User.objects.create_user(username=username, password=PASSWORD, **extra)
    user.household = household
    user.role = role
    user.save()
    return user


class InviteCodeTests(APITestCase):
    def test_code_shape_and_safe_alphabet(self):
        for _ in range(50):
            code = generate_invite_code()
            self.assertTrue(code.startswith("FCC-"))
            self.assertEqual(len(code), 8)
            # No ambiguous characters.
            self.assertFalse(set("IO01") & set(code[4:]))

    def test_code_is_assigned_on_save(self):
        household = Household.objects.create(name="The Lawsons")
        self.assertTrue(household.invite_code.startswith("FCC-"))

    def test_rotate_changes_the_code(self):
        household = Household.objects.create(name="The Lawsons")
        before = household.invite_code
        self.assertNotEqual(household.rotate_invite_code(), before)


class HouseholdCreateTests(APITestCase):
    def setUp(self):
        self.user = make_user("dad", role="child")
        self.client.force_authenticate(self.user)

    def test_create_makes_the_creator_a_parent(self):
        response = self.client.post(
            reverse("household-list"), {"name": "The Lawsons"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.user.refresh_from_db()
        self.assertEqual(self.user.role, "parent")
        self.assertEqual(self.user.household.name, "The Lawsons")

    def test_create_returns_invite_code_and_member_count(self):
        data = self.client.post(
            reverse("household-list"), {"name": "The Lawsons"}, format="json"
        ).data
        self.assertTrue(data["invite_code"].startswith("FCC-"))
        self.assertEqual(data["member_count"], 1)

    def test_second_household_is_409(self):
        self.client.post(reverse("household-list"), {"name": "One"}, format="json")
        response = self.client.post(
            reverse("household-list"), {"name": "Two"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(response.data["code"], "already_in_household")

    def test_invite_code_in_body_is_ignored(self):
        data = self.client.post(
            reverse("household-list"),
            {"name": "The Lawsons", "invite_code": "FCC-HACK"},
            format="json",
        ).data
        self.assertNotEqual(data["invite_code"], "FCC-HACK")

    def test_bad_coordinates_are_rejected(self):
        response = self.client.post(
            reverse("household-list"),
            {"name": "The Lawsons", "latitude": 999},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class HouseholdScopingTests(APITestCase):
    def setUp(self):
        self.ours = Household.objects.create(name="The Lawsons")
        self.theirs = Household.objects.create(name="Someone Else")
        self.parent = make_user("dad", self.ours, "parent")
        self.child = make_user("maya", self.ours, "child")
        self.outsider = make_user("stranger", self.theirs, "parent")

    def test_list_returns_only_my_household(self):
        self.client.force_authenticate(self.parent)
        data = self.client.get(reverse("household-list")).data
        results = data["results"] if isinstance(data, dict) else data
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["name"], "The Lawsons")

    def test_list_is_empty_without_a_household(self):
        loner = make_user("loner")
        self.client.force_authenticate(loner)
        data = self.client.get(reverse("household-list")).data
        results = data["results"] if isinstance(data, dict) else data
        self.assertEqual(results, [])

    def test_other_household_is_404_not_403(self):
        """The API must not leak that another household exists."""
        self.client.force_authenticate(self.parent)
        response = self.client.get(
            reverse("household-detail", args=[self.theirs.id])
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_cannot_patch_another_household(self):
        self.client.force_authenticate(self.parent)
        response = self.client.patch(
            reverse("household-detail", args=[self.theirs.id]),
            {"name": "Pwned"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.theirs.refresh_from_db()
        self.assertEqual(self.theirs.name, "Someone Else")

    def test_child_cannot_patch_the_household(self):
        self.client.force_authenticate(self.child)
        response = self.client.patch(
            reverse("household-detail", args=[self.ours.id]),
            {"name": "Child Rule"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_parent_can_patch_the_household(self):
        self.client.force_authenticate(self.parent)
        response = self.client.patch(
            reverse("household-detail", args=[self.ours.id]),
            {"name": "The Lawson Family", "timezone": "America/Denver"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.ours.refresh_from_db()
        self.assertEqual(self.ours.name, "The Lawson Family")

    def test_child_cannot_delete_the_household(self):
        self.client.force_authenticate(self.child)
        response = self.client.delete(reverse("household-detail", args=[self.ours.id]))
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_delete_detaches_members_rather_than_cascading(self):
        self.client.force_authenticate(self.parent)
        response = self.client.delete(reverse("household-detail", args=[self.ours.id]))
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.parent.refresh_from_db()
        self.child.refresh_from_db()
        self.assertIsNone(self.parent.household_id)
        self.assertIsNone(self.child.household_id)
        self.assertTrue(User.objects.filter(pk=self.child.pk).exists())


class JoinTests(APITestCase):
    def setUp(self):
        self.household = Household.objects.create(name="The Lawsons")
        make_user("dad", self.household, "parent")
        self.joiner = make_user("maya")

    def test_join_with_a_valid_code(self):
        self.client.force_authenticate(self.joiner)
        response = self.client.post(
            reverse("household-join"),
            {"invite_code": self.household.invite_code},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.joiner.refresh_from_db()
        self.assertEqual(self.joiner.household_id, self.household.id)
        self.assertEqual(self.joiner.role, "child")

    def test_code_is_case_insensitive(self):
        self.client.force_authenticate(self.joiner)
        response = self.client.post(
            reverse("household-join"),
            {"invite_code": self.household.invite_code.lower()},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_bad_code_is_404(self):
        self.client.force_authenticate(self.joiner)
        response = self.client.post(
            reverse("household-join"), {"invite_code": "FCC-ZZZZ"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(response.data["code"], "invalid_invite_code")

    def test_joining_twice_is_409(self):
        self.client.force_authenticate(self.joiner)
        self.client.post(
            reverse("household-join"),
            {"invite_code": self.household.invite_code},
            format="json",
        )
        response = self.client.post(
            reverse("household-join"),
            {"invite_code": self.household.invite_code},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)

    def test_join_requires_auth(self):
        response = self.client.post(
            reverse("household-join"),
            {"invite_code": self.household.invite_code},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_join_route_is_not_shadowed_by_the_detail_route(self):
        self.assertEqual(reverse("household-join"), "/api/households/join/")


class MemberTests(APITestCase):
    def setUp(self):
        self.household = Household.objects.create(name="The Lawsons")
        self.theirs = Household.objects.create(name="Someone Else")
        self.parent = make_user("dad", self.household, "parent")
        self.child = make_user("maya", self.household, "child")
        self.outsider = make_user("stranger", self.theirs, "parent")

    def test_members_list_shows_the_household(self):
        self.client.force_authenticate(self.child)
        response = self.client.get(
            reverse("household-members", args=[self.household.id])
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            sorted(m["username"] for m in response.data), ["dad", "maya"]
        )

    def test_members_list_never_exposes_passwords(self):
        self.client.force_authenticate(self.child)
        response = self.client.get(
            reverse("household-members", args=[self.household.id])
        )
        self.assertNotIn("password", response.data[0])

    def test_parent_can_add_a_child_profile(self):
        """A child profile is a name, a PIN and a color -- no credentials."""
        self.client.force_authenticate(self.parent)
        response = self.client.post(
            reverse("household-members", args=[self.household.id]),
            {"first_name": "Leo", "last_name": "Lawson", "pin": "4821"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        leo = User.objects.get(pk=response.data["id"])
        self.assertEqual(leo.household_id, self.household.id)
        self.assertEqual(leo.role, "child")
        self.assertTrue(leo.has_pin)
        self.assertFalse(leo.has_usable_password())

    def test_child_cannot_add_a_member(self):
        self.client.force_authenticate(self.child)
        response = self.client.post(
            reverse("household-members", args=[self.household.id]),
            {"first_name": "Leo", "pin": "4821"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertFalse(User.objects.filter(first_name="Leo").exists())

    def test_outsider_cannot_list_our_members(self):
        self.client.force_authenticate(self.outsider)
        response = self.client.get(
            reverse("household-members", args=[self.household.id])
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_member_detail_is_scoped_to_the_household(self):
        self.client.force_authenticate(self.parent)
        response = self.client.get(reverse("member-detail", args=[self.outsider.id]))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_child_cannot_promote_themselves(self):
        self.client.force_authenticate(self.child)
        response = self.client.patch(
            reverse("member-detail", args=[self.child.id]),
            {"role": "parent"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.child.refresh_from_db()
        self.assertEqual(self.child.role, "child")

    def test_child_can_edit_their_own_profile(self):
        self.client.force_authenticate(self.child)
        response = self.client.patch(
            reverse("member-detail", args=[self.child.id]),
            {"first_name": "Maya"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_child_cannot_edit_another_member(self):
        self.client.force_authenticate(self.child)
        response = self.client.patch(
            reverse("member-detail", args=[self.parent.id]),
            {"first_name": "Nope"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_parent_can_promote_a_child(self):
        self.client.force_authenticate(self.parent)
        response = self.client.patch(
            reverse("member-detail", args=[self.child.id]),
            {"role": "parent"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.child.refresh_from_db()
        self.assertEqual(self.child.role, "parent")

    def test_parent_can_remove_a_member_without_deleting_the_account(self):
        self.client.force_authenticate(self.parent)
        response = self.client.delete(reverse("member-detail", args=[self.child.id]))
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.child.refresh_from_db()
        self.assertIsNone(self.child.household_id)
        self.assertTrue(User.objects.filter(pk=self.child.pk).exists())

    def test_child_cannot_remove_a_member(self):
        self.client.force_authenticate(self.child)
        response = self.client.delete(reverse("member-detail", args=[self.parent.id]))
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_parent_cannot_remove_themselves(self):
        self.client.force_authenticate(self.parent)
        response = self.client.delete(reverse("member-detail", args=[self.parent.id]))
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.parent.refresh_from_db()
        self.assertIsNotNone(self.parent.household_id)


class MultipleParentTests(APITestCase):
    """Two adults, one household.

    The case this exists for: one partner registers the household, the
    other registers their own account and joins with the invite code. The
    invite code is deliberately not a promotion -- it drops you in as a
    child -- so the household needs a way for a parent already in it to
    raise someone, and that way must not become a way up for a child.
    """

    def setUp(self):
        self.household = Household.objects.create(name="The Lawsons")
        self.theirs = Household.objects.create(name="Someone Else")

        self.parent = make_user("dad", self.household, "parent")
        self.joiner = make_user("mum")
        self.child = make_user("maya", self.household, "child")
        self.outsider = make_user("stranger", self.theirs, "parent")

    def join(self, user):
        self.client.force_authenticate(user)
        response = self.client.post(
            reverse("household-join"),
            {"invite_code": self.household.invite_code},
            format="json",
        )
        self.client.force_authenticate(None)
        # The view changed the row, not this object. force_authenticate
        # hands the object itself to the request, so a stale copy would
        # sign the next call in as someone with no household at all.
        user.refresh_from_db()
        return response

    # -- the invite code is not a promotion ------------------------------

    def test_joining_with_an_invite_code_makes_a_child(self):
        self.assertEqual(self.join(self.joiner).status_code, status.HTTP_200_OK)

        self.joiner.refresh_from_db()
        self.assertEqual(
            self.joiner.role,
            "child",
            "An invite code is handed around; it cannot confer parenthood.",
        )

    def test_a_joiner_cannot_ask_for_the_parent_role(self):
        """Even spelling it out in the body changes nothing."""
        self.client.force_authenticate(self.joiner)
        response = self.client.post(
            reverse("household-join"),
            {"invite_code": self.household.invite_code, "role": "parent"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.joiner.refresh_from_db()
        self.assertEqual(self.joiner.role, "child")

    # -- promotion -------------------------------------------------------

    def test_a_parent_promotes_the_joiner_and_it_sticks(self):
        self.join(self.joiner)

        self.client.force_authenticate(self.parent)
        response = self.client.patch(
            reverse("member-detail", args=[self.joiner.id]),
            {"role": "parent"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["role"], "parent")

        # From the database, not from the response: the point is that it
        # persisted, not that the serializer echoed it back.
        self.joiner.refresh_from_db()
        self.assertEqual(self.joiner.role, "parent")

    def test_a_household_can_hold_two_parents(self):
        self.join(self.joiner)
        self.client.force_authenticate(self.parent)
        self.client.patch(
            reverse("member-detail", args=[self.joiner.id]),
            {"role": "parent"},
            format="json",
        )

        self.assertEqual(
            User.objects.filter(
                household=self.household, role="parent"
            ).count(),
            2,
        )

    def test_the_promoted_member_can_then_do_parent_work(self):
        """Authorization follows the stored role, not the session."""
        self.join(self.joiner)
        self.client.force_authenticate(self.parent)
        self.client.patch(
            reverse("member-detail", args=[self.joiner.id]),
            {"role": "parent"},
            format="json",
        )

        # Re-read the row, which is the point: the new role is in the
        # database, and the next request they make carries it. This is
        # what "parent after a refresh" means on the server side.
        self.joiner.refresh_from_db()
        self.client.force_authenticate(self.joiner)
        response = self.client.post(
            reverse("household-members", args=[self.household.id]),
            {"first_name": "Leo", "pin": "4821"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_a_promoted_member_can_promote_someone_else(self):
        self.join(self.joiner)
        self.client.force_authenticate(self.parent)
        self.client.patch(
            reverse("member-detail", args=[self.joiner.id]),
            {"role": "parent"},
            format="json",
        )

        self.joiner.refresh_from_db()
        self.client.force_authenticate(self.joiner)
        response = self.client.patch(
            reverse("member-detail", args=[self.child.id]),
            {"role": "parent"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.child.refresh_from_db()
        self.assertEqual(self.child.role, "parent")

    def test_a_parent_can_demote_another_parent(self):
        self.join(self.joiner)
        self.client.force_authenticate(self.parent)
        self.client.patch(
            reverse("member-detail", args=[self.joiner.id]),
            {"role": "parent"},
            format="json",
        )

        response = self.client.patch(
            reverse("member-detail", args=[self.joiner.id]),
            {"role": "child"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.joiner.refresh_from_db()
        self.assertEqual(self.joiner.role, "child")

    # -- escalation ------------------------------------------------------

    def test_a_child_cannot_promote_themselves(self):
        self.client.force_authenticate(self.child)
        response = self.client.patch(
            reverse("member-detail", args=[self.child.id]),
            {"role": "parent"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        # Two rules would each refuse this; the role check runs first, and
        # "you are not a parent" is the more useful of the two to be told.
        self.assertEqual(response.data["code"], "parent_role_required")
        self.child.refresh_from_db()
        self.assertEqual(self.child.role, "child")

    def test_a_child_cannot_promote_a_sibling(self):
        sibling = make_user("rowan", self.household, "child")

        self.client.force_authenticate(self.child)
        response = self.client.patch(
            reverse("member-detail", args=[sibling.id]),
            {"role": "parent"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        sibling.refresh_from_db()
        self.assertEqual(sibling.role, "child")

    def test_a_child_cannot_demote_a_parent(self):
        self.client.force_authenticate(self.child)
        response = self.client.patch(
            reverse("member-detail", args=[self.parent.id]),
            {"role": "child"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.parent.refresh_from_db()
        self.assertEqual(self.parent.role, "parent")

    def test_a_parent_cannot_change_a_role_in_another_household(self):
        self.client.force_authenticate(self.outsider)
        response = self.client.patch(
            reverse("member-detail", args=[self.child.id]),
            {"role": "parent"},
            format="json",
        )

        # 404, not 403: another household's member must not be confirmed
        # to exist at all.
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.child.refresh_from_db()
        self.assertEqual(self.child.role, "child")

    def test_a_parent_cannot_change_their_own_role(self):
        self.client.force_authenticate(self.parent)
        response = self.client.patch(
            reverse("member-detail", args=[self.parent.id]),
            {"role": "child"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(response.data["code"], "self_role_change_forbidden")
        self.parent.refresh_from_db()
        self.assertEqual(self.parent.role, "parent")

    def test_an_unknown_role_is_rejected(self):
        self.client.force_authenticate(self.parent)
        response = self.client.patch(
            reverse("member-detail", args=[self.child.id]),
            {"role": "admin"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.child.refresh_from_db()
        self.assertEqual(self.child.role, "child")

    def test_role_change_requires_authentication(self):
        response = self.client.patch(
            reverse("member-detail", args=[self.child.id]),
            {"role": "parent"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)


class LastParentTests(APITestCase):
    """A household must never be left without a parent.

    Two things are being checked, and they are not the same thing.

    The INVARIANT is what matters to a family, and it is tested through
    the API: whatever you send to whichever route, a household that had a
    parent still has one afterwards. Today that is upheld by the actor
    rules -- a role change needs a parent, and nobody may change their own
    role -- so the explicit guard never actually fires through the API.

    The GUARD is the second lock, for the day one of those rules changes.
    Its raise sites in perform_update and perform_destroy are unreachable
    by design, so they are not asserted here; the function itself is,
    branch by branch, which is the part that would have to be right.
    """

    def setUp(self):
        self.household = Household.objects.create(name="The Lawsons")
        self.parent = make_user("dad", self.household, "parent")
        self.child = make_user("maya", self.household, "child")

    def parents(self):
        return User.objects.filter(
            household=self.household, role="parent"
        ).count()

    def test_the_only_parent_cannot_step_down(self):
        self.client.force_authenticate(self.parent)
        response = self.client.patch(
            reverse("member-detail", args=[self.parent.id]),
            {"role": "child"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.parents(), 1)

    def test_the_only_parent_cannot_remove_themselves(self):
        self.client.force_authenticate(self.parent)
        response = self.client.delete(
            reverse("member-detail", args=[self.parent.id])
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.parents(), 1)

    def test_a_child_cannot_remove_the_only_parent(self):
        self.client.force_authenticate(self.child)
        response = self.client.delete(
            reverse("member-detail", args=[self.parent.id])
        )

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.parents(), 1)

    def test_demoting_one_of_two_parents_is_allowed(self):
        """The guard is about the last one, not about demotion as such."""
        other = make_user("mum", self.household, "parent")

        self.client.force_authenticate(self.parent)
        response = self.client.patch(
            reverse("member-detail", args=[other.id]),
            {"role": "child"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(self.parents(), 1)

    def test_removing_one_of_two_parents_is_allowed(self):
        other = make_user("mum", self.household, "parent")

        self.client.force_authenticate(self.parent)
        response = self.client.delete(reverse("member-detail", args=[other.id]))

        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(self.parents(), 1)

    def test_every_route_leaves_the_household_with_a_parent(self):
        """Sweep the mutations, then check the invariant once."""
        self.client.force_authenticate(self.parent)

        for payload in ({"role": "child"}, {"role": "parent"}):
            self.client.patch(
                reverse("member-detail", args=[self.parent.id]),
                payload,
                format="json",
            )

        self.client.delete(reverse("member-detail", args=[self.parent.id]))

        self.client.force_authenticate(self.child)
        self.client.patch(
            reverse("member-detail", args=[self.parent.id]),
            {"role": "child"},
            format="json",
        )
        self.client.delete(reverse("member-detail", args=[self.parent.id]))

        self.assertGreaterEqual(self.parents(), 1)

    # -- the guard itself ------------------------------------------------

    def test_guard_sees_the_last_parent(self):
        self.assertTrue(
            would_leave_household_without_a_parent(self.parent, "child")
        )

    def test_guard_allows_it_when_another_parent_remains(self):
        make_user("mum", self.household, "parent")
        self.assertFalse(
            would_leave_household_without_a_parent(self.parent, "child")
        )

    def test_guard_ignores_a_child(self):
        self.assertFalse(
            would_leave_household_without_a_parent(self.child, "child")
        )

    def test_guard_ignores_a_promotion(self):
        self.assertFalse(
            would_leave_household_without_a_parent(self.parent, "parent")
        )

    def test_guard_ignores_a_member_with_no_household(self):
        loner = make_user("nobody", None, "parent")
        self.assertFalse(
            would_leave_household_without_a_parent(loner, "child")
        )
