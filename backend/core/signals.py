"""
core/signals.py
===============
Django Signals for the Tiffin Management System.

Signal handlers:
  - broadcast_order_status_update: Fired whenever an Order is saved.
    If the status changed, broadcasts a WebSocket event to the
    "live_dashboard" Channels group so the frontend updates instantly
    without polling the REST API.
"""

import logging
from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.db.models.signals import post_save, post_delete
from django.dispatch import receiver
from django.db import transaction

from django.core.mail import send_mail
from django.conf import settings

logger = logging.getLogger(__name__)

# The group name must match LiveDashboardConsumer.DASHBOARD_GROUP
DASHBOARD_GROUP = "live_dashboard"


def send_order_dispatched_email(order):
    """
    Sends an email notification to the customer when their order is DISPATCHED by admin.
    Non-blocking exception handling to ensure zero HTTP 500 errors.
    """
    try:
        if not order or not order.customer:
            return

        recipient_email = getattr(order.customer, "email", "").strip()
        if not recipient_email:
            logger.info("send_order_dispatched_email: Customer %s has no email address configured. Skipping email.", order.customer.username)
            return

        from_email = getattr(settings, "DEFAULT_FROM_EMAIL", "MealMate Super Admin <support.mealmate.team@gmail.com>")
        meal_name = order.get_meal_type_display() if hasattr(order, "get_meal_type_display") else order.meal_type

        address_str = ""
        try:
            profile = getattr(order.customer, "customer_profile", None)
            if profile:
                room_name = profile.room.name if profile.room else ""
                group_name = profile.room.group.name if profile.room and profile.room.group else ""
                loc = f"{room_name} ({group_name})" if room_name else profile.address
                if loc:
                    address_str = loc
        except Exception:
            address_str = ""

        subject = f"🚚 MealMate Order #{order.pk} Dispatched - Out for Delivery!"
        message_text = (
            f"Hello {order.customer.first_name or order.customer.username},\n\n"
            f"Great news! Your {meal_name} (Order #{order.pk}) has been dispatched and is currently out for delivery.\n\n"
            f"Delivery Security OTP: {order.delivery_otp}\n"
            f"Please share this 6-digit OTP with your delivery executive when your meal arrives.\n\n"
            f"Order Details:\n"
            f"- Order ID: #{order.pk}\n"
            f"- Meal Type: {meal_name}\n"
            f"- Date: {order.date}\n"
            f"{f'- Delivery Location: {address_str}' if address_str else ''}\n\n"
            f"Thank you for choosing MealMate!\n"
            f"- MealMate Team"
        )

        html_message = f"""
        <div style="font-family: Arial, sans-serif; max-width: 580px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 16px; padding: 24px; background: #ffffff;">
          <div style="text-align: center; border-bottom: 2px solid #ea580c; padding-bottom: 16px; margin-bottom: 20px;">
            <h2 style="color: #ea580c; margin: 0;">MealMate Smart Tiffin System</h2>
            <span style="font-size: 13px; color: #64748b; font-weight: 600;">Order Status Update</span>
          </div>
          <h3 style="color: #1e293b; margin-top: 0;">Your Meal is Out for Delivery! 🚚</h3>
          <p style="font-size: 14px; color: #334155;">Hello <strong>{order.customer.first_name or order.customer.username}</strong>,</p>
          <p style="font-size: 14px; color: #334155;">Your <strong>{meal_name}</strong> (Order <strong>#{order.pk}</strong>) has been dispatched by our admin team and is on its way to you.</p>
          
          <div style="text-align: center; margin: 24px 0; background: #fff7ed; border: 2px dashed #f97316; border-radius: 12px; padding: 16px;">
            <span style="font-size: 12px; text-transform: uppercase; letter-spacing: 1px; color: #c2410c; font-weight: 700; display: block; margin-bottom: 4px;">Delivery Security OTP</span>
            <span style="font-size: 32px; font-weight: 800; letter-spacing: 6px; color: #ea580c;">{order.delivery_otp}</span>
            <span style="font-size: 12px; color: #9a3412; display: block; margin-top: 6px;">Give this 6-digit OTP to your delivery executive upon arrival.</span>
          </div>

          <div style="background: #f8fafc; border-radius: 10px; padding: 14px; margin-bottom: 20px; font-size: 13px; color: #475569;">
            <p style="margin: 4px 0;"><strong>Order ID:</strong> #{order.pk}</p>
            <p style="margin: 4px 0;"><strong>Meal Type:</strong> {meal_name}</p>
            <p style="margin: 4px 0;"><strong>Date:</strong> {order.date}</p>
            {"<p style='margin: 4px 0;'><strong>Delivery Address:</strong> " + address_str + "</p>" if address_str else ""}
          </div>

          <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
          <p style="font-size: 12px; color: #94a3b8; text-align: center; margin: 0;">Sent by MealMate Super Admin (support.mealmate.team@gmail.com)</p>
        </div>
        """

        send_mail(
            subject=subject,
            message=message_text,
            from_email=from_email,
            recipient_list=[recipient_email],
            html_message=html_message,
            fail_silently=True,
        )
        logger.info("send_order_dispatched_email: Dispatched email sent successfully to %s for order #%s", recipient_email, order.pk)
    except Exception as e:
        logger.error("send_order_dispatched_email: Error sending email for order #%s: %s", getattr(order, "pk", "?"), e)


def send_order_delivered_email(order):
    """
    Sends an email notification with a complete Meal Receipt to the customer when order is marked REACHED / Delivered.
    Non-blocking exception handling to ensure zero HTTP 500 errors.
    """
    try:
        if not order or not order.customer:
            return

        recipient_email = getattr(order.customer, "email", "").strip()
        if not recipient_email:
            logger.info("send_order_delivered_email: Customer %s has no email address configured. Skipping email.", order.customer.username)
            return

        from_email = getattr(settings, "DEFAULT_FROM_EMAIL", "MealMate Super Admin <support.mealmate.team@gmail.com>")
        meal_name = order.get_meal_type_display() if hasattr(order, "get_meal_type_display") else order.meal_type

        address_str = ""
        try:
            profile = getattr(order.customer, "customer_profile", None)
            if profile:
                room_name = profile.room.name if profile.room else ""
                group_name = profile.room.group.name if profile.room and profile.room.group else ""
                loc = f"{room_name} ({group_name})" if room_name else profile.address
                if loc:
                    address_str = loc
        except Exception:
            address_str = ""

        tiffin_total = (order.price_charged or 0) * (order.quantity or 1)
        extra_roti_total = (order.extra_roti_price or 0) * (order.extra_roti_qty or 0)
        grand_total = order.total_price

        subject = f"✅ MealMate Order #{order.pk} Delivered & Meal Receipt"
        message_text = (
            f"Hello {order.customer.first_name or order.customer.username},\n\n"
            f"Your {meal_name} (Order #{order.pk}) has been successfully delivered!\n\n"
            f"--- MEAL RECEIPT ---\n"
            f"Order ID: #{order.pk}\n"
            f"Date: {order.date}\n"
            f"Meal: {meal_name}\n"
            f"Menu Details: {order.menu_details or 'Standard Meal'}\n"
            f"Tiffin Quantity: {order.quantity} x ₹{order.price_charged} = ₹{tiffin_total}\n"
            f"{f'Extra Rotis: {order.extra_roti_qty} x ₹{order.extra_roti_price} = ₹{extra_roti_total}' if order.extra_roti_qty > 0 else ''}\n"
            f"Total Amount Charged: ₹{grand_total}\n"
            f"Status: DELIVERED\n\n"
            f"We hope you enjoy your meal!\n"
            f"- MealMate Team"
        )

        html_message = f"""
        <div style="font-family: Arial, sans-serif; max-width: 580px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 16px; padding: 24px; background: #ffffff;">
          <div style="text-align: center; border-bottom: 2px solid #16a34a; padding-bottom: 16px; margin-bottom: 20px;">
            <h2 style="color: #16a34a; margin: 0;">MealMate Smart Tiffin System</h2>
            <span style="font-size: 13px; color: #64748b; font-weight: 600;">Official Meal Receipt</span>
          </div>
          <h3 style="color: #15803d; margin-top: 0;">Order Delivered Successfully! 🎉</h3>
          <p style="font-size: 14px; color: #334155;">Hello <strong>{order.customer.first_name or order.customer.username}</strong>,</p>
          <p style="font-size: 14px; color: #334155;">Your <strong>{meal_name}</strong> (Order <strong>#{order.pk}</strong>) has been delivered. Here is your official order receipt:</p>

          <table style="width: 100%; border-collapse: collapse; margin: 20px 0; font-size: 13px; color: #334155;">
            <thead>
              <tr style="background: #f1f5f9; text-align: left;">
                <th style="padding: 10px; border-bottom: 2px solid #cbd5e1;">Item / Description</th>
                <th style="padding: 10px; border-bottom: 2px solid #cbd5e1; text-align: center;">Qty</th>
                <th style="padding: 10px; border-bottom: 2px solid #cbd5e1; text-align: right;">Price</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style="padding: 10px; border-bottom: 1px solid #e2e8f0;">
                  <strong>{meal_name}</strong><br/>
                  <span style="font-size: 11px; color: #64748b;">{order.menu_details or 'Standard Tiffin Meal'}</span>
                </td>
                <td style="padding: 10px; border-bottom: 1px solid #e2e8f0; text-align: center;">{order.quantity}</td>
                <td style="padding: 10px; border-bottom: 1px solid #e2e8f0; text-align: right;">₹{tiffin_total}</td>
              </tr>
              {"<tr><td style='padding: 10px; border-bottom: 1px solid #e2e8f0;'>Extra Rotis</td><td style='padding: 10px; border-bottom: 1px solid #e2e8f0; text-align: center;'>" + str(order.extra_roti_qty) + "</td><td style='padding: 10px; border-bottom: 1px solid #e2e8f0; text-align: right;'>₹" + str(extra_roti_total) + "</td></tr>" if order.extra_roti_qty > 0 else ""}
              <tr style="background: #f8fafc; font-weight: bold;">
                <td colspan="2" style="padding: 12px 10px; border-top: 2px solid #cbd5e1;">Total Amount Charged</td>
                <td style="padding: 12px 10px; border-top: 2px solid #cbd5e1; text-align: right; color: #16a34a; font-size: 16px;">₹{grand_total}</td>
              </tr>
            </tbody>
          </table>

          <div style="background: #f8fafc; border-radius: 10px; padding: 14px; margin-bottom: 20px; font-size: 13px; color: #475569;">
            <p style="margin: 4px 0;"><strong>Order Status:</strong> <span style="color: #16a34a; font-weight: 700;">DELIVERED</span></p>
            <p style="margin: 4px 0;"><strong>Delivery Date:</strong> {order.date}</p>
            {"<p style='margin: 4px 0;'><strong>Delivery Location:</strong> " + address_str + "</p>" if address_str else ""}
          </div>

          <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
          <p style="font-size: 12px; color: #94a3b8; text-align: center; margin: 0;">Sent by MealMate Super Admin (support.mealmate.team@gmail.com)</p>
        </div>
        """

        send_mail(
            subject=subject,
            message=message_text,
            from_email=from_email,
            recipient_list=[recipient_email],
            html_message=html_message,
            fail_silently=True,
        )
        logger.info("send_order_delivered_email: Delivered receipt email sent successfully to %s for order #%s", recipient_email, order.pk)
    except Exception as e:
        logger.error("send_order_delivered_email: Error sending email for order #%s: %s", getattr(order, "pk", "?"), e)


@receiver(post_save, sender="core.Order")
def broadcast_order_status_update(sender, instance, created, **kwargs):
    """
    Triggered every time an Order is saved (created or updated).
    Broadcasts the new order status to the 'live_dashboard' channel group,
    generates appropriate notifications, and dispatches customer emails on DISPATCHED / REACHED status.
    """
    initial_status = getattr(instance, "_initial_status", None)
    status_changed = created or (initial_status != instance.status)

    try:
        customer_username = instance.customer.username if instance.customer else "unknown"
    except Exception:
        customer_username = "unknown"

    if created:
        try:
            from .models import Notification
            meal_name = instance.get_meal_type_display() if hasattr(instance, "get_meal_type_display") else instance.meal_type
            total_price = getattr(instance, "total_price", 0)
            Notification.objects.create(
                recipient=None,
                title="New Order Received",
                message=f"New order #{instance.pk} placed by {customer_username} ({meal_name}) for ₹{total_price}.",
                category="ORDER",
                link_tab="orders",
            )
        except Exception as e:
            logger.error("Failed to create Order Creation Notification: %s", e)

    elif instance.status == "REACHED":
        try:
            from .models import Notification
            meal_name = instance.get_meal_type_display() if hasattr(instance, "get_meal_type_display") else instance.meal_type
            # Admin Notification
            Notification.objects.create(
                recipient=None,
                title="Tiffin Delivered",
                message=f"Order #{instance.pk} for {customer_username} ({meal_name}) has reached customer.",
                category="ORDER",
                link_tab="orders",
            )
            # Customer Notification
            if instance.customer:
                Notification.objects.create(
                    recipient=instance.customer,
                    title="Tiffin Delivered",
                    message=f"Your {meal_name} (Order #{instance.pk}) has reached!",
                    category="ORDER",
                    link_tab="",
                )
        except Exception as e:
            logger.error("Failed to create Reached Order Notification: %s", e)

        # Trigger Delivered & Receipt Email on status change
        if status_changed:
            send_order_delivered_email(instance)

    elif instance.status == "DISPATCHED":
        try:
            from .models import Notification
            meal_name = instance.get_meal_type_display() if hasattr(instance, "get_meal_type_display") else instance.meal_type
            if instance.customer:
                Notification.objects.create(
                    recipient=instance.customer,
                    title="Order Dispatched",
                    message=f"Your {meal_name} (Order #{instance.pk}) is out for delivery!",
                    category="ORDER",
                    link_tab="",
                )
        except Exception as e:
            logger.error("Failed to create Dispatched Order Notification: %s", e)

        # Trigger Dispatched Email on status change
        if status_changed:
            send_order_dispatched_email(instance)

    channel_layer = get_channel_layer()

    if channel_layer is None:
        logger.warning(
            "broadcast_order_status_update: no channel layer configured. "
            "WebSocket broadcast skipped."
        )
        return

    try:
        customer_username = instance.customer.username
    except Exception:
        customer_username = "unknown"

    event = {
        "type":           "order.status.update",  # maps to LiveDashboardConsumer.order_status_update
        "order_id":       instance.pk,
        "status":         instance.status,
        "is_cancellable": instance.is_cancellable,
        "customer":       customer_username,
        "updated_at":     instance.updated_at.isoformat() if instance.updated_at else None,
        "created":        created,
    }

    try:
        async_to_sync(channel_layer.group_send)(DASHBOARD_GROUP, event)
        logger.info(
            "broadcast_order_status_update: order #%s → status=%s broadcast to %s",
            instance.pk,
            instance.status,
            DASHBOARD_GROUP,
        )
    except Exception as exc:
        # Never crash the request if the broadcast fails
        logger.error(
            "broadcast_order_status_update: failed to broadcast order #%s: %s",
            instance.pk,
            exc,
        )


@receiver(post_delete, sender="core.Order")
def broadcast_order_deleted(sender, instance, **kwargs):
    """
    Triggered every time an Order is deleted (cancelled).

    Broadcasts the order deletion event to the 'live_dashboard' channel group.
    """
    channel_layer = get_channel_layer()

    if channel_layer is None:
        return

    event = {
        "type":     "order.deleted",  # maps to LiveDashboardConsumer.order_deleted
        "order_id": instance.pk,
    }

    try:
        async_to_sync(channel_layer.group_send)(DASHBOARD_GROUP, event)
        logger.info(
            "broadcast_order_deleted: order #%s deletion broadcast to %s",
            instance.pk,
            DASHBOARD_GROUP,
        )
    except Exception as exc:
        logger.error(
            "broadcast_order_deleted: failed to broadcast order deletion #%s: %s",
            instance.pk,
            exc,
        )


# ─────────────────────────────────────────────
# Debit Recalculation & Signals
# ─────────────────────────────────────────────

from django.db.models import Sum

from decimal import Decimal

def recalculate_customer_debit(customer_user):
    """
    Recalculate and update the total_debit on CustomerProfile.
    """
    from .models import CustomerProfile, Order, PaymentHistory

    profile, _ = CustomerProfile.objects.get_or_create(user=customer_user)

    # Sum of all unpaid REACHED orders
    # Cost = (price_charged * quantity) + (extra_roti_price * extra_roti_qty)
    unpaid_orders = Order.objects.filter(
        customer=customer_user, 
        debit_paid=False, 
        status=Order.Status.REACHED
    )
    total_order_cost = Decimal('0.00')
    for order in unpaid_orders:
        cost = (Decimal(str(order.price_charged)) * Decimal(str(order.quantity))) + (Decimal(str(order.extra_roti_price)) * Decimal(str(order.extra_roti_qty)))
        total_order_cost += cost

    # Sum of all unapplied payments
    unapplied_payments = PaymentHistory.objects.filter(customer=customer_user, is_settled=False)
    total_payment_amount = Decimal(str(unapplied_payments.aggregate(total=Sum('amount'))['total'] or 0))

    # Calculate remaining debit
    new_debit = total_order_cost - total_payment_amount

    if new_debit <= 0 and total_order_cost > 0:
        unpaid_orders.update(debit_paid=True)
        unapplied_payments.update(is_settled=True)
        new_debit = Decimal('0.00')
    elif new_debit < 0:
        new_debit = Decimal('0.00')

    profile.total_debit = new_debit
    profile.save(update_fields=['total_debit', 'updated_at'])
    return new_debit


def broadcast_payment_update():
    """
    Broadcasts a WebSocket message to DASHBOARD_GROUP when a payment log changes.
    """
    channel_layer = get_channel_layer()
    if channel_layer is None:
        return
    event = {
        "type": "payment.update",  # maps to LiveDashboardConsumer.payment_update
    }
    try:
        async_to_sync(channel_layer.group_send)(DASHBOARD_GROUP, event)
        logger.info("broadcast_payment_update: payment update broadcasted to %s", DASHBOARD_GROUP)
    except Exception as exc:
        logger.error("broadcast_payment_update: failed to broadcast payment update: %s", exc)


@receiver(post_save, sender="core.Order")
@receiver(post_delete, sender="core.Order")
def handle_order_debit_change(sender, instance, **kwargs):
    """
    Triggered when an Order is created, updated, or deleted.
    """
    if instance.customer:
        try:
            recalculate_customer_debit(instance.customer)
        except Exception as e:
            logger.error("Error recalculating debit on order save/delete: %s", e)


@receiver(post_save, sender="core.PaymentHistory")
@receiver(post_delete, sender="core.PaymentHistory")
def handle_payment_debit_change(sender, instance, **kwargs):
    """
    Triggered when a PaymentHistory record is created, updated, or deleted.
    """
    if instance.customer:
        try:
            recalculate_customer_debit(instance.customer)
            broadcast_payment_update()
        except Exception as e:
            logger.error("Error recalculating debit/broadcasting on payment save/delete: %s", e)


@receiver(post_save, sender="core.User")
def create_customer_profile(sender, instance, created, **kwargs):
    """
    Ensure every customer user has a profile record automatically.
    """
    if created and instance.role == "CUSTOMER":
        from .models import CustomerProfile
        CustomerProfile.objects.get_or_create(user=instance)


# ─────────────────────────────────────────────
# Chat Notification Signal
# ─────────────────────────────────────────────

@receiver(post_save, sender="core.ChatMessage")
def broadcast_chat_notification(sender, instance, created, **kwargs):
    """
    Triggered every time a ChatMessage is created (via WS consumer OR REST API).

    Broadcasts a 'chat.notification' event to the 'live_dashboard' channel group
    so all connected admins are notified of new chat messages in real time —
    regardless of which customer conversation they currently have open.

    Uses transaction.on_commit to ensure the database record is fully committed
    before the notification is sent, preventing race conditions where the admin's
    subsequent REST GET request misses the new message.
    """
    if not created:
        return

    channel_layer = get_channel_layer()
    if channel_layer is None:
        return

    try:
        # Identify the customer side of the conversation
        sender_user   = instance.sender
        receiver_user = instance.receiver

        is_sender_admin = (
            getattr(sender_user, 'is_admin_role', False) or
            getattr(sender_user, 'role', '') == 'ADMIN' or
            getattr(sender_user, 'is_superuser', False) or
            getattr(sender_user, 'is_staff', False)
        )
        customer_id     = receiver_user.id if is_sender_admin else sender_user.id

        try:
            from .models import Notification
            if is_sender_admin:
                sender_display = (
                    f"{sender_user.first_name} {sender_user.last_name}".strip()
                    if (sender_user.first_name or sender_user.last_name)
                    else (sender_user.username or "MealMate Support")
                )
                Notification.objects.create(
                    recipient=receiver_user,
                    title=f"New Message from {sender_display}",
                    message=instance.message_text[:120],
                    category="CHAT",
                    link_tab="chat",
                )
            else:
                Notification.objects.create(
                    recipient=None,
                    title=f"New Message from {sender_user.username}",
                    message=instance.message_text[:120],
                    category="CHAT",
                    link_tab="chat",
                )
        except Exception as e:
            logger.error("Failed to create Chat Notification: %s", e)

        event = {
            "type":            "chat.notification",   # → LiveDashboardConsumer.chat_notification
            "customer_id":     customer_id,
            "sender_id":       sender_user.id,
            "sender_name":     sender_user.username,
            "message_preview": instance.message_text[:120],
        }

        def send_broadcast():
            try:
                async_to_sync(channel_layer.group_send)(DASHBOARD_GROUP, event)
                logger.info(
                    "broadcast_chat_notification (on_commit): chat msg #%s (customer=%s) → %s",
                    instance.pk,
                    customer_id,
                    DASHBOARD_GROUP,
                )
            except Exception as e:
                logger.error("broadcast_chat_notification: failed to send commit broadcast: %s", e)

        transaction.on_commit(send_broadcast)

    except Exception as exc:
        logger.error(
            "broadcast_chat_notification: failed to setup commit broadcast for chat msg #%s: %s",
            instance.pk,
            exc,
        )


@receiver(post_save, sender="core.DailyMenu")
def broadcast_menu_published(sender, instance, created, **kwargs):
    """
    Triggered when a DailyMenu is created/published.
    Generates a notification for customers.
    """
    if instance.is_active:
        try:
            from .models import Notification
            meal_label = instance.get_meal_type_display() if hasattr(instance, "get_meal_type_display") else instance.meal_type
            Notification.objects.create(
                recipient=None,
                title="New Menu Published",
                message=f"Today's {meal_label} menu is now live. Order your meal before cut-off time!",
                category="SYSTEM",
                link_tab="menu",
            )
        except Exception as e:
            logger.error("Failed to create DailyMenu Notification: %s", e)


@receiver(post_save, sender="core.PaymentHistory")
def broadcast_payment_credited(sender, instance, created, **kwargs):
    """
    Triggered when a PaymentHistory is created.
    Notifies customer that funds have been credited.
    """
    if created and instance.customer:
        try:
            from .models import Notification
            Notification.objects.create(
                recipient=instance.customer,
                title="Payment Credited",
                message=f"₹{instance.amount:.2f} credited to your MealMate account by Admin. Thank you!",
                category="SYSTEM",
                link_tab="billing",
            )
        except Exception as e:
            logger.error("Failed to create Payment Notification: %s", e)


