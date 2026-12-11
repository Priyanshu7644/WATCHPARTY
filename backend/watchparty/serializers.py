from rest_framework import serializers
from .models import Room, Participant, UserProfile, Friendship, ChatMessage

class UserProfileSerializer(serializers.ModelSerializer):
    tag = serializers.ReadOnlyField()

    class Meta:
        model = UserProfile
        fields = [
            'id', 'user_id', 'username', 'discriminator', 'tag',
            'display_name', 'auth_provider', 'email', 'phone', 'age',
            'avatar_url', 'is_online', 'current_room_code', 'last_active'
        ]

class ParticipantSerializer(serializers.ModelSerializer):
    class Meta:
        model = Participant
        fields = ['id', 'display_name', 'session_key', 'is_admin', 'can_control', 'can_voice', 'can_video', 'joined_at']

class ChatMessageSerializer(serializers.ModelSerializer):
    timestamp = serializers.DateTimeField(source='created_at', format='%Y-%m-%dT%H:%M:%S.%fZ', read_only=True)

    class Meta:
        model = ChatMessage
        fields = ['id', 'sender_name', 'sender_session_key', 'is_admin', 'message', 'created_at', 'timestamp']

class RoomSerializer(serializers.ModelSerializer):
    participants = ParticipantSerializer(many=True, read_only=True)
    participant_count = serializers.IntegerField(source='participants.count', read_only=True)
    recent_messages = serializers.SerializerMethodField()

    class Meta:
        model = Room
        fields = [
            'id', 'room_code', 'name', 'is_public',
            'mute_all_on_join', 'require_approval_for_voice', 'require_approval_for_video',
            'max_participants', 'initial_mode', 'created_at', 'participant_count', 'participants',
            'recent_messages'
        ]

    def get_recent_messages(self, obj):
        msgs = obj.messages.all().order_by('-created_at')[:50]
        return ChatMessageSerializer(reversed(list(msgs)), many=True).data
