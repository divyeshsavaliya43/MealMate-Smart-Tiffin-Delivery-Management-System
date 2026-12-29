"""
core/routing.py
===============
WebSocket URL routing for the core app.
Imported by tiffin_backend/asgi.py.

Routes:
  ws://<host>/ws/chat/<other_user_id>/  → ChatConsumer
  ws://<host>/ws/dashboard/             → LiveDashboardConsumer
"""

from django.urls import path
from .consumers import ChatConsumer, LiveDashboardConsumer

websocket_urlpatterns = [
    # Real-time chat between two users
    # <other_user_id>: the user ID of the conversation partner
    path("ws/chat/<int:other_user_id>/", ChatConsumer.as_asgi()),

    # Admin live order dashboard
    path("ws/dashboard/",               LiveDashboardConsumer.as_asgi()),
]
