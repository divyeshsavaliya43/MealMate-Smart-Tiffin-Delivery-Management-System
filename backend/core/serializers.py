"""
core/serializers.py
===================
ModelSerializers for all core models.

Serializers:
  - UserSerializer            : Read-only user representation
  - UserRegistrationSerializer: Create new Customer accounts
  - GroupSerializer           : Delivery area / zone
  - RoomSerializer            : Sub-location within a group
  - CustomerProfileSerializer : Customer ↔ Room mapping
  - OrderSerializer           : Tiffin order (read + write)
  - OrderWriteSerializer      : Minimal write fields for order creation
  - ChatMessageSerializer     : Chat messages
"""

from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from .models import ChatMessage, CustomerProfile, DailyMenu, Group, Order, OrderRequest, Room, User, PaymentHistory, DebitReminder, Notification


# ─────────────────────────────────────────────
# User
# ─────────────────────────────────────────────

class UserSerializer(serializers.ModelSerializer):
    """Read-only serializer – safe to expose in nested relations."""

    class Meta:
        model  = User
        fields = ("id", "username", "email", "first_name", "last_name", "role")
        read_only_fields = fields


class UserRegistrationSerializer(serializers.ModelSerializer):
    """
    Used for the public /auth/register/ endpoint.
    Only allows creating Customer accounts (not Admins).
    """

    password  = serializers.CharField(
        write_only=True,
        required=True,
        validators=[validate_password],
        style={"input_type": "password"},
    )
    password2 = serializers.CharField(
        write_only=True,
        required=True,
        label="Confirm Password",
        style={"input_type": "password"},
    )
    phone         = serializers.CharField(required=True, max_length=15)
    address       = serializers.CharField(required=True)
    referral_code = serializers.CharField(required=False, allow_blank=True, write_only=True)

    class Meta:
        model  = User
        fields = (
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "password",
            "password2",
            "phone",
            "address",
            "referral_code",
        )

    def validate(self, attrs):
        if attrs["password"] != attrs.pop("password2"):
            raise serializers.ValidationError({"password": "Passwords do not match."})
        phone = attrs.get("phone", "").strip()
        import re
        if not re.match(r"^\d{10}$", phone):
            raise serializers.ValidationError({"phone": "Mobile number must be exactly 10 digits."})
        
        ref_code = (attrs.get("referral_code") or "").strip().upper()
        if ref_code:
            from .models import CustomerProfile
            referrer_prof = CustomerProfile.objects.filter(referral_code=ref_code).select_related("user").first()
            if not referrer_prof:
                raise serializers.ValidationError({"referral_code": "Invalid referral code. Please check and try again."})
            attrs["referrer_user"] = referrer_prof.user

        return attrs

    def create(self, validated_data):
        phone = validated_data.pop("phone", "")
        address = validated_data.pop("address", "")
        referrer_user = validated_data.pop("referrer_user", None)
        validated_data.pop("referral_code", None)

        user = User.objects.create_user(
            username   = validated_data["username"],
            email      = validated_data.get("email", ""),
            first_name = validated_data.get("first_name", ""),
            last_name  = validated_data.get("last_name", ""),
            password   = validated_data["password"],
            role       = User.Role.CUSTOMER,   # Registrations are always Customers
        )

        from .models import CustomerProfile
        profile, _ = CustomerProfile.objects.get_or_create(user=user)
        profile.phone = phone
        profile.address = address
        if referrer_user:
            profile.referred_by = referrer_user
            profile.has_used_referral_discount = False
        profile.save()

        return user


# ─────────────────────────────────────────────
# Group
# ─────────────────────────────────────────────

class GroupSerializer(serializers.ModelSerializer):
    """Serializer for delivery Group (area)."""

    room_count = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model  = Group
        fields = (
            "id",
            "name",
            "base_price",
            "description",
            "room_count",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "room_count", "created_at", "updated_at")

    def get_room_count(self, obj):
        return obj.rooms.count()


# ─────────────────────────────────────────────
# Room
# ─────────────────────────────────────────────

class RoomSerializer(serializers.ModelSerializer):
    """Serializer for Room (sub-location within a Group)."""

    group_name   = serializers.CharField(source="group.name",       read_only=True)
    group_detail = GroupSerializer(source="group",                   read_only=True)

    class Meta:
        model  = Room
        fields = ("id", "name", "group", "group_name", "group_detail", "created_at")
        read_only_fields = ("id", "group_name", "group_detail", "created_at")


# ─────────────────────────────────────────────
# CustomerProfile
# ─────────────────────────────────────────────

class CustomerProfileSerializer(serializers.ModelSerializer):
    """
    Serializer for CustomerProfile.
    Exposes nested user and room info for reads; accepts IDs for writes.
    """

    user_detail = UserSerializer(source="user", read_only=True)
    room_detail = RoomSerializer(source="room", read_only=True)
    total_income_generated = serializers.SerializerMethodField(read_only=True)
    referral_code          = serializers.SerializerMethodField(read_only=True)
    referrals_count        = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model  = CustomerProfile
        fields = (
            "id",
            "user",
            "user_detail",
            "room",
            "room_detail",
            "phone",
            "address",
            "total_debit",
            "total_income_generated",
            "referral_code",
            "has_used_referral_discount",
            "referral_discount_credits",
            "referrals_count",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "user_detail",
            "room_detail",
            "total_debit",
            "total_income_generated",
            "referral_code",
            "has_used_referral_discount",
            "referral_discount_credits",
            "referrals_count",
            "created_at",
            "updated_at",
        )

    def get_referral_code(self, obj):
        if not obj.referral_code or not str(obj.referral_code).strip():
            obj.save()
            obj.refresh_from_db()
        return obj.referral_code

    def get_referrals_count(self, obj):
        return obj.user.referrals.count()

    def validate_phone(self, value):
        import re
        val = (value or "").strip()
        if val and not re.match(r"^\d{10}$", val):
            raise serializers.ValidationError("Mobile number must be exactly 10 digits.")
        return val

    def get_total_income_generated(self, obj):
        from django.db.models import Sum
        from .models import PaymentHistory
        total = PaymentHistory.objects.filter(
            customer=obj.user
        ).aggregate(total=Sum('amount'))['total'] or 0
        return float(total)


# ─────────────────────────────────────────────
# Order
# ─────────────────────────────────────────────

class OrderSerializer(serializers.ModelSerializer):
    """
    Full read serializer for Orders.
    Includes nested customer info and computed fields.
    """

    customer_detail = UserSerializer(source="customer", read_only=True)
    status_display  = serializers.CharField(source="get_status_display", read_only=True)
    total_price     = serializers.SerializerMethodField(read_only=True)
    is_cancellable  = serializers.SerializerMethodField(read_only=True)
    cancellation_cut_off_time = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model  = Order
        fields = (
            "id",
            "customer",
            "customer_detail",
            "date",
            "meal_type",
            "status",
            "status_display",
            "debit_paid",
            "price_charged",
            "extra_roti_qty",
            "quantity",
            "extra_roti_price",
            "total_price",
            "menu_details",
            "delivery_otp",
            "is_referral_discount_applied",
            "is_cancellable",
            "cancellation_cut_off_time",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "customer_detail",
            "status_display",
            "debit_paid",
            "price_charged",      # Auto-set from group on creation
            "extra_roti_price",
            "total_price",
            "menu_details",
            "delivery_otp",
            "is_referral_discount_applied",
            "is_cancellable",     # Controlled by business logic
            "cancellation_cut_off_time",
            "created_at",
            "updated_at",
        )

    def get_total_price(self, obj):
        return (obj.price_charged * obj.quantity) + (obj.extra_roti_qty * obj.extra_roti_price)

    def get_is_cancellable(self, obj):
        from django.utils import timezone
        from .models import DailyMenu
        if not obj.is_cancellable or obj.status in (Order.Status.DISPATCHED, Order.Status.REACHED):
            return False
        try:
            menu = DailyMenu.objects.filter(date=obj.date, meal_type=obj.meal_type).first()
            if menu and menu.cancellation_cut_off_time:
                now_time = timezone.localtime().time()
                if obj.date == timezone.localdate() and now_time > menu.cancellation_cut_off_time:
                    return False
        except Exception:
            pass
        return True

    def get_cancellation_cut_off_time(self, obj):
        from .models import DailyMenu
        try:
            menu = DailyMenu.objects.filter(date=obj.date, meal_type=obj.meal_type).first()
            if menu and menu.cancellation_cut_off_time:
                return menu.cancellation_cut_off_time.strftime("%H:%M:%S")
        except Exception:
            pass
        return None


class OrderCreateSerializer(serializers.ModelSerializer):
    """
    Minimal serializer used when a Customer creates a new order.
    price_charged is populated automatically via Order.save().
    """
    quantity = serializers.IntegerField(default=1, required=False)
    total_price = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model  = Order
        fields = (
            "id",
            "date",
            "meal_type",
            "quantity",
            "extra_roti_qty",
            "status",
            "price_charged",
            "extra_roti_price",
            "total_price",
            "menu_details",
            "delivery_otp",
            "is_referral_discount_applied",
            "is_cancellable",
            "created_at",
        )
        read_only_fields = (
            "id",
            "status",
            "price_charged",
            "extra_roti_price",
            "total_price",
            "menu_details",
            "delivery_otp",
            "is_referral_discount_applied",
            "is_cancellable",
            "created_at",
        )

    def get_total_price(self, obj):
        return (obj.price_charged * obj.quantity) + (obj.extra_roti_qty * obj.extra_roti_price)

    def validate(self, attrs):
        from django.utils import timezone
        from .models import DailyMenu, Order
        date = attrs.get("date") or timezone.localdate()
        meal_type = attrs.get("meal_type")

        # 1. Check DailyMenu published existence
        try:
            menu = DailyMenu.objects.get(date=date, meal_type=meal_type)
        except DailyMenu.DoesNotExist:
            raise serializers.ValidationError(
                {"detail": f"No active menu found for {date} ({meal_type})."}
            )

        # 2. Enforce order cut-off time
        if menu.cut_off_time is not None:
            now_local = timezone.localtime(timezone.now()).time()
            if now_local > menu.cut_off_time:
                raise serializers.ValidationError(
                    {
                        "detail": "Order time has expired. Regular orders are no longer accepted for this meal slot.",
                        "code": "ORDER_CUTOFF_EXCEEDED",
                    }
                )

        return attrs


class OrderStatusUpdateSerializer(serializers.ModelSerializer):
    """
    Used by Admins to update an order's status only.
    """

    class Meta:
        model  = Order
        fields = ("id", "status", "is_cancellable")
        read_only_fields = ("id",)


# ─────────────────────────────────────────────
# ChatMessage
# ─────────────────────────────────────────────

class ChatMessageSerializer(serializers.ModelSerializer):
    """Serializer for chat messages between Customer and Admin."""

    sender_detail   = UserSerializer(source="sender",   read_only=True)
    receiver_detail = UserSerializer(source="receiver", read_only=True)
    # Inline order request snapshot (read-only) — null for normal messages
    order_request_data = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model  = ChatMessage
        fields = (
            "id",
            "sender",
            "sender_detail",
            "receiver",
            "receiver_detail",
            "message_text",
            "timestamp",
            "is_read",
            "order_request",
            "order_request_data",
        )
        read_only_fields = ("id", "sender_detail", "receiver_detail", "timestamp", "order_request_data")

    def get_order_request_data(self, obj):
        """Return a minimal snapshot of the linked OrderRequest (if any)."""
        req = obj.order_request
        if req is None:
            return None
        return {
            "id":             req.id,
            "status":         req.status,
            "meal_type":      req.meal_type,
            "date":           req.date.isoformat(),
            "quantity":       req.quantity,
            "extra_roti_qty": req.extra_roti_qty,
            "note":           req.note,
            "created_order_id": req.created_order_id,
        }


# ─────────────────────────────────────────────
# OrderRequest
# ─────────────────────────────────────────────

class OrderRequestSerializer(serializers.ModelSerializer):
    """Full serializer for OrderRequest records."""

    customer_username = serializers.CharField(source="customer.username", read_only=True)
    meal_type_display = serializers.CharField(source="get_meal_type_display", read_only=True)
    status_display    = serializers.CharField(source="get_status_display",   read_only=True)

    class Meta:
        model  = OrderRequest
        fields = (
            "id",
            "customer",
            "customer_username",
            "meal_type",
            "meal_type_display",
            "date",
            "quantity",
            "extra_roti_qty",
            "note",
            "status",
            "status_display",
            "created_order",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "customer",
            "customer_username",
            "meal_type_display",
            "status",
            "status_display",
            "created_order",
            "created_at",
            "updated_at",
        )


# ─────────────────────────────────────────────
# DailyMenu
# ─────────────────────────────────────────────

class DailyMenuSerializer(serializers.ModelSerializer):
    """
    Serializer for the daily tiffin menu.
    Exposes preset display values alongside raw keys,
    and surfaces human-readable display for custom overrides.
    """

    meal_type_display   = serializers.CharField(source="get_meal_type_display",   read_only=True)
    main_course_display = serializers.CharField(read_only=True)
    bread_display       = serializers.CharField(read_only=True)
    rice_display        = serializers.CharField(read_only=True)
    dal_display         = serializers.CharField(read_only=True)

    class Meta:
        model  = DailyMenu
        fields = (
            "id",
            "meal_type",
            "meal_type_display",
            "date",
            "price",
            "extra_roti_price",
            "is_active",
            "cut_off_time",
            "cancellation_cut_off_time",
            "cancellation_reason",
            # Single-select + custom
            "main_course",
            "main_course_custom",
            "main_course_display",
            "bread",
            "bread_custom",
            "bread_display",
            "rice",
            "rice_custom",
            "rice_display",
            "dal",
            "dal_custom",
            "dal_display",
            # Multi-select
            "starter",
            "beverage",
            "dessert",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "meal_type_display",
            "main_course_display",
            "bread_display",
            "rice_display",
            "dal_display",
            "created_at",
            "updated_at",
        )


# ─────────────────────────────────────────────
# PaymentHistory & DebitReminder Serializers
# ─────────────────────────────────────────────

class PaymentHistorySerializer(serializers.ModelSerializer):
    recorded_by_username = serializers.CharField(source="recorded_by.username", read_only=True)

    class Meta:
        model = PaymentHistory
        fields = (
            "id",
            "customer",
            "date",
            "amount",
            "remaining_debit",
            "payment_type",
            "recorded_by",
            "recorded_by_username",
            "is_settled",
        )
        read_only_fields = ("id", "date", "remaining_debit", "recorded_by", "recorded_by_username", "is_settled")


class DebitReminderSerializer(serializers.ModelSerializer):
    class Meta:
        model = DebitReminder
        fields = ("id", "customer", "amount", "created_at", "is_dismissed")
        read_only_fields = ("id", "created_at")


# ─────────────────────────────────────────────
# Notification Serializer
# ─────────────────────────────────────────────

class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = (
            "id",
            "recipient",
            "title",
            "message",
            "category",
            "link_tab",
            "is_read",
            "created_at",
        )
        read_only_fields = ("id", "created_at")


