"""Sweep past-due missions into the expired state.

Run on a schedule (cron, or a systemd timer on the EC2 box):

    */15 * * * * cd /srv/fcc/backend && .venv/bin/python manage.py expire_missions
"""

from django.core.management.base import BaseCommand

from mission_app.services import expire_overdue_missions


class Command(BaseCommand):
    help = "Mark past-due missions as expired."

    def add_arguments(self, parser):
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="Report what would be expired without changing anything.",
        )

    def handle(self, *args, **options):
        if options["dry_run"]:
            from django.utils import timezone

            from mission_app.models import Mission

            count = Mission.objects.filter(
                status__in=[Mission.ASSIGNED, Mission.REJECTED],
                due_at__isnull=False,
                due_at__lt=timezone.now(),
            ).count()
            self.stdout.write(f"Would expire {count} mission(s).")
            return

        count = expire_overdue_missions()
        self.stdout.write(self.style.SUCCESS(f"Expired {count} mission(s)."))
