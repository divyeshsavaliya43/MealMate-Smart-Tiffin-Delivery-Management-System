"""
ASGI Configuration – Tiffin Backend
=====================================
Supports both:
  - HTTP  : standard Django views + DRF API
  - WS    : Django Channels consumers (Chat + LiveDashboard)

WebSocket authentication uses a custom JWT middleware so that
the same Bearer token issued by /api/auth/login/ works for ws:// connections.
"""

import os
from django.core.asgi import get_asgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "tiffin_backend.settings")

# Initialize Django ASGI application early to populate the app registry
# before importing routing that may use models or signals.
django_asgi_app = get_asgi_application()

# ── Import AFTER Django is set up ────────────────────────────────────────────
from channels.routing import ProtocolTypeRouter, URLRouter  # noqa: E402
from channels.security.websocket import AllowedHostsOriginValidator  # noqa: E402
from core.routing import websocket_urlpatterns  # noqa: E402
from core.middleware import JwtAuthMiddleware  # noqa: E402

application = ProtocolTypeRouter(
    {
        # Standard HTTP requests handled by Django / DRF
        "http": django_asgi_app,

        # WebSocket connections routed to Channels consumers.
        # JwtAuthMiddleware authenticates via "?token=<access_token>" query param
        # OR "Authorization: Bearer <token>" header (set on handshake).
        # AllowedHostsOriginValidator blocks connections from unexpected origins.
        "websocket": AllowedHostsOriginValidator(
            JwtAuthMiddleware(
                URLRouter(websocket_urlpatterns)
            )
        ),
    }
)
