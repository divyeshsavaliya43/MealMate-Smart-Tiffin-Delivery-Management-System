"""
core/models.py
==============
All database models for the Tiffin Management System.

Models:
  - User            : Custom user model with Admin / Customer roles
  - Group           : Delivery area with a base price
  - Room            : Sub-location within a Group
  - CustomerProfile : Links a Customer User to a specific Room
  - Order           : A tiffin order placed by a customer
  - ChatMessage     : In-app chat between a Customer and an Admin
  - OrderRequest    : Late-order request sent by customer via chat; admin can accept/reject
"""

from django.contrib.auth.models import AbstractUser
from django.db import models
from django.utils import timezone


# ─────────────────────────────────────────────
# 1. Custom User Model
# ─────────────────────────────────────────────

class User(AbstractUser):
    """
    Extended Django user with a role field.
    Roles:
      - ADMIN    : Staff/admin who manages orders and chat
      - CUSTOMER : End-user who places tiffin orders
    """

    class Role(models.TextChoices):
        ADMIN    = "ADMIN",    "Admin"
        CUSTOMER = "CUSTOMER", "Customer"

    role = models.CharField(
        max_length=10,
        choices=Role.choices,
        default=Role.CUSTOMER,
    )

    class Meta:
        verbose_name        = "User"
        verbose_name_plural = "Users"
        ordering            = ["username"]

    def __str__(self):
        return f"{self.username} ({self.get_role_display()})"

    # ── Convenience properties ──────────────────
    @property
    def is_admin_role(self):
        return self.role == self.Role.ADMIN

    @property
    def is_customer_role(self):
        return self.role == self.Role.CUSTOMER


# ─────────────────────────────────────────────
# 2. Group (Delivery Area)
# ─────────────────────────────────────────────

class Group(models.Model):
    """
    Represents a delivery area / zone.
    base_price is inherited by Orders at the time of creation.
    """

    name       = models.CharField(max_length=100, unique=True)
    base_price = models.DecimalField(
        max_digits=8,
        decimal_places=2,
        help_text="Price (₹) charged per tiffin for this delivery area.",
    )
    description = models.TextField(blank=True, default="")
    created_at  = models.DateTimeField(auto_now_add=True)
    updated_at  = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name        = "Group"
        verbose_name_plural = "Groups"
        ordering            = ["name"]

    def __str__(self):
        return f"{self.name} (₹{self.base_price})"


# ─────────────────────────────────────────────
# 3. Room (Sub-location within a Group)
# ─────────────────────────────────────────────

class Room(models.Model):
    """
    A specific sub-location / building inside a delivery Group.
    """

    group      = models.ForeignKey(
        Group,
        on_delete=models.CASCADE,
        related_name="rooms",
    )
    name       = models.CharField(max_length=100)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name        = "Room"
        verbose_name_plural = "Rooms"
        ordering            = ["group", "name"]
        # Room names must be unique within the same group
        unique_together     = [("group", "name")]

    def __str__(self):
        return f"{self.name} – {self.group.name}"


# ─────────────────────────────────────────────
# 4. CustomerProfile
# ─────────────────────────────────────────────

class CustomerProfile(models.Model):
    """
    Extended profile for a Customer user.
    Links the user to their delivery Room.
    """

    user       = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name="customer_profile",
        limit_choices_to={"role": User.Role.CUSTOMER},
    )
    room       = models.ForeignKey(
        Room,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="customers",
    )
    phone      = models.CharField(max_length=15, blank=True, default="")
    address    = models.TextField(blank=True, default="")
    total_debit = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=0.00,
        help_text="Current unpaid debit amount for this customer."
    )
    referral_code = models.CharField(
        max_length=12,
        unique=True,
        blank=True,
        null=True,
        help_text="Unique referral code assigned to customer."
    )
    referred_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="referrals",
        help_text="User who referred this customer."
    )
    has_used_referral_discount = models.BooleanField(
        default=False,
        help_text="Whether this customer has used their initial referral discount."
    )
    referral_discount_credits = models.PositiveIntegerField(
        default=0,
        help_text="Number of 50% referral discount credits available."
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name        = "Customer Profile"
        verbose_name_plural = "Customer Profiles"
        ordering            = ["-updated_at"]

    def __str__(self):
        room_info = self.room.name if self.room else "No room assigned"
        return f"{self.user.username} → {room_info}"

    def save(self, *args, **kwargs):
        if not self.referral_code or not str(self.referral_code).strip():
            import random, string
            for _ in range(20):
                code = "MM" + "".join(random.choices(string.ascii_uppercase + string.digits, k=6))
                if not CustomerProfile.objects.filter(referral_code=code).exists():
                    self.referral_code = code
                    break
        super().save(*args, **kwargs)


# ─────────────────────────────────────────────
# 5. Order
# ─────────────────────────────────────────────

class Order(models.Model):
    """
    A tiffin order placed by a Customer.
    price_charged is snapshotted from the Group's base_price at order creation
    so that future price changes don't affect historical records.
    """

    class Status(models.TextChoices):
        PENDING    = "PENDING",    "Pending"
        DISPATCHED = "DISPATCHED", "Dispatched"
        REACHED    = "REACHED",    "Reached"
        CANCELLED  = "CANCELLED",  "Cancelled"

    class MealType(models.TextChoices):
        MORNING = "MORNING", "Morning Meal"
        EVENING = "EVENING", "Evening Meal"

    customer = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="orders",
        limit_choices_to={"role": User.Role.CUSTOMER},
    )
    date   = models.DateField(default=timezone.localdate)
    meal_type = models.CharField(
        max_length=10,
        choices=MealType.choices,
        default=MealType.MORNING,
    )
    status = models.CharField(
        max_length=15,
        choices=Status.choices,
        default=Status.PENDING,
    )
    # Snapshot of the group/menu price at the time the order was placed
    price_charged = models.DecimalField(
        max_digits=8,
        decimal_places=2,
        help_text="Price (₹) inherited from the Daily Menu at order creation.",
    )
    extra_roti_qty = models.PositiveIntegerField(
        default=0,
        help_text="Number of extra rotis ordered.",
    )
    quantity = models.PositiveIntegerField(
        default=1,
        help_text="Number of tiffins ordered.",
    )
    extra_roti_price = models.DecimalField(
        max_digits=8,
        decimal_places=2,
        default=0,
        help_text="Snapshot of the price per extra roti from the Daily Menu.",
    )
    is_cancellable = models.BooleanField(
        default=True,
        help_text="Can be set to False once the order is dispatched.",
    )
    debit_paid = models.BooleanField(
        default=False,
        help_text="Has the cost of this order been cleared/paid?"
    )
    cleared_by = models.ForeignKey(
        "PaymentHistory",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="cleared_orders",
        help_text="The payment record that cleared this order's debit."
    )
    menu_details = models.TextField(
        blank=True,
        default="",
        help_text="Snapshot of menu items at the time of ordering."
    )
    delivery_otp = models.CharField(
        max_length=6,
        blank=True,
        default="",
        help_text="Unique 6-digit delivery OTP for order fulfillment."
    )
    is_referral_discount_applied = models.BooleanField(
        default=False,
        help_text="Was a 50% referral discount applied to this order?"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name        = "Order"
        verbose_name_plural = "Orders"
        ordering            = ["-date", "-created_at"]

    def __str__(self):
        return f"Order #{self.pk} – {self.customer.username} on {self.date} [{self.status}]"

    @property
    def total_price(self):
        return (self.price_charged * self.quantity) + (self.extra_roti_qty * self.extra_roti_price)

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._initial_status = getattr(self, "status", None)

    def save(self, *args, **kwargs):
        if not self.delivery_otp:
            import random
            self.delivery_otp = f"{random.randint(100000, 999999)}"

        if not self.pk:
            # First save: snapshot the price and menu items from the DailyMenu
            try:
                menu = DailyMenu.objects.get(date=self.date, meal_type=self.meal_type)
                base_price = menu.price
                self.extra_roti_price = menu.extra_roti_price

                # Check 50% referral discount eligibility
                try:
                    profile = getattr(self.customer, 'customer_profile', None)
                    if profile and not self.is_referral_discount_applied:
                        if profile.referred_by and not profile.has_used_referral_discount:
                            profile.has_used_referral_discount = True
                            profile.save(update_fields=['has_used_referral_discount'])

                            # Reward referrer X with 1 credit when referred customer Y orders 1st meal
                            try:
                                referrer_prof = CustomerProfile.objects.filter(user=profile.referred_by).first()
                                if referrer_prof:
                                    referrer_prof.referral_discount_credits += 1
                                    referrer_prof.save(update_fields=['referral_discount_credits'])
                            except Exception as ref_err:
                                logging.getLogger(__name__).error(f"Error crediting referrer: {ref_err}")

                        # Check if customer has earned discount credits to apply 50% OFF
                        if profile.referral_discount_credits > 0 and not self.is_referral_discount_applied:
                            from decimal import Decimal, ROUND_HALF_UP
                            base_price = (base_price * Decimal("0.50")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
                            self.is_referral_discount_applied = True
                            profile.referral_discount_credits -= 1
                            profile.save(update_fields=['referral_discount_credits'])
                except Exception as err:
                    import logging
                    logging.getLogger(__name__).error(f"Referral discount calculation error: {err}")

                self.price_charged = base_price

                items = []
                if menu.main_course_display and menu.main_course_display != "-":
                    items.append(f"Main: {menu.main_course_display}")
                if menu.bread_display and menu.bread_display != "-":
                    items.append(f"Bread: {menu.bread_display}")
                if menu.rice_display and menu.rice_display != "-":
                    items.append(f"Rice: {menu.rice_display}")
                if menu.dal_display and menu.dal_display != "-":
                    items.append(f"Dal: {menu.dal_display}")
                if menu.starter:
                    items.append(f"Starters: {', '.join(menu.starter)}")
                if menu.beverage:
                    items.append(f"Beverages: {', '.join(menu.beverage)}")
                if menu.dessert:
                    items.append(f"Desserts: {', '.join(menu.dessert)}")
                
                details_text = " | ".join(items)
                if self.is_referral_discount_applied:
                    details_text = f"🎉 50% Referral Discount Applied! | {details_text}" if details_text else "🎉 50% Referral Discount Applied!"
                self.menu_details = details_text

            except DailyMenu.DoesNotExist:
                from decimal import Decimal
                self.price_charged = getattr(self, "price_charged", Decimal("0.00")) or Decimal("0.00")
                self.extra_roti_price = getattr(self, "extra_roti_price", Decimal("0.00")) or Decimal("0.00")

        # Auto-mark non-cancellable when dispatched or reached
        if self.status in (self.Status.DISPATCHED, self.Status.REACHED):
            self.is_cancellable = False

        super().save(*args, **kwargs)


# ─────────────────────────────────────────────
# 6. ChatMessage
# ─────────────────────────────────────────────

class ChatMessage(models.Model):
    """
    A single chat message between a Customer and an Admin.
    Used for in-app support / communication.

    If order_request is set, this message is a Late Order Request card
    and the frontend will render Accept / Reject buttons instead of plain text.
    """

    # The person who sent the message (Customer or Admin)
    sender = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="sent_messages",
    )
    # The other party in the conversation
    receiver = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="received_messages",
    )
    message_text = models.TextField()
    timestamp    = models.DateTimeField(default=timezone.now)
    is_read      = models.BooleanField(default=False)

    # Optional link to an OrderRequest — set when the message is a late order request card
    order_request = models.ForeignKey(
        "OrderRequest",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="chat_messages",
    )

    class Meta:
        verbose_name        = "Chat Message"
        verbose_name_plural = "Chat Messages"
        ordering            = ["timestamp"]

    def __str__(self):
        read_status = "✓" if self.is_read else "○"
        return (
            f"[{read_status}] {self.sender.username} → {self.receiver.username} "
            f"at {self.timestamp:%Y-%m-%d %H:%M}"
        )


# ─────────────────────────────────────────────
# 7. DailyMenu
# ─────────────────────────────────────────────

class DailyMenu(models.Model):
    """
    Admin-published daily menu for morning or evening tiffin slot.
    One record per (date, meal_type) — enforced via unique_together.

    Single-select fields (main_course, rice, dal) support a preset value
    OR a free-text custom value stored in the companion *_custom field.
    When *_custom is non-empty it takes precedence for display.
    """

    class MealType(models.TextChoices):
        MORNING = "MORNING", "Morning Meal"
        EVENING = "EVENING", "Evening Meal"

    # ── Preset choice lists (stored as constants for re-use in serializer) ──
    MAIN_COURSE_CHOICES = [
        ("none",            "-"),
        ("shahi_paneer",    "Shahi Paneer"),
        ("bhida_shaak",     "Bhida Nu Shaak"),
        ("bataka_shaak",    "Bataka Nu Shaak"),
        ("sev_tamatar",     "Sev Tamatar"),
        ("tuver_ringer",    "Tuver Ringer"),
        ("dudhi_shaak",     "Dudhi Nu Shaak"),
        ("gawar_shaak",     "Gawar Nu Shaak"),
        ("other",           "Other (Custom)"),
    ]

    BREAD_CHOICES = [
        ("none",         "-"),
        ("roti",         "Roti"),
        ("butter_roti",  "Butter Roti"),
        ("thepala",      "Thepala"),
        ("other",        "Other (Custom)"),
    ]

    RICE_CHOICES = [
        ("none",        "-"),
        ("veg_pulav",   "Veg Pulav"),
        ("biryani",     "Biryani"),
        ("khichdi",     "Khichdi"),
        ("jeera_rice",  "Jeera Rice"),
        ("plain_rice",  "Plain Rice"),
        ("other",       "Other (Custom)"),
    ]

    DAL_CHOICES = [
        ("none",      "-"),
        ("dal",       "Dal"),
        ("dal_makhni","Dal Makhni"),
        ("mung_dal",  "Mung Dal"),
        ("mix_dal",   "Mix Dal"),
        ("other",     "Other (Custom)"),
    ]

    STARTER_OPTIONS  = ["Green Salad","Roasted Papad","Masala Papad","Sprouts Salad"]
    BEVERAGE_OPTIONS = ["Masala Chaas","Mango Ras","Sweet Lassi","Mango Lassi","Jaljeera"]
    DESSERT_OPTIONS  = ["Rasmalai","Moong Dal Halwa","Gajar Halwa","Shrikhand","Ice Cream"]

    # ── Core fields ─────────────────────────────────────────────────────────
    meal_type  = models.CharField(max_length=10, choices=MealType.choices)
    date       = models.DateField(default=timezone.localdate)
    price      = models.DecimalField(
        max_digits=8, decimal_places=2, default=0,
        help_text="Price (₹) for this meal slot today.",
    )
    extra_roti_price = models.DecimalField(
        max_digits=8, decimal_places=2, default=0,
        help_text="Price (₹) per extra roti.",
    )
    is_active  = models.BooleanField(default=True, help_text="Publish / hide this menu.")
    cut_off_time = models.TimeField(
        null=True,
        blank=True,
        help_text="Time-of-day after which normal orders are blocked (HH:MM). Leave blank for no cut-off.",
    )
    cancellation_cut_off_time = models.TimeField(
        null=True,
        blank=True,
        help_text="Time-of-day after which order cancellation is blocked (HH:MM). Leave blank for no cutoff.",
    )
    cancellation_reason = models.TextField(
        blank=True,
        default="",
        help_text="Reason for cancelling the menu (shown to customers)."
    )

    # ── Single-select with custom override ──────────────────────────────────
    main_course        = models.CharField(max_length=30, choices=MAIN_COURSE_CHOICES, default="shahi_paneer")
    main_course_custom = models.CharField(max_length=200, blank=True, default="")

    bread              = models.CharField(max_length=30, choices=BREAD_CHOICES, default="roti")
    bread_custom       = models.CharField(max_length=200, blank=True, default="")

    rice               = models.CharField(max_length=20, choices=RICE_CHOICES, default="plain_rice")
    rice_custom        = models.CharField(max_length=200, blank=True, default="")

    dal                = models.CharField(max_length=20, choices=DAL_CHOICES, default="dal")
    dal_custom         = models.CharField(max_length=200, blank=True, default="")

    # ── Multi-select stored as JSON arrays ───────────────────────────────────
    starter   = models.JSONField(default=list, blank=True, help_text="List of selected starters.")
    beverage  = models.JSONField(default=list, blank=True, help_text="List of selected beverages.")
    dessert   = models.JSONField(default=list, blank=True, help_text="List of selected desserts.")

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name        = "Daily Menu"
        verbose_name_plural = "Daily Menus"
        ordering            = ["-date", "meal_type"]
        unique_together     = [("date", "meal_type")]   # One slot per day

    def __str__(self):
        return f"{self.get_meal_type_display()} — {self.date} (₹{self.price})"

    # ── Helpers ──────────────────────────────────────────────────────────────
    @property
    def main_course_display(self):
        return self.main_course_custom or self.get_main_course_display()

    @property
    def bread_display(self):
        return self.bread_custom or self.get_bread_display()

    @property
    def rice_display(self):
        return self.rice_custom or self.get_rice_display()

    @property
    def dal_display(self):
        return self.dal_custom or self.get_dal_display()


# ─────────────────────────────────────────────
# 8. PaymentHistory
# ─────────────────────────────────────────────

class PaymentHistory(models.Model):
    """
    Records payment histories (partial or complete) for Customer debits.
    """

    class PaymentType(models.TextChoices):
        PARTIAL  = "PARTIAL",  "Partial Payment"
        COMPLETE = "COMPLETE", "Complete Payment"

    customer = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="payments",
        limit_choices_to={"role": User.Role.CUSTOMER},
    )
    date = models.DateTimeField(default=timezone.now)
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    remaining_debit = models.DecimalField(max_digits=10, decimal_places=2)
    payment_type = models.CharField(
        max_length=20,
        choices=PaymentType.choices,
        default=PaymentType.PARTIAL,
    )
    recorded_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        related_name="recorded_payments",
        limit_choices_to={"role": User.Role.ADMIN},
    )
    is_settled = models.BooleanField(
        default=False,
        help_text="Has this payment been marked as settled during a complete payment?"
    )
    settled_by = models.ForeignKey(
        "self",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="settled_payments",
        help_text="The complete payment record that settled this partial payment."
    )

    class Meta:
        verbose_name        = "Payment History"
        verbose_name_plural = "Payment Histories"
        ordering            = ["-date"]

    def __str__(self):
        return f"Payment of ₹{self.amount} for {self.customer.username} on {self.date}"


# ─────────────────────────────────────────────
# 9. DebitReminder
# ─────────────────────────────────────────────

class DebitReminder(models.Model):
    """
    Sends a payment reminder that popup on customer login.
    """

    customer = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="debit_reminders",
        limit_choices_to={"role": User.Role.CUSTOMER},
    )
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    created_at = models.DateTimeField(auto_now_add=True)
    is_dismissed = models.BooleanField(default=False)

    class Meta:
        verbose_name        = "Debit Reminder"
        verbose_name_plural = "Debit Reminders"
        ordering            = ["-created_at"]

    def __str__(self):
        return f"Reminder for ₹{self.amount} to {self.customer.username}"


# ─────────────────────────────────────────────
# 10. OrderRequest  (late-order via chat)
# ─────────────────────────────────────────────

class OrderRequest(models.Model):
    """
    A late-order request submitted by a Customer through the Chat Hub.

    When the regular order cutoff has passed, a customer can send a
    request to the admin. The admin sees it as an actionable card in
    AdminChatHub and can Accept (creates the Order) or Reject (sends
    a decline message back to the customer).
    """

    class Status(models.TextChoices):
        PENDING  = "PENDING",  "Pending"
        ACCEPTED = "ACCEPTED", "Accepted"
        REJECTED = "REJECTED", "Rejected"

    customer = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="order_requests",
        limit_choices_to={"role": User.Role.CUSTOMER},
    )
    meal_type = models.CharField(
        max_length=10,
        choices=Order.MealType.choices,
    )
    date = models.DateField(default=timezone.localdate)
    quantity = models.PositiveIntegerField(
        default=1,
        help_text="Number of tiffins requested.",
    )
    extra_roti_qty = models.PositiveIntegerField(
        default=0,
        help_text="Extra rotis requested.",
    )
    note = models.TextField(
        blank=True,
        default="",
        help_text="Optional message from the customer to the admin.",
    )
    status = models.CharField(
        max_length=10,
        choices=Status.choices,
        default=Status.PENDING,
    )
    # Set after admin accepts — points to the created Order
    created_order = models.OneToOneField(
        Order,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="from_order_request",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name        = "Order Request"
        verbose_name_plural = "Order Requests"
        ordering            = ["-created_at"]

    def __str__(self):
        return (
            f"OrderRequest #{self.pk} – {self.customer.username} "
            f"{self.meal_type} {self.date} [{self.status}]"
        )


# ─────────────────────────────────────────────
# 11. Notification
# ─────────────────────────────────────────────

class Notification(models.Model):
    """
    Stores system notifications for admins and users.
    Categories: ORDER, CHAT, SYSTEM
    """
    class Category(models.TextChoices):
        ORDER  = "ORDER",  "Order"
        CHAT   = "CHAT",   "Chat"
        SYSTEM = "SYSTEM", "System"

    recipient = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="notifications",
        help_text="Recipient user. If null, broadcast to all admin users.",
    )
    title = models.CharField(max_length=255)
    message = models.TextField()
    category = models.CharField(
        max_length=20,
        choices=Category.choices,
        default=Category.ORDER,
    )
    link_tab = models.CharField(
        max_length=50,
        blank=True,
        default="",
        help_text="Target tab in admin dashboard (e.g. orders, chat, subscribers).",
    )
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name        = "Notification"
        verbose_name_plural = "Notifications"
        ordering            = ["-created_at"]

    def __str__(self):
        read_status = "Read" if self.is_read else "Unread"
        return f"[{self.category}] {self.title} ({read_status})"

