from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from household_app.models import Household
from user_app.models import User

from .models import ListItem, ShoppingList

PASSWORD = "Str0ng!Passw0rd123"


def make_user(username, household=None, role="parent", **extra):
    user = User.objects.create_user(username=username, password=PASSWORD, **extra)
    user.household = household
    user.role = role
    user.save()
    return user


class ListBase(APITestCase):
    def setUp(self):
        self.household = Household.objects.create(name="The Lawsons")
        self.other = Household.objects.create(name="Someone Else")
        self.parent = make_user("dad", self.household, "parent")
        self.child = make_user("maya", self.household, "child", first_name="Maya")
        self.outsider = make_user("stranger", self.other, "parent")

    def make_list(self, **kwargs):
        defaults = {
            "household": self.household,
            "name": "Groceries",
            "created_by": self.parent,
        }
        defaults.update(kwargs)
        return ShoppingList.objects.create(**defaults)

    def add_item(self, shopping_list, name="Milk", **kwargs):
        return ListItem.objects.create(
            shopping_list=shopping_list,
            household=shopping_list.household,
            name=name,
            added_by=self.parent,
            **kwargs,
        )

    def items_url(self, shopping_list):
        return reverse("list-items", args=[shopping_list.id])


class ShoppingListTests(ListBase):
    def test_parent_can_create_a_list(self):
        self.client.force_authenticate(self.parent)
        response = self.client.post(
            reverse("list-list"), {"name": "Hardware"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(ShoppingList.objects.get().created_by_id, self.parent.id)

    def test_child_cannot_create_a_list(self):
        self.client.force_authenticate(self.child)
        response = self.client.post(
            reverse("list-list"), {"name": "Candy"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_child_cannot_delete_a_list(self):
        """Children add and check off items but cannot delete a whole list."""
        shopping_list = self.make_list()
        self.client.force_authenticate(self.child)
        response = self.client.delete(
            reverse("list-detail", args=[shopping_list.id])
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertTrue(ShoppingList.objects.filter(pk=shopping_list.pk).exists())

    def test_parent_can_delete_a_list(self):
        shopping_list = self.make_list()
        self.client.force_authenticate(self.parent)
        response = self.client.delete(
            reverse("list-detail", args=[shopping_list.id])
        )
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)

    def test_deleting_a_list_removes_its_items(self):
        shopping_list = self.make_list()
        self.add_item(shopping_list)
        self.client.force_authenticate(self.parent)
        self.client.delete(reverse("list-detail", args=[shopping_list.id]))
        self.assertEqual(ListItem.objects.count(), 0)

    def test_child_can_read_lists(self):
        self.make_list()
        self.client.force_authenticate(self.child)
        data = self.client.get(reverse("list-list")).data
        self.assertEqual([lst["name"] for lst in data["results"]], ["Groceries"])

    def test_counts_are_reported(self):
        shopping_list = self.make_list()
        self.add_item(shopping_list, "Milk")
        self.add_item(shopping_list, "Eggs", is_done=True)
        self.client.force_authenticate(self.parent)
        data = self.client.get(reverse("list-detail", args=[shopping_list.id])).data
        self.assertEqual(data["item_count"], 2)
        self.assertEqual(data["done_count"], 1)

    def test_household_isolation(self):
        theirs = ShoppingList.objects.create(household=self.other, name="Theirs")
        self.client.force_authenticate(self.parent)
        self.assertEqual(
            self.client.get(reverse("list-detail", args=[theirs.id])).status_code,
            status.HTTP_404_NOT_FOUND,
        )


class ListItemTests(ListBase):
    def test_child_can_add_an_item(self):
        shopping_list = self.make_list()
        self.client.force_authenticate(self.child)
        response = self.client.post(
            self.items_url(shopping_list),
            {"name": "Cereal", "quantity": "2 boxes"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        item = ListItem.objects.get()
        self.assertEqual(item.added_by_id, self.child.id)
        self.assertEqual(item.household_id, self.household.id)
        self.assertEqual(item.shopping_list_id, shopping_list.id)

    def test_child_can_check_an_item_off(self):
        shopping_list = self.make_list()
        item = self.add_item(shopping_list)
        self.client.force_authenticate(self.child)
        response = self.client.patch(
            reverse("listitem-detail", args=[item.id]),
            {"is_done": True},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        item.refresh_from_db()
        self.assertTrue(item.is_done)
        self.assertEqual(item.done_by_id, self.child.id)
        self.assertIsNotNone(item.done_at)

    def test_unchecking_clears_the_stamp(self):
        shopping_list = self.make_list()
        item = self.add_item(shopping_list)
        self.client.force_authenticate(self.child)
        self.client.patch(
            reverse("listitem-detail", args=[item.id]),
            {"is_done": True},
            format="json",
        )
        self.client.patch(
            reverse("listitem-detail", args=[item.id]),
            {"is_done": False},
            format="json",
        )
        item.refresh_from_db()
        self.assertFalse(item.is_done)
        self.assertIsNone(item.done_by)
        self.assertIsNone(item.done_at)

    def test_child_can_delete_an_item(self):
        shopping_list = self.make_list()
        item = self.add_item(shopping_list)
        self.client.force_authenticate(self.child)
        response = self.client.delete(reverse("listitem-detail", args=[item.id]))
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)

    def test_items_list_is_readable_by_a_child(self):
        shopping_list = self.make_list()
        self.add_item(shopping_list, "Milk")
        self.client.force_authenticate(self.child)
        response = self.client.get(self.items_url(shopping_list))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        results = response.data["results"]
        self.assertEqual([i["name"] for i in results], ["Milk"])

    def test_done_by_name_is_reported(self):
        shopping_list = self.make_list()
        item = self.add_item(shopping_list)
        self.client.force_authenticate(self.child)
        self.client.patch(
            reverse("listitem-detail", args=[item.id]),
            {"is_done": True},
            format="json",
        )
        data = self.client.get(reverse("listitem-detail", args=[item.id])).data
        self.assertEqual(data["done_by_name"], "Maya")

    def test_cannot_touch_another_households_item(self):
        theirs_list = ShoppingList.objects.create(
            household=self.other, name="Theirs"
        )
        theirs_item = ListItem.objects.create(
            shopping_list=theirs_list, household=self.other, name="Secret"
        )
        self.client.force_authenticate(self.parent)
        self.assertEqual(
            self.client.patch(
                reverse("listitem-detail", args=[theirs_item.id]),
                {"is_done": True},
                format="json",
            ).status_code,
            status.HTTP_404_NOT_FOUND,
        )

    def test_cannot_add_to_another_households_list(self):
        theirs = ShoppingList.objects.create(household=self.other, name="Theirs")
        self.client.force_authenticate(self.parent)
        response = self.client.post(
            self.items_url(theirs), {"name": "Sneaky"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(ListItem.objects.count(), 0)

    def test_items_cannot_be_created_at_the_top_level(self):
        """Items are added through /lists/{id}/items/ so the parent list and
        household are always set together."""
        self.client.force_authenticate(self.parent)
        response = self.client.post(
            reverse("listitem-list"), {"name": "Orphan"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)
