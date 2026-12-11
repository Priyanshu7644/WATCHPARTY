from django.db import models
import secrets
import string
import random
import uuid

def generate_room_code():
    # 5-character alphanumeric combination (digits and uppercase letters)
    # Exclude ambiguous characters ('0', 'O', '1', 'I') for effortless typing & readability
    chars = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
    for _ in range(30):
        code = "".join(secrets.choice(chars) for _ in range(5))
        try:
            if not Room.objects.filter(room_code=code).exists():
                return code
        except Exception:
            return code
    return "".join(secrets.choice(chars) for _ in range(6))

def generate_discriminator():
    return f"{random.randint(1000, 9999)}"

class Room(models.Model):
    room_code = models.CharField(max_length=64, unique=True, default=generate_room_code)
    name = models.CharField(max_length=100, default="Cinema Lounge")
    is_public = models.BooleanField(default=True)
    mute_all_on_join = models.BooleanField(default=True)
    require_approval_for_voice = models.BooleanField(default=True)
    require_approval_for_video = models.BooleanField(default=True)
    max_participants = models.IntegerField(default=100)
    initial_mode = models.CharField(max_length=20, default="call") # 'call', 'screenshare'
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.name} ({self.room_code})"

class Participant(models.Model):
    room = models.ForeignKey(Room, on_delete=models.CASCADE, related_name='participants')
    display_name = models.CharField(max_length=50)
    session_key = models.CharField(max_length=100) # Identifies the user's browser session
    is_admin = models.BooleanField(default=False)
    can_control = models.BooleanField(default=False) # Toggled dynamically by admin
    can_voice = models.BooleanField(default=False) # Voice / mic permission
    can_video = models.BooleanField(default=False) # Webcam / video permission
    joined_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('room', 'session_key')

    def __str__(self):
        return f"{self.display_name} ({'Admin' if self.is_admin else 'Guest'})"

class UserProfile(models.Model):
    user_id = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    username = models.CharField(max_length=40, db_index=True)
    discriminator = models.CharField(max_length=6, default=generate_discriminator)
    display_name = models.CharField(max_length=60)
    auth_provider = models.CharField(max_length=20, default="guest") # 'google', 'email', 'phone'
    email = models.EmailField(blank=True, null=True, db_index=True)
    phone = models.CharField(max_length=30, blank=True, null=True, db_index=True)
    age = models.IntegerField(blank=True, null=True)
    password_hash = models.CharField(max_length=256, blank=True, null=True)
    avatar_url = models.TextField(blank=True, null=True)
    auth_token = models.CharField(max_length=128, unique=True, db_index=True)
    is_online = models.BooleanField(default=True)
    current_room_code = models.CharField(max_length=64, blank=True, null=True)
    last_active = models.DateTimeField(auto_now=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('username', 'discriminator')

    def set_password(self, raw_password):
        from django.contrib.auth.hashers import make_password
        self.password_hash = make_password(raw_password)

    def check_password(self, raw_password):
        from django.contrib.auth.hashers import check_password
        if not self.password_hash:
            return False
        return check_password(raw_password, self.password_hash)

    @property
    def tag(self):
        return f"{self.username}#{self.discriminator}"

    def __str__(self):
        return f"{self.display_name} ({self.tag})"

class OTPRecord(models.Model):
    identifier = models.CharField(max_length=100, db_index=True) # email or phone
    otp_code = models.CharField(max_length=10)
    is_verified = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"OTP for {self.identifier} ({self.otp_code})"

class Friendship(models.Model):
    STATUS_CHOICES = [
        ('pending', 'Pending'),
        ('accepted', 'Accepted'),
        ('declined', 'Declined'),
    ]
    requester = models.ForeignKey(UserProfile, on_delete=models.CASCADE, related_name='sent_friend_requests')
    addressee = models.ForeignKey(UserProfile, on_delete=models.CASCADE, related_name='received_friend_requests')
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='pending')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ('requester', 'addressee')

    def __str__(self):
        return f"{self.requester.tag} -> {self.addressee.tag} [{self.status}]"

class ChatMessage(models.Model):
    room = models.ForeignKey(Room, on_delete=models.CASCADE, related_name='messages')
    sender_name = models.CharField(max_length=60)
    sender_session_key = models.CharField(max_length=100)
    is_admin = models.BooleanField(default=False)
    message = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['created_at']

    def __str__(self):
        return f"[{self.room.room_code}] {self.sender_name}: {self.message[:30]}"

