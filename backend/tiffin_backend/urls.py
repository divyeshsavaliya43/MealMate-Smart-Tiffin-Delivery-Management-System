"""
URL Configuration – Tiffin Backend
"""
from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static
from django.http import JsonResponse


def health_check(request):
    """Simple health-check endpoint for Docker and load balancers."""
    return JsonResponse({"status": "ok", "service": "tiffin-backend"})


urlpatterns = [
    # Health check (unauthenticated)
    path("health/", health_check, name="health_check"),

    # Django Admin
    path("admin/", admin.site.urls),

    # Core API v1 – all routes registered in core/urls.py
    path("api/", include("core.urls")),

    # DRF browsable API login (dev only – harmless in prod)
    path("api-auth/", include("rest_framework.urls")),

] + static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
