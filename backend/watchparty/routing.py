# backend/watchparty/routing.py

from django.urls import re_path
from . import consumers

websocket_urlpatterns = [
    # This captures the unique room code in the WebSocket URL (optional trailing slash)
    # Example: ws://localhost:8000/ws/watchparty/room123/ or ws://localhost:8000/ws/watchparty/room123
    re_path(r'^ws/watchparty/(?P<room_code>[^/]+)/?$', consumers.WatchPartyConsumer.as_asgi()),
]