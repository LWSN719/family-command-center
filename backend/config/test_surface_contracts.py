"""The API contract each household surface in the frontend depends on.

The per-app suites prove each endpoint correct on its own terms. This one
proves the shapes the Achievements, Calendar, Notice board, Meals,
Shopping lists and Wall display pages actually send and read -- the exact
payloads their forms build, the exact fields their markup branches on, and
the role split each one mirrors.

It exists because that is the seam where a page breaks quietly. A field
dropped from a serializer, or a 403 that used to be a 400, does not fail
any app's own tests; it fails a button, in the browser, later. Every
assertion below is one the UI would otherwise discover for a user.

Nothing here is a second implementation of a rule. Where a rule is
asserted it is asserted against the API, never against a copy of it.
"""

import datetime as dt
from unittest.mock import patch

from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from achievement_app.models import Achievement, MemberAchievement
from calendar_app.models import Event
from household_app.models import Household
from list_app.models import ListItem, ShoppingList
from meal_app.models import Meal
from mission_app.models import Mission
from note_app.models import Note
from user_app.models import User
from xp_app.services import record_xp
from xp_app.models import XPEvent

PASSWORD = "Str0ng!Passw0rd123"


def make_user(username, household=None, role="parent", **extra):
    user = User.objects.create_user(username=username, password=PASSWORD, **extra)
    user.household = household
    user.role = role
    user.save()
    return user


class SurfaceBase(APITestCase):
    """One household with a parent and a child, plus an unrelated one.

    The outsider is in every case here for the same reason: a surface that
    renders another household's data is the failure that matters most, and
    it is invisible from inside a single household's tests.
    """

    def setUp(self):
        self.household = Household.objects.create(
            name="The Lawsons", timezone="America/Denver", country_code="US"
        )
        self.other_household = Household.objects.create(name="Somebody Else")

        self.parent = make_user(
            "dana", self.household, "parent", first_name="Dana", last_name="Lawson"
        )
        self.child = make_user(
            "maya", self.household, "child", first_name="Maya", last_name="Lawson"
        )
        self.outsider = make_user("stranger", self.other_household, "parent")

    def as_parent(self):
        self.client.force_authenticate(self.parent)

    def as_child(self):
        self.client.force_authenticate(self.child)

    def as_outsider(self):
        self.client.force_authenticate(self.outsider)


# ---------------------------------------------------------------------------
# Achievements
# ---------------------------------------------------------------------------


class AchievementsPageContract(SurfaceBase):
    """What the Achievements page reads to draw a medal."""

    def test_catalog_carries_every_field_the_grid_renders(self):
        self.as_parent()
        response = self.client.get(reverse("achievement-list"), {"page_size": 200})

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        badges = response.data["results"]
        self.assertTrue(badges, "The catalog is seeded by migration and must not be empty.")

        for field in (
            "id",
            "name",
            "description",
            "icon",
            "tier",
            "criteria",
            "earned",
            "earned_at",
            "progress",
        ):
            self.assertIn(
                field,
                badges[0],
                f"The badge grid branches on {field}; it has to be serialized.",
            )

    def test_progress_is_the_servers_count_not_a_client_guess(self):
        """The meter under a locked badge is drawn from this, so it has to
        move with the ledger rather than being inferred in JavaScript."""
        badge = Achievement.objects.get(slug="first-hundred")  # 100 lifetime XP
        record_xp(self.child, 40, "Tidied up", XPEvent.MISSION)

        self.as_child()
        response = self.client.get(reverse("achievement-list"), {"page_size": 200})
        entry = next(b for b in response.data["results"] if b["id"] == badge.id)

        self.assertFalse(entry["earned"])
        self.assertEqual(entry["progress"], {"current": 40, "target": 100})

    def test_parent_may_view_a_childs_case_and_sees_their_earned_state(self):
        badge = Achievement.objects.get(slug="first-steps")
        MemberAchievement.objects.create(member=self.child, achievement=badge)

        self.as_parent()
        response = self.client.get(
            reverse("achievement-list"), {"member": self.child.pk, "page_size": 200}
        )
        entry = next(b for b in response.data["results"] if b["id"] == badge.id)

        self.assertTrue(entry["earned"])
        self.assertIsNotNone(entry["earned_at"])

    def test_child_asking_about_a_sibling_learns_nothing(self):
        """The page does not offer a child the member picker. If one is
        sent anyway, the API must not answer with a sibling's standing."""
        sibling = make_user("rowan", self.household, "child", first_name="Rowan")
        badge = Achievement.objects.get(slug="first-steps")
        MemberAchievement.objects.create(member=sibling, achievement=badge)

        self.as_child()
        response = self.client.get(
            reverse("achievement-list"), {"member": sibling.pk, "page_size": 200}
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(
            all(not b["earned"] for b in response.data["results"]),
            "A child must not read a sibling's earned badges.",
        )

    def test_member_achievements_route_returns_only_what_was_earned(self):
        badge = Achievement.objects.get(slug="first-steps")
        MemberAchievement.objects.create(member=self.child, achievement=badge)

        self.as_child()
        response = self.client.get(
            reverse("member-achievements", args=[self.child.pk])
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual([entry["id"] for entry in response.data], [badge.id])

    def test_xp_summary_supplies_the_level_curve(self):
        """The page must not reimplement the curve; it reads it here."""
        self.as_child()
        response = self.client.get(reverse("member-xp", args=[self.child.pk]))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        for field in ("level", "xp_into_level", "xp_for_next_level", "xp_lifetime"):
            self.assertIn(field, response.data)


# ---------------------------------------------------------------------------
# Calendar
# ---------------------------------------------------------------------------


class CalendarPageContract(SurfaceBase):
    """The month grid, and the payload EventForm builds."""

    def all_day_payload(self, day="2026-12-24"):
        """Exactly what EventForm sends for an all-day event: local
        midnight to local 23:59, an empty attendee list and no color."""
        return {
            "title": "Christmas Eve lunch",
            "description": "",
            "location": "",
            "all_day": True,
            "color": "",
            "attendees": [],
            "starts_at": f"{day}T00:00:00-07:00",
            "ends_at": f"{day}T23:59:00-07:00",
        }

    def test_parent_creates_an_all_day_event_from_the_forms_payload(self):
        self.as_parent()
        response = self.client.post(
            reverse("event-list"), self.all_day_payload(), format="json"
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        event = Event.objects.get()
        self.assertTrue(event.all_day)
        self.assertEqual(event.household, self.household)
        self.assertEqual(event.created_by, self.parent)

    def test_the_month_range_returns_the_grids_outside_days(self):
        """A 42-day grid reaches into the months either side. The page asks
        for the grid's own range, so events out there must come back."""
        self.as_parent()
        Event.objects.create(
            household=self.household,
            title="Last month",
            starts_at=timezone.make_aware(dt.datetime(2026, 11, 30, 18, 0)),
        )
        Event.objects.create(
            household=self.household,
            title="Next month",
            starts_at=timezone.make_aware(dt.datetime(2027, 1, 3, 18, 0)),
        )

        response = self.client.get(
            reverse("event-list"),
            {"start": "2026-11-30", "end": "2027-01-10", "page_size": 200},
        )

        titles = {entry["title"] for entry in response.data["results"]}
        self.assertEqual(titles, {"Last month", "Next month"})

    def test_attendee_names_are_serialized_for_the_agenda_line(self):
        self.as_parent()
        event = Event.objects.create(
            household=self.household,
            title="Dentist",
            starts_at=timezone.now(),
        )
        event.attendees.add(self.child)

        response = self.client.get(
            reverse("event-list"),
            {"start": "2000-01-01", "end": "2100-01-01", "page_size": 200},
        )
        entry = response.data["results"][0]

        self.assertEqual(entry["attendee_names"], ["Maya Lawson"])

    def test_child_reads_the_calendar_but_cannot_write_to_it(self):
        self.as_child()
        read = self.client.get(
            reverse("event-list"), {"start": "2026-12-01", "end": "2026-12-31"}
        )
        self.assertEqual(read.status_code, status.HTTP_200_OK)

        write = self.client.post(
            reverse("event-list"), self.all_day_payload(), format="json"
        )
        self.assertEqual(write.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(write.data["code"], "parent_role_required")

    def test_parent_edits_and_deletes(self):
        self.as_parent()
        event = Event.objects.create(
            household=self.household, title="Dentist", starts_at=timezone.now()
        )

        patched = self.client.patch(
            reverse("event-detail", args=[event.pk]),
            {"title": "Dentist, moved"},
            format="json",
        )
        self.assertEqual(patched.status_code, status.HTTP_200_OK)
        event.refresh_from_db()
        self.assertEqual(event.title, "Dentist, moved")

        removed = self.client.delete(reverse("event-detail", args=[event.pk]))
        self.assertEqual(removed.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Event.objects.filter(pk=event.pk).exists())

    def test_an_event_in_another_household_is_invisible(self):
        event = Event.objects.create(
            household=self.other_household,
            title="Not yours",
            starts_at=timezone.now(),
        )

        self.as_parent()
        response = self.client.get(reverse("event-detail", args=[event.pk]))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_an_end_before_the_start_is_a_field_error_the_form_can_show(self):
        self.as_parent()
        now = timezone.now()
        response = self.client.post(
            reverse("event-list"),
            {
                "title": "Backwards",
                "starts_at": now.isoformat(),
                "ends_at": (now - dt.timedelta(hours=2)).isoformat(),
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("ends_at", response.data)

    @patch("integration_app.providers.fetch_holidays")
    def test_holidays_are_a_separate_read_only_source(self, fetch):
        """The grid draws these as flags, not as events. They must arrive
        from the integration route and never as household rows."""
        fetch.return_value = (
            [
                {
                    "date": "2026-12-25",
                    "name": "Christmas Day",
                    "countryCode": "US",
                    "nationalHoliday": True,
                }
            ],
            False,
            False,
        )

        self.as_child()
        response = self.client.get(reverse("holidays"), {"year": 2026})

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["holidays"][0]["date"], "2026-12-25")
        self.assertEqual(response.data["holidays"][0]["name"], "Christmas Day")
        self.assertFalse(Event.objects.exists())


# ---------------------------------------------------------------------------
# Notice board
# ---------------------------------------------------------------------------


class BoardPageContract(SurfaceBase):
    def note_payload(self, **overrides):
        """What NoteForm sends, including the nulls it sends deliberately."""
        payload = {
            "title": "Grandma visits Saturday",
            "body": "She lands at 11.\nPlease tidy the guest room.",
            "color": "yellow",
            "is_pinned": True,
            "expires_at": None,
        }
        payload.update(overrides)
        return payload

    def test_parent_posts_a_notice_and_it_persists(self):
        self.as_parent()
        response = self.client.post(
            reverse("note-list"), self.note_payload(), format="json"
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        note = Note.objects.get()
        self.assertEqual(note.household, self.household)
        self.assertEqual(note.created_by, self.parent)
        self.assertTrue(note.is_pinned)
        self.assertIn("\n", note.body)

    def test_the_footer_fields_are_serialized(self):
        self.as_parent()
        self.client.post(reverse("note-list"), self.note_payload(), format="json")

        response = self.client.get(reverse("note-list"))
        entry = response.data["results"][0]

        self.assertEqual(entry["created_by_name"], "Dana Lawson")
        self.assertIsNotNone(entry["created_at"])
        self.assertIn("is_expired", entry)

    def test_pinned_notices_come_back_first(self):
        self.as_parent()
        Note.objects.create(household=self.household, title="Ordinary")
        Note.objects.create(household=self.household, title="Pinned", is_pinned=True)

        response = self.client.get(reverse("note-list"))
        titles = [entry["title"] for entry in response.data["results"]]

        self.assertEqual(titles[0], "Pinned")

    def test_expired_notices_drop_off_until_asked_for(self):
        self.as_parent()
        Note.objects.create(
            household=self.household,
            title="Old news",
            expires_at=timezone.now() - dt.timedelta(days=1),
        )

        default = self.client.get(reverse("note-list"))
        self.assertEqual(default.data["count"], 0)

        included = self.client.get(reverse("note-list"), {"include_expired": "true"})
        self.assertEqual(included.data["count"], 1)
        self.assertTrue(included.data["results"][0]["is_expired"])

    def test_child_reads_the_board_but_cannot_post_or_take_down(self):
        note = Note.objects.create(household=self.household, title="Notice")

        self.as_child()
        self.assertEqual(
            self.client.get(reverse("note-list")).status_code, status.HTTP_200_OK
        )

        posted = self.client.post(
            reverse("note-list"), self.note_payload(), format="json"
        )
        self.assertEqual(posted.status_code, status.HTTP_403_FORBIDDEN)

        removed = self.client.delete(reverse("note-detail", args=[note.pk]))
        self.assertEqual(removed.status_code, status.HTTP_403_FORBIDDEN)

    def test_another_households_board_is_invisible(self):
        note = Note.objects.create(household=self.other_household, title="Private")

        self.as_parent()
        self.assertEqual(
            self.client.get(reverse("note-detail", args=[note.pk])).status_code,
            status.HTTP_404_NOT_FOUND,
        )


# ---------------------------------------------------------------------------
# Meals
# ---------------------------------------------------------------------------


class MealsPageContract(SurfaceBase):
    def meal_payload(self, **overrides):
        """What MealForm sends: nulls for "nobody", blanks for "nothing"."""
        payload = {
            "date": "2026-12-24",
            "slot": "dinner",
            "name": "Sheet-pan chicken fajitas",
            "notes": "",
            "recipe_url": "",
            "cook": None,
        }
        payload.update(overrides)
        return payload

    def test_parent_plans_a_meal_with_nobody_cooking(self):
        self.as_parent()
        response = self.client.post(
            reverse("meal-list"), self.meal_payload(), format="json"
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        meal = Meal.objects.get()
        self.assertIsNone(meal.cook)
        self.assertEqual(meal.household, self.household)
        self.assertEqual(meal.created_by, self.parent)

    def test_a_second_meal_in_one_slot_is_a_field_error_on_slot(self):
        """The form shows this under the slot picker. If it ever became a
        500 from the unique constraint there would be nowhere to show it."""
        self.as_parent()
        self.client.post(reverse("meal-list"), self.meal_payload(), format="json")

        clash = self.client.post(
            reverse("meal-list"),
            self.meal_payload(name="Something else"),
            format="json",
        )

        self.assertEqual(clash.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("slot", clash.data)

    def test_week_returns_monday_to_sunday_around_any_day_given(self):
        self.as_parent()
        monday = dt.date(2026, 12, 21)
        for offset, name in ((0, "Monday meal"), (6, "Sunday meal")):
            Meal.objects.create(
                household=self.household,
                date=monday + dt.timedelta(days=offset),
                slot="dinner",
                name=name,
            )
        Meal.objects.create(
            household=self.household,
            date=monday + dt.timedelta(days=7),
            slot="dinner",
            name="Next week",
        )

        response = self.client.get(
            reverse("meal-list"), {"week": "2026-12-24", "page_size": 200}
        )
        names = {entry["name"] for entry in response.data["results"]}

        self.assertEqual(names, {"Monday meal", "Sunday meal"})

    def test_cook_name_is_serialized_for_the_cell(self):
        self.as_parent()
        response = self.client.post(
            reverse("meal-list"),
            self.meal_payload(cook=self.child.pk),
            format="json",
        )

        self.assertEqual(response.data["cook_name"], "Maya Lawson")

    def test_child_reads_the_plan_but_cannot_change_it(self):
        meal = Meal.objects.create(
            household=self.household,
            date=dt.date(2026, 12, 24),
            slot="dinner",
            name="Fajitas",
        )

        self.as_child()
        self.assertEqual(
            self.client.get(reverse("meal-list"), {"week": "2026-12-24"}).status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(
            self.client.post(
                reverse("meal-list"), self.meal_payload(), format="json"
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.delete(reverse("meal-detail", args=[meal.pk])).status_code,
            status.HTTP_403_FORBIDDEN,
        )

    def test_parent_edits_and_removes_a_meal(self):
        self.as_parent()
        created = self.client.post(
            reverse("meal-list"), self.meal_payload(), format="json"
        )
        meal_id = created.data["id"]

        patched = self.client.patch(
            reverse("meal-detail", args=[meal_id]),
            {"name": "Leftovers"},
            format="json",
        )
        self.assertEqual(patched.status_code, status.HTTP_200_OK)

        removed = self.client.delete(reverse("meal-detail", args=[meal_id]))
        self.assertEqual(removed.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Meal.objects.filter(pk=meal_id).exists())


# ---------------------------------------------------------------------------
# Shopping lists
# ---------------------------------------------------------------------------


class ListsPageContract(SurfaceBase):
    """The one surface whose rule is not "parents write, children read"."""

    def setUp(self):
        super().setUp()
        self.shopping_list = ShoppingList.objects.create(
            household=self.household, name="Groceries"
        )

    def test_only_a_parent_creates_or_deletes_a_whole_list(self):
        self.as_child()
        created = self.client.post(
            reverse("list-list"), {"name": "Mine"}, format="json"
        )
        self.assertEqual(created.status_code, status.HTTP_403_FORBIDDEN)

        removed = self.client.delete(
            reverse("list-detail", args=[self.shopping_list.pk])
        )
        self.assertEqual(removed.status_code, status.HTTP_403_FORBIDDEN)

        self.as_parent()
        self.assertEqual(
            self.client.post(
                reverse("list-list"), {"name": "Hardware"}, format="json"
            ).status_code,
            status.HTTP_201_CREATED,
        )

    def test_a_child_adds_an_item_and_it_persists(self):
        self.as_child()
        response = self.client.post(
            reverse("list-items", args=[self.shopping_list.pk]),
            {"name": "Milk"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        item = ListItem.objects.get()
        self.assertEqual(item.added_by, self.child)
        self.assertEqual(item.household, self.household)
        self.assertEqual(item.shopping_list, self.shopping_list)

    def test_ticking_off_stamps_who_did_it_and_untick_clears_it(self):
        item = ListItem.objects.create(
            shopping_list=self.shopping_list,
            household=self.household,
            name="Milk",
        )

        self.as_child()
        ticked = self.client.patch(
            reverse("listitem-detail", args=[item.pk]),
            {"is_done": True},
            format="json",
        )

        self.assertEqual(ticked.status_code, status.HTTP_200_OK)
        self.assertEqual(ticked.data["done_by_name"], "Maya Lawson")
        item.refresh_from_db()
        self.assertEqual(item.done_by, self.child)
        self.assertIsNotNone(item.done_at)

        unticked = self.client.patch(
            reverse("listitem-detail", args=[item.pk]),
            {"is_done": False},
            format="json",
        )
        self.assertIsNone(unticked.data["done_at"])
        item.refresh_from_db()
        self.assertIsNone(item.done_by)

    def test_a_child_renames_and_removes_an_item(self):
        item = ListItem.objects.create(
            shopping_list=self.shopping_list,
            household=self.household,
            name="Milk",
        )

        self.as_child()
        renamed = self.client.patch(
            reverse("listitem-detail", args=[item.pk]),
            {"name": "Oat milk", "quantity": "2"},
            format="json",
        )
        self.assertEqual(renamed.status_code, status.HTTP_200_OK)
        self.assertEqual(renamed.data["quantity"], "2")

        removed = self.client.delete(reverse("listitem-detail", args=[item.pk]))
        self.assertEqual(removed.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(ListItem.objects.filter(pk=item.pk).exists())

    def test_the_picker_counts_come_from_the_server(self):
        """The progress meter on each list row is drawn from these, so they
        have to be real counts and not something the page adds up."""
        for name, done in (("Milk", True), ("Bread", False), ("Eggs", False)):
            ListItem.objects.create(
                shopping_list=self.shopping_list,
                household=self.household,
                name=name,
                is_done=done,
            )

        self.as_child()
        response = self.client.get(reverse("list-list"))
        entry = response.data["results"][0]

        self.assertEqual(entry["item_count"], 3)
        self.assertEqual(entry["done_count"], 1)

    def test_another_households_list_and_items_are_invisible(self):
        their_list = ShoppingList.objects.create(
            household=self.other_household, name="Theirs"
        )
        their_item = ListItem.objects.create(
            shopping_list=their_list,
            household=self.other_household,
            name="Private",
        )

        self.as_parent()
        self.assertEqual(
            self.client.get(reverse("list-detail", args=[their_list.pk])).status_code,
            status.HTTP_404_NOT_FOUND,
        )
        self.assertEqual(
            self.client.patch(
                reverse("listitem-detail", args=[their_item.pk]),
                {"is_done": True},
                format="json",
            ).status_code,
            status.HTTP_404_NOT_FOUND,
        )


# ---------------------------------------------------------------------------
# Wall display
# ---------------------------------------------------------------------------


class DisplayPageContract(SurfaceBase):
    """The board on the kitchen wall reads only what its profile may see."""

    def test_outstanding_missions_filter_returns_exactly_the_open_ones(self):
        for title, state in (
            ("Dishes", Mission.ASSIGNED),
            ("Recycling", Mission.PENDING_APPROVAL),
            ("Homework", Mission.APPROVED),
        ):
            Mission.objects.create(
                household=self.household,
                title=title,
                assignee=self.child,
                status=state,
                xp_value=10,
            )

        self.as_parent()
        response = self.client.get(
            reverse("mission-list"),
            {"status": "assigned,rejected,pending_approval", "page_size": 200},
        )
        titles = {entry["title"] for entry in response.data["results"]}

        self.assertEqual(titles, {"Dishes", "Recycling"})

    def test_a_childs_board_carries_only_their_own_missions(self):
        sibling = make_user("rowan", self.household, "child", first_name="Rowan")
        Mission.objects.create(
            household=self.household,
            title="Mine",
            assignee=self.child,
            status=Mission.ASSIGNED,
        )
        Mission.objects.create(
            household=self.household,
            title="Theirs",
            assignee=sibling,
            status=Mission.ASSIGNED,
        )

        self.as_child()
        response = self.client.get(
            reverse("mission-list"), {"status": "assigned", "page_size": 200}
        )
        titles = {entry["title"] for entry in response.data["results"]}

        self.assertEqual(titles, {"Mine"})

    def test_a_childs_board_cannot_read_a_siblings_progress(self):
        """The display asks for every member's XP. The refusals are what
        keep a child's board from showing the household's standings."""
        sibling = make_user("rowan", self.household, "child")

        self.as_child()
        own = self.client.get(reverse("member-xp", args=[self.child.pk]))
        theirs = self.client.get(reverse("member-xp", args=[sibling.pk]))

        self.assertEqual(own.status_code, status.HTTP_200_OK)
        self.assertEqual(theirs.status_code, status.HTTP_403_FORBIDDEN)

    def test_the_roster_withholds_other_members_xp_from_a_child(self):
        record_xp(self.parent, 500, "Setting an example", XPEvent.ADJUSTMENT)

        self.as_child()
        response = self.client.get(reverse("member-list"))
        rows = {entry["id"]: entry for entry in response.data["results"]}

        self.assertIsNone(rows[self.parent.pk]["xp_total"])
        self.assertIsNone(rows[self.parent.pk]["level"])
        self.assertIsNotNone(rows[self.child.pk]["xp_balance"])

    @patch("integration_app.providers.fetch_weather")
    def test_weather_carries_the_icon_name_the_board_maps(self, fetch):
        self.household.latitude = 39.74
        self.household.longitude = -104.98
        self.household.location_label = "Denver"
        self.household.save()

        fetch.return_value = (
            {
                "timezone": "America/Denver",
                "current": {
                    "time": "2026-12-18T15:00",
                    "temperature_2m": 41.2,
                    "apparent_temperature": 38.0,
                    "wind_speed_10m": 4.0,
                    "is_day": 1,
                    "weather_code": 2,
                },
            },
            False,
            False,
        )

        self.as_child()
        response = self.client.get(reverse("weather-current"))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["icon"], "cloud-sun")
        self.assertEqual(response.data["condition"], "Partly cloudy")

    def test_an_unauthenticated_board_is_refused(self):
        """The wall display drops the app chrome, not the gate."""
        self.client.force_authenticate(None)

        for name in ("mission-list", "note-list", "member-list"):
            self.assertEqual(
                self.client.get(reverse(name)).status_code,
                status.HTTP_401_UNAUTHORIZED,
                f"{name} must refuse an unauthenticated read.",
            )


# ---------------------------------------------------------------------------
# The line between a presentation filter and a security filter
# ---------------------------------------------------------------------------


class SecurityFiltersRunOnEveryRouteTests(SurfaceBase):
    """A child's mission filter is not a presentation filter.

    `HouseholdScopedViewSet.applying_list_only_filters` exists so a date
    window or an expiry filter stops narrowing the detail routes -- those
    choose what a screen SHOWS. `MissionViewSet.get_queryset` narrows a
    child to their own missions, which chooses who may SEE a row, and it
    has to run on every route.

    The two look alike in the source: both sit on the line after
    `super().get_queryset()`. This test is here so that if the guard is
    ever copied onto MissionViewSet by analogy, the suite says so rather
    than the sibling's chore list quietly becoming readable.
    """

    def setUp(self):
        super().setUp()
        self.sibling = make_user(
            "rowan", self.household, "child", first_name="Rowan"
        )
        self.theirs = Mission.objects.create(
            household=self.household,
            title="Rowan's chore",
            assignee=self.sibling,
            status=Mission.ASSIGNED,
            xp_value=10,
        )

    def test_a_child_cannot_read_a_siblings_mission_on_the_detail_route(self):
        self.as_child()
        response = self.client.get(
            reverse("mission-detail", args=[self.theirs.pk])
        )

        self.assertEqual(
            response.status_code,
            status.HTTP_404_NOT_FOUND,
            "A child reading a sibling's mission directly must 404. If this "
            "turned into a 200, a list-only guard was put above the child "
            "filter in MissionViewSet.get_queryset.",
        )

    def test_a_child_cannot_complete_a_siblings_mission(self):
        self.as_child()
        response = self.client.post(
            reverse("mission-complete", args=[self.theirs.pk])
        )

        self.assertIn(
            response.status_code,
            (status.HTTP_403_FORBIDDEN, status.HTTP_404_NOT_FOUND),
            "A sibling's mission is not a child's to finish.",
        )

    def test_a_parent_still_reads_every_mission_in_the_household(self):
        self.as_parent()

        self.assertEqual(
            self.client.get(
                reverse("mission-detail", args=[self.theirs.pk])
            ).status_code,
            status.HTTP_200_OK,
        )

    def test_another_household_still_404s_on_the_detail_route(self):
        self.as_outsider()

        self.assertEqual(
            self.client.get(
                reverse("mission-detail", args=[self.theirs.pk])
            ).status_code,
            status.HTTP_404_NOT_FOUND,
        )
