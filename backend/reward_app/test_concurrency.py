"""Concurrency proof for the XP spend path.

These use TransactionTestCase and real threads, because SELECT FOR UPDATE
only does anything across genuinely concurrent transactions -- the ordinary
TestCase wraps each test in one transaction, which would hide the race these
tests exist to catch.
"""

import threading

from django.db import connection, connections
from django.test import TransactionTestCase

from household_app.models import Household
from mission_app.models import Mission
from user_app.models import User
from xp_app.models import XPEvent
from xp_app.services import computed_totals, record_xp

from .models import Redemption, Reward
from .services import RedemptionError, redeem

PASSWORD = "Str0ng!Passw0rd123"


def run_concurrently(target, count):
    """Run `target` in `count` threads and collect (result, error) per thread."""
    results = [None] * count
    barrier = threading.Barrier(count)

    def wrapper(index):
        try:
            # Line the threads up so they really do overlap.
            barrier.wait(timeout=10)
            results[index] = ("ok", target())
        except Exception as exc:  # noqa: BLE001 - recorded and asserted on
            results[index] = ("error", exc)
        finally:
            connections.close_all()

    threads = [threading.Thread(target=wrapper, args=(i,)) for i in range(count)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(timeout=30)
    return results


class ConcurrentRedemptionTests(TransactionTestCase):
    reset_sequences = True

    def setUp(self):
        self.household = Household.objects.create(name="The Lawsons")
        self.parent = User.objects.create_user(username="dad", password=PASSWORD)
        self.parent.household = self.household
        self.parent.role = "parent"
        self.parent.save()
        self.child = User.objects.create_user(username="maya", password=PASSWORD)
        self.child.household = self.household
        self.child.role = "child"
        self.child.save()

    def tearDown(self):
        connection.close()

    def test_two_simultaneous_redemptions_cannot_overspend(self):
        """150 XP, two threads each trying to spend 100. Exactly one wins."""
        record_xp(self.child, 150, "seed", XPEvent.ADJUSTMENT)
        reward = Reward.objects.create(
            household=self.household, name="Treat", xp_cost=100, stock=None
        )

        def attempt():
            return redeem(reward.pk, self.child, self.household.pk)

        results = run_concurrently(attempt, 2)

        statuses = [kind for kind, _ in results]
        self.assertEqual(statuses.count("ok"), 1, results)
        self.assertEqual(statuses.count("error"), 1, results)

        error = next(payload for kind, payload in results if kind == "error")
        self.assertIsInstance(error, RedemptionError)
        self.assertEqual(error.code, "insufficient_xp")

        self.assertEqual(Redemption.objects.count(), 1)
        self.child.refresh_from_db()
        lifetime, balance = computed_totals(self.child)
        self.assertEqual(balance, 50)
        self.assertEqual(lifetime, 150)
        self.assertEqual(self.child.xp_balance, 50)

    def test_last_unit_of_stock_goes_to_exactly_one_redeemer(self):
        record_xp(self.child, 500, "seed", XPEvent.ADJUSTMENT)
        reward = Reward.objects.create(
            household=self.household, name="Last one", xp_cost=10, stock=1
        )

        def attempt():
            return redeem(reward.pk, self.child, self.household.pk)

        results = run_concurrently(attempt, 3)

        self.assertEqual([kind for kind, _ in results].count("ok"), 1, results)
        errors = [payload for kind, payload in results if kind == "error"]
        self.assertTrue(all(e.code == "out_of_stock" for e in errors), errors)

        reward.refresh_from_db()
        self.assertEqual(reward.stock, 0)
        self.assertEqual(Redemption.objects.count(), 1)

    def test_concurrent_redemptions_by_different_members_both_succeed(self):
        """The lock must not serialize unrelated members into failure."""
        sibling = User.objects.create_user(username="leo", password=PASSWORD)
        sibling.household = self.household
        sibling.role = "child"
        sibling.save()

        for member in (self.child, sibling):
            record_xp(member, 100, "seed", XPEvent.ADJUSTMENT)
        reward = Reward.objects.create(
            household=self.household, name="Plenty", xp_cost=50, stock=None
        )

        members = [self.child, sibling]
        results = [None, None]
        barrier = threading.Barrier(2)

        def attempt(index):
            try:
                barrier.wait(timeout=10)
                results[index] = ("ok", redeem(reward.pk, members[index], self.household.pk))
            except Exception as exc:  # noqa: BLE001
                results[index] = ("error", exc)
            finally:
                connections.close_all()

        threads = [threading.Thread(target=attempt, args=(i,)) for i in range(2)]
        for t in threads:
            t.start()
        for t in threads:
            t.join(timeout=30)

        self.assertEqual([kind for kind, _ in results], ["ok", "ok"], results)
        self.assertEqual(Redemption.objects.count(), 2)
        for member in members:
            self.assertEqual(computed_totals(member)[1], 50)


class ConcurrentApprovalTests(TransactionTestCase):
    reset_sequences = True

    def setUp(self):
        self.household = Household.objects.create(name="The Lawsons")
        self.parent = User.objects.create_user(username="dad", password=PASSWORD)
        self.parent.household = self.household
        self.parent.role = "parent"
        self.parent.save()
        self.parent2 = User.objects.create_user(username="mom", password=PASSWORD)
        self.parent2.household = self.household
        self.parent2.role = "parent"
        self.parent2.save()
        self.child = User.objects.create_user(username="maya", password=PASSWORD)
        self.child.household = self.household
        self.child.role = "child"
        self.child.save()

    def tearDown(self):
        connection.close()

    def test_two_parents_approving_at_once_award_xp_once(self):
        from rest_framework.test import APIClient

        mission = Mission.objects.create(
            household=self.household,
            title="Recycling",
            assignee=self.child,
            xp_value=25,
            status=Mission.PENDING_APPROVAL,
            completed_by=self.child,
        )
        url = f"/api/missions/{mission.id}/approve/"
        approvers = [self.parent, self.parent2]
        results = [None, None]
        barrier = threading.Barrier(2)

        def attempt(index):
            client = APIClient()
            client.force_authenticate(approvers[index])
            try:
                barrier.wait(timeout=10)
                response = client.post(url)
                results[index] = response.status_code
            finally:
                connections.close_all()

        threads = [threading.Thread(target=attempt, args=(i,)) for i in range(2)]
        for t in threads:
            t.start()
        for t in threads:
            t.join(timeout=30)

        self.assertIn(200, results, results)
        self.assertEqual(sorted(results), [200, 409], results)
        self.assertEqual(XPEvent.objects.filter(source=XPEvent.MISSION).count(), 1)
        self.assertEqual(computed_totals(self.child)[0], 25)
