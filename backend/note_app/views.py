from django.db.models import Q
from django.utils import timezone

from household_app.mixins import ParentWritesViewSet
from household_app.permissions import IsHouseholdMember

from .models import Note
from .serializers import NoteSerializer


class NoteViewSet(ParentWritesViewSet):
    """/api/notes/ -- the shared note and announcement board."""

    queryset = Note.objects.select_related("created_by")
    serializer_class = NoteSerializer
    permission_classes = [IsHouseholdMember]
    parent_required_message = "Only a parent can change the note board."

    def get_queryset(self):
        queryset = super().get_queryset()

        # Both filters below decide what the BOARD shows. Narrowing a
        # detail route by them too meant a parent could not take down a
        # notice the moment it expired -- the DELETE 404'd, because the
        # default queryset had already dropped it. Household scoping is
        # already applied above and is not affected by this.
        if not self.applying_list_only_filters:
            return queryset

        params = self.request.query_params

        # Expired announcements drop off the board by default, but are still
        # retrievable with ?include_expired=true.
        if params.get("include_expired") != "true":
            queryset = queryset.filter(
                Q(expires_at__isnull=True) | Q(expires_at__gt=timezone.now())
            )

        if params.get("pinned") == "true":
            queryset = queryset.filter(is_pinned=True)

        return queryset
