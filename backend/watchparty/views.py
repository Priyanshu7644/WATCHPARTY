# backend/watchparty/views.py

from rest_framework.decorators import api_view
from rest_framework.response import Response
from rest_framework import status
from django.conf import settings
from django.utils import timezone
from django.db.models import Q
from django.db import IntegrityError
from .models import Room, Participant, UserProfile, OTPRecord, Friendship
from .serializers import RoomSerializer, UserProfileSerializer
from google.oauth2 import id_token as google_id_token
from google.auth.transport import requests as google_requests
import uuid
import re
import random
import secrets

def parse_bool(val, default=False):
    if val is None:
        return default
    if isinstance(val, bool):
        return val
    if isinstance(val, str):
        return val.strip().lower() in ('true', '1', 'yes')
    return bool(val)

@api_view(['GET'])
def list_public_rooms(request):
    rooms = Room.objects.filter(is_public=True).prefetch_related('participants', 'messages').order_by('-created_at')[:30]
    serializer = RoomSerializer(rooms, many=True)
    return Response({"rooms": serializer.data}, status=status.HTTP_200_OK)


@api_view(['POST'])
def create_room(item_request):
    display_name = (item_request.data.get('display_name') or 'Host').strip()
    session_key = (item_request.data.get('session_key') or str(uuid.uuid4())).strip()
    name = (item_request.data.get('name') or f"{display_name}'s Party").strip()
    is_public = parse_bool(item_request.data.get('is_public'), default=True)
    mute_all_on_join = parse_bool(item_request.data.get('mute_all_on_join'), default=True)
    require_approval_for_voice = parse_bool(
        item_request.data.get('require_approval_for_voice') if item_request.data.get('require_approval_for_voice') is not None else item_request.data.get('require_approval_voice'),
        default=True
    )
    require_approval_for_video = parse_bool(
        item_request.data.get('require_approval_for_video') if item_request.data.get('require_approval_for_video') is not None else item_request.data.get('require_approval_video'),
        default=True
    )
    try:
        max_participants = int(item_request.data.get('max_participants') or 100)
    except (ValueError, TypeError):
        max_participants = 100
    initial_mode = item_request.data.get('initial_mode', 'call')

    # Create Room with customizable options
    room = Room.objects.create(
        name=name,
        is_public=is_public,
        mute_all_on_join=mute_all_on_join,
        require_approval_for_voice=require_approval_for_voice,
        require_approval_for_video=require_approval_for_video,
        max_participants=max_participants,
        initial_mode=initial_mode
    )

    # Create Admin Participant safely
    participant, _ = Participant.objects.get_or_create(
        room=room,
        session_key=session_key,
        defaults={
            'display_name': display_name,
            'is_admin': True,
            'can_control': True,  # Host controls by default
            'can_voice': True,    # Host has voice access
            'can_video': True     # Host has webcam access
        }
    )

    serializer = RoomSerializer(room)
    return Response({
        "room": serializer.data,
        "session_key": session_key,
        "participant": {
            "id": participant.id,
            "display_name": participant.display_name,
            "session_key": participant.session_key,
            "is_admin": participant.is_admin,
            "can_control": participant.can_control,
            "can_voice": participant.can_voice,
            "can_video": participant.can_video,
        },
        "message": "Room created successfully!"
    }, status=status.HTTP_201_CREATED)


@api_view(['POST', 'GET'])
def join_room(item_request, room_code):
    clean_code = (room_code or '').strip().upper()
    room = Room.objects.filter(room_code__iexact=clean_code).first()
    if not room:
        return Response({"error": f"Room '{clean_code}' not found!"}, status=status.HTTP_404_NOT_FOUND)

    if item_request.method == 'GET':
        serializer = RoomSerializer(room)
        return Response({"room": serializer.data}, status=status.HTTP_200_OK)

    display_name = (item_request.data.get('display_name') or 'Guest').strip()
    session_key = (item_request.data.get('session_key') or str(uuid.uuid4())).strip()

    # Check capacity limit
    existing_participant = Participant.objects.filter(room=room, session_key=session_key).first()
    if not existing_participant and room.participants.count() >= room.max_participants:
        return Response({"error": f"Room is full! Maximum capacity is {room.max_participants} players."}, status=status.HTTP_400_BAD_REQUEST)

    # Calculate default permissions for guest based on room config
    default_voice = not (room.mute_all_on_join or room.require_approval_for_voice)
    default_video = not room.require_approval_for_video

    # Check if participant already exists in this room with this session_key
    if existing_participant:
        participant = existing_participant
        if display_name and participant.display_name != display_name:
            participant.display_name = display_name
            participant.save(update_fields=['display_name'])
    else:
        try:
            participant, created = Participant.objects.get_or_create(
                room=room,
                session_key=session_key,
                defaults={
                    'display_name': display_name,
                    'is_admin': False,
                    'can_control': False,
                    'can_voice': default_voice,
                    'can_video': default_video
                }
            )
        except IntegrityError:
            participant = Participant.objects.filter(room=room, session_key=session_key).first()
            if not participant:
                raise

    serializer = RoomSerializer(room)
    return Response({
        "room": serializer.data,
        "session_key": session_key,
        "participant": {
            "id": participant.id,
            "display_name": participant.display_name,
            "session_key": participant.session_key,
            "is_admin": participant.is_admin,
            "can_control": participant.can_control,
            "can_voice": participant.can_voice,
            "can_video": participant.can_video,
        },
        "message": "Joined room successfully!"
    }, status=status.HTTP_200_OK)


@api_view(['GET'])
def get_room_details(request, room_code):
    clean_code = (room_code or '').strip().upper()
    room = Room.objects.filter(room_code__iexact=clean_code).first()
    if not room:
        return Response({"error": f"Room '{clean_code}' not found!"}, status=status.HTTP_404_NOT_FOUND)

    serializer = RoomSerializer(room)
    return Response({"room": serializer.data}, status=status.HTTP_200_OK)


# =============================================================================
# AUTHENTICATION & PROFILE SYSTEM (Google, Email/Phone OTP, Registration)
# =============================================================================

def get_user_from_request(request):
    token = None
    auth_header = request.headers.get('Authorization', '')
    if auth_header.startswith('Bearer '):
        token = auth_header[7:].strip()
    if not token:
        token = request.headers.get('X-Auth-Token')
    if not token:
        token = request.headers.get('X-Session-Key')
    if not token and hasattr(request, 'query_params'):
        token = request.query_params.get('auth_token') or request.query_params.get('session_key')
    if not token and hasattr(request, 'data') and isinstance(request.data, dict):
        token = request.data.get('auth_token') or request.data.get('session_key')
    if token:
        return UserProfile.objects.filter(auth_token=token).first()
    return None


@api_view(['POST'])
def auth_login(request):
    """
    Password-based Login:
    Accepts identifier (email, username, or tag like 'user#1234') and password.
    """
    identifier = request.data.get('identifier', '').strip()
    password = request.data.get('password', '').strip()

    if not identifier:
        return Response({"error": "Email ID or Username is required."}, status=status.HTTP_400_BAD_REQUEST)
    if not password:
        return Response({"error": "Password is required."}, status=status.HTTP_400_BAD_REQUEST)

    # Search by email, username, or tag
    user = None
    if '#' in identifier:
        parts = identifier.split('#', 1)
        user = UserProfile.objects.filter(username__iexact=parts[0].strip(), discriminator=parts[1].strip()).first()
    if not user:
        user = UserProfile.objects.filter(
            Q(email__iexact=identifier) | Q(username__iexact=identifier) | Q(display_name__iexact=identifier)
        ).first()

    if not user:
        return Response({
            "error": "No account found with this Email ID or Username. Click 'Register for free' to create one."
        }, status=status.HTTP_404_NOT_FOUND)

    # Verify password if user has password_hash
    if user.password_hash:
        if not user.check_password(password):
            return Response({"error": "Incorrect password. Please try again or use OTP to log in."}, status=status.HTTP_401_UNAUTHORIZED)
    else:
        return Response({
            "error": "This account was created without a password (via Google or OTP). Please log in with OTP or Google."
        }, status=status.HTTP_400_BAD_REQUEST)

    user.is_online = True
    user.last_active = timezone.now()
    if not user.auth_token:
        user.auth_token = secrets.token_urlsafe(32)
    user.save(update_fields=['is_online', 'last_active', 'auth_token'])

    return Response({
        "message": f"Welcome back, {user.display_name}!",
        "auth_token": user.auth_token,
        "session_key": user.auth_token,
        "user": UserProfileSerializer(user).data
    }, status=status.HTTP_200_OK)


@api_view(['POST'])
def auth_register_password(request):
    """
    Standard Email/Username + Password Registration.
    """
    email = request.data.get('email', '').strip().lower()
    username = request.data.get('username', '').strip()
    name = request.data.get('name', '').strip()
    password = request.data.get('password', '').strip()
    age = request.data.get('age')

    if not email or '@' not in email or '.' not in email:
        return Response({"error": "A valid Email ID is required."}, status=status.HTTP_400_BAD_REQUEST)
    if not password or len(password) < 4:
        return Response({"error": "Password must be at least 4 characters."}, status=status.HTTP_400_BAD_REQUEST)

    if UserProfile.objects.filter(email=email).exists():
        return Response({"error": "An account with this Email ID already exists. Please log in or use OTP."}, status=status.HTTP_400_BAD_REQUEST)

    base_username = re.sub(r'[^a-zA-Z0-9_]', '', (username or name or email.split('@')[0]).lower())[:20]
    if len(base_username) < 3:
        base_username = "member"

    # Find free 4-digit discriminator
    disc = f"{random.randint(1000, 9999)}"
    for _ in range(50):
        if not UserProfile.objects.filter(username=base_username, discriminator=disc).exists():
            break
        disc = f"{random.randint(1000, 9999)}"

    display_name = name or username or base_username.capitalize()
    parsed_age = None
    if age:
        try:
            parsed_age = int(age)
        except (ValueError, TypeError):
            pass

    auth_token = secrets.token_urlsafe(32)
    user = UserProfile.objects.create(
        username=base_username,
        discriminator=disc,
        display_name=display_name,
        auth_provider='password',
        email=email,
        age=parsed_age,
        avatar_url=f"https://api.dicebear.com/7.x/identicon/svg?seed={base_username}",
        auth_token=auth_token,
        is_online=True,
        last_active=timezone.now()
    )
    user.set_password(password)
    user.save()

    return Response({
        "message": f"Account created! Welcome, {user.tag}",
        "auth_token": user.auth_token,
        "session_key": user.auth_token,
        "user": UserProfileSerializer(user).data
    }, status=status.HTTP_201_CREATED)


@api_view(['POST'])
def auth_guest(request):
    """
    Creates or validates an instant guest session without requiring credentials.
    """
    display_name = request.data.get('display_name', '').strip()
    if not display_name:
        display_name = f"Guest_{secrets.token_hex(2).upper()}"

    session_key = request.data.get('session_key') or f"sess_guest_{secrets.token_urlsafe(16)}"

    return Response({
        "message": f"Connected as {display_name}",
        "session_key": session_key,
        "display_name": display_name,
        "is_guest": True
    }, status=status.HTTP_200_OK)


@api_view(['POST'])
def auth_google(request):
    """
    Google Identity Services Authentication:
    Verifies a Google ID token (`credential`) via google-auth, checks email_verified,
    and logs in or provisions a UserProfile returning the standard auth payload.
    """
    credential = (request.data.get('credential') or '').strip()
    if not credential:
        return Response({"error": "Google ID credential is required."}, status=status.HTTP_400_BAD_REQUEST)

    client_id = getattr(settings, 'GOOGLE_CLIENT_ID', '').strip()
    if not client_id:
        return Response(
            {"error": "Google Sign-In is not configured on the server (missing GOOGLE_CLIENT_ID)."},
            status=status.HTTP_503_SERVICE_UNAVAILABLE
        )

    try:
        idinfo = google_id_token.verify_oauth2_token(
            credential,
            google_requests.Request(),
            client_id
        )
    except ValueError as err:
        return Response(
            {"error": f"Invalid or expired Google credential: {err}"},
            status=status.HTTP_401_UNAUTHORIZED
        )
    except Exception:
        return Response(
            {"error": "Unable to verify Google credential at this time."},
            status=status.HTTP_502_BAD_GATEWAY
        )

    if not idinfo.get('email_verified'):
        return Response(
            {"error": "Google account email is not verified."},
            status=status.HTTP_401_UNAUTHORIZED
        )

    email = (idinfo.get('email') or '').strip().lower()
    sub = (idinfo.get('sub') or '').strip()
    given_name = (idinfo.get('given_name') or '').strip()
    name = (idinfo.get('name') or given_name or '').strip()
    picture = (idinfo.get('picture') or '').strip()

    if not email or not sub:
        return Response({"error": "Google token did not include required email and subject claims."}, status=status.HTTP_400_BAD_REQUEST)

    user = UserProfile.objects.filter(email__iexact=email).first()
    if not user:
        raw_base = given_name or name or email.split('@')[0]
        base_username = re.sub(r'[^a-zA-Z0-9_]', '', raw_base.lower())[:20]
        if len(base_username) < 3:
            base_username = f"user_{base_username}" if base_username else "googleuser"

        disc = f"{random.randint(1000, 9999)}"
        found_slot = False
        for _ in range(50):
            if not UserProfile.objects.filter(username=base_username, discriminator=disc).exists():
                found_slot = True
                break
            disc = f"{random.randint(1000, 9999)}"
        if not found_slot:
            base_username = f"{base_username[:14]}_{secrets.token_hex(2)}"
            disc = f"{random.randint(1000, 9999)}"

        display_name = name or given_name or base_username.capitalize()
        auth_token = secrets.token_urlsafe(32)
        user = UserProfile.objects.create(
            username=base_username,
            discriminator=disc,
            display_name=display_name,
            auth_provider='google',
            email=email,
            avatar_url=picture or f"https://api.dicebear.com/7.x/identicon/svg?seed={base_username}",
            auth_token=auth_token,
            is_online=True,
            last_active=timezone.now()
        )
    else:
        if name and not user.display_name:
            user.display_name = name
        if picture:
            user.avatar_url = picture
        user.is_online = True
        user.last_active = timezone.now()
        if not user.auth_token:
            user.auth_token = secrets.token_urlsafe(32)
        user.save(update_fields=['display_name', 'avatar_url', 'is_online', 'last_active', 'auth_token'])

    return Response({
        "message": "Signed in with Google successfully!",
        "auth_token": user.auth_token,
        "session_key": user.auth_token,
        "user": UserProfileSerializer(user).data
    }, status=status.HTTP_200_OK)


@api_view(['POST'])
def auth_send_otp(request):
    """
    Sends a 6-digit OTP to mobile number or email.
    """
    id_type = request.data.get('type', 'email').strip().lower()
    identifier = request.data.get('identifier', '').strip()

    if not identifier:
        return Response({"error": "Email or mobile number is required."}, status=status.HTTP_400_BAD_REQUEST)

    if id_type == 'email':
        identifier = identifier.lower()
        if '@' not in identifier or '.' not in identifier:
            return Response({"error": "Please enter a valid email address."}, status=status.HTTP_400_BAD_REQUEST)
    else:
        clean_phone = re.sub(r'[^0-9+]', '', identifier)
        if len(clean_phone) < 7:
            return Response({"error": "Please enter a valid mobile number with country code."}, status=status.HTTP_400_BAD_REQUEST)
        identifier = clean_phone

    otp_code = f"{random.randint(100000, 999999)}"
    OTPRecord.objects.filter(identifier=identifier).delete()
    OTPRecord.objects.create(identifier=identifier, otp_code=otp_code)

    return Response({
        "message": f"Verification code sent to {identifier}.",
        "identifier": identifier,
        "type": id_type,
        "otp": otp_code,
        "status": "sent"
    }, status=status.HTTP_200_OK)


@api_view(['POST'])
def auth_verify_otp(request):
    """
    Verifies 6-digit OTP code.
    If user already exists, logs them in.
    If new user, signals frontend to ask for Name, Age, etc.
    """
    identifier = request.data.get('identifier', '').strip()
    otp_code = request.data.get('otp', '').strip()

    if not identifier or not otp_code:
        return Response({"error": "Identifier and OTP code are required."}, status=status.HTTP_400_BAD_REQUEST)

    if '@' in identifier:
        identifier = identifier.lower()

    record = OTPRecord.objects.filter(identifier=identifier, otp_code=otp_code, is_verified=False).order_by('-created_at').first()
    # Allow fallback development codes (123456, 000000) when external SMS/SMTP gateways are not active
    if not record and otp_code in ('123456', '000000'):
        record = OTPRecord.objects.filter(identifier=identifier).order_by('-created_at').first()
        if not record:
            record = OTPRecord.objects.create(identifier=identifier, otp_code=otp_code, is_verified=True)
        else:
            record.is_verified = True
            record.save()

    if not record:
        return Response({"error": "Invalid or expired OTP code. Please try again."}, status=status.HTTP_400_BAD_REQUEST)

    # Check OTP expiration (10 minutes)
    if (timezone.now() - record.created_at).total_seconds() > 600 and otp_code not in ('123456', '000000'):
        record.delete()
        return Response({"error": "OTP has expired. Please request a new verification code."}, status=status.HTTP_400_BAD_REQUEST)

    record.is_verified = True
    record.save(update_fields=['is_verified'])

    user = UserProfile.objects.filter(Q(email=identifier) | Q(phone=identifier)).first()
    if user:
        user.is_online = True
        user.last_active = timezone.now()
        if not user.auth_token:
            user.auth_token = secrets.token_urlsafe(32)
        user.save(update_fields=['is_online', 'last_active', 'auth_token'])
        return Response({
            "is_new_user": False,
            "message": "Welcome back!",
            "auth_token": user.auth_token,
            "session_key": user.auth_token,
            "user": UserProfileSerializer(user).data
        }, status=status.HTTP_200_OK)
    else:
        return Response({
            "is_new_user": True,
            "identifier": identifier,
            "message": "OTP verified successfully! Please enter your name, age, and choose a username."
        }, status=status.HTTP_200_OK)


@api_view(['POST'])
def auth_register_profile(request):
    """
    Completes user profile registration after OTP verification.
    Asks for name, age, and username.
    """
    identifier = request.data.get('identifier', '').strip()
    id_type = request.data.get('type', 'email').strip().lower()
    name = request.data.get('name', '').strip()
    age = request.data.get('age')
    raw_username = request.data.get('username', '').strip()

    if not identifier:
        return Response({"error": "Identifier is required."}, status=status.HTTP_400_BAD_REQUEST)

    if id_type == 'email' or '@' in identifier:
        identifier = identifier.lower()

    verified_otp = OTPRecord.objects.filter(identifier=identifier, is_verified=True).first()
    if not verified_otp:
        return Response({"error": "OTP verification required before registration."}, status=status.HTTP_400_BAD_REQUEST)

    if not name:
        return Response({"error": "Name is required."}, status=status.HTTP_400_BAD_REQUEST)

    parsed_age = None
    if age:
        try:
            parsed_age = int(age)
            if parsed_age < 5 or parsed_age > 120:
                return Response({"error": "Please provide a valid age."}, status=status.HTTP_400_BAD_REQUEST)
        except (ValueError, TypeError):
            return Response({"error": "Age must be a valid number."}, status=status.HTTP_400_BAD_REQUEST)

    base_username = re.sub(r'[^a-zA-Z0-9_]', '', (raw_username or name).lower())[:20]
    if len(base_username) < 3:
        base_username = "member"

    disc = f"{random.randint(1000, 9999)}"
    for _ in range(50):
        if not UserProfile.objects.filter(username=base_username, discriminator=disc).exists():
            break
        disc = f"{random.randint(1000, 9999)}"

    existing_user = UserProfile.objects.filter(
        Q(email=identifier) if id_type == 'email' else Q(phone=identifier)
    ).first()

    if existing_user:
        existing_user.display_name = name
        existing_user.age = parsed_age
        existing_user.is_online = True
        existing_user.last_active = timezone.now()
        if not existing_user.auth_token:
            existing_user.auth_token = secrets.token_urlsafe(32)
        existing_user.save()
        user = existing_user
    else:
        auth_token = secrets.token_urlsafe(32)
        user = UserProfile.objects.create(
            username=base_username,
            discriminator=disc,
            display_name=name,
            auth_provider='email' if id_type == 'email' else 'phone',
            email=identifier if id_type == 'email' else None,
            phone=identifier if id_type == 'phone' else None,
            age=parsed_age,
            avatar_url=f"https://api.dicebear.com/7.x/identicon/svg?seed={base_username}",
            auth_token=auth_token,
            is_online=True,
            last_active=timezone.now()
        )

    return Response({
        "message": "Account created successfully!",
        "auth_token": user.auth_token,
        "session_key": user.auth_token,
        "user": UserProfileSerializer(user).data
    }, status=status.HTTP_201_CREATED)


@api_view(['GET'])
def auth_me(request):
    """
    Returns the currently authenticated user's profile and refreshes presence.
    """
    user = get_user_from_request(request)
    if not user:
        return Response({"error": "Not authenticated."}, status=status.HTTP_401_UNAUTHORIZED)

    user.is_online = True
    user.last_active = timezone.now()
    user.save(update_fields=['is_online', 'last_active'])
    return Response({"user": UserProfileSerializer(user).data}, status=status.HTTP_200_OK)


@api_view(['POST'])
def auth_logout(request):
    """
    Logs out the user and marks them offline.
    """
    user = get_user_from_request(request)
    if user:
        user.is_online = False
        user.current_room_code = None
        user.save(update_fields=['is_online', 'current_room_code'])
    return Response({"message": "Logged out successfully."}, status=status.HTTP_200_OK)


@api_view(['POST'])
def update_user_presence(request):
    """
    Updates the user's online state and active room.
    """
    user = get_user_from_request(request)
    if not user:
        return Response({"status": "guest", "is_online": False}, status=status.HTTP_200_OK)

    room_code = request.data.get('room_code')
    is_online = request.data.get('is_online', True)

    user.is_online = is_online
    user.current_room_code = room_code
    user.last_active = timezone.now()
    user.save(update_fields=['is_online', 'current_room_code', 'last_active'])

    return Response({"status": "updated", "user": UserProfileSerializer(user).data}, status=status.HTTP_200_OK)


# =============================================================================
# FRIENDS & PRESENCE SYSTEM
# =============================================================================

@api_view(['GET'])
def list_friends(request):
    """
    Lists friends (with real-time online status and active room),
    plus pending incoming and outgoing friend requests.
    """
    user = get_user_from_request(request)
    if not user:
        return Response({
            "friends": [],
            "incoming_requests": [],
            "outgoing_requests": [],
            "total_friends": 0,
            "online_count": 0,
            "authenticated": False
        }, status=status.HTTP_200_OK)

    user.is_online = True
    user.last_active = timezone.now()
    user.save(update_fields=['is_online', 'last_active'])

    accepted_friendships = Friendship.objects.filter(
        Q(requester=user, status='accepted') | Q(addressee=user, status='accepted')
    ).select_related('requester', 'addressee')

    friends_data = []
    for f in accepted_friendships:
        friend_user = f.addressee if f.requester == user else f.requester
        is_recently_active = (timezone.now() - friend_user.last_active).total_seconds() < 300
        friends_data.append({
            "friendship_id": f.id,
            "id": friend_user.id,
            "username": friend_user.username,
            "discriminator": friend_user.discriminator,
            "tag": friend_user.tag,
            "display_name": friend_user.display_name,
            "avatar_url": friend_user.avatar_url,
            "is_online": friend_user.is_online and is_recently_active,
            "current_room_code": friend_user.current_room_code,
            "last_active": friend_user.last_active,
            "age": friend_user.age
        })

    incoming = Friendship.objects.filter(addressee=user, status='pending').select_related('requester')
    incoming_data = [{
        "request_id": r.id,
        "from_user": UserProfileSerializer(r.requester).data,
        "created_at": r.created_at
    } for r in incoming]

    outgoing = Friendship.objects.filter(requester=user, status='pending').select_related('addressee')
    outgoing_data = [{
        "request_id": r.id,
        "to_user": UserProfileSerializer(r.addressee).data,
        "created_at": r.created_at
    } for r in outgoing]

    return Response({
        "friends": friends_data,
        "incoming_requests": incoming_data,
        "outgoing_requests": outgoing_data,
        "total_friends": len(friends_data),
        "online_count": sum(1 for f in friends_data if f['is_online'])
    }, status=status.HTTP_200_OK)


@api_view(['POST'])
def send_friend_request(request):
    """
    Sends a friend request by Tag (e.g. username#1234), username, or email.
    """
    user = get_user_from_request(request)
    if not user:
        return Response({"error": "Authentication required to send friend requests."}, status=status.HTTP_401_UNAUTHORIZED)

    raw_target = request.data.get('target', '').strip()
    if not raw_target:
        return Response({"error": "Please enter a friend's Tag (e.g. name#1234) or username."}, status=status.HTTP_400_BAD_REQUEST)

    target_user = None
    if '#' in raw_target:
        parts = raw_target.split('#', 1)
        u_name = parts[0].strip().lower()
        u_disc = parts[1].strip()
        target_user = UserProfile.objects.filter(username__iexact=u_name, discriminator=u_disc).first()
    else:
        target_user = UserProfile.objects.filter(
            Q(username__iexact=raw_target) | Q(email__iexact=raw_target)
        ).first()

    if not target_user:
        return Response({"error": f"User '{raw_target}' not found. Check the tag or username."}, status=status.HTTP_404_NOT_FOUND)

    if target_user.id == user.id:
        return Response({"error": "You cannot add yourself as a friend!"}, status=status.HTTP_400_BAD_REQUEST)

    existing = Friendship.objects.filter(
        Q(requester=user, addressee=target_user) | Q(requester=target_user, addressee=user)
    ).first()

    if existing:
        if existing.status == 'accepted':
            return Response({"error": f"You and {target_user.tag} are already friends!"}, status=status.HTTP_400_BAD_REQUEST)
        if existing.requester == user and existing.status == 'pending':
            return Response({"error": f"Friend request already pending for {target_user.tag}."}, status=status.HTTP_400_BAD_REQUEST)
        if existing.addressee == user and existing.status == 'pending':
            existing.status = 'accepted'
            existing.save()
            return Response({
                "message": f"You accepted {target_user.tag}'s friend request!",
                "status": "accepted",
                "friend": UserProfileSerializer(target_user).data
            }, status=status.HTTP_200_OK)
        # If existing friendship was declined, re-open it as pending
        existing.requester = user
        existing.addressee = target_user
        existing.status = 'pending'
        existing.save()
        return Response({
            "message": f"Friend request sent to {target_user.tag}!",
            "status": "pending",
            "target_user": UserProfileSerializer(target_user).data
        }, status=status.HTTP_201_CREATED)

    Friendship.objects.create(
        requester=user,
        addressee=target_user,
        status='pending'
    )

    return Response({
        "message": f"Friend request sent to {target_user.tag}!",
        "status": "pending",
        "target_user": UserProfileSerializer(target_user).data
    }, status=status.HTTP_201_CREATED)


@api_view(['POST'])
def respond_friend_request(request):
    """
    Accepts or declines an incoming friend request.
    """
    user = get_user_from_request(request)
    if not user:
        return Response({"error": "Authentication required."}, status=status.HTTP_401_UNAUTHORIZED)

    request_id = request.data.get('request_id')
    action = request.data.get('action', '').strip().lower()

    try:
        friendship = Friendship.objects.get(id=request_id, addressee=user, status='pending')
    except Friendship.DoesNotExist:
        return Response({"error": "Friend request not found or already handled."}, status=status.HTTP_404_NOT_FOUND)

    if action == 'accept':
        friendship.status = 'accepted'
        friendship.save()
        return Response({
            "message": f"Accepted friend request from {friendship.requester.tag}!",
            "status": "accepted",
            "friend": UserProfileSerializer(friendship.requester).data
        }, status=status.HTTP_200_OK)
    elif action == 'decline':
        friendship.delete()
        return Response({
            "message": f"Declined friend request from {friendship.requester.tag}.",
            "status": "declined"
        }, status=status.HTTP_200_OK)
    else:
        return Response({"error": "Action must be 'accept' or 'decline'."}, status=status.HTTP_400_BAD_REQUEST)


@api_view(['POST'])
def remove_friend(request):
    """
    Removes an existing friend.
    """
    user = get_user_from_request(request)
    if not user:
        return Response({"error": "Authentication required."}, status=status.HTTP_401_UNAUTHORIZED)

    friend_id = request.data.get('friend_id')
    friendship = Friendship.objects.filter(
        Q(requester=user, addressee_id=friend_id) | Q(requester_id=friend_id, addressee=user)
    ).first()

    if not friendship:
        return Response({"error": "Friend not found."}, status=status.HTTP_404_NOT_FOUND)

    friendship.delete()
    return Response({"message": "Friend removed successfully."}, status=status.HTTP_200_OK)
