"""
core/urls.py
============
URL router for the core app.
All routes are prefixed with /api/ in the main urls.py.
"""

from django.urls import include, path
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import (  # type: ignore
    TokenObtainPairView,
    TokenRefreshView,
    TokenVerifyView,
)

from .views import (
    AdminUserView,
    ChatMessageViewSet,
    CustomerProfileViewSet,
    DailyMenuViewSet,
    GroupViewSet,
    MeView,
    OrderRequestViewSet,
    OrderViewSet,
    RegisterView,
    RoomViewSet,
    PaymentHistoryViewSet,
    NotificationViewSet,
    SendAdminOTPView,
    ChangeAdminCredentialsView,
    VerifyAdminPasswordView,
)

# ── DRF Router ──────────────────────────────────────────────────────────────
router = DefaultRouter()
router.register(r"groups",         GroupViewSet,           basename="group")
router.register(r"rooms",          RoomViewSet,            basename="room")
router.register(r"profiles",       CustomerProfileViewSet, basename="customerprofile")
router.register(r"orders",         OrderViewSet,           basename="order")
router.register(r"chat",           ChatMessageViewSet,     basename="chatmessage")
router.register(r"menu",           DailyMenuViewSet,       basename="dailymenu")
router.register(r"payments",       PaymentHistoryViewSet,  basename="paymenthistory")
router.register(r"order-requests", OrderRequestViewSet,    basename="orderrequest")
router.register(r"notifications",  NotificationViewSet,   basename="notification")

# ── URL Patterns ─────────────────────────────────────────────────────────────
urlpatterns = [
    # ── JWT Authentication ───────────────────────────────────────────────
    # POST /api/auth/login/          → { access, refresh }
    path("auth/login/",         TokenObtainPairView.as_view(), name="token_obtain_pair"),
    # POST /api/auth/login/refresh/  → { access }
    path("auth/login/refresh/", TokenRefreshView.as_view(),   name="token_refresh"),
    # POST /api/auth/token/verify/   → 200 OK if valid
    path("auth/token/verify/",  TokenVerifyView.as_view(),    name="token_verify"),

    # ── Registration & Profile ───────────────────────────────────────────
    # POST /api/auth/register/       → Create new Customer account
    path("auth/register/",      RegisterView.as_view(),       name="register"),
    # GET  /api/auth/me/             → Current user info
    path("auth/me/",            MeView.as_view(),             name="me"),
    # GET  /api/auth/admin/          → First admin user's info (for chat routing)
    path("auth/admin/",         AdminUserView.as_view(),      name="admin-user"),

    # ── Admin Credentials Change & Verification ───────────────────────────
    # POST /api/auth/send-admin-otp/          → Send 6-digit OTP via email
    path("auth/send-admin-otp/",          SendAdminOTPView.as_view(),            name="send-admin-otp"),
    # POST /api/auth/change-admin-credentials/ → Update admin username & password with OTP
    path("auth/change-admin-credentials/", ChangeAdminCredentialsView.as_view(), name="change-admin-credentials"),
    # POST /api/auth/verify-admin-password/   → Verify password for DebitManagement
    path("auth/verify-admin-password/",   VerifyAdminPasswordView.as_view(),    name="verify-admin-password"),

    # ── ViewSet Routes ───────────────────────────────────────────────────
    path("", include(router.urls)),
]
