import datetime as dt

from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from household_app.models import Household
from user_app.models import User

from .models import Event

PASSWORD = "Str0ng!Passw0rd123"


def make_user(username, household=None, role="parent", **extra):
    user = User.objects.create_user(username=username, password=PASSWORD, **extra)
    user.household = household
    user.role = role
    user.save()
    return user


class CalendarBase(APITestCase):
    def setUp(self):
        self.household = Household.objects.create(
            name="The Lawsons", timezone="America/Denver"
        )
        self.other = Household.objects.create(name="Someone Else")
        self.parent = make_user("dad", self.household, "parent")
        self.child = make_user("maya", self.household, "child", first_name="Maya")
        self.outsider = make_user("stranger", self.other, "parent")

    def make_event(self, **kwargs):
        defaults = {
            "household": self.household,
            "title": "Soccer practice",
            "starts_at": timezone.now(),
            "created_by": self.parent,
        }
        defaults.update(kwargs)
        return Event.objects.create(**defaults)


class EventCrudTests(CalendarBase):
    def test_parent_can_create_an_event(self):
        self.client.force_authenticate(self.parent)
        when = timezone.now()
        response = self.client.post(
            reverse("event-list"),
            {
                "title": "Dentist",
                "starts_at": when.isoformat(),
                "ends_at": (when + dt.timedelta(hours=1)).isoformat(),
                "location": "Main St",
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        event = Event.objects.get()
        self.assertEqual(event.household_id, self.household.id)
        self.assertEqual(event.created_by_id, self.parent.id)

    def test_child_cannot_create_an_event(self):
        self.client.force_authenticate(self.child)
        response = self.client.post(
            reverse("event-list"),
            {"title": "Party", "starts_at": timezone.now().isoformat()},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(Event.objects.count(), 0)

    def test_child_can_read_the_calendar(self):
        """The calendar is shared: a child sees the whole household's."""
        self.make_event(title="Family dinner")
        self.client.force_authenticate(self.child)
        data = self.client.get(reverse("event-list")).data
        self.assertEqual([e["title"] for e in data["results"]], ["Family dinner"])

    def test_child_cannot_edit_or_delete(self):
        event = self.make_event()
        self.client.force_authenticate(self.child)
        self.assertEqual(
            self.client.patch(
                reverse("event-detail", args=[event.id]),
                {"title": "Nope"},
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.delete(reverse("event-detail", args=[event.id])).status_code,
            status.HTTP_403_FORBIDDEN,
        )

    def test_parent_can_edit_and_delete(self):
        event = self.make_event()
        self.client.force_authenticate(self.parent)
        self.assertEqual(
            self.client.patch(
                reverse("event-detail", args=[event.id]),
                {"title": "Renamed"},
                format="json",
            ).status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(
            self.client.delete(reverse("event-detail", args=[event.id])).status_code,
            status.HTTP_204_NO_CONTENT,
        )

    def test_end_before_start_is_rejected(self):
        self.client.force_authenticate(self.parent)
        when = timezone.now()
        response = self.client.post(
            reverse("event-list"),
            {
                "title": "Backwards",
                "starts_at": when.isoformat(),
                "ends_at": (when - dt.timedelta(hours=1)).isoformat(),
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("ends_at", response.data)

    def test_attendees_must_be_household_members(self):
        self.client.force_authenticate(self.parent)
        response = self.client.post(
            reverse("event-list"),
            {
                "title": "Nope",
                "starts_at": timezone.now().isoformat(),
                "attendees": [self.outsider.id],
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_household_isolation(self):
        theirs = Event.objects.create(
            household=self.other, title="Theirs", starts_at=timezone.now()
        )
        self.client.force_authenticate(self.parent)
        self.assertEqual(
            self.client.get(reverse("event-detail", args=[theirs.id])).status_code,
            status.HTTP_404_NOT_FOUND,
        )

    def test_household_in_body_is_ignored(self):
        self.client.force_authenticate(self.parent)
        self.client.post(
            reverse("event-list"),
            {
                "title": "Mine",
                "starts_at": timezone.now().isoformat(),
                "household": self.other.id,
            },
            format="json",
        )
        self.assertEqual(Event.objects.get().household_id, self.household.id)


class EventRangeTests(CalendarBase):
    def test_defaults_to_the_current_week(self):
        now = timezone.now()
        self.make_event(title="This week", starts_at=now)
        self.make_event(title="Far future", starts_at=now + dt.timedelta(days=60))
        self.client.force_authenticate(self.parent)
        data = self.client.get(reverse("event-list")).data
        self.assertEqual([e["title"] for e in data["results"]], ["This week"])

    def test_explicit_range_is_inclusive_at_both_ends(self):
        day = dt.date(2027, 3, 15)
        # 00:30 and 23:30 local on the boundary days must both be included.
        zone = dt.timezone(dt.timedelta(hours=-6))
        self.make_event(
            title="Early",
            starts_at=dt.datetime(2027, 3, 15, 0, 30, tzinfo=zone),
        )
        self.make_event(
            title="Late",
            starts_at=dt.datetime(2027, 3, 17, 23, 30, tzinfo=zone),
        )
        self.make_event(
            title="Outside",
            starts_at=dt.datetime(2027, 3, 18, 12, 0, tzinfo=zone),
        )
        self.client.force_authenticate(self.parent)
        data = self.client.get(
            reverse("event-list"), {"start": "2027-03-15", "end": "2027-03-17"}
        ).data
        self.assertEqual(
            sorted(e["title"] for e in data["results"]), ["Early", "Late"]
        )

    def test_start_only_returns_that_single_day(self):
        zone = dt.timezone(dt.timedelta(hours=-6))
        self.make_event(
            title="On the day", starts_at=dt.datetime(2027, 5, 1, 9, 0, tzinfo=zone)
        )
        self.make_event(
            title="Next day", starts_at=dt.datetime(2027, 5, 2, 9, 0, tzinfo=zone)
        )
        self.client.force_authenticate(self.parent)
        data = self.client.get(reverse("event-list"), {"start": "2027-05-01"}).data
        self.assertEqual([e["title"] for e in data["results"]], ["On the day"])

    def test_reversed_range_is_tolerated(self):
        zone = dt.timezone(dt.timedelta(hours=-6))
        self.make_event(
            title="Inside", starts_at=dt.datetime(2027, 5, 5, 9, 0, tzinfo=zone)
        )
        self.client.force_authenticate(self.parent)
        data = self.client.get(
            reverse("event-list"), {"start": "2027-05-10", "end": "2027-05-01"}
        ).data
        self.assertEqual([e["title"] for e in data["results"]], ["Inside"])

    def test_garbage_dates_fall_back_to_the_default_week(self):
        self.make_event(title="This week", starts_at=timezone.now())
        self.client.force_authenticate(self.parent)
        response = self.client.get(reverse("event-list"), {"start": "not-a-date"})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            [e["title"] for e in response.data["results"]], ["This week"]
        )

    def test_filter_by_member(self):
        mine = self.make_event(title="Mine")
        mine.attendees.add(self.child)
        self.make_event(title="Nobody's")
        self.client.force_authenticate(self.parent)
        data = self.client.get(
            reverse("event-list"), {"member": self.child.id}
        ).data
        self.assertEqual([e["title"] for e in data["results"]], ["Mine"])

    def test_filter_by_member_me(self):
        mine = self.make_event(title="Mine")
        mine.attendees.add(self.child)
        self.make_event(title="Theirs")
        self.client.force_authenticate(self.child)
        data = self.client.get(reverse("event-list"), {"member": "me"}).data
        self.assertEqual([e["title"] for e in data["results"]], ["Mine"])

    def test_attendee_names_are_returned(self):
        event = self.make_event()
        event.attendees.add(self.child)
        self.client.force_authenticate(self.parent)
        data = self.client.get(reverse("event-detail", args=[event.id])).data
        self.assertEqual(data["attendee_names"], ["Maya"])

    def test_timezone_is_the_households_not_utc(self):
        """23:30 local on the 3rd is 05:30 UTC on the 4th; a local-day query
        for the 3rd must still find it."""
        self.household.timezone = "America/Denver"
        self.household.save()
        denver = dt.timezone(dt.timedelta(hours=-7))
        self.make_event(
            title="Late night",
            starts_at=dt.datetime(2027, 1, 3, 23, 30, tzinfo=denver),
        )
        self.client.force_authenticate(self.parent)
        data = self.client.get(
            reverse("event-list"), {"start": "2027-01-03", "end": "2027-01-03"}
        ).data
        self.assertEqual([e["title"] for e in data["results"]], ["Late night"])


class DetailRouteIsNotWindowedTests(CalendarBase):
    """A detail route must not inherit the list route's date window.

    get_object() reads get_queryset(), so when the window was applied
    unconditionally every event outside the current week 404'd on
    retrieve, update and destroy -- a parent could see next month's
    appointment on the month grid and then not edit it. The window is a
    presentation filter; household scoping is the security one and is
    applied before any of this.
    """

    def setUp(self):
        super().setUp()
        self.far_off = self.make_event(
            title="Dentist, next month",
            starts_at=timezone.now() + dt.timedelta(days=45),
        )

    def test_retrieve_outside_the_window(self):
        self.client.force_authenticate(self.parent)
        response = self.client.get(
            reverse("event-detail", args=[self.far_off.pk])
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_update_outside_the_window(self):
        self.client.force_authenticate(self.parent)
        response = self.client.patch(
            reverse("event-detail", args=[self.far_off.pk]),
            {"title": "Dentist, moved"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.far_off.refresh_from_db()
        self.assertEqual(self.far_off.title, "Dentist, moved")

    def test_destroy_outside_the_window(self):
        self.client.force_authenticate(self.parent)
        response = self.client.delete(
            reverse("event-detail", args=[self.far_off.pk])
        )
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Event.objects.filter(pk=self.far_off.pk).exists())

    def test_the_list_route_is_still_windowed(self):
        """The fix must not turn the month grid into "every event ever"."""
        self.client.force_authenticate(self.parent)
        response = self.client.get(reverse("event-list"))
        ids = [entry["id"] for entry in response.data["results"]]
        self.assertNotIn(self.far_off.pk, ids)

    def test_another_household_is_still_invisible_on_the_detail_route(self):
        """The guard loosens a presentation filter, never the scoping."""
        theirs = Event.objects.create(
            household=self.other,
            title="Not yours",
            starts_at=timezone.now() + dt.timedelta(days=45),
        )
        self.client.force_authenticate(self.parent)
        self.assertEqual(
            self.client.get(reverse("event-detail", args=[theirs.pk])).status_code,
            status.HTTP_404_NOT_FOUND,
        )
        self.assertEqual(
            self.client.patch(
                reverse("event-detail", args=[theirs.pk]),
                {"title": "Mine now"},
                format="json",
            ).status_code,
            status.HTTP_404_NOT_FOUND,
        )

    def test_a_child_still_cannot_write_outside_the_window(self):
        self.client.force_authenticate(self.child)
        response = self.client.patch(
            reverse("event-detail", args=[self.far_off.pk]),
            {"title": "Mine now"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
