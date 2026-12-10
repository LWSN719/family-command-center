from rest_framework import serializers

from .models import MAX_XP_COST, Redemption, Reward


class RewardSerializer(serializers.ModelSerializer):
    affordable_for_me = serializers.SerializerMethodField()
    is_available = serializers.BooleanField(read_only=True)
    xp_cost = serializers.IntegerField(min_value=1, max_value=MAX_XP_COST)

    class Meta:
        model = Reward
        fields = [
            "id",
            "name",
            "description",
            "xp_cost",
            "icon",
            "stock",
            "is_active",
            "is_available",
            "requires_approval",
            "affordable_for_me",
        ]
        read_only_fields = ["id", "is_available", "affordable_for_me"]

    def get_affordable_for_me(self, obj):
        """Computed per caller so the UI can grey out what they can't afford
        without a second request."""
        request = self.context.get("request")
        if request is None or not request.user.is_authenticated:
            return False
        balance = self.context.get("caller_balance")
        if balance is None:
            from xp_app.services import computed_totals

            _, balance = computed_totals(request.user)
            self.context["caller_balance"] = balance
        return balance >= obj.xp_cost


class RedemptionSerializer(serializers.ModelSerializer):
    member_name = serializers.SerializerMethodField()

    class Meta:
        model = Redemption
        fields = [
            "id",
            "member",
            "member_name",
            "reward",
            "reward_name",
            "xp_spent",
            "status",
            "note",
            "requested_at",
            "decided_at",
            "decided_by",
            "fulfilled_at",
            "fulfilled_by",
        ]
        # Everything moves through the action endpoints; nothing here is
        # writable, and the viewset exposes no create route at all.
        read_only_fields = fields

    def get_member_name(self, obj):
        return obj.member.get_full_name() or obj.member.username


class DecisionSerializer(serializers.Serializer):
    note = serializers.CharField(max_length=500, required=False, allow_blank=True)
