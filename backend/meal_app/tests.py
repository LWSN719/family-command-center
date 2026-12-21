import datetime as dt

from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from household_app.models import Household
from household_app.timeutils import current_week, household_zone
from user_app.models import User

from .models import Meal

PASSWORD = "Str0ng!Passw0rd123"


def make_user(username, household=None, role="parent", **extra):
    user = User.objects.create_user(username=username, password=PASSWORD, **extra)
    user.household = household
    user.role = role
    user.save()
    return user


class MealBase(APITestCase):
    def setUp(self):
        self.household = Household.objects.create(
            name="The Lawsons", timezone="America/Denver"
        )
        self.other = Household.objects.create(name="Someone Else")
        self.parent = make_user("dad", self.household, "parent")
        self.child = make_user("maya", self.household, "child", first_name="Maya")
        self.outsider = make_user("stranger", self.other, "parent")
        self.monday, self.sunday = current_week(household_zone(self.household))

    def make_meal(self, **kwargs):
        defaults = {
            "household": self.household,
            "date": self.monday,
            "slot": Meal.DINNER,
            "name": "Tacos",
            "created_by": self.parent,
        }
        defaults.update(kwargs)
        return Meal.objects.create(**defaults)


class MealTests(MealBase):
    def test_parent_can_plan_a_meal(self):
        self.client.force_authenticate(self.parent)
        response = self.client.post(
            reverse("meal-list"),
            {"date": self.monday.isoformat(), "slot": "dinner", "name": "Pasta"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        meal = Meal.objects.get()
        self.assertEqual(meal.household_id, self.household.id)
        self.assertEqual(meal.created_by_id, self.parent.id)

    def test_child_cannot_plan_a_meal(self):
        self.client.force_authenticate(self.child)
        response = self.client.post(
            reverse("meal-list"),
            {"date": self.monday.isoformat(), "slot": "dinner", "name": "Cake"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_child_can_read_the_meal_plan(self):
        self.make_meal()
        self.client.force_authenticate(self.child)
        data = self.client.get(reverse("meal-list")).data
        self.assertEqual([m["name"] for m in data["results"]], ["Tacos"])

    def test_one_meal_per_slot_per_day(self):
        self.make_meal()
        self.client.force_authenticate(self.parent)
        response = self.client.post(
            reverse("meal-list"),
            {"date": self.monday.isoformat(), "slot": "dinner", "name": "Clash"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("slot", response.data)

    def test_different_slots_on_the_same_day_are_fine(self):
        self.make_meal(slot=Meal.DINNER)
        self.client.force_authenticate(self.parent)
        response = self.client.post(
            reverse("meal-list"),
            {"date": self.monday.isoformat(), "slot": "lunch", "name": "Soup"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_the_same_slot_in_another_household_is_fine(self):
        self.make_meal()
        Meal.objects.create(
            household=self.other, date=self.monday, slot=Meal.DINNER, name="Theirs"
        )
        self.assertEqual(Meal.objects.count(), 2)

    def test_editing_a_meal_does_not_clash_with_itself(self):
        meal = self.make_meal()
        self.client.force_authenticate(self.parent)
        response = self.client.patch(
            reverse("meal-detail", args=[meal.id]),
            {"name": "Better tacos"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_cook_must_be_a_household_member(self):
        self.client.force_authenticate(self.parent)
        response = self.client.post(
            reverse("meal-list"),
            {
                "date": self.monday.isoformat(),
                "slot": "dinner",
                "name": "Nope",
                "cook": self.outsider.id,
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_defaults_to_the_current_week(self):
        self.make_meal(name="This week")
        self.make_meal(
            name="Next month", date=self.monday + dt.timedelta(days=40)
        )
        self.client.force_authenticate(self.parent)
        data = self.client.get(reverse("meal-list")).data
        self.assertEqual([m["name"] for m in data["results"]], ["This week"])

    def test_week_filter_accepts_any_day_in_that_week(self):
        target = dt.date(2027, 6, 9)  # a Wednesday
        monday = dt.date(2027, 6, 7)
        self.make_meal(name="In week", date=monday)
        self.make_meal(name="Out of week", date=dt.date(2027, 6, 20))
        self.client.force_authenticate(self.parent)
        data = self.client.get(
            reverse("meal-list"), {"week": target.isoformat()}
        ).data
        self.assertEqual([m["name"] for m in data["results"]], ["In week"])

    def test_explicit_range(self):
        self.make_meal(name="A", date=dt.date(2027, 7, 1))
        self.make_meal(name="B", date=dt.date(2027, 7, 5))
        self.make_meal(name="C", date=dt.date(2027, 7, 20))
        self.client.force_authenticate(self.parent)
        data = self.client.get(
            reverse("meal-list"), {"start": "2027-07-01", "end": "2027-07-10"}
        ).data
        self.assertEqual(sorted(m["name"] for m in data["results"]), ["A", "B"])

    def test_all_returns_everything(self):
        self.make_meal(name="This week")
        self.make_meal(name="Far", date=self.monday + dt.timedelta(days=90))
        self.client.force_authenticate(self.parent)
        data = self.client.get(reverse("meal-list"), {"all": "true"}).data
        self.assertEqual(data["count"], 2)

    def test_household_isolation(self):
        theirs = Meal.objects.create(
            household=self.other, date=self.monday, slot=Meal.LUNCH, name="Theirs"
        )
        self.client.force_authenticate(self.parent)
        self.assertEqual(
            self.client.get(reverse("meal-detail", args=[theirs.id])).status_code,
            status.HTTP_404_NOT_FOUND,
        )


class DetailRouteIsNotWindowedTests(MealBase):
    """A detail route must not inherit the list route's week window.

    get_object() reads get_queryset(), so while ?week='s default was
    applied unconditionally, every meal outside the current week 404'd on
    retrieve, update and destroy -- a parent could page the planner
    forward, see next week's dinner and then not edit it. The window is a
    presentation filter; household scoping is the security one and is
    applied before any of this.
    """

    def setUp(self):
        super().setUp()
        self.next_week = self.make_meal(
            date=self.monday + dt.timedelta(days=9), name="Fajitas"
        )

    def test_retrieve_outside_the_week(self):
        self.client.force_authenticate(self.parent)
        response = self.client.get(
            reverse("meal-detail", args=[self.next_week.pk])
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_update_outside_the_week(self):
        self.client.force_authenticate(self.parent)
        response = self.client.patch(
            reverse("meal-detail", args=[self.next_week.pk]),
            {"name": "Leftovers"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.next_week.refresh_from_db()
        self.assertEqual(self.next_week.name, "Leftovers")

    def test_destroy_outside_the_week(self):
        self.client.force_authenticate(self.parent)
        response = self.client.delete(
            reverse("meal-detail", args=[self.next_week.pk])
        )
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Meal.objects.filter(pk=self.next_week.pk).exists())

    def test_the_list_route_is_still_windowed(self):
        self.client.force_authenticate(self.parent)
        response = self.client.get(reverse("meal-list"))
        ids = [entry["id"] for entry in response.data["results"]]
        self.assertNotIn(self.next_week.pk, ids)

    def test_another_household_is_still_invisible_on_the_detail_route(self):
        theirs = Meal.objects.create(
            household=self.other,
            date=self.monday + dt.timedelta(days=9),
            slot=Meal.DINNER,
            name="Not yours",
        )
        self.client.force_authenticate(self.parent)
        self.assertEqual(
            self.client.get(reverse("meal-detail", args=[theirs.pk])).status_code,
            status.HTTP_404_NOT_FOUND,
        )
        self.assertEqual(
            self.client.delete(
                reverse("meal-detail", args=[theirs.pk])
            ).status_code,
            status.HTTP_404_NOT_FOUND,
        )

    def test_a_child_still_cannot_write_outside_the_week(self):
        self.client.force_authenticate(self.child)
        response = self.client.patch(
            reverse("meal-detail", args=[self.next_week.pk]),
            {"name": "Ice cream"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
