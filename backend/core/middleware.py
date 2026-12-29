"""
core/middleware.py
==================
Custom ASGI middleware for JWT authentication over WebSocket connections.

Django Channels' built-in AuthMiddlewareStack only supports session auth
(cookies). Since our frontend uses JWT Bearer tokens, we need this middleware
to authenticate WebSocket handshakes.

Usage (from frontend):
  const ws = new WebSocket("ws://localhost:8000/ws/chat/5/?token=<access_token>");

The middleware reads the token from the query param: ?token=<jwt_access_token>

On success : scope["user"] is set to the authenticated User instance.
On failure : scope["user"] is set to AnonymousUser (consumer decides to close).

Note: channels.middleware.BaseMiddleware was removed in Channels 4.x.
      We implement middleware as a plain ASGI callable class instead.
"""

import logging
from urllib.parse import parse_qs

from channels.db import database_sync_to_async
from django.contrib.auth.models import AnonymousUser

logger = logging.getLogger(__name__)


@database_sync_to_async
def get_user_from_token(token_key: str):
    """
    Validate the JWT access token and return the corresponding User.
    Returns AnonymousUser if the token is invalid or expired.
    """
    from django.contrib.auth import get_user_model
    from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
    from rest_framework_simplejwt.tokens import AccessToken

    User = get_user_model()
    try:
        token = AccessToken(token_key)
        user  = User.objects.get(pk=token["user_id"])
        return user
    except (InvalidToken, TokenError, User.DoesNotExist, Exception) as exc:
        logger.debug("JwtAuthMiddleware: invalid token – %s", exc)
        return AnonymousUser()


class JwtAuthMiddleware:
    """
    ASGI middleware that authenticates WebSocket connections using a JWT
    access token supplied as a query parameter: ?token=<access_token>

    Implements the ASGI 3.0 callable interface directly (no BaseMiddleware)
    for compatibility with Django Channels 4.x.
    """

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] == "websocket":
            query_string = scope.get("query_string", b"").decode()
            params       = parse_qs(query_string)
            token_list   = params.get("token", [])

            if token_list:
                scope["user"] = await get_user_from_token(token_list[0])
            else:
                scope["user"] = AnonymousUser()

        return await self.app(scope, receive, send)
