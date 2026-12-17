"""The household-login / profile-PIN flow, end to end.

These cover the product rule the refactor exists for: one household login,
then a Netflix-style picker where each member unlocks their own profile
with a four-digit PIN, and the backend decides everything from the profile
that is actually active.
"""

import importlib

from django.apps import apps as django_apps
from django.core.cache import cache
from django.urls import reverse
from rest_framework import status
from rest_framework.authtoken.models import Token
from rest_framework.test import APITestCase

from household_app.models import Household
from mission_app.models import Mission

from . import pins
from .models import HouseholdSession, User, generate_profile_username

PASSWORD = "Str0ng!Passw0rd123"
SESSION_HEADER = "HTTP_X_HOUSEHOLD_SESSION"


class ProfileFlowTestCase(APITestCase):
    """A household with a parent who has a PIN and a child who has one."""

    def setUp(self):
        cache.clear()
        self.household = Household.objects.create(name="The Lawsons")
        self.parent = User.objects.create_user(
            username="dad", password=PASSWORD, first_name="Steve"
        )
        self.parent.role = "parent"
        self.parent.household = self.household
        self.parent.set_pin("1379", save=False)
        self.parent.save()

        self.child = User.objects.create_user(
            username="maya-1", first_name="Maya", last_name="Lawson"
        )
        self.child.set_unusable_password()
        self.child.role = "child"
        self.child.household = self.household
        self.child.set_pin("2468", save=False)
        self.child.save()

    # -- helpers ---------------------------------------------------------

    def household_login(self, username="dad", password=PASSWORD):
        return self.client.post(
            reverse("login"), {"username": username, "password": password},
            format="json",
        )

    def open_household(self):
        """Sign in to the household and return the session key."""
        return self.household_login().data["household_session"]

    def select(self, session, profile, pin):
        return self.client.post(
            reverse("profile-select", args=[profile.pk]),
            {"pin": pin},
            format="json",
            **{SESSION_HEADER: session},
        )

    def extra_child(self, name, pin):
        """Another PIN-protected child profile in the same household."""
        member = User.objects.create_user(
            username=generate_profile_username(name, "", self.household.id)
        )
        member.set_unusable_password()
        member.first_name = name
        member.role = "child"
        member.household = self.household
        member.set_pin(pin, save=False)
        member.save()
        return member

    def sign_in_as(self, profile, pin):
        """The full two-step flow. Returns (session key, profile token)."""
        session = self.open_household()
        token = self.select(session, profile, pin).data["token"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {token}")
        return session, token


class HouseholdLoginTests(ProfileFlowTestCase):
    def test_parent_credentials_unlock_the_household(self):
        response = self.household_login()
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(
            HouseholdSession.objects.filter(
                key=response.data["household_session"]
            ).exists()
        )
        self.assertEqual(response.data["household"]["name"], "The Lawsons")

    def test_login_lists_every_profile_in_the_household(self):
        profiles = self.household_login().data["profiles"]
        self.assertEqual(
            sorted(p["display_name"] for p in profiles),
            ["Maya Lawson", "Steve"],
        )

    def test_the_picker_withholds_xp_and_email(self):
        """The picker is drawn before anyone has proved who they are."""
        profile = self.household_login().data["profiles"][0]
        for private in ("xp_total", "xp_balance", "email", "username"):
            self.assertNotIn(private, profile)

    def test_a_wrong_password_opens_nothing(self):
        response = self.household_login(password="wrong")
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(response.data["code"], "invalid_credentials")
        self.assertEqual(HouseholdSession.objects.count(), 0)

    def test_the_household_session_alone_opens_no_data(self):
        """It is not a user credential: only the picker accepts it."""
        session = self.open_household()
        for url in (reverse("me"), reverse("household-list")):
            response = self.client.get(url, **{SESSION_HEADER: session})
            self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_the_household_session_is_not_a_bearer_token(self):
        """Pasting it into Authorization must not authenticate anyone."""
        session = self.open_household()
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {session}")
        response = self.client.get(reverse("me"))
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)


class ChildCannotLoginTests(ProfileFlowTestCase):
    def test_a_child_profile_has_no_usable_password(self):
        self.assertFalse(self.child.has_usable_password())

    def test_old_child_credentials_are_refused(self):
        """A child account from before the refactor still has a password."""
        legacy = User.objects.create_user(username="leo", password=PASSWORD)
        legacy.role = "child"
        legacy.household = self.household
        legacy.save()

        response = self.household_login(username="leo", password=PASSWORD)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(response.data["code"], "invalid_credentials")

    def test_a_refused_child_is_indistinguishable_from_a_bad_password(self):
        """The endpoint must not reveal which members are children."""
        legacy = User.objects.create_user(username="leo", password=PASSWORD)
        legacy.role = "child"
        legacy.household = self.household
        legacy.save()

        child = self.household_login(username="leo", password=PASSWORD)
        wrong = self.household_login(password="wrong")
        unknown = self.household_login(username="nobody", password=PASSWORD)
        self.assertEqual(child.status_code, wrong.status_code)
        self.assertEqual(child.data, wrong.data)
        self.assertEqual(child.data, unknown.data)


class ProfileListTests(ProfileFlowTestCase):
    def test_the_picker_needs_a_household_session(self):
        response = self.client.get(reverse("profiles"))
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(response.data["code"], "household_session_required")

    def test_an_unknown_session_is_refused(self):
        response = self.client.get(
            reverse("profiles"), **{SESSION_HEADER: "not-a-real-session"}
        )
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_the_picker_shows_only_this_household(self):
        theirs = Household.objects.create(name="Someone Else")
        stranger = User.objects.create_user(username="stranger", password=PASSWORD)
        stranger.household = theirs
        stranger.save()

        session = self.open_household()
        ids = [
            p["id"]
            for p in self.client.get(
                reverse("profiles"), **{SESSION_HEADER: session}
            ).data["profiles"]
        ]
        self.assertNotIn(stranger.id, ids)
        self.assertCountEqual(ids, [self.parent.id, self.child.id])

    def test_parents_are_listed_first(self):
        profiles = self.client.get(
            reverse("profiles"), **{SESSION_HEADER: self.open_household()}
        ).data["profiles"]
        self.assertEqual(profiles[0]["role"], "parent")

    def test_each_tile_says_whether_a_pin_is_set(self):
        self.child.pin_hash = ""
        self.child.save(update_fields=["pin_hash"])
        profiles = self.client.get(
            reverse("profiles"), **{SESSION_HEADER: self.open_household()}
        ).data["profiles"]
        by_id = {p["id"]: p for p in profiles}
        self.assertTrue(by_id[self.parent.id]["has_pin"])
        self.assertFalse(by_id[self.child.id]["has_pin"])


class SelectProfileTests(ProfileFlowTestCase):
    def test_the_right_pin_returns_that_profile_s_token(self):
        session = self.open_household()
        response = self.select(session, self.child, "2468")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["user"]["id"], self.child.id)
        self.assertEqual(
            Token.objects.get(key=response.data["token"]).user_id, self.child.id
        )

    def test_the_token_acts_as_that_profile(self):
        self.sign_in_as(self.child, "2468")
        me = self.client.get(reverse("me"))
        self.assertEqual(me.data["id"], self.child.id)
        self.assertEqual(me.data["role"], "child")

    def test_a_wrong_pin_issues_nothing(self):
        session = self.open_household()
        response = self.select(session, self.child, "0000")
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(response.data["code"], "invalid_pin")
        self.assertFalse(Token.objects.filter(user=self.child).exists())

    def test_a_wrong_pin_counts_down_the_attempts_left(self):
        session = self.open_household()
        first = self.select(session, self.child, "0000")
        second = self.select(session, self.child, "1111")
        self.assertEqual(first.data["attempts_remaining"], pins.PIN_MAX_ATTEMPTS - 1)
        self.assertEqual(second.data["attempts_remaining"], pins.PIN_MAX_ATTEMPTS - 2)

    def test_selecting_needs_a_household_session(self):
        response = self.client.post(
            reverse("profile-select", args=[self.child.pk]),
            {"pin": "2468"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_another_household_s_profile_is_404(self):
        theirs = Household.objects.create(name="Someone Else")
        stranger = User.objects.create_user(username="stranger")
        stranger.household = theirs
        stranger.set_pin("1111", save=False)
        stranger.save()

        response = self.select(self.open_household(), stranger, "1111")
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_a_profile_without_a_pin_cannot_be_opened(self):
        self.child.pin_hash = ""
        self.child.save(update_fields=["pin_hash"])
        response = self.select(self.open_household(), self.child, "2468")
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(response.data["code"], "pin_not_set")

    def test_a_malformed_pin_is_rejected(self):
        session = self.open_household()
        for bad in ("12", "12345", "abcd", "12a4"):
            response = self.select(session, self.child, bad)
            self.assertEqual(
                response.status_code, status.HTTP_400_BAD_REQUEST, msg=bad
            )

    def test_pins_are_hashed_not_stored(self):
        self.assertNotIn("2468", self.child.pin_hash)
        self.assertTrue(self.child.check_pin("2468"))
        self.assertFalse(self.child.check_pin("2469"))


class PinRateLimitTests(ProfileFlowTestCase):
    def test_a_profile_locks_after_repeated_wrong_pins(self):
        session = self.open_household()
        for _ in range(pins.PIN_MAX_ATTEMPTS - 1):
            self.select(session, self.child, "0000")

        locking = self.select(session, self.child, "0000")
        self.assertEqual(locking.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertEqual(locking.data["code"], "pin_locked")
        self.assertGreater(locking.data["retry_after"], 0)
        self.assertEqual(locking["Retry-After"], str(locking.data["retry_after"]))

    def test_the_correct_pin_is_refused_while_locked(self):
        """Otherwise the lockout would only slow down the guessing."""
        session = self.open_household()
        for _ in range(pins.PIN_MAX_ATTEMPTS):
            self.select(session, self.child, "0000")

        response = self.select(session, self.child, "2468")
        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertFalse(Token.objects.filter(user=self.child).exists())

    def test_a_lockout_survives_a_fresh_household_session(self):
        """Signing in again must not wipe the counter."""
        for _ in range(pins.PIN_MAX_ATTEMPTS):
            self.select(self.open_household(), self.child, "0000")

        response = self.select(self.open_household(), self.child, "2468")
        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

    def test_the_picker_reports_the_lockout(self):
        session = self.open_household()
        for _ in range(pins.PIN_MAX_ATTEMPTS):
            self.select(session, self.child, "0000")

        profiles = self.client.get(
            reverse("profiles"), **{SESSION_HEADER: session}
        ).data["profiles"]
        locked = next(p for p in profiles if p["id"] == self.child.id)
        self.assertGreater(locked["locked_for_seconds"], 0)

    def test_guessing_cannot_be_spread_across_profiles(self):
        """The session as a whole locks, not just one tile.

        Spread the guesses thinly enough that no single profile reaches its
        own limit of five: without the session counter this would be a free
        run at the whole household.
        """
        session = self.open_household()
        targets = [self.extra_child(f"kid{i}", "1111") for i in range(5)]
        per_profile = pins.SESSION_MAX_ATTEMPTS // len(targets)
        self.assertLess(per_profile, pins.PIN_MAX_ATTEMPTS)

        for target in targets:
            for _ in range(per_profile):
                self.select(session, target, "0000")

        # No individual profile tripped its own limit...
        self.assertEqual(pins.lockout_seconds(self.child.pk), 0)
        # ...but this session has run out of guesses for every profile.
        response = self.select(session, self.child, "2468")
        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertEqual(response.data["code"], "pin_locked")

    def test_a_fresh_session_is_not_punished_for_another_s_guessing(self):
        """The session counter must not lock out the rest of the family."""
        guessing = self.open_household()
        for target in [self.extra_child(f"kid{i}", "1111") for i in range(5)]:
            for _ in range(pins.SESSION_MAX_ATTEMPTS // 5):
                self.select(guessing, target, "0000")

        response = self.select(self.open_household(), self.child, "2468")
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_a_correct_pin_clears_the_counter(self):
        session = self.open_household()
        self.select(session, self.child, "0000")
        self.select(session, self.child, "2468")
        self.assertEqual(
            pins.attempts_remaining(self.child.pk), pins.PIN_MAX_ATTEMPTS
        )


class SetFirstPinTests(ProfileFlowTestCase):
    """The carry-over path for accounts that predate PINs."""

    def setUp(self):
        super().setUp()
        self.legacy_parent = User.objects.create_user(
            username="mum", password=PASSWORD, first_name="Ada"
        )
        self.legacy_parent.role = "parent"
        self.legacy_parent.household = self.household
        self.legacy_parent.save()

    def set_pin(self, session, profile, **body):
        return self.client.post(
            reverse("profile-set-pin", args=[profile.pk]),
            body,
            format="json",
            **{SESSION_HEADER: session},
        )

    def test_a_parent_sets_their_first_pin_with_the_household_password(self):
        session = self.open_household()
        response = self.set_pin(
            session, self.legacy_parent, pin="5150", password=PASSWORD
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.legacy_parent.refresh_from_db()
        self.assertTrue(self.legacy_parent.check_pin("5150"))

    def test_a_parent_profile_cannot_be_claimed_without_the_password(self):
        """Reaching the picker must not be enough to take over an adult."""
        session = self.open_household()
        response = self.set_pin(session, self.legacy_parent, pin="5150")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(response.data["code"], "password_required")
        self.legacy_parent.refresh_from_db()
        self.assertFalse(self.legacy_parent.has_pin)

    def test_a_wrong_password_is_refused(self):
        session = self.open_household()
        response = self.set_pin(
            session, self.legacy_parent, pin="5150", password="wrong"
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_a_child_profile_cannot_be_claimed_from_the_picker(self):
        """A child's first PIN is a thing a parent does, signed in.

        The household session only means someone typed the household
        password at some point; the device may have been unattended since.
        """
        self.child.pin_hash = ""
        self.child.save(update_fields=["pin_hash"])
        response = self.set_pin(self.open_household(), self.child, pin="7373")
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(response.data["code"], "parent_setup_required")
        self.child.refresh_from_db()
        self.assertFalse(self.child.has_pin)

    def test_a_parent_gives_a_pinless_child_their_first_pin(self):
        """...and that is the route the picker points them at."""
        self.child.pin_hash = ""
        self.child.save(update_fields=["pin_hash"])

        self.client.force_authenticate(self.parent)
        response = self.client.post(
            reverse("member-pin", args=[self.child.pk]),
            {"pin": "7373"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.client.force_authenticate(None)

        self.child.refresh_from_db()
        self.assertTrue(self.child.check_pin("7373"))
        self.assertEqual(
            self.select(self.open_household(), self.child, "7373").status_code,
            status.HTTP_200_OK,
        )

    def test_a_pinless_child_still_cannot_be_opened_without_one(self):
        self.child.pin_hash = ""
        self.child.save(update_fields=["pin_hash"])
        response = self.select(self.open_household(), self.child, "7373")
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(response.data["code"], "pin_not_set")

    def test_an_existing_pin_is_never_overwritten_here(self):
        response = self.set_pin(self.open_household(), self.child, pin="0000")
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(response.data["code"], "pin_already_set")
        self.child.refresh_from_db()
        self.assertTrue(self.child.check_pin("2468"))

    def test_the_new_pin_opens_the_profile(self):
        session = self.open_household()
        self.set_pin(session, self.legacy_parent, pin="5150", password=PASSWORD)
        response = self.select(session, self.legacy_parent, "5150")
        self.assertEqual(response.status_code, status.HTTP_200_OK)


class ChangePinTests(ProfileFlowTestCase):
    """Resetting a PIN from inside the app, signed in."""

    def url(self, profile):
        return reverse("member-pin", args=[profile.pk])

    def test_a_parent_resets_a_child_s_forgotten_pin(self):
        self.client.force_authenticate(self.parent)
        response = self.client.post(
            self.url(self.child), {"pin": "8080"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.child.refresh_from_db()
        self.assertTrue(self.child.check_pin("8080"))

    def test_a_reset_clears_the_child_s_lockout(self):
        session = self.open_household()
        for _ in range(pins.PIN_MAX_ATTEMPTS):
            self.select(session, self.child, "0000")

        self.client.force_authenticate(self.parent)
        self.client.post(self.url(self.child), {"pin": "8080"}, format="json")
        self.client.force_authenticate(None)

        response = self.select(session, self.child, "8080")
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_a_child_cannot_reset_a_parent_s_pin(self):
        self.client.force_authenticate(self.child)
        response = self.client.post(
            self.url(self.parent), {"pin": "0000"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.parent.refresh_from_db()
        self.assertTrue(self.parent.check_pin("1379"))

    def test_a_child_cannot_reset_another_child_s_pin(self):
        sibling = User.objects.create_user(username="leo-1")
        sibling.role = "child"
        sibling.household = self.household
        sibling.set_pin("1212", save=False)
        sibling.save()

        self.client.force_authenticate(self.child)
        response = self.client.post(
            self.url(sibling), {"pin": "0000"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_a_parent_cannot_reset_another_parent_s_pin(self):
        """Two adults are peers; neither may take over the other."""
        other = User.objects.create_user(username="mum", password=PASSWORD)
        other.role = "parent"
        other.household = self.household
        other.set_pin("3333", save=False)
        other.save()

        self.client.force_authenticate(self.parent)
        response = self.client.post(
            self.url(other), {"pin": "0000"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        other.refresh_from_db()
        self.assertTrue(other.check_pin("3333"))

    def test_changing_your_own_pin_needs_the_current_one(self):
        self.client.force_authenticate(self.child)
        response = self.client.post(
            self.url(self.child), {"pin": "8080"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(response.data["code"], "invalid_current_pin")

    def test_changing_your_own_pin_with_the_current_one_works(self):
        self.client.force_authenticate(self.child)
        response = self.client.post(
            self.url(self.child),
            {"pin": "8080", "current_pin": "2468"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.child.refresh_from_db()
        self.assertTrue(self.child.check_pin("8080"))

    def test_another_household_is_404(self):
        theirs = Household.objects.create(name="Someone Else")
        stranger = User.objects.create_user(username="stranger")
        stranger.role = "child"
        stranger.household = theirs
        stranger.save()

        self.client.force_authenticate(self.parent)
        response = self.client.post(
            self.url(stranger), {"pin": "0000"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)


class CreateChildProfileTests(ProfileFlowTestCase):
    def url(self):
        return reverse("household-members", args=[self.household.id])

    def test_a_child_profile_is_created_from_a_name_and_a_pin(self):
        self.client.force_authenticate(self.parent)
        response = self.client.post(
            self.url(),
            {
                "first_name": "Leo",
                "last_name": "Lawson",
                "pin": "4821",
                "avatar_color": "orange",
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        leo = User.objects.get(pk=response.data["id"])
        self.assertEqual(leo.role, "child")
        self.assertEqual(leo.avatar_color, "orange")
        self.assertTrue(leo.check_pin("4821"))

    def test_the_internal_username_is_generated(self):
        self.client.force_authenticate(self.parent)
        response = self.client.post(
            self.url(),
            {"first_name": "Leo", "last_name": "Lawson", "pin": "4821"},
            format="json",
        )
        leo = User.objects.get(pk=response.data["id"])
        self.assertEqual(leo.username, f"leo-lawson-{self.household.id}")

    def test_generated_usernames_do_not_collide(self):
        first = generate_profile_username("Leo", "Lawson", self.household.id)
        User.objects.create_user(username=first)
        second = generate_profile_username("Leo", "Lawson", self.household.id)
        self.assertNotEqual(first, second)

    def test_a_new_child_cannot_use_the_household_login(self):
        self.client.force_authenticate(self.parent)
        response = self.client.post(
            self.url(),
            {"first_name": "Leo", "pin": "4821"},
            format="json",
        )
        leo = User.objects.get(pk=response.data["id"])
        self.assertFalse(leo.has_usable_password())
        self.client.force_authenticate(None)
        self.assertEqual(
            self.household_login(username=leo.username, password="4821").status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

    def test_a_child_may_not_be_given_a_username_and_password(self):
        self.client.force_authenticate(self.parent)
        response = self.client.post(
            self.url(),
            {
                "first_name": "Leo",
                "pin": "4821",
                "username": "leo",
                "password": PASSWORD,
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(User.objects.filter(username="leo").exists())

    def test_a_pin_is_required(self):
        self.client.force_authenticate(self.parent)
        response = self.client.post(
            self.url(), {"first_name": "Leo"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("pin", response.data)

    def test_the_new_profile_appears_on_the_picker(self):
        self.client.force_authenticate(self.parent)
        created = self.client.post(
            self.url(), {"first_name": "Leo", "pin": "4821"}, format="json"
        ).data
        self.client.force_authenticate(None)

        session = self.open_household()
        ids = [p["id"] for p in self.client.get(
            reverse("profiles"), **{SESSION_HEADER: session}
        ).data["profiles"]]
        self.assertIn(created["id"], ids)

    def test_the_new_profile_opens_with_its_pin(self):
        self.client.force_authenticate(self.parent)
        created = self.client.post(
            self.url(), {"first_name": "Leo", "pin": "4821"}, format="json"
        ).data
        self.client.force_authenticate(None)

        leo = User.objects.get(pk=created["id"])
        response = self.select(self.open_household(), leo, "4821")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["user"]["id"], leo.id)

    def test_a_second_parent_may_be_given_household_credentials(self):
        self.client.force_authenticate(self.parent)
        response = self.client.post(
            self.url(),
            {
                "first_name": "Ada",
                "role": "parent",
                "pin": "1122",
                "username": "mum",
                "password": PASSWORD,
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.client.force_authenticate(None)
        self.assertEqual(
            self.household_login(username="mum").status_code, status.HTTP_200_OK
        )


class ActiveProfilePermissionTests(ProfileFlowTestCase):
    """The backend decides from the active profile, not from who logged in."""

    def test_a_child_token_cannot_reach_parent_only_endpoints(self):
        self.sign_in_as(self.child, "2468")
        response = self.client.post(
            reverse("household-members", args=[self.household.id]),
            {"first_name": "Leo", "pin": "4821"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_a_child_token_cannot_create_a_mission(self):
        self.sign_in_as(self.child, "2468")
        response = self.client.post(
            reverse("mission-list"),
            {"title": "Mop the hall", "xp_value": 20},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_a_child_token_cannot_rename_the_household(self):
        self.sign_in_as(self.child, "2468")
        response = self.client.patch(
            reverse("household-detail", args=[self.household.id]),
            {"name": "Child Rule"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_the_parent_profile_still_can(self):
        self.sign_in_as(self.parent, "1379")
        response = self.client.post(
            reverse("mission-list"),
            {"title": "Mop the hall", "xp_value": 20},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_signing_in_as_a_child_leaves_no_parent_token_behind(self):
        """The browser must never be able to fall back to the parent."""
        session, child_token = self.sign_in_as(self.child, "2468")
        self.assertFalse(Token.objects.filter(user=self.parent).exists())
        self.assertEqual(Token.objects.get(key=child_token).user_id, self.child.id)


class SwitchProfileTests(ProfileFlowTestCase):
    def test_switching_returns_the_picker_and_keeps_the_household(self):
        session, token = self.sign_in_as(self.parent, "1379")
        response = self.client.post(
            reverse("switch-profile"), **{SESSION_HEADER: session}
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertCountEqual(
            [p["id"] for p in response.data["profiles"]],
            [self.parent.id, self.child.id],
        )
        self.assertTrue(HouseholdSession.objects.filter(key=session).exists())

    def test_switching_revokes_the_profile_token(self):
        session, token = self.sign_in_as(self.parent, "1379")
        self.client.post(reverse("switch-profile"), **{SESSION_HEADER: session})
        self.assertEqual(
            self.client.get(reverse("me")).status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

    def test_the_household_session_still_opens_another_profile(self):
        session, _ = self.sign_in_as(self.parent, "1379")
        self.client.post(reverse("switch-profile"), **{SESSION_HEADER: session})
        self.client.credentials()

        response = self.select(session, self.child, "2468")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["user"]["id"], self.child.id)

    def test_switching_needs_a_profile_token(self):
        response = self.client.post(reverse("switch-profile"))
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)


class LogoutTests(ProfileFlowTestCase):
    def test_signing_out_ends_both_the_profile_and_the_household(self):
        session, _ = self.sign_in_as(self.parent, "1379")
        response = self.client.post(
            reverse("logout"), **{SESSION_HEADER: session}
        )
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Token.objects.filter(user=self.parent).exists())
        self.assertFalse(HouseholdSession.objects.filter(key=session).exists())

    def test_the_picker_can_sign_out_without_a_profile(self):
        """"Not you?" on the picker, where nobody is signed in yet."""
        session = self.open_household()
        response = self.client.post(
            reverse("logout"), **{SESSION_HEADER: session}
        )
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(HouseholdSession.objects.filter(key=session).exists())

    def test_the_dead_session_opens_nothing(self):
        session = self.open_household()
        self.client.post(reverse("logout"), **{SESSION_HEADER: session})
        response = self.client.get(
            reverse("profiles"), **{SESSION_HEADER: session}
        )
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)


class RegisterTests(ProfileFlowTestCase):
    def test_registering_signs_the_new_parent_straight_in(self):
        response = self.client.post(
            reverse("register"),
            {"username": "newdad", "password": PASSWORD, "pin": "4545"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertIn("household_session", response.data)
        user = User.objects.get(username="newdad")
        self.assertTrue(user.check_pin("4545"))
        self.assertEqual(Token.objects.get(key=response.data["token"]).user_id, user.id)

    def test_a_pin_is_optional_at_sign_up(self):
        response = self.client.post(
            reverse("register"),
            {"username": "newdad", "password": PASSWORD},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertFalse(User.objects.get(username="newdad").has_pin)

    def test_a_malformed_pin_is_rejected_at_sign_up(self):
        response = self.client.post(
            reverse("register"),
            {"username": "newdad", "password": PASSWORD, "pin": "12"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(User.objects.filter(username="newdad").exists())


class MigrationTests(ProfileFlowTestCase):
    """What migration 0004 does to a database that predates PINs.

    The migration's function is called directly against the live app
    registry: its historical models have the same fields it touches, and
    this keeps the test readable next to the rest of the flow.
    """

    def run_migration(self):
        module = importlib.import_module(
            "user_app.migrations.0004_retire_legacy_credentials"
        )
        module.retire_legacy_credentials(django_apps, None)

    def legacy_child(self):
        child = User.objects.create_user(username="leo", password=PASSWORD)
        child.role = "child"
        child.household = self.household
        child.xp_total = 480
        child.xp_balance = 300
        child.save()
        return child

    def test_old_child_passwords_stop_working(self):
        child = self.legacy_child()
        self.run_migration()
        child.refresh_from_db()
        self.assertFalse(child.has_usable_password())

    def test_every_old_token_is_revoked(self):
        """A token from the old design skips the picker and the PIN entirely.

        That is true of a parent's token as much as a child's, so none of
        them survives: every browser comes back in through the new flow.
        """
        child = self.legacy_child()
        child_token = Token.objects.create(user=child)
        parent_token = Token.objects.create(user=self.parent)

        self.run_migration()

        self.assertEqual(Token.objects.count(), 0)
        for token in (child_token, parent_token):
            self.client.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")
            self.assertEqual(
                self.client.get(reverse("me")).status_code,
                status.HTTP_401_UNAUTHORIZED,
            )

    def test_parents_keep_their_household_login(self):
        """The credential they lose is the token, not the password."""
        Token.objects.create(user=self.parent)
        self.run_migration()
        self.parent.refresh_from_db()
        self.assertTrue(self.parent.has_usable_password())
        self.assertEqual(self.household_login().status_code, status.HTTP_200_OK)

    def test_a_parent_signs_back_in_through_the_new_flow(self):
        """End to end, as the very first person back after the migration."""
        Token.objects.create(user=self.parent)
        self.parent.pin_hash = ""
        self.parent.save(update_fields=["pin_hash"])

        self.run_migration()

        session = self.open_household()
        # No PIN yet, so the profile cannot be opened...
        self.assertEqual(
            self.select(session, self.parent, "1379").status_code,
            status.HTTP_409_CONFLICT,
        )
        # ...until they choose one, proving the profile is theirs.
        self.assertEqual(
            self.client.post(
                reverse("profile-set-pin", args=[self.parent.pk]),
                {"pin": "5150", "password": PASSWORD},
                format="json",
                **{SESSION_HEADER: session},
            ).status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(
            self.select(session, self.parent, "5150").status_code,
            status.HTTP_200_OK,
        )

    def test_no_account_or_history_is_lost(self):
        child = self.legacy_child()
        mission = Mission.objects.create(
            household=self.household,
            title="Wash up",
            xp_value=20,
            created_by=self.parent,
            assignee=child,
        )
        before = User.objects.count()

        self.run_migration()

        self.assertEqual(User.objects.count(), before)
        child.refresh_from_db()
        mission.refresh_from_db()
        self.assertEqual(child.xp_total, 480)
        self.assertEqual(child.xp_balance, 300)
        self.assertEqual(mission.assignee_id, child.id)
        self.assertEqual(child.household_id, self.household.id)

    def test_the_child_comes_back_in_through_a_parent_set_pin(self):
        """A child's way back in runs through a parent, not the picker."""
        child = self.legacy_child()
        self.run_migration()

        # The child cannot claim their own profile from the picker...
        session = self.open_household()
        self.assertEqual(
            self.client.post(
                reverse("profile-set-pin", args=[child.pk]),
                {"pin": "7373"},
                format="json",
                **{SESSION_HEADER: session},
            ).data["code"],
            "parent_setup_required",
        )

        # ...a signed-in parent sets it for them.
        self.client.force_authenticate(self.parent)
        self.client.post(
            reverse("member-pin", args=[child.pk]), {"pin": "7373"}, format="json"
        )
        self.client.force_authenticate(None)

        response = self.select(session, child, "7373")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["user"]["id"], child.id)

    def test_the_migration_is_idempotent(self):
        child = self.legacy_child()
        self.run_migration()
        hashed = User.objects.get(pk=child.pk).password
        self.run_migration()
        self.assertEqual(User.objects.get(pk=child.pk).password, hashed)


class HouseholdSetupTests(ProfileFlowTestCase):
    """Registering, then creating a household, then using the picker."""

    def test_a_new_account_sees_only_itself_on_the_picker(self):
        data = self.client.post(
            reverse("register"),
            {"username": "newdad", "password": PASSWORD, "pin": "4545"},
            format="json",
        ).data
        profiles = self.client.get(
            reverse("profiles"), **{SESSION_HEADER: data["household_session"]}
        ).data
        self.assertIsNone(profiles["household"])
        self.assertEqual(len(profiles["profiles"]), 1)

    def test_the_session_adopts_the_household_once_it_exists(self):
        """Register, create a household, switch profile -- all in one go."""
        registered = self.client.post(
            reverse("register"),
            {"username": "newdad", "password": PASSWORD, "pin": "4545"},
            format="json",
        ).data
        session = registered["household_session"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {registered['token']}")

        self.client.post(
            reverse("household-list"), {"name": "The New Lot"}, format="json"
        )
        self.client.post(
            reverse("household-members", args=[
                User.objects.get(username="newdad").household_id
            ]),
            {"first_name": "Kid", "pin": "1010"},
            format="json",
        )

        response = self.client.post(
            reverse("switch-profile"), **{SESSION_HEADER: session}
        )
        self.assertEqual(response.data["household"]["name"], "The New Lot")
        self.assertEqual(len(response.data["profiles"]), 2)
