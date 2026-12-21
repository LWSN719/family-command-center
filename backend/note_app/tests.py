import datetime as dt

from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from household_app.models import Household
from user_app.models import User

from .models import Note

PASSWORD = "Str0ng!Passw0rd123"


def make_user(username, household=None, role="parent", **extra):
    user = User.objects.create_user(username=username, password=PASSWORD, **extra)
    user.household = household
    user.role = role
    user.save()
    return user


class NoteBase(APITestCase):
    def setUp(self):
        self.household = Household.objects.create(name="The Lawsons")
        self.other = Household.objects.create(name="Someone Else")
        self.parent = make_user("dad", self.household, "parent", first_name="Steve")
        self.child = make_user("maya", self.household, "child")
        self.outsider = make_user("stranger", self.other, "parent")

    def make_note(self, **kwargs):
        defaults = {
            "household": self.household,
            "title": "Trash goes out Thursday",
            "created_by": self.parent,
        }
        defaults.update(kwargs)
        return Note.objects.create(**defaults)


class NoteTests(NoteBase):
    def test_parent_can_post_a_note(self):
        self.client.force_authenticate(self.parent)
        response = self.client.post(
            reverse("note-list"),
            {"title": "Game night Friday", "body": "Bring snacks."},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        note = Note.objects.get()
        self.assertEqual(note.household_id, self.household.id)
        self.assertEqual(note.created_by_id, self.parent.id)

    def test_child_cannot_post_a_note(self):
        self.client.force_authenticate(self.child)
        response = self.client.post(
            reverse("note-list"), {"title": "No chores today"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_child_can_read_the_board(self):
        self.make_note()
        self.client.force_authenticate(self.child)
        data = self.client.get(reverse("note-list")).data
        self.assertEqual(data["count"], 1)

    def test_child_cannot_edit_or_delete(self):
        note = self.make_note()
        self.client.force_authenticate(self.child)
        self.assertEqual(
            self.client.patch(
                reverse("note-detail", args=[note.id]),
                {"title": "Changed"},
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.delete(reverse("note-detail", args=[note.id])).status_code,
            status.HTTP_403_FORBIDDEN,
        )

    def test_pinned_notes_sort_first(self):
        self.make_note(title="Ordinary")
        self.make_note(title="Pinned", is_pinned=True)
        self.client.force_authenticate(self.parent)
        data = self.client.get(reverse("note-list")).data
        self.assertEqual(data["results"][0]["title"], "Pinned")

    def test_expired_notes_drop_off_the_board(self):
        self.make_note(title="Live")
        self.make_note(
            title="Gone",
            expires_at=timezone.now() - timezone.timedelta(hours=1),
        )
        self.client.force_authenticate(self.parent)
        data = self.client.get(reverse("note-list")).data
        self.assertEqual([n["title"] for n in data["results"]], ["Live"])

    def test_expired_notes_can_be_asked_for(self):
        self.make_note(
            title="Gone", expires_at=timezone.now() - timezone.timedelta(hours=1)
        )
        self.client.force_authenticate(self.parent)
        data = self.client.get(
            reverse("note-list"), {"include_expired": "true"}
        ).data
        self.assertEqual(data["count"], 1)
        self.assertTrue(data["results"][0]["is_expired"])

    def test_future_expiry_is_still_live(self):
        self.make_note(
            title="Live", expires_at=timezone.now() + timezone.timedelta(days=1)
        )
        self.client.force_authenticate(self.parent)
        data = self.client.get(reverse("note-list")).data
        self.assertEqual(data["count"], 1)
        self.assertFalse(data["results"][0]["is_expired"])

    def test_pinned_filter(self):
        self.make_note(title="Ordinary")
        self.make_note(title="Pinned", is_pinned=True)
        self.client.force_authenticate(self.parent)
        data = self.client.get(reverse("note-list"), {"pinned": "true"}).data
        self.assertEqual([n["title"] for n in data["results"]], ["Pinned"])

    def test_author_name_is_reported(self):
        self.make_note()
        self.client.force_authenticate(self.child)
        data = self.client.get(reverse("note-list")).data
        self.assertEqual(data["results"][0]["created_by_name"], "Steve")

    def test_household_isolation(self):
        theirs = Note.objects.create(household=self.other, title="Theirs")
        self.client.force_authenticate(self.parent)
        self.assertEqual(
            self.client.get(reverse("note-detail", args=[theirs.id])).status_code,
            status.HTTP_404_NOT_FOUND,
        )

    def test_list_is_scoped(self):
        self.make_note(title="Ours")
        Note.objects.create(household=self.other, title="Theirs")
        self.client.force_authenticate(self.parent)
        data = self.client.get(reverse("note-list")).data
        self.assertEqual([n["title"] for n in data["results"]], ["Ours"])


class DetailRouteIsNotFilteredTests(NoteBase):
    """A detail route must not inherit the board's "hide expired" filter.

    get_object() reads get_queryset(), so while the filter was applied
    unconditionally an announcement 404'd on update and destroy the
    moment it expired -- the one notice a parent most wants to take down
    was the one they could not. The filter decides what the board shows;
    household scoping is the security rule and is applied before it.
    """

    def setUp(self):
        super().setUp()
        self.expired = self.make_note(
            title="Last week's bake sale",
            expires_at=timezone.now() - dt.timedelta(days=1),
        )

    def test_retrieve_an_expired_notice(self):
        self.client.force_authenticate(self.parent)
        response = self.client.get(
            reverse("note-detail", args=[self.expired.pk])
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data["is_expired"])

    def test_update_an_expired_notice(self):
        self.client.force_authenticate(self.parent)
        response = self.client.patch(
            reverse("note-detail", args=[self.expired.pk]),
            {"expires_at": None},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.expired.refresh_from_db()
        self.assertIsNone(self.expired.expires_at)

    def test_take_down_an_expired_notice(self):
        self.client.force_authenticate(self.parent)
        response = self.client.delete(
            reverse("note-detail", args=[self.expired.pk])
        )
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Note.objects.filter(pk=self.expired.pk).exists())

    def test_the_board_still_hides_expired_notices_by_default(self):
        self.client.force_authenticate(self.parent)
        response = self.client.get(reverse("note-list"))
        ids = [entry["id"] for entry in response.data["results"]]
        self.assertNotIn(self.expired.pk, ids)

    def test_another_households_expired_notice_is_still_invisible(self):
        theirs = Note.objects.create(
            household=self.other,
            title="Not yours",
            expires_at=timezone.now() - dt.timedelta(days=1),
        )
        self.client.force_authenticate(self.parent)
        self.assertEqual(
            self.client.get(reverse("note-detail", args=[theirs.pk])).status_code,
            status.HTTP_404_NOT_FOUND,
        )

    def test_a_child_still_cannot_take_down_an_expired_notice(self):
        self.client.force_authenticate(self.child)
        response = self.client.delete(
            reverse("note-detail", args=[self.expired.pk])
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
