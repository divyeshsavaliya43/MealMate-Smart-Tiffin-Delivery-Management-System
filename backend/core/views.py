"""
core/views.py
=============
DRF ViewSets for the Tiffin Management System.

ViewSets:
  - GroupViewSet          : CRUD for delivery areas (Admin only for writes)
  - RoomViewSet           : CRUD for rooms (Admin only for writes)
  - CustomerProfileViewSet: Customer manages their own profile; Admin sees all
  - OrderViewSet          : Order lifecycle with cancellation security rules
  - ChatMessageViewSet    : In-app messaging between Customer and Admin

Auth Views (function-based, JWT):
  - RegisterView          : Public customer registration
"""

import logging
import random
from decimal import Decimal
from django.conf import settings
from django.core.cache import cache
from django.core.mail import send_mail
from django.db.models import Q
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

logger = logging.getLogger(__name__)

from .models import ChatMessage, CustomerProfile, DailyMenu, Group, Order, OrderRequest, Room, User, PaymentHistory, DebitReminder, Notification
from .permissions import IsAdminOrReadOnly, IsAdminRole, IsOwnerOrAdmin
from .serializers import (
    ChatMessageSerializer,
    CustomerProfileSerializer,
    DailyMenuSerializer,
    GroupSerializer,
    OrderCreateSerializer,
    OrderRequestSerializer,
    OrderSerializer,
    OrderStatusUpdateSerializer,
    RoomSerializer,
    UserRegistrationSerializer,
    UserSerializer,
    PaymentHistorySerializer,
    NotificationSerializer,
)


# ─────────────────────────────────────────────
# Auth: Registration
# ─────────────────────────────────────────────

class RegisterView(APIView):
    """
    POST /api/auth/register/
    Public endpoint — creates a new Customer account.
    """

    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        serializer = UserRegistrationSerializer(data=request.data)
        if serializer.is_valid():
            user = serializer.save()
            return Response(
                {
                    "message": "Account created successfully.",
                    "user": UserSerializer(user).data,
                },
                status=status.HTTP_201_CREATED,
            )
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


# ─────────────────────────────────────────────
# Auth: Current User (me)
# ─────────────────────────────────────────────

class MeView(APIView):
    """
    GET /api/auth/me/
    Returns the currently authenticated user's details.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(UserSerializer(request.user).data)


# ─────────────────────────────────────────────
# Auth: Admin User lookup
# ─────────────────────────────────────────────

class AdminUserView(APIView):
    """
    GET /api/auth/admin/
    Returns the first admin user's basic info.
    Used by the frontend ChatPanel to get the admin's user ID
    for WebSocket room routing without hardcoding it.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request):
        admin = User.objects.filter(role=User.Role.ADMIN).order_by("id").first()
        if not admin:
            return Response(
                {"detail": "No admin user found."},
                status=status.HTTP_404_NOT_FOUND,
            )
        return Response(UserSerializer(admin).data)


# ─────────────────────────────────────────────
# Auth: Send Admin OTP for Credentials Change
# ─────────────────────────────────────────────

class SendAdminOTPView(APIView):
    """
    POST /api/auth/send-admin-otp/
    Public endpoint. Validates old admin credentials and sends a 6-digit OTP email.
    """
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        old_username = request.data.get("old_username", "").strip()
        old_password = request.data.get("old_password", "")

        if not old_username or not old_password:
            return Response(
                {"error": "Please provide your current admin username and password."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        admin = User.objects.filter(role=User.Role.ADMIN, username=old_username).first()
        if not admin or not admin.check_password(old_password):
            return Response(
                {"error": "Invalid current admin credentials. Please try again."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Generate 6-digit OTP
        otp_code = f"{random.randint(100000, 999999)}"
        cache_key = f"admin_otp_{old_username}"

        # Store in cache for 5 minutes (300 seconds)
        cache.set(cache_key, {"otp": otp_code, "username": old_username}, timeout=300)

        # Send Email
        target_email = getattr(settings, "TARGET_ADMIN_EMAIL", "vijapurakasimhussain@gmail.com")
        from_email = getattr(settings, "DEFAULT_FROM_EMAIL", "MealMate Super Admin <support.mealmate.team@gmail.com>")

        subject = "MealMate Admin Security - OTP for Admin Credentials Change"
        message_text = (
            f"MealMate Super Admin Security Alert\n\n"
            f"Your One-Time Password (OTP) to change your admin portal credentials is:\n\n"
            f"    {otp_code}\n\n"
            f"This OTP is valid for 5 minutes only.\n"
            f"Requested for Admin Username: {old_username}\n\n"
            f"If you did not request this change, please contact support immediately.\n\n"
            f"- MealMate Security Team"
        )
        html_message = f"""
        <div style="font-family: Arial, sans-serif; max-width: 540px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 16px; padding: 24px; background: #ffffff;">
          <div style="text-align: center; border-bottom: 2px solid #ea580c; padding-bottom: 16px; margin-bottom: 20px;">
            <h2 style="color: #ea580c; margin: 0;">MealMate Super Admin</h2>
            <span style="font-size: 13px; color: #64748b; font-weight: 600;">Security Authorization System</span>
          </div>
          <p style="font-size: 14px; color: #334155;">Hello Admin,</p>
          <p style="font-size: 14px; color: #334155;">You requested an OTP to change your admin portal credentials. Use the 6-digit OTP code below:</p>
          <div style="text-align: center; margin: 24px 0;">
            <span style="display: inline-block; background: #fff7ed; border: 2px dashed #f97316; border-radius: 12px; padding: 14px 28px; font-size: 32px; font-weight: 800; letter-spacing: 6px; color: #c2410c;">{otp_code}</span>
          </div>
          <p style="font-size: 13px; color: #dc2626; font-weight: 600; text-align: center;">⏱ This OTP will expire in 5 minutes.</p>
          <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
          <p style="font-size: 12px; color: #94a3b8; text-align: center; margin: 0;">Sent by MealMate Super Admin (support.mealmate.team@gmail.com)</p>
        </div>
        """

        try:
            send_mail(
                subject=subject,
                message=message_text,
                from_email=from_email,
                recipient_list=[target_email],
                html_message=html_message,
                fail_silently=False,
            )
            return Response({
                "status": "success",
                "message": f"OTP sent to admin email ({target_email}). Valid for 5 minutes.",
            })
        except Exception as e:
            logger.error("Failed to send OTP email: %s", e)
            return Response(
                {"error": f"Failed to send email: {str(e)}"},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )


# ─────────────────────────────────────────────
# Auth: Change Admin Credentials
# ─────────────────────────────────────────────

class ChangeAdminCredentialsView(APIView):
    """
    POST /api/auth/change-admin-credentials/
    Public endpoint. Validates OTP and updates admin username & password.
    """
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        old_username = request.data.get("old_username", "").strip()
        old_password = request.data.get("old_password", "")
        new_username = request.data.get("new_username", "").strip()
        new_password = request.data.get("new_password", "")
        otp_input    = request.data.get("otp", "").strip()

        if not old_username or not old_password or not new_username or not new_password or not otp_input:
            return Response(
                {"error": "All fields (old username, old password, new username, new password, OTP) are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if len(new_password) < 6:
            return Response(
                {"error": "New password must be at least 6 characters long."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Validate cached OTP
        cache_key = f"admin_otp_{old_username}"
        cached_data = cache.get(cache_key)

        if not cached_data or str(cached_data.get("otp")) != str(otp_input):
            return Response(
                {"error": "Invalid or expired OTP. Please request a new OTP."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        admin = User.objects.filter(role=User.Role.ADMIN, username=old_username).first()
        if not admin or not admin.check_password(old_password):
            return Response(
                {"error": "Old username or password does not match current admin account."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Check if new username is already taken by another user
        if User.objects.filter(username=new_username).exclude(pk=admin.pk).exists():
            return Response(
                {"error": f"Username '{new_username}' is already taken by another user."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Update credentials
        admin.username = new_username
        admin.set_password(new_password)
        admin.save()

        # Invalidate cached OTP
        cache.delete(cache_key)

        return Response({
            "status": "success",
            "message": "Admin credentials changed successfully! You can now log in with your new username and password.",
        })


# ─────────────────────────────────────────────
# Auth: Verify Admin Password (for DebitManagement)
# ─────────────────────────────────────────────

class VerifyAdminPasswordView(APIView):
    """
    POST /api/auth/verify-admin-password/
    Verifies if the submitted password matches the active admin password.
    """
    permission_classes = [AllowAny]

    def post(self, request):
        password = request.data.get("password", "")
        if not password:
            return Response({"error": "Password is required."}, status=status.HTTP_400_BAD_REQUEST)

        admin = None
        if request.user and request.user.is_authenticated and request.user.role == User.Role.ADMIN:
            admin = request.user
        else:
            admin = User.objects.filter(role=User.Role.ADMIN).first()

        if not admin or not admin.check_password(password):
            return Response({"error": "Incorrect admin password. Action unauthorized."}, status=status.HTTP_400_BAD_REQUEST)

        return Response({"valid": True, "message": "Password verified successfully."})



# ─────────────────────────────────────────────
# 1. GroupViewSet
# ─────────────────────────────────────────────

class GroupViewSet(viewsets.ModelViewSet):
    """
    CRUD for delivery Groups (areas).

    - Admins: full CRUD
    - Customers: read-only (can browse available groups/prices)
    """

    queryset           = Group.objects.all().order_by("name")
    serializer_class   = GroupSerializer
    permission_classes = [IsAuthenticated, IsAdminOrReadOnly]


# ─────────────────────────────────────────────
# 2. RoomViewSet
# ─────────────────────────────────────────────

class RoomViewSet(viewsets.ModelViewSet):
    """
    CRUD for Rooms inside a Group.

    - Admins: full CRUD
    - Customers: read-only

    Optional filter: GET /api/rooms/?group=<group_id>
    """

    serializer_class   = RoomSerializer
    permission_classes = [IsAuthenticated, IsAdminOrReadOnly]

    def get_queryset(self):
        qs = Room.objects.select_related("group").order_by("group__name", "name")
        group_id = self.request.query_params.get("group")
        if group_id:
            qs = qs.filter(group_id=group_id)
        return qs


# ─────────────────────────────────────────────
# 3. CustomerProfileViewSet
# ─────────────────────────────────────────────

class CustomerProfileViewSet(viewsets.ModelViewSet):
    """
    Manage customer profiles.

    - Admin : sees all profiles
    - Customer: sees and edits only their own profile
    """

    serializer_class   = CustomerProfileSerializer
    permission_classes = [IsAuthenticated, IsOwnerOrAdmin]
    pagination_class   = None

    def get_queryset(self):
        user = self.request.user
        if user.role == User.Role.ADMIN:
            return CustomerProfile.objects.select_related("user", "room__group").all().order_by("-updated_at")
        # Customers see only their own profile
        return CustomerProfile.objects.select_related("user", "room__group").filter(user=user).order_by("-updated_at")

    def perform_create(self, serializer):
        """Auto-assign the logged-in user as the profile owner."""
        serializer.save(user=self.request.user)

    @action(detail=False, methods=["get", "patch", "put"], url_path="me")
    def my_profile(self, request):
        """GET/PATCH /api/profiles/me/ — shortcut for the current customer's profile."""
        try:
            profile = CustomerProfile.objects.select_related("user", "room__group").get(
                user=request.user
            )
            if request.method in ["PATCH", "PUT"]:
                serializer = self.get_serializer(profile, data=request.data, partial=True)
                serializer.is_valid(raise_exception=True)
                serializer.save()
                return Response(CustomerProfileSerializer(profile).data)
            return Response(CustomerProfileSerializer(profile).data)
        except CustomerProfile.DoesNotExist:
            return Response(
                {"detail": "Profile not found. Please create one."},
                status=status.HTTP_404_NOT_FOUND,
            )

    @action(detail=True, methods=["get"], url_path="debit-details", permission_classes=[IsAuthenticated, IsAdminRole])
    def debit_details(self, request, pk=None):
        profile = self.get_object()
        customer_user = profile.user
        
        filter_type = request.query_params.get("filter_type", "all")
        
        # 1. Fetch unpaid orders
        orders_qs = Order.objects.filter(customer=customer_user, debit_paid=False)
        
        # Apply date filters
        today = timezone.localdate()
        if filter_type == "weekly":
            start_date = today - timezone.timedelta(days=7)
            orders_qs = orders_qs.filter(date__gte=start_date)
        elif filter_type == "monthly":
            start_date = today - timezone.timedelta(days=30)
            orders_qs = orders_qs.filter(date__gte=start_date)
            
        orders_qs = orders_qs.order_by("-date", "-created_at")
        
        # Structure the orders with menu details
        orders_data = []
        for order in orders_qs:
            # Calculate total cost of this order
            amount = (order.price_charged * order.quantity) + (order.extra_roti_price * order.extra_roti_qty)
            
            # Use snapshotted menu details from the order if present
            if order.menu_details:
                menu_details = order.menu_details
            else:
                menu_details = "N/A"
                try:
                    menu = DailyMenu.objects.filter(date=order.date, meal_type=order.meal_type).first()
                    if menu:
                        menu_items = []
                        if menu.main_course_display and menu.main_course_display != "-":
                            menu_items.append(f"Main: {menu.main_course_display}")
                        if menu.bread_display and menu.bread_display != "-":
                            menu_items.append(f"Bread: {menu.bread_display}")
                        if menu.rice_display and menu.rice_display != "-":
                            menu_items.append(f"Rice: {menu.rice_display}")
                        if menu.dal_display and menu.dal_display != "-":
                            menu_items.append(f"Dal: {menu.dal_display}")
                        if menu.starter:
                            menu_items.append(f"Starters: {', '.join(menu.starter)}")
                        if menu.beverage:
                            menu_items.append(f"Beverages: {', '.join(menu.beverage)}")
                        if menu.dessert:
                            menu_items.append(f"Desserts: {', '.join(menu.dessert)}")
                        menu_details = " | ".join(menu_items)
                except Exception:
                    menu_details = "No Menu Published"
                
            orders_data.append({
                "id": order.id,
                "date": order.date.strftime("%Y-%m-%d"),
                "meal_type": order.get_meal_type_display(),
                "price_charged": float(order.price_charged),
                "quantity": order.quantity,
                "extra_roti_qty": order.extra_roti_qty,
                "extra_roti_price": float(order.extra_roti_price),
                "amount": float(amount),
                "menu_details": menu_details
            })
            
        # 2. Fetch payment history
        payments_qs = PaymentHistory.objects.filter(customer=customer_user).order_by("-date")
        payments_serializer = PaymentHistorySerializer(payments_qs, many=True)
        
        return Response({
            "profile": CustomerProfileSerializer(profile).data,
            "orders": orders_data,
            "payments": payments_serializer.data,
            "total_debit": float(profile.total_debit)
        })

    @action(detail=True, methods=["post"], url_path="partial-payment", permission_classes=[IsAuthenticated, IsAdminRole])
    def partial_payment(self, request, pk=None):
        profile = self.get_object()
        customer_user = profile.user
        amount_str = request.data.get("amount")
        
        if not amount_str:
            return Response({"detail": "Amount is required."}, status=status.HTTP_400_BAD_REQUEST)
            
        try:
            amount = Decimal(str(amount_str))
        except Exception:
            return Response({"detail": "Invalid amount format."}, status=status.HTTP_400_BAD_REQUEST)
            
        if amount <= 0:
            return Response({"detail": "Amount must be greater than zero."}, status=status.HTTP_400_BAD_REQUEST)
            
        from django.db import transaction
        
        with transaction.atomic():
            # Lock the profile row to avoid race conditions
            locked_profile = CustomerProfile.objects.select_for_update().get(pk=profile.pk)
            current_debit = locked_profile.total_debit
            
            if amount > current_debit:
                return Response(
                    {"detail": "Credit amount cannot exceed total debit."},
                    status=status.HTTP_400_BAD_REQUEST
                )
                
            # Create payment record
            new_remaining = current_debit - amount
            PaymentHistory.objects.create(
                customer=customer_user,
                amount=amount,
                remaining_debit=new_remaining,
                payment_type=PaymentHistory.PaymentType.PARTIAL,
                recorded_by=request.user,
                is_settled=False
            )
            # recalculate_customer_debit will be run automatically via signal on PaymentHistory post_save
            # But let's reload to return the fresh debit
            locked_profile.refresh_from_db()
            
        return Response({
            "detail": "Partial payment recorded successfully.",
            "total_debit": float(locked_profile.total_debit)
        })

    @action(detail=True, methods=["post"], url_path="complete-payment", permission_classes=[IsAuthenticated, IsAdminRole])
    def complete_payment(self, request, pk=None):
        profile = self.get_object()
        customer_user = profile.user
        
        from django.db import transaction
        
        with transaction.atomic():
            locked_profile = CustomerProfile.objects.select_for_update().get(pk=profile.pk)
            current_debit = locked_profile.total_debit
            
            if current_debit <= 0:
                # Still, let's mark orders as paid if any
                Order.objects.filter(customer=customer_user, debit_paid=False).update(debit_paid=True)
                PaymentHistory.objects.filter(customer=customer_user, is_settled=False).update(is_settled=True)
                return Response({
                    "detail": "No outstanding debit to clear.",
                    "total_debit": 0.0
                })
                
            # Create COMPLETE payment history record
            complete_payment = PaymentHistory.objects.create(
                customer=customer_user,
                amount=current_debit,
                remaining_debit=0.00,
                payment_type=PaymentHistory.PaymentType.COMPLETE,
                recorded_by=request.user,
                is_settled=True
            )
            
            # Mark all unpaid orders as paid and associate with complete_payment
            Order.objects.filter(customer=customer_user, debit_paid=False).update(
                debit_paid=True,
                cleared_by=complete_payment
            )
            
            # Mark all existing payment records as settled and associate with complete_payment
            PaymentHistory.objects.filter(customer=customer_user, is_settled=False).exclude(pk=complete_payment.pk).update(
                is_settled=True,
                settled_by=complete_payment
            )
            
            # The signal handle_payment_debit_change or handle_order_debit_change will recalculate,
            # but since we did bulk update, signals won't trigger (bulk update doesn't trigger post_save).
            # So we MUST call recalculate_customer_debit manually here!
            from .signals import recalculate_customer_debit, broadcast_payment_update
            recalculate_customer_debit(customer_user)
            broadcast_payment_update()
            
            locked_profile.refresh_from_db()
            
        return Response({
            "detail": "Complete payment recorded and all debit cleared.",
            "total_debit": float(locked_profile.total_debit)
        })

    @action(detail=True, methods=["post"], url_path="revert-payment", permission_classes=[IsAuthenticated, IsAdminRole])
    def revert_payment(self, request, pk=None):
        profile = self.get_object()
        customer_user = profile.user
        payment_id = request.data.get("payment_id")
        
        if not payment_id:
            return Response({"detail": "payment_id is required."}, status=status.HTTP_400_BAD_REQUEST)
            
        from django.db import transaction
        
        with transaction.atomic():
            try:
                payment = PaymentHistory.objects.select_for_update().get(id=payment_id, customer=customer_user)
            except PaymentHistory.DoesNotExist:
                return Response({"detail": "Payment record not found."}, status=status.HTTP_404_NOT_FOUND)
                
            locked_profile = CustomerProfile.objects.select_for_update().get(pk=profile.pk)
            
            if payment.payment_type == PaymentHistory.PaymentType.PARTIAL:
                # If this partial payment has been settled by a COMPLETE payment, it cannot be reverted
                # until that COMPLETE payment is reverted first!
                if payment.is_settled and payment.settled_by_id is not None:
                    return Response(
                        {"detail": "Cannot revert this partial payment because it was already settled in a Complete Payment. Revert that Complete Payment first."},
                        status=status.HTTP_400_BAD_REQUEST
                    )
                
                # Delete the partial payment
                payment.delete()
                
            elif payment.payment_type == PaymentHistory.PaymentType.COMPLETE:
                # 1. Restore all orders cleared by this payment
                Order.objects.filter(cleared_by=payment).update(debit_paid=False, cleared_by=None)
                
                # 2. Restore all partial payments settled by this payment
                PaymentHistory.objects.filter(settled_by=payment).update(is_settled=False, settled_by=None)
                
                # 3. Delete the complete payment history record
                payment.delete()
                
            # Recalculate
            from .signals import recalculate_customer_debit, broadcast_payment_update
            recalculate_customer_debit(customer_user)
            broadcast_payment_update()
            locked_profile.refresh_from_db()
            
        return Response({
            "detail": "Payment reverted and debit updated successfully.",
            "total_debit": float(locked_profile.total_debit)
        })

    @action(detail=True, methods=["post"], url_path="send-reminder", permission_classes=[IsAuthenticated, IsAdminRole])
    def send_reminder(self, request, pk=None):
        profile = self.get_object()
        customer_user = profile.user
        
        if profile.total_debit <= 0:
            return Response(
                {"detail": "Reminder only for customers with debit > ₹0."},
                status=status.HTTP_400_BAD_REQUEST
            )
            
        # Create reminder
        DebitReminder.objects.create(
            customer=customer_user,
            amount=profile.total_debit,
            is_dismissed=False
        )

        try:
            Notification.objects.create(
                recipient=customer_user,
                title="💰 Payment Reminder",
                message=f"You have an outstanding debit balance of ₹{profile.total_debit:.2f}. Please settle your payment.",
                category=Notification.Category.SYSTEM,
                link_tab="billing"
            )
        except Exception:
            pass

        try:
            from .signals import broadcast_payment_update
            broadcast_payment_update()
        except Exception:
            pass
        
        return Response({"detail": "Payment reminder sent successfully."})

    @action(detail=False, methods=["post"], url_path="send-bulk-reminders", permission_classes=[IsAuthenticated, IsAdminRole])
    def send_bulk_reminders(self, request):
        debit_profiles = CustomerProfile.objects.filter(total_debit__gt=0)
        sent_count = 0
        for prof in debit_profiles:
            DebitReminder.objects.create(
                customer=prof.user,
                amount=prof.total_debit,
                is_dismissed=False
            )
            try:
                Notification.objects.create(
                    recipient=prof.user,
                    title="💰 Payment Reminder",
                    message=f"You have an outstanding debit balance of ₹{prof.total_debit:.2f}. Please settle your payment.",
                    category=Notification.Category.SYSTEM,
                    link_tab="billing"
                )
            except Exception:
                pass
            sent_count += 1

        try:
            from .signals import broadcast_payment_update
            broadcast_payment_update()
        except Exception:
            pass

        return Response({
            "detail": f"Payment reminders sent to {sent_count} debit customer(s).",
            "sent_count": sent_count
        })

    @action(detail=False, methods=["get"], url_path="active-reminder")
    def active_reminder(self, request):
        """GET /api/profiles/active-reminder/"""
        # Fetch the latest undisplayed/undismissed reminder for the customer
        user = request.user
        if user.role != User.Role.CUSTOMER:
            return Response({"detail": "Only customers can check active reminders."}, status=status.HTTP_403_FORBIDDEN)
            
        try:
            profile = user.customer_profile
        except CustomerProfile.DoesNotExist:
            return Response(None, status=status.HTTP_200_OK)
            
        if profile.total_debit <= 0:
            return Response(None, status=status.HTTP_200_OK)
            
        reminder = DebitReminder.objects.filter(customer=user, is_dismissed=False).order_by("-created_at").first()
        if not reminder:
            return Response(None, status=status.HTTP_200_OK)
            
        return Response({
            "id": reminder.id,
            "amount": float(profile.total_debit), # Always show the current total debit amount
            "created_at": reminder.created_at.isoformat()
        })

    @action(detail=False, methods=["post"], url_path="dismiss-reminder")
    def dismiss_reminder(self, request):
        """POST /api/profiles/dismiss-reminder/"""
        user = request.user
        reminder_id = request.data.get("reminder_id")
        if not reminder_id:
            return Response({"detail": "reminder_id is required."}, status=status.HTTP_400_BAD_REQUEST)
            
        try:
            reminder = DebitReminder.objects.get(id=reminder_id, customer=user)
            reminder.is_dismissed = True
            reminder.save()
            return Response({"detail": "Reminder dismissed successfully."})
        except DebitReminder.DoesNotExist:
            return Response({"detail": "Reminder not found."}, status=status.HTTP_404_NOT_FOUND)


# ─────────────────────────────────────────────
# 4. OrderViewSet  ← CRUCIAL SECURITY RULES
# ─────────────────────────────────────────────

class OrderViewSet(viewsets.ModelViewSet):
    """
    Manage tiffin orders.

    Permissions:
    - Admin : sees all orders; can update status
    - Customer: sees only their own orders; can create and cancel (if allowed)

    Security Rules (per spec):
    1. If a Customer tries to update/delete an order with status="REACHED"
       → 403 Forbidden
    2. When an Admin sets status to "REACHED"
       → is_cancellable is automatically set to False
    3. If is_cancellable is False, Customer cannot delete the order
       → 403 Forbidden
    """

    permission_classes = [IsAuthenticated, IsOwnerOrAdmin]
    pagination_class   = None

    def get_queryset(self):
        user = self.request.user
        if user.role == User.Role.ADMIN:
            return (
                Order.objects
                .select_related("customer")
                .all()
                .order_by("-date", "-created_at")
            )
        # Customers see only their own orders
        return (
            Order.objects
            .select_related("customer")
            .filter(customer=user)
            .order_by("-date", "-created_at")
        )

    def get_serializer_class(self):
        if self.action == "create":
            return OrderCreateSerializer
        if self.action in ("update", "partial_update") and self.request.user.role == User.Role.ADMIN:
            return OrderStatusUpdateSerializer
        return OrderSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        self.perform_create(serializer)
        headers = self.get_success_headers(serializer.data)
        return Response(OrderSerializer(serializer.instance).data, status=status.HTTP_201_CREATED, headers=headers)

    def perform_create(self, serializer):
        """
        Auto-assign the logged-in customer as the order owner.
        price_charged is auto-populated via Order.save().
        """
        serializer.save(customer=self.request.user)

    # ── SECURITY: update ───────────────────────────────────────────────────
    def update(self, request, *args, **kwargs):
        """
        PUT / PATCH /api/orders/<id>/

        Rules enforced:
        - Customer cannot modify an order that has status REACHED → 403
        - When Admin sets status → REACHED, is_cancellable is forced False
        - When Admin sets status → DISPATCHED, is_cancellable is forced False
        """
        order = self.get_object()

        # Rule 1: Customer cannot touch a REACHED order
        if request.user.role == User.Role.CUSTOMER:
            if order.status == Order.Status.REACHED:
                return Response(
                    {"detail": "Forbidden: This order has already been reached and cannot be modified."},
                    status=status.HTTP_403_FORBIDDEN,
                )
            # Customers may only cancel (set is_cancellable scenario handled in destroy)
            # Customers cannot change status at all
            if "status" in request.data:
                return Response(
                    {"detail": "Forbidden: Customers cannot change the order status."},
                    status=status.HTTP_403_FORBIDDEN,
                )

        partial    = kwargs.pop("partial", False)
        serializer = self.get_serializer(order, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)

        # Rule 2: Admin sets REACHED or DISPATCHED → force is_cancellable = False
        if request.user.role == User.Role.ADMIN:
            new_status = serializer.validated_data.get("status", order.status)
            if new_status in (Order.Status.REACHED, Order.Status.DISPATCHED):
                serializer.validated_data["is_cancellable"] = False

        self.perform_update(serializer)

        return Response(OrderSerializer(order).data)

    # ── SECURITY: destroy ──────────────────────────────────────────────────
    def destroy(self, request, *args, **kwargs):
        """
        DELETE /api/orders/<id>/

        Rules enforced:
        - Customer cannot delete an order where status = REACHED → 403
        - Customer cannot delete an order where is_cancellable = False → 403
        - Admins can always delete
        """
        order = self.get_object()

        if request.user.role == User.Role.CUSTOMER:
            if order.status == Order.Status.REACHED:
                return Response(
                    {"detail": "Forbidden: Orders that have already been reached cannot be cancelled."},
                    status=status.HTTP_403_FORBIDDEN,
                )
            if not order.is_cancellable:
                return Response(
                    {"detail": "Forbidden: This order is no longer cancellable."},
                    status=status.HTTP_403_FORBIDDEN,
                )

        order.status = Order.Status.CANCELLED
        order.is_cancellable = False
        order.save()

        try:
            from .signals import broadcast_order_status_update
            broadcast_order_status_update(sender=Order, instance=order, created=False)
        except Exception:
            pass

        return Response(OrderSerializer(order).data, status=status.HTTP_200_OK)

    # ── Extra action: Admin OTP Verification ─────────────────────────────
    @action(
        detail=True,
        methods=["post"],
        url_path="verify-otp",
        permission_classes=[IsAuthenticated, IsAdminRole],
    )
    def verify_otp(self, request, pk=None):
        """
        POST /api/orders/<id>/verify-otp/
        Admin verifies customer OTP to transition order status from DISPATCHED to REACHED.
        """
        order = self.get_object()
        provided_otp = str(request.data.get("otp") or "").strip()

        if order.status == Order.Status.REACHED:
            return Response(
                {"detail": "Order is already marked as reached."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if order.status != Order.Status.DISPATCHED:
            return Response(
                {"detail": "Cannot verify OTP: Order is not yet in DISPATCHED status."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not provided_otp:
            return Response(
                {"detail": "OTP is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if provided_otp != str(order.delivery_otp).strip():
            return Response(
                {"detail": "Invalid OTP. Verification failed. Please check the OTP provided by customer."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        order.status = Order.Status.REACHED
        order.is_cancellable = False
        order.save()

        try:
            from .signals import broadcast_order_status_update
            broadcast_order_status_update(sender=Order, instance=order, created=False)
        except Exception:
            pass

        return Response({
            "detail": "OTP verified successfully! Order marked as Delivered.",
            "order": OrderSerializer(order).data
        })

    # ── Extra action: Customer mark order as reached ───────────────────────
    @action(
        detail=True,
        methods=["patch"],
        url_path="mark-reached",
        permission_classes=[IsAuthenticated],
    )
    def mark_reached(self, request, pk=None):
        """
        PATCH /api/orders/<id>/mark-reached/
        Customer action to mark an order as reached.
        """
        order = self.get_object()
        
        # Only customer can mark their own order as reached
        if request.user.role != User.Role.CUSTOMER:
            return Response(
                {"detail": "Only customers can mark an order as reached using this endpoint."},
                status=status.HTTP_403_FORBIDDEN,
            )

        if order.status == Order.Status.REACHED:
            return Response(
                {"detail": "Order is already marked as reached."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if order.status != Order.Status.DISPATCHED:
            return Response(
                {"detail": "Cannot mark order as reached because it is not yet dispatched by the admin."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        order.status = Order.Status.REACHED
        order.is_cancellable = False
        order.save()

        return Response(OrderSerializer(order).data)

    # ── Extra action: Admin bulk status update ─────────────────────────────
    @action(
        detail=True,
        methods=["patch"],
        url_path="update-status",
        permission_classes=[IsAuthenticated, IsAdminRole],
    )
    def update_status(self, request, pk=None):
        """
        PATCH /api/orders/<id>/update-status/
        Admin-only shortcut to update just the status field.
        Automatically handles is_cancellable logic.
        """
        order      = self.get_object()
        new_status = request.data.get("status")

        if new_status not in Order.Status.values:
            return Response(
                {"detail": f"Invalid status. Choose from: {Order.Status.values}"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        order.status = new_status
        if new_status in (Order.Status.REACHED, Order.Status.DISPATCHED):
            order.is_cancellable = False
        order.save()

        return Response(OrderSerializer(order).data)


# ─────────────────────────────────────────────
# 5. ChatMessageViewSet
# ─────────────────────────────────────────────

class ChatMessageViewSet(viewsets.ModelViewSet):
    """
    Chat messages between a Customer and an Admin.

    - Each user sees only conversations they are part of (sender or receiver).
    - Admins see all messages.
    - Pagination is disabled so the full conversation history is always returned.
    """

    serializer_class   = ChatMessageSerializer
    permission_classes = [IsAuthenticated]
    # Disable pagination — chat must return ALL messages, not just the first 20.
    # Without this, long conversations are silently truncated by the default PAGE_SIZE=20.
    pagination_class   = None

    def get_queryset(self):
        user = self.request.user
        if user.role == User.Role.ADMIN:
            return ChatMessage.objects.select_related("sender", "receiver").all().order_by("timestamp")
        # Customers see only their own conversations, ordered chronologically
        return ChatMessage.objects.select_related("sender", "receiver").filter(
            Q(sender=user) | Q(receiver=user)
        ).order_by("timestamp")

    def perform_create(self, serializer):
        """Auto-set the sender to the current logged-in user."""
        serializer.save(sender=self.request.user)

    @action(detail=False, methods=["patch"], url_path="mark-read")
    def mark_read(self, request):
        """
        PATCH /api/chat/mark-read/
        Mark all messages received by the current user as read.
        """
        updated = ChatMessage.objects.filter(
            receiver=request.user, is_read=False
        ).update(is_read=True)
        return Response({"marked_read": updated})


# ─────────────────────────────────────────────
# 5b. OrderRequestViewSet
# ─────────────────────────────────────────────

class OrderRequestViewSet(viewsets.ModelViewSet):
    """
    Late-order requests submitted by Customers via the Chat Hub.

    - POST   /api/order-requests/           → Customer creates a request
    - POST   /api/order-requests/<id>/accept/ → Admin accepts (creates Order + notifies)
    - POST   /api/order-requests/<id>/reject/ → Admin rejects (sends decline message)
    """

    serializer_class   = OrderRequestSerializer
    permission_classes = [IsAuthenticated]
    http_method_names  = ["get", "post", "head", "options"]  # No PUT/PATCH/DELETE via API

    def get_queryset(self):
        user = self.request.user
        if user.role == User.Role.ADMIN:
            return OrderRequest.objects.select_related("customer", "created_order").all()
        return OrderRequest.objects.select_related("customer", "created_order").filter(customer=user)

    def perform_create(self, serializer):
        """
        Customer creates a late-order request.
        Automatically sends a special ChatMessage linked to the request so
        it appears inline in the conversation thread.
        """
        user = self.request.user
        if user.role != User.Role.CUSTOMER:
            raise PermissionDenied("Only customers can create order requests.")

        # Find the admin to message
        admin = User.objects.filter(role=User.Role.ADMIN).first()
        if not admin:
            raise ValidationError({"detail": "No admin user found."})

        order_req = serializer.save(customer=user)

        # Auto-create the linked chat message
        meal_label = dict(Order.MealType.choices).get(order_req.meal_type, order_req.meal_type)
        msg_text = (
            f"🕐 Late Order Request: {meal_label} ×{order_req.quantity} tiffin(s)"
            + (f" + {order_req.extra_roti_qty} extra roti(s)" if order_req.extra_roti_qty else "")
            + (f"\nNote: {order_req.note}" if order_req.note else "")
        )
        chat_msg = ChatMessage.objects.create(
            sender        = user,
            receiver      = admin,
            message_text  = msg_text,
            order_request = order_req,
        )
        # Store the chat_message reference back (optional, for traceability)
        # order_req doesn't FK to chat_msg directly; chat_msg FKs to order_req
        return order_req

    @action(detail=True, methods=["post"], url_path="accept",
            permission_classes=[IsAuthenticated, IsAdminRole])
    def accept(self, request, pk=None):
        """
        POST /api/order-requests/<id>/accept/
        Admin accepts the request → creates an Order, notifies customer via chat.
        """
        order_req = self.get_object()

        if order_req.status != OrderRequest.Status.PENDING:
            return Response(
                {"detail": f"Request is already {order_req.status.lower()}."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Duplicate check removed as per requirements


        # Create the order (price snapshotted by Order.save())
        new_order = Order.objects.create(
            customer       = order_req.customer,
            date           = order_req.date,
            meal_type      = order_req.meal_type,
            quantity       = order_req.quantity,
            extra_roti_qty = order_req.extra_roti_qty,
            price_charged  = 0,   # Order.save() will overwrite from DailyMenu
        )

        # Mark request as accepted
        order_req.status        = OrderRequest.Status.ACCEPTED
        order_req.created_order = new_order
        order_req.save(update_fields=["status", "created_order", "updated_at"])

        # Notify customer via chat message
        meal_label = dict(Order.MealType.choices).get(order_req.meal_type, order_req.meal_type)
        ChatMessage.objects.create(
            sender       = request.user,
            receiver     = order_req.customer,
            message_text = (
                f"✅ Your late order request for {meal_label} on {order_req.date} has been "
                f"accepted! Your order #{new_order.id} is now PENDING."
            ),
        )

        from .serializers import OrderSerializer
        return Response({
            "detail":  "Order request accepted.",
            "order":   OrderSerializer(new_order).data,
            "request": OrderRequestSerializer(order_req).data,
        }, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"], url_path="reject",
            permission_classes=[IsAuthenticated, IsAdminRole])
    def reject(self, request, pk=None):
        """
        POST /api/order-requests/<id>/reject/
        Admin rejects the request → sends a decline chat message to customer.
        """
        order_req = self.get_object()

        if order_req.status != OrderRequest.Status.PENDING:
            return Response(
                {"detail": f"Request is already {order_req.status.lower()}."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        order_req.status = OrderRequest.Status.REJECTED
        order_req.save(update_fields=["status", "updated_at"])

        # Get optional reason from admin
        reason = request.data.get("reason", "").strip()
        msg_text = (
            "❌ Sorry, we can't able to accept your order. Thanks for your understanding."
            + (f" Reason: {reason}" if reason else "")
        )

        ChatMessage.objects.create(
            sender       = request.user,
            receiver     = order_req.customer,
            message_text = msg_text,
        )

        return Response({
            "detail":  "Order request rejected.",
            "request": OrderRequestSerializer(order_req).data,
        })


# ─────────────────────────────────────────────
# 6. DailyMenuViewSet
# ─────────────────────────────────────────────

class DailyMenuViewSet(viewsets.ModelViewSet):
    """
    CRUD for the daily tiffin menu.

    - Admin : full create / update / delete
    - Customer: read-only (list + retrieve + today)

    Special action:
      GET /api/menu/today/ — returns today's active menus (morning + evening)
    """

    serializer_class   = DailyMenuSerializer
    permission_classes = [IsAuthenticated, IsAdminOrReadOnly]
    pagination_class   = None

    def get_queryset(self):
        from django.utils import timezone
        qs = DailyMenu.objects.all().order_by("-date", "meal_type")
        # Customers see today's menus (including cancelled menus so reason is shown)
        if self.request.user.role == User.Role.CUSTOMER:
            qs = qs.filter(date=timezone.localdate())
        return qs

    def _broadcast_menu_update(self, meal_type="MORNING"):
        try:
            from channels.layers import get_channel_layer
            from asgiref.sync import async_to_sync
            channel_layer = get_channel_layer()
            if channel_layer:
                async_to_sync(channel_layer.group_send)(
                    "live_dashboard",
                    {
                        "type": "order.status.update",
                        "order_id": 0,
                        "status": "MENU_UPDATED",
                        "customer": "all",
                    }
                )
        except Exception as e:
            logger.warning("WS menu update broadcast failed: %s", e)

        try:
            customers = User.objects.filter(role=User.Role.CUSTOMER)
            meal_label = "Morning" if meal_type == "MORNING" else "Evening"
            title = f"🍽️ {meal_label} Menu Published!"
            msg = f"Today's {meal_label} Tiffin Menu has been published/updated by admin. Place your order now!"
            for cust in customers:
                Notification.objects.create(
                    recipient=cust,
                    title=title,
                    message=msg,
                    category=Notification.Category.SYSTEM,
                    link_tab="menu"
                )
        except Exception as e:
            logger.warning("Failed to create menu notification: %s", e)

    def create(self, request, *args, **kwargs):
        """
        Create or update daily menu for (date, meal_type) smoothly.
        """
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        date = serializer.validated_data.get("date")
        meal_type = serializer.validated_data.get("meal_type")

        existing = DailyMenu.objects.filter(date=date, meal_type=meal_type).first()
        if existing:
            serializer = self.get_serializer(existing, data=request.data, partial=True)
            serializer.is_valid(raise_exception=True)
            serializer.save()
            self._broadcast_menu_update(meal_type)
            return Response(serializer.data, status=status.HTTP_200_OK)

        self.perform_create(serializer)
        self._broadcast_menu_update(meal_type)
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=["get"], url_path="today",
            permission_classes=[IsAuthenticated])
    def today(self, request):
        """
        GET /api/menu/today/
        Returns today's morning + evening menus (including inactive/cancelled ones with cancellation_reason).
        """
        from django.utils import timezone
        menus = DailyMenu.objects.filter(
            date=timezone.localdate()
        ).order_by("meal_type")
        return Response(DailyMenuSerializer(menus, many=True).data)

    @action(detail=False, methods=["post", "delete"], url_path="remove-menu",
            permission_classes=[IsAuthenticated, IsAdminRole])
    def remove_menu(self, request):
        """
        POST/DELETE /api/menu/remove-menu/
        Body: { "date": "YYYY-MM-DD", "meal_type": "MORNING"|"EVENING", "reason": "Reason for cancellation" }
        Cancels the daily menu, stores cancellation_reason, cancels active orders for that slot and notifies customers.
        """
        from django.utils import timezone
        from .models import Notification
        from channels.layers import get_channel_layer
        from asgiref.sync import async_to_sync

        date_str = request.data.get("date") or timezone.localdate().isoformat()
        meal_type = request.data.get("meal_type")
        reason = request.data.get("reason", "") or request.data.get("cancellation_reason", "")

        if not meal_type or meal_type not in (DailyMenu.MealType.MORNING, DailyMenu.MealType.EVENING):
            return Response({"detail": "Valid meal_type ('MORNING' or 'EVENING') is required."}, status=status.HTTP_400_BAD_REQUEST)

        # Update or create DailyMenu record with is_active=False and cancellation_reason
        menu = DailyMenu.objects.filter(date=date_str, meal_type=meal_type).first()
        if not menu:
            menu = DailyMenu.objects.create(
                date=date_str,
                meal_type=meal_type,
                is_active=False,
                cancellation_reason=reason,
            )
        else:
            menu.is_active = False
            menu.cancellation_reason = reason
            menu.save()

        # Find and update active orders for that slot to CANCELLED status
        affected_orders = Order.objects.filter(
            date=date_str,
            meal_type=meal_type,
        )

        slot_label = "morning" if meal_type == DailyMenu.MealType.MORNING else "evening"
        cancelled_count = 0

        for order in list(affected_orders):
            cust = order.customer
            if order.status != Order.Status.CANCELLED:
                order.status = Order.Status.CANCELLED
                order.is_cancellable = False
                order.save()
                cancelled_count += 1

                # Notify customer
                try:
                    Notification.objects.create(
                        recipient=cust,
                        title="Meal Service Cancelled",
                        message=f"{slot_label.capitalize()} meal service for {date_str} has been cancelled. Reason: {reason if reason else 'Kitchen closed.'}",
                        category="ORDER",
                        link_tab="menu",
                    )
                except Exception as e:
                    logger.error("Failed notification on remove_menu: %s", e)

        # Broadcast WS
        try:
            channel_layer = get_channel_layer()
            if channel_layer:
                async_to_sync(channel_layer.group_send)(
                    "live_dashboard",
                    {
                        "type": "order.status.update",
                        "order_id": 0,
                        "status": "MENU_CANCELLED",
                        "is_cancellable": False,
                        "customer": "all",
                        "created": False,
                    }
                )
        except Exception as exc:
            logger.warning("Failed WS broadcast on remove_menu: %s", exc)

        return Response({
            "status": "success",
            "cancelled_orders": cancelled_count,
            "menu": DailyMenuSerializer(menu).data,
            "detail": f"{slot_label.capitalize()} menu cancelled and {cancelled_count} active orders updated."
        })


# ─────────────────────────────────────────────
# 7. PaymentHistoryViewSet
# ─────────────────────────────────────────────

class PaymentHistoryViewSet(viewsets.ModelViewSet):
    """
    ViewSet to list and manage payment logs.
    - Admin: can see all payments
    - Customer: can see only their own payments
    """
    serializer_class   = PaymentHistorySerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if user.role == User.Role.ADMIN:
            return PaymentHistory.objects.select_related("customer", "recorded_by").all().order_by("-date")
        return PaymentHistory.objects.select_related("customer", "recorded_by").filter(customer=user).order_by("-date")

    @action(detail=False, methods=["post"], url_path="send-bulk-reminders",
            permission_classes=[IsAuthenticated, IsAdminRole])
    def send_bulk_reminders(self, request):
        """
        POST /api/payments/send-bulk-reminders/
        Admin action to send payment reminder notifications to all customers with outstanding debit > 0.
        """
        from .models import CustomerProfile, Notification, DebitReminder

        debit_profiles = CustomerProfile.objects.filter(total_debit__gt=0).select_related("user")
        sent_count = 0

        for prof in debit_profiles:
            amount = prof.total_debit
            try:
                DebitReminder.objects.create(customer=prof.user, amount=amount)
                Notification.objects.create(
                    recipient=prof.user,
                    title="Payment Reminder",
                    message=f"Payment Reminder: You have an outstanding debit of ₹{amount:.2f}. Please settle at your earliest convenience.",
                    category="SYSTEM",
                    link_tab="billing",
                )
                sent_count += 1
            except Exception as err:
                logger.error("Failed to send reminder to user %s: %s", prof.user.username, err)

        return Response({
            "status": "success",
            "sent_count": sent_count,
            "detail": f"Payment reminders sent to {sent_count} debit customers."
        })


# ─────────────────────────────────────────────
# 8. NotificationViewSet
# ─────────────────────────────────────────────

class NotificationViewSet(viewsets.ModelViewSet):
    """
    ViewSet to list and manage notifications.
    - Admin sees notifications where recipient IS NULL or recipient is the admin.
    - Customers see notifications for their account.
    - GET /api/notifications/
    - POST /api/notifications/mark-all-read/
    - PATCH /api/notifications/<id>/mark-read/
    """
    serializer_class   = NotificationSerializer
    permission_classes = [IsAuthenticated]
    pagination_class   = None

    def get_queryset(self):
        user = self.request.user
        if user.role == User.Role.ADMIN:
            return Notification.objects.filter(
                Q(recipient__isnull=True) | Q(recipient=user)
            ).order_by("-created_at")[:50]
        return Notification.objects.filter(recipient=user).order_by("-created_at")[:50]

    @action(detail=False, methods=["post"], url_path="mark-all-read")
    def mark_all_read(self, request):
        user = request.user
        if user.role == User.Role.ADMIN:
            qs = Notification.objects.filter(
                Q(recipient__isnull=True) | Q(recipient=user),
                is_read=False,
            )
        else:
            qs = Notification.objects.filter(recipient=user, is_read=False)
        updated_count = qs.update(is_read=True)
        return Response({"status": "success", "marked_count": updated_count})

    @action(detail=True, methods=["patch", "post"], url_path="mark-read")
    def mark_read(self, request, pk=None):
        notification = self.get_object()
        notification.is_read = True
        notification.save()
        return Response(NotificationSerializer(notification).data)

    @action(detail=False, methods=["post", "delete"], url_path="clear-all")
    def clear_all(self, request):
        user = request.user
        if user.role == User.Role.ADMIN:
            qs = Notification.objects.filter(
                Q(recipient__isnull=True) | Q(recipient=user)
            )
        else:
            qs = Notification.objects.filter(recipient=user)
        deleted_count, _ = qs.delete()
        return Response({"status": "success", "cleared_count": deleted_count})


