from django.urls import path
from . import views  

urlpatterns = [
    # Room Management
    path('rooms/public/', views.list_public_rooms, name='public-rooms'),
    path('rooms/create/', views.create_room, name='create-room'),
    path('rooms/join/<str:room_code>/', views.join_room, name='join-room'),
    path('rooms/<str:room_code>/', views.get_room_details, name='room-details'),

    # Authentication & User Profiles (Password, Google OAuth, Email/Phone OTP, Guest)
    path('auth/login/', views.auth_login, name='auth-login'),
    path('auth/register-password/', views.auth_register_password, name='auth-register-password'),
    path('auth/guest/', views.auth_guest, name='auth-guest'),
    path('auth/google/', views.auth_google, name='auth-google'),
    path('auth/otp/send/', views.auth_send_otp, name='auth-send-otp'),
    path('auth/otp/verify/', views.auth_verify_otp, name='auth-verify-otp'),
    path('auth/register/', views.auth_register_profile, name='auth-register'),
    path('auth/me/', views.auth_me, name='auth-me'),
    path('auth/logout/', views.auth_logout, name='auth-logout'),
    path('auth/presence/', views.update_user_presence, name='auth-presence'),

    # Discord-Style Friends & Real-Time Status
    path('friends/', views.list_friends, name='list-friends'),
    path('friends/request/', views.send_friend_request, name='send-friend-request'),
    path('friends/respond/', views.respond_friend_request, name='respond-friend-request'),
    path('friends/remove/', views.remove_friend, name='remove-friend'),
]

