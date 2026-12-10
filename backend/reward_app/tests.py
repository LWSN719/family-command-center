from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from household_app.models import Household
from user_app.models import User
from xp_app.models import XPEvent
from xp_app.services import computed_totals, member_xp_summary, record_xp

from .models import Redemption, Reward

PASSWORD = "Str0ng!Passw0rd123"


def make_user(username, household=None, role="parent", **extra):
    user = User.objects.create_user(username=username, password=PASSWORD, **extra)
    user.household = household
    user.role = role
    user.save()
    return user


class RewardTestBase(APITestCase):
    def setUp(self):
        self.household = Household.objects.create(name="The Lawsons")
        self.other = Household.objects.create(name="Someone Else")
        self.parent = make_user("dad", self.household, "parent")
        self.child = make_user("maya", self.household, "child", first_name="Maya")
        self.outsider = make_user("stranger", self.other, "parent")

    def give(self, member, amount):
        record_xp(member, amount, "seed", XPEvent.ADJUSTMENT, created_by=self.parent)

    def make_reward(self, **kwargs):
        defaults = {
            "household": self.household,
            "name": "Friday movie pick",
            "xp_cost": 150,
            "created_by": self.parent,
        }
        defaults.update(kwargs)
        return Reward.objects.create(**defaults)

    def redeem_url(self, reward):
        return reverse("reward-redeem", args=[reward.id])


class RewardCrudTests(RewardTestBase):
    def test_parent_can_create_a_reward(self):
        self.client.force_authenticate(self.parent)
        response = self.client.post(
            reverse("reward-list"),
            {"name": "Movie pick", "xp_cost": 150, "icon": "popcorn"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        reward = Reward.objects.get()
        self.assertEqual(reward.household_id, self.household.id)
        self.assertEqual(reward.created_by_id, self.parent.id)

    def test_child_cannot_create_a_reward(self):
        self.client.force_authenticate(self.child)
        response = self.client.post(
            reverse("reward-list"), {"name": "Free stuff", "xp_cost": 1}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(Reward.objects.count(), 0)

    def test_parent_can_edit_a_reward(self):
        reward = self.make_reward()
        self.client.force_authenticate(self.parent)
        response = self.client.patch(
            reverse("reward-detail", args=[reward.id]),
            {"xp_cost": 200},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        reward.refresh_from_db()
        self.assertEqual(reward.xp_cost, 200)

    def test_child_cannot_edit_a_reward(self):
        reward = self.make_reward()
        self.client.force_authenticate(self.child)
        response = self.client.patch(
            reverse("reward-detail", args=[reward.id]), {"xp_cost": 1}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_child_cannot_delete_a_reward(self):
        reward = self.make_reward()
        self.client.force_authenticate(self.child)
        response = self.client.delete(reverse("reward-detail", args=[reward.id]))
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_delete_without_history_removes_the_row(self):
        reward = self.make_reward()
        self.client.force_authenticate(self.parent)
        response = self.client.delete(reverse("reward-detail", args=[reward.id]))
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(Reward.objects.count(), 0)

    def test_delete_with_history_soft_deletes(self):
        """Redemption history and the XP ledger must stay intact."""
        reward = self.make_reward(xp_cost=10)
        self.give(self.child, 50)
        self.client.force_authenticate(self.child)
        self.client.post(self.redeem_url(reward))

        self.client.force_authenticate(self.parent)
        response = self.client.delete(reverse("reward-detail", args=[reward.id]))
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        reward.refresh_from_db()
        self.assertFalse(reward.is_active)
        self.assertEqual(Redemption.objects.count(), 1)
        self.assertTrue(XPEvent.objects.filter(source=XPEvent.REDEMPTION).exists())

    def test_xp_cost_must_be_positive(self):
        self.client.force_authenticate(self.parent)
        response = self.client.post(
            reverse("reward-list"), {"name": "Free", "xp_cost": 0}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_household_isolation(self):
        theirs = Reward.objects.create(
            household=self.other, name="Theirs", xp_cost=10
        )
        self.client.force_authenticate(self.parent)
        self.assertEqual(
            self.client.get(reverse("reward-detail", args=[theirs.id])).status_code,
            status.HTTP_404_NOT_FOUND,
        )

    def test_list_is_scoped_to_the_household(self):
        self.make_reward(name="Ours")
        Reward.objects.create(household=self.other, name="Theirs", xp_cost=10)
        self.client.force_authenticate(self.child)
        data = self.client.get(reverse("reward-list")).data
        self.assertEqual([r["name"] for r in data["results"]], ["Ours"])

    def test_child_can_read_the_catalog(self):
        self.make_reward()
        self.client.force_authenticate(self.child)
        self.assertEqual(
            self.client.get(reverse("reward-list")).status_code, status.HTTP_200_OK
        )


class RewardFilterTests(RewardTestBase):
    def test_affordable_for_me_is_per_caller(self):
        self.make_reward(name="Cheap", xp_cost=10)
        self.make_reward(name="Pricey", xp_cost=1000)
        self.give(self.child, 100)

        self.client.force_authenticate(self.child)
        data = self.client.get(reverse("reward-list")).data
        by_name = {r["name"]: r["affordable_for_me"] for r in data["results"]}
        self.assertTrue(by_name["Cheap"])
        self.assertFalse(by_name["Pricey"])

    def test_filter_affordable(self):
        self.make_reward(name="Cheap", xp_cost=10)
        self.make_reward(name="Pricey", xp_cost=1000)
        self.give(self.child, 100)
        self.client.force_authenticate(self.child)
        data = self.client.get(reverse("reward-list"), {"affordable": "true"}).data
        self.assertEqual([r["name"] for r in data["results"]], ["Cheap"])

    def test_filter_available_excludes_inactive_and_out_of_stock(self):
        self.make_reward(name="Live", xp_cost=10)
        self.make_reward(name="Dead", xp_cost=10, is_active=False)
        self.make_reward(name="Gone", xp_cost=10, stock=0)
        self.client.force_authenticate(self.child)
        data = self.client.get(reverse("reward-list"), {"available": "true"}).data
        self.assertEqual([r["name"] for r in data["results"]], ["Live"])


class RedeemTests(RewardTestBase):
    def test_child_can_redeem_with_enough_xp(self):
        reward = self.make_reward(xp_cost=150)
        self.give(self.child, 200)

        self.client.force_authenticate(self.child)
        response = self.client.post(self.redeem_url(reward))
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["xp_spent"], 150)
        self.assertEqual(response.data["member_xp_balance"], 50)

        redemption = Redemption.objects.get()
        self.assertEqual(redemption.member_id, self.child.id)
        self.assertEqual(redemption.status, Redemption.PENDING)
        self.assertEqual(redemption.xp_spent, 150)

    def test_redemption_is_recorded_in_the_ledger(self):
        reward = self.make_reward(xp_cost=150)
        self.give(self.child, 200)
        self.client.force_authenticate(self.child)
        self.client.post(self.redeem_url(reward))

        event = XPEvent.objects.get(source=XPEvent.REDEMPTION)
        self.assertEqual(event.delta, -150)
        self.assertEqual(event.member_id, self.child.id)
        self.assertIn("Friday movie pick", event.reason)

    def test_cannot_redeem_without_enough_xp(self):
        reward = self.make_reward(xp_cost=150)
        self.give(self.child, 100)

        self.client.force_authenticate(self.child)
        response = self.client.post(self.redeem_url(reward))
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data["code"], "insufficient_xp")
        self.assertEqual(Redemption.objects.count(), 0)
        self.assertFalse(XPEvent.objects.filter(source=XPEvent.REDEMPTION).exists())

    def test_cannot_redeem_with_zero_xp(self):
        reward = self.make_reward(xp_cost=1)
        self.client.force_authenticate(self.child)
        response = self.client.post(self.redeem_url(reward))
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data["code"], "insufficient_xp")

    def test_spending_does_not_reduce_lifetime_or_level(self):
        """The whole point of tracking lifetime and balance separately."""
        reward = self.make_reward(xp_cost=400)
        self.give(self.child, 480)
        before = member_xp_summary(self.child)

        self.client.force_authenticate(self.child)
        self.client.post(self.redeem_url(reward))

        after = member_xp_summary(self.child)
        self.assertEqual(after["xp_lifetime"], before["xp_lifetime"])
        self.assertEqual(after["level"], before["level"])
        self.assertEqual(after["level"], 4)
        self.assertEqual(after["xp_balance"], 80)

    def test_cannot_spend_the_same_xp_twice(self):
        """Two redemptions of 100 on a 150 balance: the second must fail."""
        reward = self.make_reward(xp_cost=100)
        self.give(self.child, 150)

        self.client.force_authenticate(self.child)
        first = self.client.post(self.redeem_url(reward))
        second = self.client.post(self.redeem_url(reward))

        self.assertEqual(first.status_code, status.HTTP_201_CREATED)
        self.assertEqual(second.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(second.data["code"], "insufficient_xp")
        self.assertEqual(Redemption.objects.count(), 1)
        self.assertEqual(computed_totals(self.child)[1], 50)

    def test_inactive_reward_is_409(self):
        reward = self.make_reward(xp_cost=10, is_active=False)
        self.give(self.child, 100)
        self.client.force_authenticate(self.child)
        response = self.client.post(self.redeem_url(reward))
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(response.data["code"], "reward_inactive")

    def test_out_of_stock_is_409(self):
        reward = self.make_reward(xp_cost=10, stock=0)
        self.give(self.child, 100)
        self.client.force_authenticate(self.child)
        response = self.client.post(self.redeem_url(reward))
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(response.data["code"], "out_of_stock")

    def test_stock_decrements_and_runs_out(self):
        reward = self.make_reward(xp_cost=10, stock=1)
        self.give(self.child, 100)
        self.client.force_authenticate(self.child)

        self.assertEqual(
            self.client.post(self.redeem_url(reward)).status_code,
            status.HTTP_201_CREATED,
        )
        reward.refresh_from_db()
        self.assertEqual(reward.stock, 0)

        second = self.client.post(self.redeem_url(reward))
        self.assertEqual(second.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(second.data["code"], "out_of_stock")

    def test_null_stock_is_unlimited(self):
        reward = self.make_reward(xp_cost=10, stock=None)
        self.give(self.child, 100)
        self.client.force_authenticate(self.child)
        for _ in range(5):
            self.assertEqual(
                self.client.post(self.redeem_url(reward)).status_code,
                status.HTTP_201_CREATED,
            )
        reward.refresh_from_db()
        self.assertIsNone(reward.stock)

    def test_no_approval_needed_lands_approved(self):
        reward = self.make_reward(xp_cost=10, requires_approval=False)
        self.give(self.child, 100)
        self.client.force_authenticate(self.child)
        self.client.post(self.redeem_url(reward))
        self.assertEqual(Redemption.objects.get().status, Redemption.APPROVED)

    def test_cannot_redeem_another_households_reward(self):
        theirs = Reward.objects.create(
            household=self.other, name="Theirs", xp_cost=1
        )
        self.give(self.child, 100)
        self.client.force_authenticate(self.child)
        response = self.client.post(self.redeem_url(theirs))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(Redemption.objects.count(), 0)

    def test_parent_can_redeem_too(self):
        reward = self.make_reward(xp_cost=10)
        self.give(self.parent, 100)
        self.client.force_authenticate(self.parent)
        self.assertEqual(
            self.client.post(self.redeem_url(reward)).status_code,
            status.HTTP_201_CREATED,
        )

    def test_redemption_cannot_be_created_directly(self):
        """Redemptions are born only through the redeem action."""
        self.client.force_authenticate(self.parent)
        response = self.client.post(
            reverse("redemption-list"),
            {"member": self.child.id, "xp_spent": 0},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)


class RedemptionDecisionTests(RewardTestBase):
    def setUp(self):
        super().setUp()
        self.reward = self.make_reward(xp_cost=100, stock=5)
        self.give(self.child, 300)
        self.client.force_authenticate(self.child)
        self.client.post(self.redeem_url(self.reward))
        self.redemption = Redemption.objects.get()
        self.client.force_authenticate(None)

    def approve_url(self):
        return reverse("redemption-approve", args=[self.redemption.id])

    def deny_url(self):
        return reverse("redemption-deny", args=[self.redemption.id])

    def fulfill_url(self):
        return reverse("redemption-fulfill", args=[self.redemption.id])

    def test_parent_can_approve(self):
        self.client.force_authenticate(self.parent)
        response = self.client.post(self.approve_url())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.redemption.refresh_from_db()
        self.assertEqual(self.redemption.status, Redemption.APPROVED)
        self.assertEqual(self.redemption.decided_by_id, self.parent.id)

    def test_approve_does_not_move_xp_again(self):
        before = computed_totals(self.child)
        self.client.force_authenticate(self.parent)
        self.client.post(self.approve_url())
        self.assertEqual(computed_totals(self.child), before)

    def test_child_cannot_approve(self):
        self.client.force_authenticate(self.child)
        response = self.client.post(self.approve_url())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_child_cannot_approve_their_own_redemption(self):
        self.client.force_authenticate(self.child)
        self.assertEqual(
            self.client.post(self.approve_url()).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.redemption.refresh_from_db()
        self.assertEqual(self.redemption.status, Redemption.PENDING)

    def test_deny_refunds_the_xp_in_full(self):
        self.client.force_authenticate(self.parent)
        response = self.client.post(
            self.deny_url(), {"note": "Not this week."}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["xp_refunded"], 100)

        self.redemption.refresh_from_db()
        self.assertEqual(self.redemption.status, Redemption.DENIED)
        self.assertEqual(self.redemption.note, "Not this week.")
        self.assertEqual(computed_totals(self.child)[1], 300)

    def test_refund_is_recorded_in_the_ledger(self):
        self.client.force_authenticate(self.parent)
        self.client.post(self.deny_url(), {}, format="json")
        event = XPEvent.objects.filter(source=XPEvent.REFUND).get()
        self.assertEqual(event.delta, 100)
        self.assertEqual(event.member_id, self.child.id)
        self.assertEqual(event.created_by_id, self.parent.id)

    def test_refund_does_not_inflate_lifetime_xp(self):
        """A refund restores the balance; it must not mint new lifetime XP."""
        lifetime_before, _ = computed_totals(self.child)
        self.client.force_authenticate(self.parent)
        self.client.post(self.deny_url(), {}, format="json")
        lifetime_after, balance_after = computed_totals(self.child)
        self.assertEqual(balance_after, 300)
        self.assertEqual(lifetime_after, lifetime_before)

    def test_redeem_deny_loop_cannot_farm_levels(self):
        """Without this, a child could level up by redeeming and being denied."""
        reward = self.make_reward(name="Farmable", xp_cost=100)
        start = member_xp_summary(self.child)

        for _ in range(6):
            self.client.force_authenticate(self.child)
            self.client.post(self.redeem_url(reward))
            redemption = Redemption.objects.filter(
                reward=reward, status=Redemption.PENDING
            ).latest("id")
            self.client.force_authenticate(self.parent)
            self.client.post(
                reverse("redemption-deny", args=[redemption.id]), {}, format="json"
            )

        end = member_xp_summary(self.child)
        self.assertEqual(end["xp_lifetime"], start["xp_lifetime"])
        self.assertEqual(end["level"], start["level"])
        self.assertEqual(end["xp_balance"], start["xp_balance"])

    def test_deny_puts_the_stock_back(self):
        self.reward.refresh_from_db()
        self.assertEqual(self.reward.stock, 4)
        self.client.force_authenticate(self.parent)
        self.client.post(self.deny_url(), {}, format="json")
        self.reward.refresh_from_db()
        self.assertEqual(self.reward.stock, 5)

    def test_double_deny_is_409_and_refunds_once(self):
        self.client.force_authenticate(self.parent)
        self.client.post(self.deny_url(), {}, format="json")
        response = self.client.post(self.deny_url(), {}, format="json")
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(XPEvent.objects.filter(source=XPEvent.REFUND).count(), 1)
        self.assertEqual(computed_totals(self.child)[1], 300)

    def test_child_cannot_deny(self):
        self.client.force_authenticate(self.child)
        response = self.client.post(self.deny_url(), {}, format="json")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_fulfill_requires_approval_first(self):
        self.client.force_authenticate(self.parent)
        response = self.client.post(self.fulfill_url())
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(response.data["code"], "not_approved")

    def test_approve_then_fulfill(self):
        self.client.force_authenticate(self.parent)
        self.client.post(self.approve_url())
        response = self.client.post(self.fulfill_url())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.redemption.refresh_from_db()
        self.assertEqual(self.redemption.status, Redemption.FULFILLED)
        self.assertEqual(self.redemption.fulfilled_by_id, self.parent.id)

    def test_double_fulfill_is_409(self):
        self.client.force_authenticate(self.parent)
        self.client.post(self.approve_url())
        self.client.post(self.fulfill_url())
        response = self.client.post(self.fulfill_url())
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)

    def test_fulfilled_cannot_be_refunded(self):
        self.client.force_authenticate(self.parent)
        self.client.post(self.approve_url())
        self.client.post(self.fulfill_url())
        response = self.client.post(self.deny_url(), {}, format="json")
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(response.data["code"], "already_fulfilled")

    def test_child_cannot_fulfill(self):
        self.client.force_authenticate(self.child)
        response = self.client.post(self.fulfill_url())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_outsider_cannot_act_on_our_redemption(self):
        self.client.force_authenticate(self.outsider)
        self.assertEqual(
            self.client.post(self.approve_url()).status_code,
            status.HTTP_404_NOT_FOUND,
        )


class RedemptionVisibilityTests(RewardTestBase):
    def setUp(self):
        super().setUp()
        self.sibling = make_user("leo", self.household, "child")
        reward = self.make_reward(xp_cost=10)
        for member in (self.child, self.sibling):
            self.give(member, 100)
            self.client.force_authenticate(member)
            self.client.post(self.redeem_url(reward))
        self.client.force_authenticate(None)

    def test_parent_sees_every_redemption(self):
        self.client.force_authenticate(self.parent)
        data = self.client.get(reverse("redemption-list")).data
        self.assertEqual(data["count"], 2)

    def test_child_sees_only_their_own(self):
        self.client.force_authenticate(self.child)
        data = self.client.get(reverse("redemption-list")).data
        self.assertEqual(data["count"], 1)
        self.assertEqual(data["results"][0]["member"], self.child.id)

    def test_filter_by_member(self):
        self.client.force_authenticate(self.parent)
        data = self.client.get(
            reverse("redemption-list"), {"member": self.child.id}
        ).data
        self.assertEqual(data["count"], 1)

    def test_filter_by_status(self):
        self.client.force_authenticate(self.parent)
        data = self.client.get(
            reverse("redemption-list"), {"status": "pending"}
        ).data
        self.assertEqual(data["count"], 2)

    def test_redemptions_do_not_leak_across_households(self):
        self.client.force_authenticate(self.outsider)
        data = self.client.get(reverse("redemption-list")).data
        self.assertEqual(data["count"], 0)
