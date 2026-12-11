# backend/watchparty/consumers.py

import json
from channels.generic.websocket import AsyncWebsocketConsumer
from channels.db import database_sync_to_async
from .models import Room, Participant, ChatMessage

class WatchPartyConsumer(AsyncWebsocketConsumer):
    async def connect(self):
        # Extract and normalize room code (uppercase, stripped) from the WebSocket URL route
        raw_code = self.scope['url_route']['kwargs'].get('room_code', '')
        self.room_code = raw_code.strip().upper()
        self.room_group_name = f"room_{self.room_code}"
        self.session_key = None

        # Join the channel group for this room
        await self.channel_layer.group_add(
            self.room_group_name,
            self.channel_name
        )
        await self.accept()

    async def disconnect(self, close_code):
        # If this session key disconnected, verify room has an active admin
        if self.session_key:
            # Broadcast screen share stopped in case this participant was presenting
            await self.channel_layer.group_send(
                self.room_group_name,
                {
                    "type": "broadcast_event",
                    "event_data": {
                        "action": "screen_share_stopped",
                        "sender_session_key": self.session_key
                    }
                }
            )

            new_admin_key, new_admin_name = await self.ensure_room_has_admin()
            if new_admin_key:
                participants = await self.get_room_participants()
                await self.channel_layer.group_send(
                    self.room_group_name,
                    {
                        "type": "broadcast_event",
                        "event_data": {
                            "action": "admin_transferred",
                            "new_admin_session_key": new_admin_key,
                            "new_admin_name": new_admin_name,
                            "participants": participants
                        }
                    }
                )

        # Leave the channel group when disconnected
        await self.channel_layer.group_discard(
            self.room_group_name,
            self.channel_name
        )

    # Receive message from WebSocket client (React frontend)
    async def receive(self, text_data):
        try:
            data = json.loads(text_data)
        except (json.JSONDecodeError, TypeError) as e:
            print(f"[WatchParty WS Error] Invalid JSON in room {getattr(self, 'room_code', '?')}: {e}", flush=True)
            return

        action = data.get('action')
        session_key = data.get('session_key')

        if not action:
            return

        if session_key:
            self.session_key = session_key

        try:
            # 1. Presence / Join Event
            if action == 'join':
                participants = await self.get_room_participants()
                await self.channel_layer.group_send(
                    self.room_group_name,
                    {
                        "type": "broadcast_event",
                        "event_data": {
                            "action": "participant_list_update",
                            "participants": participants
                        }
                    }
                )
                return

            # 2a. End Room for Everyone (Host Only)
            if action == 'end_room':
                sender = await self.get_participant(session_key)
                if sender and sender.is_admin:
                    await self.channel_layer.group_send(
                        self.room_group_name,
                        {
                            "type": "broadcast_event",
                            "event_data": {
                                "action": "room_ended",
                                "message": "WatchParty was ended by the Host."
                            }
                        }
                    )
                    await self.delete_room_data()
                return

            # 2b. Transfer Host/Admin and Leave
            if action == 'transfer_admin_and_leave':
                target_key = data.get('new_admin_session_key')
                new_admin_name = await self.transfer_admin_in_db(session_key, target_key)
                participants = await self.get_room_participants()
                await self.channel_layer.group_send(
                    self.room_group_name,
                    {
                        "type": "broadcast_event",
                        "event_data": {
                            "action": "admin_transferred",
                            "new_admin_session_key": target_key,
                            "new_admin_name": new_admin_name,
                            "participants": participants
                        }
                    }
                )
                return

            # 2c. Normal Participant Leave
            if action == 'leave_room':
                left_name = await self.remove_participant_from_db(session_key)
                new_admin_key, new_admin_name = await self.ensure_room_has_admin()
                participants = await self.get_room_participants()
                await self.channel_layer.group_send(
                    self.room_group_name,
                    {
                        "type": "broadcast_event",
                        "event_data": {
                            "action": "participant_left",
                            "session_key": session_key,
                            "display_name": left_name,
                            "new_admin_session_key": new_admin_key,
                            "new_admin_name": new_admin_name,
                            "participants": participants
                        }
                    }
                )
                return

            # 2d. Member Request for Voice / Video Access
            if action == 'request_media_access':
                sender = await self.get_participant(session_key)
                sender_name = sender.display_name if sender else data.get('sender_name', 'Participant')
                await self.channel_layer.group_send(
                    self.room_group_name,
                    {
                        "type": "broadcast_event",
                        "event_data": {
                            "action": "media_access_requested",
                            "sender_session_key": session_key,
                            "sender_name": sender_name,
                            "media_type": data.get('media_type', 'voice_and_video')
                        }
                    }
                )
                return

            # 2e. Admin Mute All Command
            if action == 'mute_all':
                sender = await self.get_participant(session_key)
                sender_name = sender.display_name if sender else 'Host'
                await self.channel_layer.group_send(
                    self.room_group_name,
                    {
                        "type": "broadcast_event",
                        "event_data": {
                            "action": "mute_all",
                            "sender_name": sender_name
                        }
                    }
                )
                return

            # 2f. Stop Presenting (Broadcast to all clients so everyone leaves presentation mode)
            if action == 'stop_presenting':
                sender = await self.get_participant(session_key)
                sender_name = sender.display_name if sender else data.get('sender_name', 'Host')
                await self.channel_layer.group_send(
                    self.room_group_name,
                    {
                        "type": "broadcast_event",
                        "event_data": {
                            "action": "presentation_stopped",
                            "sender_session_key": session_key,
                            "sender_name": sender_name
                        }
                    }
                )
                return

            # 3. WebRTC Peer-to-Peer Signaling (Screen Share & Voice/Video)
            webrtc_actions = [
                'webrtc_offer', 'webrtc_answer', 'webrtc_ice_candidate', 'webrtc_viewer_ready',
                'screen_share_started', 'screen_share_stopped', 'request_screen_state',
                'voice_offer', 'voice_answer', 'voice_ice_candidate',
                'voice_state_update', 'user_speaking'
            ]
            if action in webrtc_actions:
                sender = await self.get_participant(session_key)
                sender_name = sender.display_name if sender else data.get('sender_name', 'Participant')

                payload = dict(data)
                payload["action"] = action
                payload["sender_session_key"] = session_key
                payload["sender_name"] = sender_name

                await self.channel_layer.group_send(
                    self.room_group_name,
                    {
                        "type": "broadcast_event",
                        "event_data": payload
                    }
                )
                return

            # 4. Floating Emoji Reactions
            if action == 'emoji_reaction':
                sender = await self.get_participant(session_key)
                sender_name = sender.display_name if sender else 'Participant'
                await self.channel_layer.group_send(
                    self.room_group_name,
                    {
                        "type": "broadcast_event",
                        "event_data": {
                            "action": "emoji_reaction",
                            "emoji": data.get('emoji', '👍'),
                            "sender_name": sender_name,
                            "sender_session_key": session_key,
                            "reaction_id": data.get('reaction_id')
                        }
                    }
                )
                return

            # 4b. Live Room Chat Message (Validates membership & broadcasts)
            if action == 'chat_message':
                text = (data.get('text') or data.get('message') or '').strip()
                if text:
                    sender = await self.get_participant(session_key)
                    if not sender:
                        await self.send(text_data=json.dumps({
                            "action": "error",
                            "error": "You must be a member of this room to send chat messages."
                        }))
                        return

                    sender_name = sender.display_name
                    sender_role = "Host" if sender.is_admin else "Participant"
                    saved_msg = await self.save_chat_message(session_key, sender_name, sender.is_admin, text)
                    if saved_msg:
                        await self.channel_layer.group_send(
                            self.room_group_name,
                            {
                                "type": "broadcast_event",
                                "event_data": {
                                    "action": "chat_message",
                                    "type": "chat_message",
                                    "id": saved_msg["id"],
                                    "sender": sender_name,
                                    "sender_name": sender_name,
                                    "sender_role": sender_role,
                                    "sender_session_key": session_key,
                                    "is_admin": sender.is_admin,
                                    "text": text,
                                    "message": text,
                                    "timestamp": saved_msg["created_at"],
                                    "created_at": saved_msg["created_at"]
                                }
                            }
                        )
                return

            # 4c. Simple Direct Control Handover System:
            # Request Control -> Approve / Grant / Hand Over -> Release / Hand Back -> Take Back
            if action in ['handover_control', 'grant_control']:
                sender = await self.get_participant(session_key)
                if sender and (sender.is_admin or sender.can_control):
                    target_key = data.get('target_session_key')
                    target_session_key, target_name = await self.set_active_controller(target_key)
                    participants = await self.get_room_participants()
                    await self.channel_layer.group_send(
                        self.room_group_name,
                        {
                            "type": "broadcast_event",
                            "event_data": {
                                "action": "control_handed_over",
                                "type": "control_handed_over",
                                "controller_session_key": target_session_key or target_key,
                                "active_controller_key": target_session_key or target_key,
                                "controller_name": target_name or data.get('target_name', 'Participant'),
                                "active_controller_name": target_name or data.get('target_name', 'Participant'),
                                "previous_controller_name": sender.display_name,
                                "sender_session_key": session_key,
                                "sender_name": sender.display_name,
                                "participants": participants
                            }
                        }
                    )
                return

            if action == 'request_control':
                sender = await self.get_participant(session_key)
                sender_name = sender.display_name if sender else (data.get('sender_name') or 'Participant')
                await self.channel_layer.group_send(
                    self.room_group_name,
                    {
                        "type": "broadcast_event",
                        "event_data": {
                            "action": "control_requested",
                            "type": "control_requested",
                            "requester_session_key": session_key,
                            "requester_name": sender_name
                        }
                    }
                )
                return

            if action in ['release_control', 'hand_back_control']:
                sender = await self.get_participant(session_key)
                if sender and sender.can_control:
                    admin_key, admin_name = await self.release_controller(session_key)
                    participants = await self.get_room_participants()
                    await self.channel_layer.group_send(
                        self.room_group_name,
                        {
                            "type": "broadcast_event",
                            "event_data": {
                                "action": "control_handed_over",
                                "type": "control_handed_over",
                                "controller_session_key": admin_key,
                                "active_controller_key": admin_key,
                                "controller_name": admin_name,
                                "active_controller_name": admin_name,
                                "previous_controller_name": sender.display_name,
                                "is_released": True,
                                "sender_session_key": session_key,
                                "sender_name": sender.display_name,
                                "participants": participants
                            }
                        }
                    )
                return

            if action == 'take_back_control':
                sender = await self.get_participant(session_key)
                if sender and sender.is_admin:
                    admin_key, admin_name = await self.take_back_controller(session_key)
                    participants = await self.get_room_participants()
                    await self.channel_layer.group_send(
                        self.room_group_name,
                        {
                            "type": "broadcast_event",
                            "event_data": {
                                "action": "control_handed_over",
                                "type": "control_handed_over",
                                "controller_session_key": admin_key or session_key,
                                "active_controller_key": admin_key or session_key,
                                "controller_name": admin_name or sender.display_name,
                                "active_controller_name": admin_name or sender.display_name,
                                "is_take_back": True,
                                "sender_session_key": session_key,
                                "sender_name": sender.display_name,
                                "participants": participants
                            }
                        }
                    )
                return

            # 4d. Remote Media Action Signal (Backward compatibility)
            if action == 'remote_media_action':
                sender = await self.get_participant(session_key)
                if sender and (sender.is_admin or sender.can_control):
                    media_act = data.get('media_action', 'pause')
                    offset = data.get('offset', 0)
                    await self.channel_layer.group_send(
                        self.room_group_name,
                        {
                            "type": "broadcast_event",
                            "event_data": {
                                "action": "remote_media_action",
                                "type": "remote_media_action",
                                "media_action": media_act,
                                "offset": offset,
                                "sender_session_key": session_key,
                                "sender_name": sender.display_name
                            }
                        }
                    )
                return

            # 5. RBAC & Database-verified actions
            is_authorized, name, extra = await self.process_action_in_db(session_key, data)

            if not is_authorized:
                await self.send(text_data=json.dumps({
                    "action": "error",
                    "error": "You do not have permission to perform this action."
                }))
                return

            broadcast_payload = dict(data)

            if action in ['play', 'pause', 'seek']:
                broadcast_payload['sender_name'] = name

            elif action in [
                'grant_permission', 'revoke_permission',
                'grant_voice', 'revoke_voice',
                'grant_video', 'revoke_video',
                'grant_all_media', 'revoke_all_media',
                'deny_media_access'
            ]:
                participants = await self.get_room_participants()
                broadcast_payload['action'] = 'permission_updated'
                broadcast_payload['target_name'] = name
                broadcast_payload['target_session_key'] = extra.get('target_session_key')
                broadcast_payload['sub_action'] = action
                broadcast_payload['participants'] = participants

            elif action == 'toggle_admin':
                participants = await self.get_room_participants()
                broadcast_payload['action'] = 'admin_status_updated'
                broadcast_payload['target_name'] = name
                broadcast_payload['is_admin'] = extra.get('is_admin')
                broadcast_payload['participants'] = participants

            elif action == 'kick_user':
                participants = await self.get_room_participants()
                broadcast_payload['action'] = 'user_kicked'
                broadcast_payload['target_name'] = name
                broadcast_payload['target_session_key'] = extra.get('target_session_key')
                broadcast_payload['participants'] = participants

            # Broadcast the verified action to the room group
            await self.channel_layer.group_send(
                self.room_group_name,
                {
                    "type": "broadcast_event",
                    "event_data": broadcast_payload
                }
            )
        except Exception as e:
            print(f"[WatchParty WS Error] Room {getattr(self, 'room_code', '?')} action '{action}' failed: {e}", flush=True)
            try:
                await self.send(text_data=json.dumps({
                    "action": "error",
                    "error": f"Action '{action}' failed: {str(e)}"
                }))
            except Exception:
                pass

    # Handler to send data down to each client in the group
    async def broadcast_event(self, event):
        await self.send(text_data=json.dumps(event['event_data']))

    @database_sync_to_async
    def get_participant(self, session_key):
        if not session_key:
            return None
        try:
            room = Room.objects.filter(room_code__iexact=self.room_code).first()
            if not room:
                return None
            return Participant.objects.filter(room=room, session_key=session_key).first()
        except Exception:
            return None

    @database_sync_to_async
    def get_room_participants(self):
        try:
            room = Room.objects.filter(room_code__iexact=self.room_code).first()
            if not room:
                return []
            return [
                {
                    "id": p.id,
                    "display_name": p.display_name,
                    "session_key": p.session_key,
                    "is_admin": p.is_admin,
                    "can_control": p.can_control,
                    "can_voice": p.can_voice,
                    "can_video": p.can_video,
                    "joined_at": p.joined_at.isoformat() if p.joined_at else None
                }
                for p in room.participants.all()
            ]
        except Exception:
            return []

    @database_sync_to_async
    def process_action_in_db(self, session_key, data):
        action = data.get('action')
        try:
            room = Room.objects.filter(room_code__iexact=self.room_code).first()
            if not room:
                return False, None, {}

            participant = Participant.objects.filter(room=room, session_key=session_key).first()

            # Playback actions: require can_control=True OR is_admin=True
            if action in ['play', 'pause', 'seek']:
                has_perm = (participant.can_control or participant.is_admin) if participant else True
                display_name = participant.display_name if participant else data.get('sender_name', 'Participant')
                return has_perm, display_name, {}

            if not participant:
                return False, None, {}

            # Playback Permission Grant / Revoke
            elif action in ['grant_permission', 'revoke_permission']:
                if participant.is_admin:
                    target_session = data.get('target_session_key')
                    target_participant = Participant.objects.filter(room=room, session_key=target_session).first()
                    if target_participant:
                        target_participant.can_control = (action == 'grant_permission')
                        target_participant.save()
                        return True, target_participant.display_name, {"target_session_key": target_session}
                return False, None, {}

            # Voice & Video Permissions Control (Admin Only)
            elif action in ['grant_voice', 'revoke_voice']:
                if participant.is_admin:
                    target_session = data.get('target_session_key')
                    target_participant = Participant.objects.filter(room=room, session_key=target_session).first()
                    if target_participant:
                        target_participant.can_voice = (action == 'grant_voice')
                        target_participant.save()
                        return True, target_participant.display_name, {"target_session_key": target_session}
                return False, None, {}

            elif action in ['grant_video', 'revoke_video']:
                if participant.is_admin:
                    target_session = data.get('target_session_key')
                    target_participant = Participant.objects.filter(room=room, session_key=target_session).first()
                    if target_participant:
                        target_participant.can_video = (action == 'grant_video')
                        target_participant.save()
                        return True, target_participant.display_name, {"target_session_key": target_session}
                return False, None, {}

            elif action in ['grant_all_media', 'revoke_all_media']:
                if participant.is_admin:
                    target_session = data.get('target_session_key')
                    target_participant = Participant.objects.filter(room=room, session_key=target_session).first()
                    if target_participant:
                        is_grant = (action == 'grant_all_media')
                        target_participant.can_voice = is_grant
                        target_participant.can_video = is_grant
                        target_participant.save()
                        return True, target_participant.display_name, {"target_session_key": target_session}
                return False, None, {}

            elif action == 'deny_media_access':
                if participant.is_admin:
                    target_session = data.get('target_session_key')
                    target_participant = Participant.objects.filter(room=room, session_key=target_session).first()
                    target_name = target_participant.display_name if target_participant else 'Participant'
                    return True, target_name, {"target_session_key": target_session}
                return False, None, {}

            # Toggle admin status: requires is_admin=True
            elif action == 'toggle_admin':
                if participant.is_admin:
                    target_session = data.get('target_session_key')
                    target_participant = Participant.objects.filter(room=room, session_key=target_session).first()
                    if target_participant:
                        target_participant.is_admin = not target_participant.is_admin
                        if target_participant.is_admin:
                            target_participant.can_control = True
                            target_participant.can_voice = True
                            target_participant.can_video = True
                        target_participant.save()
                        return True, target_participant.display_name, {"is_admin": target_participant.is_admin}
                return False, None, {}

            # Kick user: requires is_admin=True
            elif action == 'kick_user':
                if participant.is_admin:
                    target_session = data.get('target_session_key')
                    target_participant = Participant.objects.filter(room=room, session_key=target_session).first()
                    if target_participant:
                        target_name = target_participant.display_name
                        target_participant.delete()
                        return True, target_name, {"target_session_key": target_session}
                return False, None, {}

            return True, participant.display_name, {}
        except Exception as e:
            print("Error in process_action_in_db:", e)
            return False, None, {}

    @database_sync_to_async
    def delete_room_data(self):
        try:
            room = Room.objects.filter(room_code__iexact=self.room_code).first()
            if room:
                room.participants.all().delete()
                room.delete()
        except Exception:
            pass

    @database_sync_to_async
    def transfer_admin_in_db(self, old_admin_key, new_admin_key):
        try:
            room = Room.objects.filter(room_code__iexact=self.room_code).first()
            if not room:
                return None
            old_admin = Participant.objects.filter(room=room, session_key=old_admin_key).first()
            if not old_admin or not old_admin.is_admin:
                return None

            new_admin = None
            if new_admin_key:
                new_admin = Participant.objects.filter(room=room, session_key=new_admin_key).first()
            if not new_admin:
                new_admin = Participant.objects.filter(room=room).exclude(session_key=old_admin_key).order_by('joined_at').first()

            if new_admin:
                new_admin.is_admin = True
                new_admin.can_control = True
                new_admin.can_voice = True
                new_admin.can_video = True
                new_admin.save()

            old_admin.delete()
            return new_admin.display_name if new_admin else None
        except Exception as e:
            print("Transfer admin error:", e)
            return None

    @database_sync_to_async
    def remove_participant_from_db(self, session_key):
        try:
            room = Room.objects.filter(room_code__iexact=self.room_code).first()
            if not room:
                return None
            p = Participant.objects.filter(room=room, session_key=session_key).first()
            if p:
                name = p.display_name
                p.delete()
                return name
            return None
        except Exception:
            return None

    @database_sync_to_async
    def ensure_room_has_admin(self):
        try:
            room = Room.objects.filter(room_code__iexact=self.room_code).first()
            if not room:
                return None, None
            has_admin = room.participants.filter(is_admin=True).exists()
            if not has_admin and room.participants.exists():
                oldest = room.participants.order_by('joined_at').first()
                if oldest:
                    oldest.is_admin = True
                    oldest.can_control = True
                    oldest.can_voice = True
                    oldest.can_video = True
                    oldest.save()
                    return oldest.session_key, oldest.display_name
            return None, None
        except Exception:
            return None, None

    @database_sync_to_async
    def save_chat_message(self, session_key, sender_name, is_admin, text):
        try:
            room = Room.objects.filter(room_code__iexact=self.room_code).first()
            if not room:
                return None
            msg = ChatMessage.objects.create(
                room=room,
                sender_name=sender_name,
                sender_session_key=session_key or '',
                is_admin=is_admin,
                message=text
            )
            return {
                "id": msg.id,
                "message": msg.message,
                "sender_name": msg.sender_name,
                "sender_session_key": msg.sender_session_key,
                "is_admin": msg.is_admin,
                "created_at": msg.created_at.isoformat()
            }
        except Exception as e:
            print("save_chat_message error:", e)
            return None

    @database_sync_to_async
    def set_participant_control(self, session_key, can_control):
        try:
            room = Room.objects.filter(room_code__iexact=self.room_code).first()
            if not room:
                return None
            p = Participant.objects.filter(room=room, session_key=session_key).first()
            if p:
                p.can_control = can_control
                p.save()
                return p.display_name
            return None
        except Exception:
            return None

    @database_sync_to_async
    def set_active_controller(self, target_session_key):
        try:
            room = Room.objects.filter(room_code__iexact=self.room_code).first()
            if not room:
                return None, None
            # Reset can_control for non-admin participants so only one active controller at a time
            room.participants.filter(is_admin=False).update(can_control=False)
            target = room.participants.filter(session_key=target_session_key).first()
            if target:
                target.can_control = True
                target.save()
                return target.session_key, target.display_name
            return None, None
        except Exception as e:
            print("set_active_controller error:", e)
            return None, None

    @database_sync_to_async
    def release_controller(self, session_key):
        try:
            room = Room.objects.filter(room_code__iexact=self.room_code).first()
            if not room:
                return None, None
            # Reset can_control for non-admins
            room.participants.filter(is_admin=False).update(can_control=False)
            admin = room.participants.filter(is_admin=True).first()
            if admin:
                admin.can_control = True
                admin.save()
                return admin.session_key, admin.display_name
            return None, None
        except Exception as e:
            print("release_controller error:", e)
            return None, None

    @database_sync_to_async
    def take_back_controller(self, session_key):
        try:
            room = Room.objects.filter(room_code__iexact=self.room_code).first()
            if not room:
                return None, None
            room.participants.filter(is_admin=False).update(can_control=False)
            admin = room.participants.filter(session_key=session_key, is_admin=True).first()
            if admin:
                admin.can_control = True
                admin.save()
                return admin.session_key, admin.display_name
            return None, None
        except Exception as e:
            print("take_back_controller error:", e)
            return None, None
