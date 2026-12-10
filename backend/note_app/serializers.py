from rest_framework import serializers

from .models import Note


class NoteSerializer(serializers.ModelSerializer):
    created_by_name = serializers.SerializerMethodField()
    is_expired = serializers.SerializerMethodField()

    class Meta:
        model = Note
        fields = [
            "id",
            "title",
            "body",
            "is_pinned",
            "expires_at",
            "is_expired",
            "color",
            "created_by",
            "created_by_name",
            "created_at",
        ]
        read_only_fields = ["id", "created_by", "created_at", "is_expired"]

    def get_created_by_name(self, obj):
        if obj.created_by is None:
            return None
        return obj.created_by.get_full_name() or obj.created_by.username

    def get_is_expired(self, obj):
        from django.utils import timezone

        return obj.expires_at is not None and obj.expires_at < timezone.now()
