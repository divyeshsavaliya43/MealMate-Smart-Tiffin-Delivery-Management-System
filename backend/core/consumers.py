"""
core/consumers.py
=================
Django Channels WebSocket consumers.

Consumers:
  - ChatConsumer          : Real-time two-way chat between Customer ↔ Admin.
                            Saves messages to ChatMessage model.
                            Pushes "message_read" events instantly.
  - LiveDashboardConsumer : Admin dashboard channel.
                            Receives order status broadcasts triggered by
                            Django Signals when an Order is saved via the API.

Group naming conventions:
  - Chat room  : "chat_{min_id}_{max_id}"   (sorted user IDs for uniqueness)
  - Dashboard  : "live_dashboard"
"""

import json
import logging
from datetime import datetime

from asgiref.sync import sync_to_async
from channels.generic.websocket import AsyncWebsocketConsumer

logger = logging.getLogger(__name__)


# ─────────────────────────────────────────────
# Helpers
# ─────────────────────────────────────────────

def _make_chat_group(customer_id: int) -> str:
    """
    Creates a deterministic channel group name for a customer's chat.
    All admins and the customer join this single room.
    """
    return f"chat_customer_{customer_id}"


# ─────────────────────────────────────────────
# 1. ChatConsumer
# ─────────────────────────────────────────────

class ChatConsumer(AsyncWebsocketConsumer):
    """
    WebSocket handler for real-time chat.

    URL: ws://<host>/ws/chat/<other_user_id>/

    Flow:
      connect    → join channel group for this conversation pair
      receive    → persist message to DB → broadcast to group
      disconnect → leave channel group

    Events sent to client:
      { "type": "chat_message",   "message": {...} }
      { "type": "message_read",   "message_ids": [...] }
      { "type": "error",          "detail": "..." }
    """

    # ── Lifecycle ─────────────────────────────────────────────────────────

    async def connect(self):
        self.user = self.scope["user"]

        if not self.user or not self.user.is_authenticated:
            await self.close(code=4001)
            return

        self.other_user_id = int(self.scope["url_route"]["kwargs"]["other_user_id"])
        
        # Room group is tied to the Customer's ID so all admins share the room.
        if self.user.is_admin_role:
            self.room_group = _make_chat_group(self.other_user_id)
        else:
            self.room_group = _make_chat_group(self.user.id)

        await self.channel_layer.group_add(self.room_group, self.channel_name)
        await self.accept()
        logger.info(
            "ChatConsumer: user %s connected to room %s",
            self.user.username,
            self.room_group,
        )

    async def disconnect(self, close_code):
        if hasattr(self, "room_group"):
            await self.channel_layer.group_discard(self.room_group, self.channel_name)
        logger.info(
            "ChatConsumer: user %s disconnected (code=%s)",
            getattr(self.user, "username", "?"),
            close_code,
        )

    async def receive(self, text_data):
        """
        Handle incoming WebSocket messages from the client.

        Expected payload:
          { "action": "send_message", "message": "Hello!" }
          { "action": "mark_read",    "message_ids": [1, 2, 3] }
        """
        try:
            data   = json.loads(text_data)
            action = data.get("action")
        except (json.JSONDecodeError, KeyError):
            await self.send_json({"type": "error", "detail": "Invalid JSON payload."})
            return

        if action == "send_message":
            await self._handle_send_message(data)
        elif action == "mark_read":
            await self._handle_mark_read(data)
        else:
            await self.send_json({"type": "error", "detail": f"Unknown action: {action}"})

    # ── Action handlers ───────────────────────────────────────────────────

    async def _handle_send_message(self, data: dict):
        """Persist message to DB and broadcast to the conversation group."""
        message_text = data.get("message", "").strip()
        if not message_text:
            await self.send_json({"type": "error", "detail": "Message cannot be empty."})
            return

        try:
            # Save to DB (sync_to_async wraps ORM calls)
            msg = await self._save_message(message_text)
        except ValueError as exc:
            # other_user_id not found in DB — send error back to client
            await self.send_json({"type": "error", "detail": str(exc)})
            logger.warning("ChatConsumer._handle_send_message: %s", exc)
            return
        except Exception as exc:
            await self.send_json({"type": "error", "detail": "Failed to save message. Please try again."})
            logger.error("ChatConsumer._handle_send_message unexpected error: %s", exc)
            return

        # Broadcast to all members of this conversation group
        await self.channel_layer.group_send(
            self.room_group,
            {
                "type":         "chat.message",   # → calls chat_message() below
                "id":           msg.id,
                "sender_id":    self.user.id,
                "sender_name":  self.user.username,
                "message":      message_text,
                "timestamp":    msg.timestamp.isoformat(),
                "is_read":      False,
            },
        )

    async def _handle_mark_read(self, data: dict):
        """Mark a list of messages as read and notify the conversation group."""
        message_ids = data.get("message_ids", [])
        if not message_ids:
            return

        try:
            updated_ids = await self._mark_messages_read(message_ids)
        except Exception as exc:
            logger.error("ChatConsumer._handle_mark_read unexpected error: %s", exc)
            return

        if updated_ids:
            await self.channel_layer.group_send(
                self.room_group,
                {
                    "type":        "message.read",  # → calls message_read() below
                    "message_ids": updated_ids,
                    "read_by_id":  self.user.id,
                },
            )

    # ── Channel layer event handlers ──────────────────────────────────────

    async def chat_message(self, event):
        """Relay a chat_message event to the WebSocket client."""
        await self.send_json({
            "type":        "chat_message",
            "id":          event["id"],
            "sender_id":   event["sender_id"],
            "sender_name": event["sender_name"],
            "message":     event["message"],
            "timestamp":   event["timestamp"],
            "is_read":     event["is_read"],
        })

    async def message_read(self, event):
        """Relay a message_read event to the WebSocket client."""
        await self.send_json({
            "type":        "message_read",
            "message_ids": event["message_ids"],
            "read_by_id":  event["read_by_id"],
        })

    # ── DB helpers (run in threadpool via sync_to_async) ─────────────────

    @sync_to_async
    def _save_message(self, message_text: str):
        from .models import ChatMessage, User
        try:
            other_user = User.objects.get(pk=self.other_user_id)
        except User.DoesNotExist:
            raise ValueError(f"User {self.other_user_id} not found.")
        return ChatMessage.objects.create(
            sender       = self.user,
            receiver     = other_user,
            message_text = message_text,
        )

    @sync_to_async
    def _mark_messages_read(self, message_ids: list) -> list:
        from .models import ChatMessage
        qs = ChatMessage.objects.filter(
            pk__in    = message_ids,
            receiver  = self.user,
            is_read   = False,
        )
        updated_ids = list(qs.values_list("pk", flat=True))
        qs.update(is_read=True)
        return updated_ids

    # ── Utility ───────────────────────────────────────────────────────────

    async def send_json(self, content: dict):
        await self.send(text_data=json.dumps(content))


# ─────────────────────────────────────────────
# 2. LiveDashboardConsumer
# ─────────────────────────────────────────────

class LiveDashboardConsumer(AsyncWebsocketConsumer):
    """
    WebSocket handler for the Admin live dashboard.

    URL: ws://<host>/ws/dashboard/

    Flow:
      connect    → join the global "live_dashboard" group (Admin only)
      receive    → (no inbound messages expected from this channel)
      disconnect → leave group

    Events received (broadcast by Django Signal via channel layer):
      {
        "type":       "order.status.update",
        "order_id":   <int>,
        "status":     "REACHED",
        "is_cancellable": false,
        "customer":   "<username>",
        "updated_at": "<iso8601>",
      }
    """

    DASHBOARD_GROUP = "live_dashboard"

    # ── Lifecycle ─────────────────────────────────────────────────────────

    async def connect(self):
        self.user = self.scope["user"]

        if not self.user or not self.user.is_authenticated:
            await self.close(code=4001)
            return

        # Both Admins and Customers may listen —
        # Admins see all updates, Customers only see their own (filtered client-side
        # or you can add server-side filtering here).
        await self.channel_layer.group_add(self.DASHBOARD_GROUP, self.channel_name)
        await self.accept()
        logger.info(
            "LiveDashboardConsumer: user %s connected.", self.user.username
        )

    async def disconnect(self, close_code):
        await self.channel_layer.group_discard(self.DASHBOARD_GROUP, self.channel_name)
        logger.info(
            "LiveDashboardConsumer: user %s disconnected (code=%s)",
            getattr(self.user, "username", "?"),
            close_code,
        )

    async def receive(self, text_data):
        """Dashboard channel is read-only from the server; ignore client messages."""
        pass

    # ── Channel layer event handler ───────────────────────────────────────

    async def order_status_update(self, event):
        """
        Called when a broadcast is sent to the 'live_dashboard' group.
        Relays the order status update to the connected WebSocket client.
        """
        await self.send(text_data=json.dumps({
            "type":           "order_status_update",
            "order_id":       event["order_id"],
            "status":         event["status"],
            "is_cancellable": event["is_cancellable"],
            "customer":       event["customer"],
            "updated_at":     event["updated_at"],
            "created":        event.get("created", False),
        }))

    async def order_deleted(self, event):
        """
        Called when an order deletion broadcast is sent to the 'live_dashboard' group.
        Relays the deletion to the connected WebSocket client.
        """
        await self.send(text_data=json.dumps({
            "type":     "order_deleted",
            "order_id": event["order_id"],
        }))

    async def payment_update(self, event):
        """
        Relays a payment update broadcast to the connected WebSocket client.
        """
        await self.send(text_data=json.dumps({
            "type": "payment_update"
        }))

    async def chat_notification(self, event):
        """
        Relays a chat.notification event to connected clients (admin dashboard).

        Fired by the ChatMessage post_save signal whenever any chat message is
        created — via WebSocket consumer OR REST API. Allows AdminChatHub to
        refresh its conversation list in real time for ANY customer, not only
        the one currently selected.

        Payload sent to client:
          {
            "type":            "chat_notification",
            "customer_id":     <int>,      -- the customer's user ID
            "sender_id":       <int>,      -- who sent the message
            "sender_name":     <str>,
            "message_preview": <str>,      -- first 120 chars of the message
          }
        """
        await self.send(text_data=json.dumps({
            "type":            "chat_notification",
            "customer_id":     event["customer_id"],
            "sender_id":       event["sender_id"],
            "sender_name":     event["sender_name"],
            "message_preview": event["message_preview"],
        }))
