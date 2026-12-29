"""
core/admin.py
=============
Registers all core models with the Django Admin panel.
Includes list displays, filters, and search fields for easy management.
"""

from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from .models import (
    User,
    Group,
    Room,
    CustomerProfile,
    Order,
    ChatMessage,
    OrderRequest,
)


# ─────────────────────────────────────────────
# 1. Custom User Admin
# ─────────────────────────────────────────────

@admin.register(User)
class UserAdmin(BaseUserAdmin):
    """Admin view for the custom User model."""

    # Add 'role' to the default fieldsets
    fieldsets = BaseUserAdmin.fieldsets + (
        ("Role & Permissions", {"fields": ("role",)}),
    )
    add_fieldsets = BaseUserAdmin.add_fieldsets + (
        ("Role", {"fields": ("role",)}),
    )

    list_display  = ("username", "email", "first_name", "last_name", "role", "is_staff", "is_active")
    list_filter   = ("role", "is_staff", "is_active")
    search_fields = ("username", "email", "first_name", "last_name")
    ordering      = ("username",)


# ─────────────────────────────────────────────
# 2. Group Admin
# ─────────────────────────────────────────────

@admin.register(Group)
class GroupAdmin(admin.ModelAdmin):
    """Admin view for delivery Groups (areas)."""

    list_display  = ("name", "base_price", "description", "created_at", "updated_at")
    list_filter   = ()
    search_fields = ("name",)
    ordering      = ("name",)
    readonly_fields = ("created_at", "updated_at")


# ─────────────────────────────────────────────
# 3. Room Admin
# ─────────────────────────────────────────────

@admin.register(Room)
class RoomAdmin(admin.ModelAdmin):
    """Admin view for Rooms inside a Group."""

    list_display  = ("name", "group", "created_at")
    list_filter   = ("group",)
    search_fields = ("name", "group__name")
    ordering      = ("group", "name")
    readonly_fields = ("created_at",)


# ─────────────────────────────────────────────
# 4. CustomerProfile Admin
# ─────────────────────────────────────────────

@admin.register(CustomerProfile)
class CustomerProfileAdmin(admin.ModelAdmin):
    """Admin view for Customer Profiles."""

    list_display  = ("user", "room", "group_name", "phone", "created_at")
    list_filter   = ("room__group",)
    search_fields = ("user__username", "user__email", "room__name", "phone")
    readonly_fields = ("created_at", "updated_at")

    @admin.display(description="Group / Area")
    def group_name(self, obj):
        """Show the group that the room belongs to."""
        return obj.room.group.name if obj.room else "—"


# ─────────────────────────────────────────────
# 5. Order Admin
# ─────────────────────────────────────────────

@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    """Admin view for tiffin Orders."""

    list_display   = (
        "id",
        "customer",
        "date",
        "status",
        "price_charged",
        "is_cancellable",
        "created_at",
    )
    list_filter    = ("status", "is_cancellable", "date")
    search_fields  = ("customer__username", "customer__email")
    ordering       = ("-date", "-created_at")
    readonly_fields = ("created_at", "updated_at")
    date_hierarchy = "date"

    # Allow bulk status changes from the list view
    actions = ["mark_dispatched", "mark_reached"]

    @admin.action(description="Mark selected orders as Dispatched")
    def mark_dispatched(self, request, queryset):
        updated = queryset.update(status=Order.Status.DISPATCHED, is_cancellable=False)
        self.message_user(request, f"{updated} order(s) marked as Dispatched.")

    @admin.action(description="Mark selected orders as Reached")
    def mark_reached(self, request, queryset):
        updated = queryset.update(status=Order.Status.REACHED, is_cancellable=False)
        self.message_user(request, f"{updated} order(s) marked as Reached.")


# ─────────────────────────────────────────────
# 6. ChatMessage Admin
# ─────────────────────────────────────────────

@admin.register(ChatMessage)
class ChatMessageAdmin(admin.ModelAdmin):
    """Admin view for Chat Messages."""

    list_display  = ("sender", "receiver", "short_message", "timestamp", "is_read")
    list_filter   = ("is_read",)
    search_fields = ("sender__username", "receiver__username", "message_text")
    ordering      = ("-timestamp",)
    readonly_fields = ("timestamp",)

    @admin.display(description="Message")
    def short_message(self, obj):
        """Truncate long messages in the list view."""
        return obj.message_text[:60] + ("…" if len(obj.message_text) > 60 else "")


# ─────────────────────────────────────────────
# 7. OrderRequest Admin
# ─────────────────────────────────────────────

@admin.register(OrderRequest)
class OrderRequestAdmin(admin.ModelAdmin):
    """Admin view for Late Order Requests."""

    list_display  = ("id", "customer", "meal_type", "date", "quantity", "status", "created_at")
    list_filter   = ("status", "meal_type", "date")
    search_fields = ("customer__username",)
    ordering      = ("-created_at",)
    readonly_fields = ("created_at", "updated_at", "created_order")

