from django.urls import reverse
from rest_framework import status
from rest_framework.authtoken.models import Token
from rest_framework.test import APITestCase

from household_app.models import Household

from .leveling import level_for_xp, progress_for_xp
from .models import User

PASSWORD = "Str0ng!Passw0rd123"


class LevelingTests(APITestCase):
    def test_matches_documented_example(self):
        self.assertEqual(
            progress_for_xp(480),
            {"level": 4, "xp_into_level": 80, "xp_for_next_level": 150},
        )

    def test_boundaries(self):
        self.assertEqual(level_for_xp(0), 1)
        self.assertEqual(level_for_xp(99), 1)
        self.assertEqual(level_for_xp(100), 2)
        self.assertEqual(level_for_xp(249), 2)
        self.assertEqual(level_for_xp(250), 3)

    def test_level_never_negative(self):
        self.assertEqual(level_for_xp(-50), 1)


class RegisterTests(APITestCase):
    url = reverse("register")

    def test_register_hashes_the_password(self):
        response = self.client.post(
            self.url,
            {"username": "dad", "email": "dad@example.com", "password": PASSWORD},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        user = User.objects.get(username="dad")
        self.assertNotEqual(user.password, PASSWORD)
        self.assertTrue(user.check_password(PASSWORD))

    def test_register_returns_a_usable_token(self):
        response = self.client.post(
            self.url, {"username": "dad", "password": PASSWORD}, format="json"
        )
        token = response.data["token"]
        self.assertTrue(Token.objects.filter(key=token).exists())

    def test_register_rejects_a_weak_password(self):
        response = self.client.post(
            self.url, {"username": "dad", "password": "123"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("password", response.data)
        self.assertFalse(User.objects.filter(username="dad").exists())

    def test_register_rejects_a_duplicate_username(self):
        User.objects.create_user(username="dad", password=PASSWORD)
        response = self.client.post(
            self.url, {"username": "dad", "password": PASSWORD}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_password_is_never_echoed_back(self):
        response = self.client.post(
            self.url, {"username": "dad", "password": PASSWORD}, format="json"
        )
        self.assertNotIn("password", response.data["user"])


class LoginLogoutTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="dad", password=PASSWORD)

    def test_login_returns_a_household_session_and_the_picker(self):
        """Login unlocks the household, not a person.

        The full two-step flow lives in test_profiles.py; this pins the
        shape of step one.
        """
        response = self.client.post(
            reverse("login"),
            {"username": "dad", "password": PASSWORD},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("household_session", response.data)
        self.assertEqual(
            [p["id"] for p in response.data["profiles"]], [self.user.id]
        )

    def test_login_does_not_issue_a_user_token(self):
        """Nobody is signed in as anybody until a PIN is entered."""
        response = self.client.post(
            reverse("login"),
            {"username": "dad", "password": PASSWORD},
            format="json",
        )
        self.assertNotIn("token", response.data)
        self.assertNotIn("user", response.data)
        self.assertFalse(Token.objects.filter(user=self.user).exists())

    def test_login_with_a_bad_password_is_401(self):
        response = self.client.post(
            reverse("login"), {"username": "dad", "password": "wrong"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(response.data["code"], "invalid_credentials")

    def test_unknown_and_wrong_password_are_indistinguishable(self):
        unknown = self.client.post(
            reverse("login"), {"username": "nobody", "password": PASSWORD}, format="json"
        )
        wrong = self.client.post(
            reverse("login"), {"username": "dad", "password": "wrong"}, format="json"
        )
        self.assertEqual(unknown.status_code, wrong.status_code)
        self.assertEqual(unknown.data, wrong.data)

    def test_logout_destroys_the_token(self):
        token = Token.objects.create(user=self.user)
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")
        response = self.client.post(reverse("logout"))
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Token.objects.filter(key=token.key).exists())

    def test_token_is_dead_after_logout(self):
        token = Token.objects.create(user=self.user)
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")
        self.client.post(reverse("logout"))
        response = self.client.get(reverse("me"))
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)


class MeTests(APITestCase):
    def setUp(self):
        self.household = Household.objects.create(name="The Lawsons")
        self.user = User.objects.create_user(username="dad", password=PASSWORD)
        self.user.household = self.household
        self.user.role = "parent"
        self.user.xp_total = 480
        self.user.save()
        self.client.force_authenticate(self.user)

    def test_me_requires_auth(self):
        self.client.force_authenticate(None)
        self.assertEqual(
            self.client.get(reverse("me")).status_code, status.HTTP_401_UNAUTHORIZED
        )

    def test_me_nests_the_household_and_computes_level(self):
        data = self.client.get(reverse("me")).data
        self.assertEqual(data["household"], {"id": self.household.id, "name": "The Lawsons"})
        self.assertEqual(data["level"], 4)
        self.assertEqual(data["role"], "parent")

    def test_me_household_is_null_when_unattached(self):
        self.user.household = None
        self.user.save()
        self.assertIsNone(self.client.get(reverse("me")).data["household"])

    def test_patch_updates_allowed_fields(self):
        response = self.client.patch(
            reverse("me"), {"first_name": "Steve", "avatar_color": "#4F46E5"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertEqual(self.user.first_name, "Steve")
        self.assertEqual(self.user.avatar_color, "#4F46E5")

    def test_patch_cannot_escalate_role_or_xp(self):
        self.client.patch(
            reverse("me"), {"role": "parent", "xp_total": 99999}, format="json"
        )
        self.user.refresh_from_db()
        self.assertEqual(self.user.xp_total, 480)

    def test_patch_cannot_move_household(self):
        other = Household.objects.create(name="Someone Else")
        self.client.patch(reverse("me"), {"household": other.id}, format="json")
        self.user.refresh_from_db()
        self.assertEqual(self.user.household_id, self.household.id)


class AccountSelfServiceTests(APITestCase):
    """PATCH /api/auth/me/ as the account settings screen uses it.

    MeTests above covers a parent editing itself. These cover the rest of
    the contract the frontend form relies on: that a child may edit their
    own details, that neither role can edit anything the household owns,
    and that the endpoint cannot be pointed at somebody else -- it takes
    no id, so "somebody else" has to be ruled out by showing the other
    member is untouched.
    """

    def setUp(self):
        self.household = Household.objects.create(name="The Lawsons")

        self.parent = User.objects.create_user(username="dad", password=PASSWORD)
        self.parent.household = self.household
        self.parent.role = "parent"
        self.parent.save()

        self.child = User.objects.create_user(username="maya-1")
        self.child.set_unusable_password()
        self.child.household = self.household
        self.child.role = "child"
        self.child.xp_total = 480
        self.child.xp_balance = 200
        self.child.set_pin("1234")
        self.child.save()

    # --- a child may manage its own profile --------------------------

    def test_a_child_can_update_their_own_details(self):
        self.client.force_authenticate(self.child)

        response = self.client.patch(
            reverse("me"),
            {
                "first_name": "Maya",
                "last_name": "Lawson",
                "email": "maya@example.com",
                "avatar_color": "purple",
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.child.refresh_from_db()
        self.assertEqual(self.child.first_name, "Maya")
        self.assertEqual(self.child.last_name, "Lawson")
        self.assertEqual(self.child.email, "maya@example.com")
        self.assertEqual(self.child.avatar_color, "purple")

    def test_the_response_carries_the_new_values(self):
        """The form stores this body straight into AuthContext."""
        self.client.force_authenticate(self.child)

        data = self.client.patch(
            reverse("me"),
            {"first_name": "Maya", "avatar_color": "teal"},
            format="json",
        ).data

        self.assertEqual(data["first_name"], "Maya")
        self.assertEqual(data["avatar_color"], "teal")
        # Still the child's own row, not a fresh or swapped one.
        self.assertEqual(data["id"], self.child.id)
        self.assertEqual(data["role"], "child")

    def test_an_invalid_email_is_rejected_per_field(self):
        self.client.force_authenticate(self.child)

        response = self.client.patch(
            reverse("me"), {"email": "not-an-email"}, format="json"
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("email", response.data)
        self.child.refresh_from_db()
        self.assertEqual(self.child.email, "")

    # --- and nothing beyond it ---------------------------------------

    def test_a_child_cannot_promote_themselves(self):
        self.client.force_authenticate(self.child)

        self.client.patch(reverse("me"), {"role": "parent"}, format="json")

        self.child.refresh_from_db()
        self.assertEqual(self.child.role, "child")

    def test_a_child_cannot_award_themselves_xp(self):
        self.client.force_authenticate(self.child)

        self.client.patch(
            reverse("me"),
            {"xp_total": 999999, "xp_balance": 999999},
            format="json",
        )

        self.child.refresh_from_db()
        self.assertEqual(self.child.xp_total, 480)
        self.assertEqual(self.child.xp_balance, 200)

    def test_username_is_read_only(self):
        self.client.force_authenticate(self.child)

        self.client.patch(reverse("me"), {"username": "dad"}, format="json")

        self.child.refresh_from_db()
        self.assertEqual(self.child.username, "maya-1")

    def test_patching_me_cannot_clear_a_pin(self):
        self.client.force_authenticate(self.child)

        self.client.patch(
            reverse("me"), {"has_pin": False, "pin_hash": ""}, format="json"
        )

        self.child.refresh_from_db()
        self.assertTrue(self.child.has_pin)
        self.assertTrue(self.child.check_pin("1234"))

    # --- it only ever reaches the caller ------------------------------

    def test_a_child_editing_themselves_leaves_the_parent_untouched(self):
        self.client.force_authenticate(self.child)

        self.client.patch(
            reverse("me"),
            {"first_name": "Maya", "email": "maya@example.com"},
            format="json",
        )

        self.parent.refresh_from_db()
        self.assertEqual(self.parent.first_name, "")
        self.assertEqual(self.parent.email, "")
        self.assertEqual(self.parent.role, "parent")

    def test_a_parent_cannot_aim_me_at_another_member(self):
        """There is no id on this route; passing one changes nobody."""
        self.client.force_authenticate(self.parent)

        self.client.patch(
            reverse("me"),
            {"id": self.child.id, "first_name": "Renamed"},
            format="json",
        )

        self.child.refresh_from_db()
        self.parent.refresh_from_db()
        self.assertEqual(self.child.first_name, "")
        self.assertEqual(self.parent.first_name, "Renamed")

    def test_patch_requires_an_active_profile(self):
        """A household session alone is not a profile; this needs a token."""
        self.client.force_authenticate(None)

        response = self.client.patch(
            reverse("me"), {"first_name": "Nobody"}, format="json"
        )

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
