import React, { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import API from '../services/api';
import Home from './Home';
import ExtensionGuideModal from '../components/ExtensionGuideModal';
import { NoiseSuppressorWorklet_Name } from "@timephy/rnnoise-wasm";
import NoiseSuppressorWorklet from "@timephy/rnnoise-wasm/NoiseSuppressorWorklet?worker&url";
import {
    Users,
    Shield,
    Copy,
    Check,
    ArrowLeft,
    Lock,
    Unlock,
    Play,
    Pause,
    RotateCcw,
    RotateCw,
    Tv,
    Radio,
    Monitor,
    StopCircle,
    MoreVertical,
    UserMinus,
    ShieldCheck,
    ShieldAlert,
    Share2,
    X,
    Mic,
    MicOff,
    Video,
    VideoOff,
    Headphones,
    Volume2,
    VolumeX,
    PhoneOff,
    Hand,
    Sparkles,
    Settings,
    Smile,
    Flame,
    Heart,
    ThumbsUp,
    Laugh,
    Volume1,
    Crown,
    Minimize2,
    Maximize2,
    ChevronLeft,
    ChevronRight,
    ChevronDown,
    ChevronUp,
    AlertTriangle,
    MessageSquare,
    Send,
    Gamepad2,
    Eye,
    EyeOff,
    Pin,
    GripHorizontal,
    Crop,
    PictureInPicture
} from 'lucide-react';

// STUN Servers for WebRTC NAT traversal
const RTC_CONFIG = {
    iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
    ],
};

// Discord Professional Avatar Color System
const DISCORD_AVATAR_COLORS = [
    { bg: 'bg-[#5865f2]', text: 'text-white' }, // Blurple
    { bg: 'bg-[#23a55a]', text: 'text-white' }, // Green
    { bg: 'bg-[#f0b232]', text: 'text-[#111214]' }, // Amber
    { bg: 'bg-[#eb459e]', text: 'text-white' }, // Fuchsia
    { bg: 'bg-[#da373c]', text: 'text-white' }, // Red
    { bg: 'bg-[#4e5058]', text: 'text-white' }, // Charcoal
];

function getParticipantTheme(sessionKey, isHost) {
    if (isHost) {
        return {
            avatarBg: 'bg-[#5865f2]',
            avatarText: 'text-white',
            badgeBg: 'bg-[#f0b232]/20 border border-[#f0b232]/50 text-[#f0b232]',
            border: 'border-[#3f4147]/60'
        };
    }
    let hash = 0;
    for (let i = 0; i < (sessionKey || '').length; i++) {
        hash = (hash << 5) - hash + sessionKey.charCodeAt(i);
        hash |= 0;
    }
    const idx = Math.abs(hash) % DISCORD_AVATAR_COLORS.length;
    return {
        avatarBg: DISCORD_AVATAR_COLORS[idx].bg,
        avatarText: DISCORD_AVATAR_COLORS[idx].text,
        badgeBg: 'bg-[#111214]/80 border border-white/10 text-[#dbdee1]',
        border: 'border-[#3f4147]/60'
    };
}

export default function Room() {
    const { roomCode } = useParams();
    const navigate = useNavigate();

    // ----------------------------------------
    // Room & Core States
    // ----------------------------------------
    const [room, setRoom] = useState(null);
    const [participants, setParticipants] = useState([]);
    const [isAdmin, setIsAdmin] = useState(false);
    const [canControl, setCanControl] = useState(false);
    const [canVoice, setCanVoice] = useState(false);
    const [canVideo, setCanVideo] = useState(false);
    const [copied, setCopied] = useState(false);
    const [loading, setLoading] = useState(true);
    const [toastMessage, setToastMessage] = useState(null);
    const [wsConnected, setWsConnected] = useState(false);

    // Sidebar & Modal States
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);
    const [sidebarTab, setSidebarTab] = useState('chat'); // 'chat' or 'members'
    const [chatMessages, setChatMessages] = useState([]);
    const [chatInputText, setChatInputText] = useState('');
    const [unreadChatCount, setUnreadChatCount] = useState(0);
    const [openMenuSessionKey, setOpenMenuSessionKey] = useState(null);

    // Fullscreen Stage Mode & Floating Controls
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [isFullscreenChatOpen, setIsFullscreenChatOpen] = useState(false);
    const [showStageControls, setShowStageControls] = useState(true);
    const [cropTopBanner, setCropTopBanner] = useState(false);
    const controlsTimeoutRef = useRef(null);
    const applyLocalHostMediaRef = useRef(null);

    const handleStageMouseMove = useCallback(() => {
        setShowStageControls(true);
        if (controlsTimeoutRef.current) {
            clearTimeout(controlsTimeoutRef.current);
        }
        controlsTimeoutRef.current = setTimeout(() => {
            setShowStageControls(false);
        }, 3000);
    }, []);

    // Presenter & Control Handover States
    const [activeControllerKey, setActiveControllerKey] = useState(null);
    const [activeControllerName, setActiveControllerName] = useState('');
    const [isHandoverModalOpen, setIsHandoverModalOpen] = useState(false);
    const [pendingControlRequest, setPendingControlRequest] = useState(null);

    const [hasRequestedControl, setHasRequestedControl] = useState(false);

    // Browser Remote Control Extension States
    const [hasExtension, setHasExtension] = useState(false);
    const [isExtensionModalOpen, setIsExtensionModalOpen] = useState(false);

    // Media Access Request States
    const [pendingMediaRequest, setPendingMediaRequest] = useState(null);
    const [hasRequestedMedia, setHasRequestedMedia] = useState(false);

    // Media Feed: 'call' (Video Call Lounge) or 'screenshare' (Screen Share Stage)
    const [activeTab, setActiveTab] = useState('call');
    const [isScreenSharing, setIsScreenSharing] = useState(false);
    const [screenStream, setScreenStream] = useState(null);
    const [remoteScreenActive, setRemoteScreenActive] = useState(false);
    const [remoteScreenStream, setRemoteScreenStream] = useState(null);
    const [streamerName, setStreamerName] = useState('');
    const [isStreamMutedByAutoplay, setIsStreamMutedByAutoplay] = useState(false);
    const [hasRemoteVideoFrame, setHasRemoteVideoFrame] = useState(false);
    const [remoteStreamVersion, setRemoteStreamVersion] = useState(0);
    const [viewerStatsInfo, setViewerStatsInfo] = useState('');
    const [isBlankVideoWarning, setIsBlankVideoWarning] = useState(false);
    const blankFrameStreakRef = useRef(0);
    const [viewerWebrtcStatus, setViewerWebrtcStatus] = useState('idle'); // 'idle' | 'connecting' | 'connected' | 'failed'
    const [viewerIceState, setViewerIceState] = useState('new');

    // ----------------------------------------
    // Discord Voice, Video & Audio Isolation States
    // ----------------------------------------
    const [isVoiceConnected, setIsVoiceConnected] = useState(false);
    const [isMuted, setIsMuted] = useState(false);
    const [isDeafened, setIsDeafened] = useState(false);
    const [isCameraOn, setIsCameraOn] = useState(false);
    const [isPttMode, setIsPttMode] = useState(false);
    const [isPttActive, setIsPttActive] = useState(false);
    const [isVoiceIsolationEnabled, setIsVoiceIsolationEnabled] = useState(true);
    const [speakingUsers, setSpeakingUsers] = useState({});
    const [voicePeerStates, setVoicePeerStates] = useState({});
    const [remoteStreams, setRemoteStreams] = useState({}); // session_key -> MediaStream
    const [userVolumes, setUserVolumes] = useState({}); // session_key -> volume (0 to 150)

    // Audio Input Device Selector States
    const [audioDevices, setAudioDevices] = useState([]);
    const [selectedMicId, setSelectedMicId] = useState('');
    const [isMicMenuOpen, setIsMicMenuOpen] = useState(false);
    const [micEnergyLevel, setMicEnergyLevel] = useState(0); // 0 to 100 for live visual level meter

    // Host Leave & Admin Transfer States
    const [isHostLeaveModalOpen, setIsHostLeaveModalOpen] = useState(false);
    const [isGuestLeaveModalOpen, setIsGuestLeaveModalOpen] = useState(false);
    const [selectedTransferAdminKey, setSelectedTransferAdminKey] = useState('');

    // Minimize Mode (Music Player Style Floating Bar)
    const [isMinimized, setIsMinimized] = useState(false);
    const [isNavConfirmModalOpen, setIsNavConfirmModalOpen] = useState(false);

    // Multi-page Participant Grid Pagination
    const [participantPage, setParticipantPage] = useState(0);

    // Floating Reactions State
    const [floatingReactions, setFloatingReactions] = useState([]); // [{ id, emoji, sender_name, left }]

    // ----------------------------------------
    // Refs
    // ----------------------------------------
    const socketRef = useRef(null);
    const toastTimeoutRef = useRef(null);
    const menuRef = useRef(null);
    const micMenuRef = useRef(null);
    const reconnectTimeoutRef = useRef(null);
    const remoteAudioElementsRef = useRef({}); // session_key -> HTMLAudioElement

    // State mirror refs to avoid effect re-triggers
    const isAdminRef = useRef(false);
    const isScreenSharingRef = useRef(false);
    const remoteScreenActiveRef = useRef(false);
    const participantsRef = useRef([]);
    const activeControllerKeyRef = useRef(null);
    const activeTabRef = useRef('call');

    // Screen Share WebRTC Refs
    const screenStreamRef = useRef(null);
    const remoteScreenStreamRef = useRef(null);
    const presenterSessionKeyRef = useRef(null);
    const localScreenVideoRef = useRef(null);
    const remoteScreenVideoRef = useRef(null);
    const screenPeerConnectionsRef = useRef({}); // viewer_session_key -> RTCPeerConnection
    const screenOfferIdsRef = useRef({}); // viewer_session_key -> active offer_id
    const screenViewerPcRef = useRef(null);
    const screenViewerOfferIdRef = useRef(null);
    const screenOfferSeqRef = useRef(0);
    const screenIceQueueRef = useRef({});
    const hasRemoteVideoFrameRef = useRef(false);
    const handleCreateScreenOfferRef = useRef(null);

    // Voice & Video WebRTC & Audio Processing Graph Refs
    const rawVoiceStreamRef = useRef(null);
    const localVoiceStreamRef = useRef(null);
    const localCameraVideoRef = useRef(null);
    const voicePeerConnectionsRef = useRef({});
    const voiceIceQueueRef = useRef({});

    // Stage Container & Chat Scrolling Refs
    const stageRef = useRef(null);
    const messagesEndRef = useRef(null);

    // Web Audio API & RNNoise Worklet Graph Nodes
    const audioContextRef = useRef(null);
    const audioSourceRef = useRef(null);
    const rnnoiseNodeRef = useRef(null);
    const rnnoiseModuleLoadedRef = useRef(false);
    const highPassFilterRef = useRef(null);
    const lowPassFilterRef = useRef(null);
    const compressorRef = useRef(null);
    const noiseGateGainRef = useRef(null);
    const audioDestinationRef = useRef(null);
    const audioAnalyserRef = useRef(null);
    const noiseGateIntervalRef = useRef(null);
    const isLocalSpeakingRef = useRef(false);
    const hangTimeRef = useRef(0);

    const sessionKey = localStorage.getItem('session_key') || (() => {
        const newKey = 'sess_' + Math.random().toString(36).substring(2, 10);
        localStorage.setItem('session_key', newKey);
        return newKey;
    })();
    const displayName = localStorage.getItem('display_name') || 'Guest';

    // Keep mirror refs updated
    isAdminRef.current = isAdmin;
    isScreenSharingRef.current = isScreenSharing;
    remoteScreenActiveRef.current = remoteScreenActive;
    participantsRef.current = participants;
    activeControllerKeyRef.current = activeControllerKey;
    activeTabRef.current = activeTab;
    hasRemoteVideoFrameRef.current = hasRemoteVideoFrame;

    // Toast helper
    const showToast = useCallback((msg) => {
        if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
        setToastMessage(msg);
        toastTimeoutRef.current = setTimeout(() => {
            setToastMessage(null);
        }, 3200);
    }, []);

    // Picture-in-Picture Toggle
    const togglePiP = useCallback(async () => {
        try {
            const videoEl = remoteScreenVideoRef.current || localScreenVideoRef.current;
            if (document.pictureInPictureElement) {
                await document.exitPictureInPicture();
            } else if (videoEl) {
                await videoEl.requestPictureInPicture();
            } else {
                showToast("No active video feed for Picture-in-Picture.");
            }
        } catch (err) {
            console.warn("PiP failed:", err);
            showToast("Picture-in-Picture not supported or blocked by browser.");
        }
    }, [showToast]);

    // ----------------------------------------
    // Remote Control Browser Extension Bridge Listener
    // ----------------------------------------
    const pingExtension = useCallback(() => {
        if (typeof document !== 'undefined' && document.documentElement?.dataset?.watchpartyExtension === "true") {
            setHasExtension(true);
        }
        window.postMessage({ source: 'WATCHPARTY_HOST', type: 'PING_EXT' }, '*');
        try {
            window.dispatchEvent(new CustomEvent('watchparty_ping_extension'));
        } catch (e) {}
    }, []);

    useEffect(() => {
        // Immediate sync check of DOM flag
        if (typeof document !== 'undefined' && document.documentElement?.dataset?.watchpartyExtension === "true") {
            setHasExtension(true);
        }

        const handleExtensionMessage = (event) => {
            if (event.source !== window || !event.data) return;
            if (event.data.source === 'WATCHPARTY_EXTENSION' && event.data.type === 'EXT_READY') {
                setHasExtension(prev => {
                    if (!prev) {
                        showToast("⚡ Extension connected! Remote tab control is ready.");
                    }
                    return true;
                });
                setIsExtensionModalOpen(false);
            }
        };

        const handleExtensionReadyEvent = () => {
            setHasExtension(true);
            setIsExtensionModalOpen(false);
        };

        const handleWindowFocus = () => {
            pingExtension();
        };

        const handleVisibilityChange = () => {
            if (!document.hidden) {
                pingExtension();
            }
        };

        // Attach listeners
        window.addEventListener('message', handleExtensionMessage);
        window.addEventListener('watchparty_extension_ready', handleExtensionReadyEvent);
        window.addEventListener('focus', handleWindowFocus);
        document.addEventListener('visibilitychange', handleVisibilityChange);

        // Ping immediately and staggered retries
        pingExtension();
        const t1 = setTimeout(pingExtension, 150);
        const t2 = setTimeout(pingExtension, 500);
        const t3 = setTimeout(pingExtension, 1200);

        return () => {
            window.removeEventListener('message', handleExtensionMessage);
            window.removeEventListener('watchparty_extension_ready', handleExtensionReadyEvent);
            window.removeEventListener('focus', handleWindowFocus);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            clearTimeout(t1);
            clearTimeout(t2);
            clearTimeout(t3);
        };
    }, [pingExtension, showToast]);

    // Dismiss 3-dot menu and mic selector on clicking outside
    useEffect(() => {
        const handleClickOutside = (e) => {
            if (menuRef.current && !menuRef.current.contains(e.target)) {
                setOpenMenuSessionKey(null);
            }
            if (micMenuRef.current && !micMenuRef.current.contains(e.target)) {
                setIsMicMenuOpen(false);
            }
        };
        const handleRestore = () => setIsMinimized(false);
        document.addEventListener('click', handleClickOutside);
        window.addEventListener('restore_watchparty_room', handleRestore);
        return () => {
            document.removeEventListener('click', handleClickOutside);
            window.removeEventListener('restore_watchparty_room', handleRestore);
        };
    }, []);

    // Load available audio input devices (Bluetooth, System, USB)
    const loadAudioDevices = useCallback(async () => {
        try {
            if (!navigator.mediaDevices?.enumerateDevices) return;
            const devices = await navigator.mediaDevices.enumerateDevices();
            const audioInputs = devices.filter(d => d.kind === 'audioinput');
            setAudioDevices(audioInputs);
            if (audioInputs.length > 0 && !selectedMicId) {
                const def = audioInputs.find(d => d.deviceId === 'default') || audioInputs[0];
                setSelectedMicId(def.deviceId);
            }
        } catch (e) {
            console.error("Failed to enumerate audio devices", e);
        }
    }, [selectedMicId]);

    useEffect(() => {
        loadAudioDevices();
    }, [loadAudioDevices]);

    // ----------------------------------------
    // 1. Initial Room Join via REST API
    // ----------------------------------------
    useEffect(() => {
        let isMounted = true;

        const joinRoom = async () => {
            try {
                const response = await API.post(`rooms/join/${roomCode}/`, {
                    display_name: displayName,
                    session_key: sessionKey
                });
                if (!isMounted) return;

                const roomData = response.data.room;
                setRoom(roomData);
                setParticipants(roomData.participants || []);
                if (roomData.recent_messages && Array.isArray(roomData.recent_messages)) {
                    setChatMessages(roomData.recent_messages);
                }
                setActiveTab(() => {
                    if (isScreenSharingRef.current || remoteScreenActiveRef.current) {
                        return 'screenshare';
                    }
                    return roomData.initial_mode || 'call';
                });

                const currentParticipant = roomData.participants?.find(p => p.session_key === sessionKey);
                if (currentParticipant) {
                    setIsAdmin(currentParticipant.is_admin);
                    setCanControl(currentParticipant.can_control);
                    setCanVoice(currentParticipant.can_voice || currentParticipant.is_admin);
                    setCanVideo(currentParticipant.can_video || currentParticipant.is_admin);
                }
                setLoading(false);
            } catch (err) {
                console.error("Failed to join room", err);
                if (isMounted) {
                    alert("Room not found or error joining. Returning to home.");
                    navigate('/');
                }
            }
        };

        joinRoom();

        return () => {
            isMounted = false;
        };
    }, [roomCode, sessionKey, navigate, displayName]);

    // ----------------------------------------
    // User Presence Reporting for Friends
    // ----------------------------------------
    useEffect(() => {
        const token = localStorage.getItem('auth_token');
        if (token && roomCode) {
            API.post('auth/presence/', { is_online: true, room_code: roomCode }).catch(() => { });
        }
        return () => {
            const currentToken = localStorage.getItem('auth_token');
            if (currentToken) {
                API.post('auth/presence/', { is_online: true, room_code: null }).catch(() => { });
            }
        };
    }, [roomCode]);

    // ----------------------------------------
    // 2. Video Element Stream Sync
    // ----------------------------------------
    useEffect(() => {
        if (localScreenVideoRef.current && screenStream) {
            if (localScreenVideoRef.current.srcObject !== screenStream) {
                localScreenVideoRef.current.srcObject = screenStream;
            }
            localScreenVideoRef.current.muted = true;
            localScreenVideoRef.current.play().catch(e => console.log('Local screen play error:', e));
        }
    }, [screenStream, isScreenSharing, activeTab]);

    useEffect(() => {
        const videoEl = remoteScreenVideoRef.current;
        const stream = remoteScreenStreamRef.current || remoteScreenStream;
        if (videoEl && stream) {
            if (videoEl.srcObject !== stream) {
                videoEl.srcObject = stream;
            }
            if (videoEl.videoWidth > 0 && videoEl.videoHeight > 0 && videoEl.readyState >= 2) {
                hasRemoteVideoFrameRef.current = true;
                setHasRemoteVideoFrame(true);
            }
            videoEl.play().catch(e => {
                console.log('Remote screen play error, attempting muted:', e);
                if (remoteScreenVideoRef.current) {
                    remoteScreenVideoRef.current.muted = true;
                    setIsStreamMutedByAutoplay(true);
                    remoteScreenVideoRef.current.play().catch(() => { });
                }
            });
        }
    }, [remoteScreenStream, remoteStreamVersion, remoteScreenActive, activeTab, viewerWebrtcStatus]);

    // Monitor active viewer video stream playback & WebRTC stats so stalled streams self-heal or show diagnostics
    useEffect(() => {
        if (!remoteScreenActive || isScreenSharing) return;
        const monitor = setInterval(async () => {
            const videoEl = remoteScreenVideoRef.current;
            const stream = remoteScreenStreamRef.current;
            if (videoEl && stream) {
                if (videoEl.srcObject !== stream) {
                    videoEl.srcObject = stream;
                }
                if (videoEl.paused) {
                    videoEl.play().catch(() => {
                        if (remoteScreenVideoRef.current) {
                            remoteScreenVideoRef.current.muted = true;
                            setIsStreamMutedByAutoplay(true);
                            remoteScreenVideoRef.current.play().catch(() => { });
                        }
                    });
                }
                if (videoEl.videoWidth > 0 && videoEl.videoHeight > 0 && videoEl.readyState >= 2) {
                    if (!hasRemoteVideoFrameRef.current) {
                        hasRemoteVideoFrameRef.current = true;
                        setHasRemoteVideoFrame(true);
                    }
                }
            }
            const pc = screenViewerPcRef.current;
            if (pc) {
                try {
                    const stats = await pc.getStats();
                    let summary = '';
                    let framesDecoded = 0;
                    stats.forEach((report) => {
                        if (report.type === 'inbound-rtp' && report.kind === 'video') {
                            framesDecoded = report.framesDecoded || 0;
                            summary = `rx:${report.bytesReceived || 0}B frames:${framesDecoded}`;
                        }
                    });
                    if (videoEl) {
                        summary = `${summary ? summary + ' ' : ''}${videoEl.videoWidth}x${videoEl.videoHeight}`;
                        if (videoEl.videoWidth > 0 && videoEl.videoHeight > 0 && framesDecoded > 0) {
                            try {
                                const c = document.createElement('canvas');
                                c.width = 16;
                                c.height = 9;
                                const ctx = c.getContext('2d', { willReadFrequently: true });
                                ctx.drawImage(videoEl, 0, 0, 16, 9);
                                const px = ctx.getImageData(0, 0, 16, 9).data;
                                let maxVal = 0;
                                for (let i = 0; i < px.length; i += 4) {
                                    if (px[i] > maxVal) maxVal = px[i];
                                    if (px[i + 1] > maxVal) maxVal = px[i + 1];
                                    if (px[i + 2] > maxVal) maxVal = px[i + 2];
                                }
                                if (maxVal <= 24) {
                                    blankFrameStreakRef.current += 1;
                                    if (blankFrameStreakRef.current >= 2) {
                                        setIsBlankVideoWarning(true);
                                    }
                                } else {
                                    blankFrameStreakRef.current = 0;
                                    setIsBlankVideoWarning(false);
                                }
                            } catch (e) { }
                        }
                    }
                    if (summary) setViewerStatsInfo(summary);
                } catch (e) { }
            }
        }, 1500);
        return () => clearInterval(monitor);
    }, [remoteScreenActive, isScreenSharing]);

    // Auto-retry WebRTC screen share handshake if viewer has no decoded video frames yet
    useEffect(() => {
        if (!remoteScreenActive || hasRemoteVideoFrame || isScreenSharing) return;
        const timer = setTimeout(() => {
            if (
                remoteScreenActiveRef.current &&
                !hasRemoteVideoFrameRef.current &&
                !isScreenSharingRef.current &&
                socketRef.current?.readyState === WebSocket.OPEN &&
                presenterSessionKeyRef.current
            ) {
                console.log('[WatchParty WebRTC Viewer] Auto-retrying webrtc_viewer_ready (no frames yet)...');
                setViewerWebrtcStatus('connecting');
                socketRef.current.send(JSON.stringify({
                    action: 'webrtc_viewer_ready',
                    session_key: sessionKey,
                    target_session_key: presenterSessionKeyRef.current
                }));
            }
        }, 2500);
        return () => clearTimeout(timer);
    }, [remoteScreenActive, hasRemoteVideoFrame, isScreenSharing, sessionKey, viewerWebrtcStatus]);

    useEffect(() => {
        if (localCameraVideoRef.current && isCameraOn && localVoiceStreamRef.current) {
            const videoTracks = localVoiceStreamRef.current.getVideoTracks();
            if (videoTracks.length > 0) {
                localCameraVideoRef.current.srcObject = new MediaStream([videoTracks[0]]);
                localCameraVideoRef.current.play().catch(() => { });
            }
        }
    }, [isCameraOn, isVoiceConnected]);

    // ----------------------------------------
    // 3. WebRTC Teardown & Cleanups
    // ----------------------------------------
    const cleanupScreenShare = useCallback(() => {
        if (screenStreamRef.current) {
            screenStreamRef.current.getTracks().forEach(track => track.stop());
            screenStreamRef.current = null;
        }
        Object.values(screenPeerConnectionsRef.current).forEach(pc => pc.close());
        screenPeerConnectionsRef.current = {};
        screenOfferIdsRef.current = {};

        if (screenViewerPcRef.current) {
            screenViewerPcRef.current.close();
            screenViewerPcRef.current = null;
        }
        screenViewerOfferIdRef.current = null;
        screenOfferSeqRef.current += 1;

        screenIceQueueRef.current = {};
        remoteScreenStreamRef.current = null;
        presenterSessionKeyRef.current = null;
        isScreenSharingRef.current = false;
        hasRemoteVideoFrameRef.current = false;
        setScreenStream(null);
        setRemoteScreenStream(null);
        setRemoteStreamVersion(0);
        setViewerStatsInfo('');
        setIsBlankVideoWarning(false);
        blankFrameStreakRef.current = 0;
        setHasRemoteVideoFrame(false);
        setIsScreenSharing(false);
        setRemoteScreenActive(false);
        setStreamerName('');
        setIsStreamMutedByAutoplay(false);
        setViewerWebrtcStatus('idle');
        setViewerIceState('new');
    }, []);

    const handleCreateScreenOffer = useCallback(async (viewerSessionKey) => {
        if (!screenStreamRef.current || !viewerSessionKey || viewerSessionKey === sessionKey) return;

        try {
            if (screenPeerConnectionsRef.current[viewerSessionKey]) {
                try { screenPeerConnectionsRef.current[viewerSessionKey].close(); } catch (e) { }
                delete screenPeerConnectionsRef.current[viewerSessionKey];
            }

            const offerId = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
            screenOfferIdsRef.current[viewerSessionKey] = offerId;
            screenIceQueueRef.current[viewerSessionKey] = [];

            const pc = new RTCPeerConnection(RTC_CONFIG);
            screenPeerConnectionsRef.current[viewerSessionKey] = pc;

            screenStreamRef.current.getTracks().forEach(track => {
                pc.addTrack(track, screenStreamRef.current);
            });

            // Prefer VP8/VP9 over hardware H.264/AV1 to prevent cross-browser black-frame decode issues on Windows
            try {
                const caps = RTCRtpSender.getCapabilities?.('video');
                if (caps?.codecs) {
                    const preferred = [
                        ...caps.codecs.filter(c => c.mimeType === 'video/VP8'),
                        ...caps.codecs.filter(c => c.mimeType === 'video/VP9'),
                        ...caps.codecs.filter(c => c.mimeType !== 'video/VP8' && c.mimeType !== 'video/VP9')
                    ];
                    pc.getTransceivers().forEach(t => {
                        if (t.sender?.track?.kind === 'video' && typeof t.setCodecPreferences === 'function') {
                            t.setCodecPreferences(preferred);
                        }
                    });
                }
            } catch (codecErr) { }

            pc.oniceconnectionstatechange = () => {
                console.log(`[WatchParty WebRTC Host] ICE -> ${viewerSessionKey}:`, pc.iceConnectionState);
            };
            pc.onconnectionstatechange = () => {
                console.log(`[WatchParty WebRTC Host] Conn -> ${viewerSessionKey}:`, pc.connectionState);
            };

            pc.onicecandidate = (e) => {
                if (
                    e.candidate &&
                    screenPeerConnectionsRef.current[viewerSessionKey] === pc &&
                    socketRef.current?.readyState === WebSocket.OPEN
                ) {
                    socketRef.current.send(JSON.stringify({
                        action: 'webrtc_ice_candidate',
                        session_key: sessionKey,
                        target_session_key: viewerSessionKey,
                        offer_id: offerId,
                        candidate: e.candidate
                    }));
                }
            };

            const offer = await pc.createOffer();
            if (screenPeerConnectionsRef.current[viewerSessionKey] !== pc) {
                try { pc.close(); } catch (e) { }
                return;
            }
            await pc.setLocalDescription(offer);
            console.log(`[WatchParty WebRTC Host] Sending offer (${offerId}) to ${viewerSessionKey} (tracks: ${screenStreamRef.current.getTracks().map(t => t.kind).join(',')})`);

            if (
                screenPeerConnectionsRef.current[viewerSessionKey] === pc &&
                socketRef.current?.readyState === WebSocket.OPEN
            ) {
                socketRef.current.send(JSON.stringify({
                    action: 'webrtc_offer',
                    session_key: sessionKey,
                    target_session_key: viewerSessionKey,
                    offer_id: offerId,
                    sdp: offer
                }));
            }
        } catch (err) {
            console.error("Error creating screen offer for", viewerSessionKey, err);
        }
    }, [sessionKey]);

    useEffect(() => {
        handleCreateScreenOfferRef.current = handleCreateScreenOffer;
    }, [handleCreateScreenOffer]);

    const cleanupVoice = useCallback(() => {
        if (noiseGateIntervalRef.current) clearInterval(noiseGateIntervalRef.current);
        if (rnnoiseNodeRef.current) {
            try { rnnoiseNodeRef.current.disconnect(); } catch (e) { }
            rnnoiseNodeRef.current = null;
        }
        if (audioSourceRef.current) {
            try { audioSourceRef.current.disconnect(); } catch (e) { }
            audioSourceRef.current = null;
        }
        if (audioContextRef.current) {
            audioContextRef.current.close().catch(() => { });
            audioContextRef.current = null;
        }
        rnnoiseModuleLoadedRef.current = false;
        audioDestinationRef.current = null;
        audioAnalyserRef.current = null;
        if (rawVoiceStreamRef.current) {
            rawVoiceStreamRef.current.getTracks().forEach(track => track.stop());
            rawVoiceStreamRef.current = null;
        }
        if (localVoiceStreamRef.current) {
            localVoiceStreamRef.current.getTracks().forEach(track => track.stop());
            localVoiceStreamRef.current = null;
        }
        Object.values(voicePeerConnectionsRef.current).forEach(pc => pc.close());
        voicePeerConnectionsRef.current = {};
        voiceIceQueueRef.current = {};

        if (localCameraVideoRef.current) localCameraVideoRef.current.srcObject = null;

        setIsVoiceConnected(false);
        setIsCameraOn(false);
        setIsMuted(false);
        setIsDeafened(false);
        setRemoteStreams({});
        setSpeakingUsers({});
    }, []);

    // ----------------------------------------
    // 4. WebSocket Connection (Stable: Depends ONLY on roomCode & sessionKey)
    // ----------------------------------------
    useEffect(() => {
        if (!roomCode) return;

        let isSocketMounted = true;
        const wsUrl = `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/ws/watchparty/${roomCode}/`;

        const connectWebSocket = () => {
            const socket = new WebSocket(wsUrl);
            socketRef.current = socket;

            socket.onopen = () => {
                if (!isSocketMounted) return;
                setWsConnected(true);
                socket.send(JSON.stringify({
                    action: 'join',
                    session_key: sessionKey
                }));
                socket.send(JSON.stringify({
                    action: 'request_screen_state',
                    session_key: sessionKey
                }));
            };

            socket.onmessage = async (event) => {
                try {
                    const data = JSON.parse(event.data);

                    if (data.action === 'error' || data.error) {
                        showToast(data.error || "Action not permitted");
                        return;
                    }

                    if (data.action === 'mute_all') {
                        if (rawVoiceStreamRef.current) {
                            rawVoiceStreamRef.current.getAudioTracks().forEach(t => { t.enabled = false; });
                        }
                        setIsMuted(true);
                        showToast(`🔇 ${data.sender_name || 'Host'} muted everyone in the lounge.`);
                    }

                    // Floating Emoji Reaction Broadcast
                    else if (data.action === 'emoji_reaction') {
                        const newReaction = {
                            id: data.reaction_id || Math.random().toString(36),
                            emoji: data.emoji,
                            sender_name: data.sender_name,
                            left: Math.floor(Math.random() * 60) + 20 // 20% to 80% screen width
                        };
                        setFloatingReactions(prev => [...prev, newReaction]);
                        setTimeout(() => {
                            setFloatingReactions(prev => prev.filter(r => r.id !== newReaction.id));
                        }, 2800);
                    }

                    // Live Room Chat Message Broadcast
                    else if (data.action === 'chat_message' || data.type === 'chat_message') {
                        const newMsg = {
                            id: data.id || Math.random().toString(36),
                            sender_name: data.sender || data.sender_name || 'Participant',
                            sender_session_key: data.sender_session_key || '',
                            is_admin: !!(data.is_admin || data.sender_role === 'Host'),
                            message: data.text || data.message || '',
                            timestamp: data.timestamp || data.created_at || new Date().toISOString()
                        };
                        setChatMessages(prev => [...prev, newMsg]);
                        setUnreadChatCount(prev => prev + 1);
                    }

                    // Control & Presenter Handover Events (Direct Request -> Grant / Release Flow)
                    else if (data.action === 'control_handed_over' || data.type === 'control_handed_over') {
                        const newControllerKey = data.active_controller_key || data.controller_session_key;
                        const newControllerName = data.active_controller_name || data.controller_name;
                        setActiveControllerKey(newControllerKey);
                        setActiveControllerName(newControllerName);
                        if (data.participants) setParticipants(data.participants);

                        if (newControllerKey === sessionKey) {
                            setCanControl(true);
                            setHasRequestedControl(false);
                            showToast("🎮 You now hold Control of playback!");
                        } else {
                            if (!isAdminRef.current) setCanControl(false);
                            if (data.is_take_back) {
                                showToast("👑 Host took back room control.");
                            } else if (data.is_released) {
                                showToast(`🎮 Control returned to ${newControllerName || 'Host'}.`);
                            } else {
                                showToast(`🎮 Control granted to ${newControllerName}`);
                            }
                        }
                        setPendingControlRequest(null);
                    } else if (data.action === 'control_requested' || data.type === 'control_requested') {
                        const isCtrl = Boolean(
                            (activeControllerKeyRef.current && activeControllerKeyRef.current === sessionKey) ||
                            (!activeControllerKeyRef.current && isAdminRef.current) ||
                            isAdminRef.current
                        );
                        if (isCtrl && data.requester_session_key !== sessionKey) {
                            setPendingControlRequest({
                                requester_session_key: data.requester_session_key,
                                requester_name: data.requester_name
                            });
                            showToast(`✋ ${data.requester_name} requested control!`);
                        }
                    } else if (data.action === 'remote_media_action' || data.type === 'remote_media_action') {
                        const act = data.media_action || 'pause';
                        let off = Number(data.offset) || 0;
                        if (act === 'seek_backward' && !off) off = -10;
                        if (act === 'seek_forward' && !off) off = 10;
                        // Avoid double-executing when the Host themselves initiated the command
                        if (isScreenSharingRef.current && data.sender_session_key !== sessionKey) {
                            applyLocalHostMediaRef.current?.(act, off);
                            // Forward to extension bridge on host's browser
                            window.postMessage({
                                source: 'WATCHPARTY_HOST',
                                type: 'MEDIA_ACTION',
                                action: act,
                                value: off
                            }, '*');
                            showToast(`⚡ Remote Controller: ${act.toUpperCase()}`);
                        }
                    }

                    // Participant & Permission Updates
                    else if (data.action === 'participant_list_update' || data.action === 'participants_updated') {
                        if (data.participants) {
                            setParticipants(data.participants);
                            const self = data.participants.find(p => p.session_key === sessionKey);
                            if (self) {
                                setIsAdmin(self.is_admin);
                                setCanControl(self.can_control);
                                setCanVoice(self.can_voice || self.is_admin);
                                setCanVideo(self.can_video || self.is_admin);
                            }

                            // If we are actively presenting and a peer joined without an active link, send them a fresh offer cleanly
                            if (isScreenSharingRef.current && screenStreamRef.current && socket.readyState === WebSocket.OPEN) {
                                data.participants.forEach((p) => {
                                    if (!p.session_key || p.session_key === sessionKey) return;
                                    const pc = screenPeerConnectionsRef.current[p.session_key];
                                    if (!pc || pc.connectionState === 'closed' || pc.connectionState === 'failed') {
                                        socket.send(JSON.stringify({
                                            action: 'screen_share_started',
                                            session_key: sessionKey,
                                            target_session_key: p.session_key,
                                            offer_coming: true
                                        }));
                                        handleCreateScreenOfferRef.current?.(p.session_key);
                                    }
                                });
                            }
                        }
                    } else if (data.action === 'permission_updated') {
                        if (data.participants) {
                            setParticipants(data.participants);
                            const self = data.participants.find(p => p.session_key === sessionKey);
                            if (self) {
                                setIsAdmin(self.is_admin);
                                setCanControl(self.can_control);
                                setCanVoice(self.can_voice || self.is_admin);
                                setCanVideo(self.can_video || self.is_admin);
                            }
                        }

                        if (data.target_session_key === sessionKey) {
                            if (data.sub_action === 'grant_all_media' || data.sub_action === 'grant_voice') {
                                setCanVoice(true);
                                setCanVideo(true);
                                setHasRequestedMedia(false);
                                showToast("🎉 The Host granted you Voice & Video access!");
                            } else if (data.sub_action === 'revoke_all_media') {
                                setCanVoice(false);
                                setCanVideo(false);
                                cleanupVoice();
                                showToast("🔒 The Host revoked your Voice/Video access.");
                            } else if (data.sub_action === 'grant_permission') {
                                setCanControl(true);
                                showToast("🎉 Playback controls unlocked for you!");
                            } else if (data.sub_action === 'revoke_permission') {
                                setCanControl(false);
                                showToast("🔒 Playback controls locked.");
                            }
                        } else {
                            showToast(`${data.target_name || 'Participant'}: permissions updated`);
                        }
                    } else if (data.action === 'admin_status_updated') {
                        const targetSession = data.target_session_key;
                        const newAdminStatus = !!data.is_admin;
                        const targetName = data.target_name || 'Participant';

                        if (data.participants) setParticipants(data.participants);

                        if (targetSession === sessionKey) {
                            setIsAdmin(newAdminStatus);
                            if (newAdminStatus) {
                                setCanControl(true);
                                setCanVoice(true);
                                setCanVideo(true);
                            }
                            showToast(newAdminStatus ? "⭐ You were promoted to Admin!" : "You are no longer an Admin.");
                        } else {
                            showToast(`${targetName} is ${newAdminStatus ? 'now an Admin' : 'no longer an Admin'}`);
                        }
                    } else if (data.action === 'user_kicked') {
                        if (data.target_session_key === sessionKey) {
                            alert("You were removed from the room by an admin.");
                            cleanupScreenShare();
                            cleanupVoice();
                            navigate('/');
                            return;
                        }
                        if (data.participants) setParticipants(data.participants);
                        showToast(`${data.target_name || 'A participant'} was removed from the room.`);
                    } else if (data.action === 'room_ended') {
                        alert(data.message || "WatchParty was ended by the Host.");
                        cleanupScreenShare();
                        cleanupVoice();
                        navigate('/');
                        return;
                    } else if (data.action === 'admin_transferred') {
                        if (data.participants) setParticipants(data.participants);
                        if (data.new_admin_session_key === sessionKey) {
                            setIsAdmin(true);
                            setCanControl(true);
                            setCanVoice(true);
                            setCanVideo(true);
                            showToast("👑 You are now the Host of this WatchParty!");
                        } else {
                            showToast(`👑 ${data.new_admin_name || 'A participant'} is now the Host.`);
                        }
                    } else if (data.action === 'participant_left') {
                        if (data.participants) setParticipants(data.participants);
                        if (data.new_admin_session_key && data.new_admin_session_key === sessionKey) {
                            setIsAdmin(true);
                            setCanControl(true);
                            setCanVoice(true);
                            setCanVideo(true);
                            showToast("👑 Host left. You are now the Host of this WatchParty!");
                        } else if (data.new_admin_name) {
                            showToast(`👑 ${data.new_admin_name} was promoted to Host.`);
                        } else {
                            showToast(`${data.display_name || 'A participant'} left the party.`);
                        }
                    }

                    // Media Access Requests
                    else if (data.action === 'media_access_requested') {
                        if (isAdminRef.current && data.sender_session_key !== sessionKey) {
                            setPendingMediaRequest({
                                session_key: data.sender_session_key,
                                display_name: data.sender_name
                            });
                            showToast(`✋ ${data.sender_name} requested Voice & Video access!`);
                        }
                    } else if (data.action === 'media_access_denied') {
                        if (data.target_session_key === sessionKey) {
                            setHasRequestedMedia(false);
                            showToast("Access request was declined by the host.");
                        }
                    }

                    // ==========================================
                    // Screen Share & Presentation Signaling
                    // ==========================================
                    else if (data.action === 'request_screen_state') {
                        if (
                            isScreenSharingRef.current &&
                            screenStreamRef.current &&
                            data.sender_session_key &&
                            data.sender_session_key !== sessionKey &&
                            socket.readyState === WebSocket.OPEN
                        ) {
                            console.log(`[WatchParty WebRTC Host] Syncing active presentation to ${data.sender_session_key}`);
                            socket.send(JSON.stringify({
                                action: 'screen_share_started',
                                session_key: sessionKey,
                                target_session_key: data.sender_session_key,
                                offer_coming: true
                            }));
                            handleCreateScreenOfferRef.current?.(data.sender_session_key);
                        }
                    } else if (data.action === 'screen_share_started') {
                        if (
                            data.sender_session_key !== sessionKey &&
                            !isScreenSharingRef.current &&
                            (!data.target_session_key || data.target_session_key === sessionKey)
                        ) {
                            const isAlreadyConnected = Boolean(
                                presenterSessionKeyRef.current === data.sender_session_key &&
                                remoteScreenStreamRef.current &&
                                hasRemoteVideoFrameRef.current &&
                                screenViewerPcRef.current?.connectionState === 'connected'
                            );
                            presenterSessionKeyRef.current = data.sender_session_key;
                            setRemoteScreenActive(true);
                            setStreamerName(data.sender_name || 'Host');
                            setActiveTab('screenshare');

                            if (!isAlreadyConnected) {
                                setViewerWebrtcStatus('connecting');
                                showToast(`🖥️ ${data.sender_name || 'Host'} started screen sharing!`);
                                if (!data.offer_coming && socket.readyState === WebSocket.OPEN) {
                                    console.log(`[WatchParty WebRTC Viewer] Sending webrtc_viewer_ready to ${data.sender_session_key}`);
                                    socket.send(JSON.stringify({
                                        action: 'webrtc_viewer_ready',
                                        session_key: sessionKey,
                                        target_session_key: data.sender_session_key
                                    }));
                                }
                            }
                        }
                    } else if (data.action === 'screen_share_stopped' || data.action === 'presentation_stopped') {
                        const isPresenterStop =
                            data.action === 'presentation_stopped' ||
                            !presenterSessionKeyRef.current ||
                            !data.sender_session_key ||
                            data.sender_session_key === presenterSessionKeyRef.current;

                        if (!isScreenSharingRef.current && isPresenterStop) {
                            cleanupScreenShare();
                            setActiveTab('call');
                            showToast(`⏹️ ${data.sender_name || 'Presenter'} stopped presenting.`);
                        }
                    } else if (data.action === 'webrtc_viewer_ready') {
                        if (data.target_session_key === sessionKey && screenStreamRef.current) {
                            console.log(`[WatchParty WebRTC Host] Received webrtc_viewer_ready from ${data.sender_session_key}`);
                            handleCreateScreenOfferRef.current?.(data.sender_session_key);
                        }
                    } else if (data.action === 'webrtc_offer') {
                        // Remote Viewer receives offer -> binds incoming track to video element
                        if (data.target_session_key === sessionKey && data.sdp) {
                            const offerSeq = ++screenOfferSeqRef.current;
                            const offerId = data.offer_id || null;
                            try {
                                console.log(`[WatchParty WebRTC Viewer] Received webrtc_offer (${offerId || 'legacy'}) from ${data.sender_session_key}`);
                                if (screenViewerPcRef.current) {
                                    try { screenViewerPcRef.current.close(); } catch (e) { }
                                    screenViewerPcRef.current = null;
                                }
                                remoteScreenStreamRef.current = null;
                                hasRemoteVideoFrameRef.current = false;
                                screenViewerOfferIdRef.current = offerId;
                                setRemoteScreenStream(null);
                                setHasRemoteVideoFrame(false);
                                setViewerWebrtcStatus('connecting');
                                setViewerIceState('new');

                                // Keep any ICE candidates already queued for this offer_id (do NOT wipe pre-offer host candidates!)
                                const existingQueue = screenIceQueueRef.current[data.sender_session_key] || [];
                                const preservedQueue = offerId
                                    ? existingQueue.filter(item => !item.offer_id || item.offer_id === offerId)
                                    : existingQueue;
                                screenIceQueueRef.current[data.sender_session_key] = preservedQueue;

                                const pc = new RTCPeerConnection(RTC_CONFIG);
                                screenViewerPcRef.current = pc;
                                presenterSessionKeyRef.current = data.sender_session_key;

                                const attachAndPlayStream = (targetStream) => {
                                    const videoEl = remoteScreenVideoRef.current;
                                    if (!videoEl || !targetStream) return;
                                    if (videoEl.srcObject !== targetStream) {
                                        videoEl.srcObject = targetStream;
                                    }
                                    if (videoEl.videoWidth > 0 && videoEl.videoHeight > 0) {
                                        hasRemoteVideoFrameRef.current = true;
                                        setHasRemoteVideoFrame(true);
                                    }
                                    videoEl.play().catch(err => {
                                        console.log("Autoplay blocked, attempting muted playback:", err);
                                        if (remoteScreenVideoRef.current) {
                                            remoteScreenVideoRef.current.muted = true;
                                            setIsStreamMutedByAutoplay(true);
                                            remoteScreenVideoRef.current.play().catch(e => console.log("Final play error:", e));
                                        }
                                    });
                                };

                                pc.oniceconnectionstatechange = () => {
                                    if (screenViewerPcRef.current !== pc) return;
                                    console.log(`[WatchParty WebRTC Viewer] ICE state:`, pc.iceConnectionState);
                                    setViewerIceState(pc.iceConnectionState);
                                    if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
                                        setViewerWebrtcStatus('connected');
                                        attachAndPlayStream(remoteScreenStreamRef.current);
                                    } else if (pc.iceConnectionState === 'failed') {
                                        setViewerWebrtcStatus('failed');
                                    }
                                };

                                pc.onconnectionstatechange = () => {
                                    if (screenViewerPcRef.current !== pc) return;
                                    console.log(`[WatchParty WebRTC Viewer] Connection state:`, pc.connectionState);
                                    if (pc.connectionState === 'connected') {
                                        setViewerWebrtcStatus('connected');
                                        attachAndPlayStream(remoteScreenStreamRef.current);
                                    } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
                                        setViewerWebrtcStatus('failed');
                                    }
                                };

                                // Maintain ONE canonical MediaStream so audio + video tracks merge without resetting <video> srcObject
                                pc.ontrack = (event) => {
                                    if (screenViewerPcRef.current !== pc) return;
                                    console.log(`[WatchParty WebRTC Viewer] ontrack:`, event.track?.kind, event.streams?.length);
                                    let stream = remoteScreenStreamRef.current;
                                    if (!stream) {
                                        stream = (event.streams && event.streams[0]) ? event.streams[0] : new MediaStream();
                                        remoteScreenStreamRef.current = stream;
                                    }
                                    if (event.track && !stream.getTracks().some(t => t.id === event.track.id)) {
                                        stream.addTrack(event.track);
                                    }
                                    if (event.track) {
                                        event.track.onunmute = () => {
                                            if (screenViewerPcRef.current !== pc) return;
                                            attachAndPlayStream(remoteScreenStreamRef.current);
                                        };
                                    }
                                    setRemoteScreenStream(stream);
                                    setRemoteStreamVersion(v => v + 1);
                                    setRemoteScreenActive(true);
                                    setActiveTab('screenshare');
                                    attachAndPlayStream(stream);
                                };

                                pc.onicecandidate = (e) => {
                                    if (
                                        e.candidate &&
                                        screenViewerPcRef.current === pc &&
                                        socketRef.current?.readyState === WebSocket.OPEN
                                    ) {
                                        socketRef.current.send(JSON.stringify({
                                            action: 'webrtc_ice_candidate',
                                            session_key: sessionKey,
                                            target_session_key: data.sender_session_key,
                                            offer_id: offerId,
                                            candidate: e.candidate
                                        }));
                                    }
                                };

                                await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
                                if (screenOfferSeqRef.current !== offerSeq || screenViewerPcRef.current !== pc) {
                                    try { pc.close(); } catch (e) { }
                                    return;
                                }

                                // Flush queued ICE candidates that arrived before setRemoteDescription
                                const queued = screenIceQueueRef.current[data.sender_session_key] || [];
                                screenIceQueueRef.current[data.sender_session_key] = [];
                                for (const item of queued) {
                                    const candidate = item?.candidate || item;
                                    if (!candidate) continue;
                                    try { await pc.addIceCandidate(new RTCIceCandidate(candidate)); } catch (err) { }
                                }

                                const answer = await pc.createAnswer();
                                if (screenOfferSeqRef.current !== offerSeq || screenViewerPcRef.current !== pc) {
                                    try { pc.close(); } catch (e) { }
                                    return;
                                }
                                await pc.setLocalDescription(answer);

                                if (
                                    screenOfferSeqRef.current === offerSeq &&
                                    screenViewerPcRef.current === pc &&
                                    socket.readyState === WebSocket.OPEN
                                ) {
                                    socket.send(JSON.stringify({
                                        action: 'webrtc_answer',
                                        session_key: sessionKey,
                                        target_session_key: data.sender_session_key,
                                        offer_id: offerId,
                                        sdp: answer
                                    }));
                                }
                            } catch (offerErr) {
                                console.error("Error handling webrtc_offer:", offerErr);
                            }
                        }
                    } else if (data.action === 'webrtc_answer') {
                        if (data.target_session_key === sessionKey && data.sdp) {
                            try {
                                const expectedOfferId = screenOfferIdsRef.current[data.sender_session_key];
                                if (data.offer_id && expectedOfferId && data.offer_id !== expectedOfferId) {
                                    return;
                                }
                                const pc = screenPeerConnectionsRef.current[data.sender_session_key];
                                if (pc && pc.signalingState === 'have-local-offer') {
                                    await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));

                                    const queued = screenIceQueueRef.current[data.sender_session_key] || [];
                                    screenIceQueueRef.current[data.sender_session_key] = [];
                                    for (const item of queued) {
                                        const candidate = item?.candidate || item;
                                        if (!candidate) continue;
                                        try { await pc.addIceCandidate(new RTCIceCandidate(candidate)); } catch (err) { }
                                    }
                                }
                            } catch (ansErr) {
                                console.error("Error setting remote description for screen answer:", ansErr);
                            }
                        }
                    } else if (data.action === 'webrtc_ice_candidate') {
                        if (data.target_session_key === sessionKey && data.candidate) {
                            try {
                                const isHostSender = isScreenSharingRef.current;
                                const activeOfferId = isHostSender
                                    ? screenOfferIdsRef.current[data.sender_session_key]
                                    : screenViewerOfferIdRef.current;
                                if (data.offer_id && activeOfferId && data.offer_id !== activeOfferId) {
                                    return;
                                }

                                const pc = isHostSender
                                    ? screenPeerConnectionsRef.current[data.sender_session_key]
                                    : screenViewerPcRef.current;

                                if (pc && pc.remoteDescription && pc.remoteDescription.type) {
                                    await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
                                } else {
                                    if (!screenIceQueueRef.current[data.sender_session_key]) {
                                        screenIceQueueRef.current[data.sender_session_key] = [];
                                    }
                                    screenIceQueueRef.current[data.sender_session_key].push({
                                        offer_id: data.offer_id || null,
                                        candidate: data.candidate
                                    });
                                }
                            } catch (err) {
                                console.error("Screen ICE candidate error", err);
                            }
                        }
                    }

                    // ==========================================
                    // Voice & Video Signaling
                    // ==========================================
                    else if (data.action === 'voice_state_update') {
                        if (data.sender_session_key !== sessionKey) {
                            setVoicePeerStates(prev => ({
                                ...prev,
                                [data.sender_session_key]: {
                                    is_muted: data.is_muted,
                                    is_deafened: data.is_deafened,
                                    is_camera_on: data.is_camera_on
                                }
                            }));
                        }
                    } else if (data.action === 'user_speaking') {
                        setSpeakingUsers(prev => ({
                            ...prev,
                            [data.sender_session_key]: !!data.is_speaking
                        }));
                    } else if (data.action === 'voice_offer') {
                        if (data.target_session_key === sessionKey) {
                            const peerKey = data.sender_session_key;
                            const pc = new RTCPeerConnection(RTC_CONFIG);
                            voicePeerConnectionsRef.current[peerKey] = pc;

                            if (localVoiceStreamRef.current) {
                                localVoiceStreamRef.current.getTracks().forEach(track => {
                                    pc.addTrack(track, localVoiceStreamRef.current);
                                });
                            }

                            pc.ontrack = (event) => {
                                const incomingVoice = event.streams[0] || new MediaStream([event.track]);
                                setRemoteStreams(prev => ({
                                    ...prev,
                                    [peerKey]: incomingVoice
                                }));
                            };

                            pc.onicecandidate = (e) => {
                                if (e.candidate && socketRef.current?.readyState === WebSocket.OPEN) {
                                    socketRef.current.send(JSON.stringify({
                                        action: 'voice_ice_candidate',
                                        session_key: sessionKey,
                                        target_session_key: peerKey,
                                        candidate: e.candidate
                                    }));
                                }
                            };

                            await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));

                            const queued = voiceIceQueueRef.current[peerKey] || [];
                            for (const c of queued) {
                                try { await pc.addIceCandidate(new RTCIceCandidate(c)); } catch (err) { }
                            }
                            voiceIceQueueRef.current[peerKey] = [];

                            const answer = await pc.createAnswer();
                            await pc.setLocalDescription(answer);

                            socket.send(JSON.stringify({
                                action: 'voice_answer',
                                session_key: sessionKey,
                                target_session_key: peerKey,
                                sdp: answer
                            }));
                        }
                    } else if (data.action === 'voice_answer') {
                        if (data.target_session_key === sessionKey) {
                            const pc = voicePeerConnectionsRef.current[data.sender_session_key];
                            if (pc) {
                                await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));

                                const queued = voiceIceQueueRef.current[data.sender_session_key] || [];
                                for (const c of queued) {
                                    try { await pc.addIceCandidate(new RTCIceCandidate(c)); } catch (err) { }
                                }
                                voiceIceQueueRef.current[data.sender_session_key] = [];
                            }
                        }
                    } else if (data.action === 'voice_ice_candidate') {
                        if (data.target_session_key === sessionKey && data.candidate) {
                            const pc = voicePeerConnectionsRef.current[data.sender_session_key];
                            if (pc && pc.remoteDescription && pc.remoteDescription.type) {
                                try {
                                    await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
                                } catch (err) {
                                    console.error("Voice ICE error", err);
                                }
                            } else {
                                if (!voiceIceQueueRef.current[data.sender_session_key]) {
                                    voiceIceQueueRef.current[data.sender_session_key] = [];
                                }
                                voiceIceQueueRef.current[data.sender_session_key].push(data.candidate);
                            }
                        }
                    }
                } catch (err) {
                    console.error("WebSocket parse error", err);
                }
            };

            socket.onclose = () => {
                if (!isSocketMounted) return;
                setWsConnected(false);
                reconnectTimeoutRef.current = setTimeout(() => {
                    connectWebSocket();
                }, 2000);
            };
        };

        connectWebSocket();

        return () => {
            isSocketMounted = false;
            if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
            cleanupScreenShare();
            cleanupVoice();
            if (socketRef.current) socketRef.current.close();
        };
    }, [roomCode, sessionKey]);

    // ----------------------------------------
    // 5. Screen Sharing (WebRTC HD Pipeline)
    // ----------------------------------------
    const startScreenShare = async () => {
        try {
            let stream;
            try {
                stream = await navigator.mediaDevices.getDisplayMedia({
                    video: { cursor: 'always', frameRate: { ideal: 30, max: 60 } },
                    audio: true
                });
            } catch (mediaErr) {
                if (mediaErr.name === 'NotAllowedError') return;
                try {
                    stream = await navigator.mediaDevices.getDisplayMedia({
                        video: { cursor: 'always' }
                    });
                } catch (retryErr) {
                    if (retryErr.name === 'NotAllowedError') return;
                    stream = await navigator.mediaDevices.getDisplayMedia({
                        video: true
                    });
                }
            }

            screenStreamRef.current = stream;
            presenterSessionKeyRef.current = sessionKey;
            isScreenSharingRef.current = true;
            setScreenStream(stream);
            setIsScreenSharing(true);
            setActiveTab('screenshare');
            showToast("Screen sharing started! Live stream is active.");

            if (localScreenVideoRef.current) {
                localScreenVideoRef.current.srcObject = stream;
                localScreenVideoRef.current.play().catch(() => { });
            }

            stream.getVideoTracks()[0].onended = () => {
                stopPresenting();
            };

            // Broadcast to all participants that screen share is active
            if (socketRef.current?.readyState === WebSocket.OPEN) {
                socketRef.current.send(JSON.stringify({
                    action: 'screen_share_started',
                    session_key: sessionKey
                }));
            }
        } catch (err) {
            console.error("Screen share error", err);
            if (err.name !== 'NotAllowedError') {
                showToast("Could not access screen media.");
            }
        }
    };

    const stopScreenShare = () => {
        cleanupScreenShare();
        setActiveTab('call');
        showToast("Screen sharing stopped.");

        if (socketRef.current?.readyState === WebSocket.OPEN) {
            socketRef.current.send(JSON.stringify({
                action: 'screen_share_stopped',
                session_key: sessionKey
            }));
            socketRef.current.send(JSON.stringify({
                action: 'stop_presenting',
                session_key: sessionKey
            }));
        }
    };

    const stopPresenting = () => {
        // If screen sharing was active, stop it
        if (isScreenSharingRef.current || isScreenSharing) {
            stopScreenShare();
            return;
        }

        cleanupScreenShare();
        setActiveTab('call');
        showToast("Returned to Video Call Lounge.");

        // Broadcast stop_presenting so EVERY participant returns to Video Call Lounge ('call')
        if (socketRef.current?.readyState === WebSocket.OPEN) {
            socketRef.current.send(JSON.stringify({
                action: 'stop_presenting',
                session_key: sessionKey
            }));
        }
    };

    const sendMuteAll = () => {
        if (!isAdmin) return;
        if (socketRef.current?.readyState === WebSocket.OPEN) {
            socketRef.current.send(JSON.stringify({
                action: 'mute_all',
                session_key: sessionKey
            }));
            showToast("🔇 Muted all participants.");
        }
    };

    // ----------------------------------------
    // 6. Real-Time RNNoise AI Neural Noise Suppression Pipeline
    // ----------------------------------------
    const setupAudioPipelineWithRNNoise = async (rawStream, enableIsolation) => {
        try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            let audioCtx = audioContextRef.current;
            if (!audioCtx || audioCtx.state === 'closed') {
                audioCtx = new AudioCtx({ sampleRate: 48000 });
                audioContextRef.current = audioCtx;
                rnnoiseModuleLoadedRef.current = false;
            } else if (audioCtx.state === 'suspended') {
                await audioCtx.resume();
            }

            // 1. Ensure RNNoise WebAssembly AudioWorklet is registered
            if (!rnnoiseModuleLoadedRef.current) {
                try {
                    await audioCtx.audioWorklet.addModule(NoiseSuppressorWorklet);
                    rnnoiseModuleLoadedRef.current = true;
                } catch (moduleErr) {
                    console.warn("RNNoise worklet module load notice:", moduleErr);
                    rnnoiseModuleLoadedRef.current = true;
                }
            }

            // 2. Disconnect any existing source
            if (audioSourceRef.current) {
                try { audioSourceRef.current.disconnect(); } catch (e) { }
            }
            const source = audioCtx.createMediaStreamSource(rawStream);
            audioSourceRef.current = source;

            // 3. Instantiate RNNoise AudioWorkletNode
            let rnnoiseNode = null;
            try {
                rnnoiseNode = new AudioWorkletNode(audioCtx, NoiseSuppressorWorklet_Name);
                rnnoiseNodeRef.current = rnnoiseNode;
            } catch (workletErr) {
                console.error("Failed to create RNNoise AudioWorkletNode:", workletErr);
            }

            // 4. MediaStreamDestination for WebRTC peer audio track
            if (!audioDestinationRef.current) {
                audioDestinationRef.current = audioCtx.createMediaStreamDestination();
            }
            const destination = audioDestinationRef.current;

            // 5. Analyser for speech energy detection & speaking rings
            if (!audioAnalyserRef.current) {
                const analyser = audioCtx.createAnalyser();
                analyser.fftSize = 512;
                analyser.smoothingTimeConstant = 0.25;
                audioAnalyserRef.current = analyser;
            }
            const analyser = audioAnalyserRef.current;

            // 6. Connect audio graph
            if (enableIsolation && rnnoiseNode) {
                source.connect(rnnoiseNode);
                rnnoiseNode.connect(destination);
                rnnoiseNode.connect(analyser);
            } else {
                source.connect(destination);
                source.connect(analyser);
            }

            // 7. Live Vocal Energy & Talking Detector Engine
            if (noiseGateIntervalRef.current) clearInterval(noiseGateIntervalRef.current);
            const dataArray = new Uint8Array(analyser.frequencyBinCount);
            const binWidth = (audioCtx.sampleRate || 48000) / analyser.fftSize;
            const vocalBinStart = Math.max(1, Math.floor(280 / binWidth));
            const vocalBinEnd = Math.min(analyser.frequencyBinCount - 1, Math.ceil(3400 / binWidth));

            noiseGateIntervalRef.current = setInterval(() => {
                if (!audioAnalyserRef.current || isMuted || isDeafened) {
                    if (isLocalSpeakingRef.current) {
                        isLocalSpeakingRef.current = false;
                        setSpeakingUsers(prev => ({ ...prev, [sessionKey]: false }));
                        if (socketRef.current?.readyState === WebSocket.OPEN) {
                            socketRef.current.send(JSON.stringify({
                                action: 'user_speaking',
                                session_key: sessionKey,
                                is_speaking: false
                            }));
                        }
                    }
                    setMicEnergyLevel(0);
                    return;
                }

                audioAnalyserRef.current.getByteFrequencyData(dataArray);

                let vocalSum = 0;
                let vocalCount = 0;
                for (let i = vocalBinStart; i <= vocalBinEnd; i++) {
                    vocalSum += dataArray[i];
                    vocalCount++;
                }
                const vocalAvg = vocalCount > 0 ? (vocalSum / vocalCount) : 0;
                setMicEnergyLevel(Math.min(100, Math.round(vocalAvg * 1.6)));

                const now = Date.now();
                if (vocalAvg > 18) {
                    hangTimeRef.current = now + 180;
                }

                const isSpeechActive = now < hangTimeRef.current;

                if (isSpeechActive !== isLocalSpeakingRef.current) {
                    isLocalSpeakingRef.current = isSpeechActive;
                    setSpeakingUsers(prev => ({ ...prev, [sessionKey]: isSpeechActive }));
                    if (socketRef.current?.readyState === WebSocket.OPEN) {
                        socketRef.current.send(JSON.stringify({
                            action: 'user_speaking',
                            session_key: sessionKey,
                            is_speaking: isSpeechActive
                        }));
                    }
                }
            }, 45);

            return destination.stream;
        } catch (err) {
            console.error("RNNoise audio pipeline setup error", err);
            return rawStream;
        }
    };

    const toggleVoiceIsolation = () => {
        const next = !isVoiceIsolationEnabled;
        setIsVoiceIsolationEnabled(next);

        const source = audioSourceRef.current;
        const rnnoiseNode = rnnoiseNodeRef.current;
        const destination = audioDestinationRef.current;
        const analyser = audioAnalyserRef.current;

        if (!source || !destination || !analyser) return;

        try {
            source.disconnect();
            if (rnnoiseNode) {
                try { rnnoiseNode.disconnect(); } catch (e) { }
            }

            if (next && rnnoiseNode) {
                source.connect(rnnoiseNode);
                rnnoiseNode.connect(destination);
                rnnoiseNode.connect(analyser);
                showToast("🧠 AI RNNoise Voice Isolation: ON");
            } else {
                source.connect(destination);
                source.connect(analyser);
                showToast("🎙️ Voice Isolation: OFF (Raw Audio)");
            }
        } catch (e) {
            console.error("Toggle voice isolation routing error", e);
        }
    };

    const changeMicrophone = async (newDeviceId) => {
        setSelectedMicId(newDeviceId);
        showToast("Switching microphone...");

        if (!isVoiceConnected) {
            showToast("Microphone selected for voice channel.");
            return;
        }

        try {
            const newRawStream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    deviceId: { exact: newDeviceId },
                    echoCancellation: true,
                    autoGainControl: true,
                    noiseSuppression: false,
                    channelCount: 1,
                    sampleRate: 48000
                },
                video: false
            });

            if (rawVoiceStreamRef.current) {
                rawVoiceStreamRef.current.getTracks().forEach(t => t.stop());
            }
            rawVoiceStreamRef.current = newRawStream;

            const newProcessedStream = await setupAudioPipelineWithRNNoise(newRawStream, isVoiceIsolationEnabled);
            localVoiceStreamRef.current = newProcessedStream;

            const newAudioTrack = newProcessedStream.getAudioTracks()[0];
            Object.values(voicePeerConnectionsRef.current).forEach(pc => {
                const sender = pc.getSenders().find(s => s.track && s.track.kind === 'audio');
                if (sender && newAudioTrack) {
                    sender.replaceTrack(newAudioTrack).catch(err => console.log("Replace track error:", err));
                }
            });

            showToast("🎙️ Microphone switched successfully!");
        } catch (err) {
            console.error("Failed to switch microphone", err);
            showToast("⚠️ Could not switch microphone.");
        }
    };

    const requestMediaAccess = () => {
        if (socketRef.current?.readyState === WebSocket.OPEN) {
            socketRef.current.send(JSON.stringify({
                action: 'request_media_access',
                session_key: sessionKey,
                media_type: 'voice_and_video'
            }));
            setHasRequestedMedia(true);
            showToast("✋ Access request sent to Host! Awaiting approval.");
        }
    };

    const joinVoiceChannel = async () => {
        if (!canVoice && !isAdmin) {
            requestMediaAccess();
            return;
        }

        try {
            await loadAudioDevices();
            const rawStream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    deviceId: selectedMicId ? { exact: selectedMicId } : undefined,
                    echoCancellation: true,
                    autoGainControl: true,
                    noiseSuppression: false,
                    channelCount: 1,
                    sampleRate: 48000
                },
                video: false
            });

            rawVoiceStreamRef.current = rawStream;

            const processedStream = await setupAudioPipelineWithRNNoise(rawStream, isVoiceIsolationEnabled);
            localVoiceStreamRef.current = processedStream;

            setIsVoiceConnected(true);
            setIsMuted(false);
            setIsDeafened(false);
            showToast("🎙️ Connected to Voice (RNNoise AI Suppression Active)");

            if (socketRef.current?.readyState === WebSocket.OPEN) {
                socketRef.current.send(JSON.stringify({
                    action: 'voice_state_update',
                    session_key: sessionKey,
                    is_muted: false,
                    is_deafened: false,
                    is_camera_on: false
                }));

                participantsRef.current.forEach(async (p) => {
                    if (p.session_key !== sessionKey && socketRef.current?.readyState === WebSocket.OPEN) {
                        const pc = new RTCPeerConnection(RTC_CONFIG);
                        voicePeerConnectionsRef.current[p.session_key] = pc;

                        processedStream.getTracks().forEach(track => pc.addTrack(track, processedStream));

                        pc.ontrack = (event) => {
                            const incomingVoice = event.streams[0] || new MediaStream([event.track]);
                            setRemoteStreams(prev => ({
                                ...prev,
                                [p.session_key]: incomingVoice
                            }));
                        };

                        pc.onicecandidate = (e) => {
                            if (e.candidate && socketRef.current?.readyState === WebSocket.OPEN) {
                                socketRef.current.send(JSON.stringify({
                                    action: 'voice_ice_candidate',
                                    session_key: sessionKey,
                                    target_session_key: p.session_key,
                                    candidate: e.candidate
                                }));
                            }
                        };

                        const offer = await pc.createOffer();
                        await pc.setLocalDescription(offer);

                        socketRef.current.send(JSON.stringify({
                            action: 'voice_offer',
                            session_key: sessionKey,
                            target_session_key: p.session_key,
                            sdp: offer
                        }));
                    }
                });
            }
        } catch (err) {
            console.error("Microphone access error", err);
            showToast("Microphone access denied or unavailable.");
        }
    };

    // ----------------------------------------
    // Leave Room, Host Transfer & Navigation Flow
    // ----------------------------------------
    const handleLeaveClick = () => {
        if (isAdmin) {
            const otherParticipants = participants.filter(p => p.session_key !== sessionKey);
            if (otherParticipants.length > 0) {
                // Auto pre-select the participant who joined second
                const candidate = otherParticipants[0];
                setSelectedTransferAdminKey(candidate ? candidate.session_key : '');
                setIsHostLeaveModalOpen(true);
            } else {
                if (window.confirm("End this WatchParty room and leave?")) {
                    handleHostEndRoom();
                }
            }
        } else {
            setIsGuestLeaveModalOpen(true);
        }
    };

    const handleHostTransferAndLeave = () => {
        const targetKey = selectedTransferAdminKey || participants.find(p => p.session_key !== sessionKey)?.session_key;

        if (socketRef.current?.readyState === WebSocket.OPEN) {
            socketRef.current.send(JSON.stringify({
                action: 'transfer_admin_and_leave',
                session_key: sessionKey,
                new_admin_session_key: targetKey
            }));
        }

        cleanupScreenShare();
        cleanupVoice();
        setIsHostLeaveModalOpen(false);
        navigate('/');
    };

    const handleHostEndRoom = () => {
        if (socketRef.current?.readyState === WebSocket.OPEN) {
            socketRef.current.send(JSON.stringify({
                action: 'end_room',
                session_key: sessionKey
            }));
        }

        cleanupScreenShare();
        cleanupVoice();
        setIsHostLeaveModalOpen(false);
        navigate('/');
    };

    const handleGuestLeave = () => {
        if (socketRef.current?.readyState === WebSocket.OPEN) {
            socketRef.current.send(JSON.stringify({
                action: 'leave_room',
                session_key: sessionKey
            }));
        }

        cleanupScreenShare();
        cleanupVoice();
        setIsGuestLeaveModalOpen(false);
        navigate('/');
    };

    const handleBackClick = () => {
        setIsNavConfirmModalOpen(true);
    };

    // ----------------------------------------
    // Fullscreen Stage Mode & Listener
    // ----------------------------------------
    useEffect(() => {
        const handleFullscreenChange = () => {
            const fsEl =
                document.fullscreenElement ||
                document.webkitFullscreenElement ||
                document.mozFullScreenElement ||
                document.msFullscreenElement;
            setIsFullscreen(Boolean(fsEl && (fsEl === stageRef.current || stageRef.current?.contains(fsEl))));
        };
        document.addEventListener('fullscreenchange', handleFullscreenChange);
        document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
        document.addEventListener('mozfullscreenchange', handleFullscreenChange);
        document.addEventListener('MSFullscreenChange', handleFullscreenChange);
        return () => {
            document.removeEventListener('fullscreenchange', handleFullscreenChange);
            document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
            document.removeEventListener('mozfullscreenchange', handleFullscreenChange);
            document.removeEventListener('MSFullscreenChange', handleFullscreenChange);
        };
    }, []);

    const toggleFullscreen = async () => {
        try {
            const fsEl =
                document.fullscreenElement ||
                document.webkitFullscreenElement ||
                document.mozFullScreenElement ||
                document.msFullscreenElement;
            if (!fsEl) {
                if (stageRef.current) {
                    if (stageRef.current.requestFullscreen) {
                        await stageRef.current.requestFullscreen();
                    } else if (stageRef.current.webkitRequestFullscreen) {
                        await stageRef.current.webkitRequestFullscreen();
                    } else if (stageRef.current.mozRequestFullScreen) {
                        await stageRef.current.mozRequestFullScreen();
                    } else if (stageRef.current.msRequestFullscreen) {
                        await stageRef.current.msRequestFullscreen();
                    }
                }
            } else {
                if (document.exitFullscreen) {
                    await document.exitFullscreen();
                } else if (document.webkitExitFullscreen) {
                    await document.webkitExitFullscreen();
                } else if (document.mozCancelFullScreen) {
                    await document.mozCancelFullScreen();
                } else if (document.msExitFullscreen) {
                    await document.msExitFullscreen();
                }
            }
        } catch (err) {
            console.warn("Fullscreen toggle warning:", err);
            setIsFullscreen(prev => !prev);
        }
    };

    // ----------------------------------------
    // Presenter & Control Handover Handlers
    // ----------------------------------------
    const handoverControl = (targetKey, targetName) => {
        if (!targetKey) return;
        if (socketRef.current?.readyState === WebSocket.OPEN) {
            socketRef.current.send(JSON.stringify({
                action: 'handover_control',
                session_key: sessionKey,
                target_session_key: targetKey,
                target_name: targetName
            }));
            showToast(`Handing over control to ${targetName}...`);
            setIsHandoverModalOpen(false);
            setPendingControlRequest(null);
        }
    };

    const grantControl = (targetKey, targetName) => {
        if (!targetKey) return;
        if (socketRef.current?.readyState === WebSocket.OPEN) {
            socketRef.current.send(JSON.stringify({
                action: 'grant_control',
                session_key: sessionKey,
                target_session_key: targetKey,
                target_name: targetName
            }));
            showToast(`Granted control to ${targetName}!`);
            setPendingControlRequest(null);
        }
    };

    const requestControl = () => {
        setHasRequestedControl(true);
        if (socketRef.current?.readyState === WebSocket.OPEN) {
            socketRef.current.send(JSON.stringify({
                action: 'request_control',
                session_key: sessionKey,
                sender_name: displayName
            }));
            showToast("✋ Requested control from host/presenter!");
        }
    };

    const releaseControl = () => {
        setHasRequestedControl(false);
        if (socketRef.current?.readyState === WebSocket.OPEN) {
            socketRef.current.send(JSON.stringify({
                action: 'release_control',
                session_key: sessionKey
            }));
            showToast("Returning control to Host...");
        }
    };

    const takeBackControl = () => {
        if (!isAdmin) return;
        if (socketRef.current?.readyState === WebSocket.OPEN) {
            socketRef.current.send(JSON.stringify({
                action: 'take_back_control',
                session_key: sessionKey
            }));
            showToast("👑 Taking back room control...");
        }
    };

    // Current controller check
    const isCurrentController = Boolean(
        (activeControllerKey && sessionKey === activeControllerKey) ||
        (!activeControllerKey && (isAdmin || canControl))
    );

    // ----------------------------------------
    // Live Room Chat Handlers & Auto-Scroll
    // ----------------------------------------
    const sendChatMessage = (e) => {
        if (e) e.preventDefault();
        const trimmed = chatInputText.trim();
        if (!trimmed) return;
        if (socketRef.current?.readyState === WebSocket.OPEN) {
            socketRef.current.send(JSON.stringify({
                action: 'chat_message',
                session_key: sessionKey,
                sender_name: displayName,
                sender: displayName,
                message: trimmed,
                text: trimmed
            }));
            setChatInputText('');
        }
    };

    useEffect(() => {
        if (sidebarTab === 'chat' && isSidebarOpen) {
            messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
            setUnreadChatCount(0);
        }
    }, [chatMessages, sidebarTab, isSidebarOpen]);

    // Sorted active participants: Speaking users first, then camera ON, then host, then others
    const sortedParticipants = useMemo(() => {
        return [...participants].sort((a, b) => {
            const aSpeaking = !!speakingUsers[a.session_key];
            const bSpeaking = !!speakingUsers[b.session_key];
            if (aSpeaking && !bSpeaking) return -1;
            if (!aSpeaking && bSpeaking) return 1;

            const aVideo = a.session_key === sessionKey
                ? isCameraOn
                : !!(voicePeerStates[a.session_key]?.is_camera_on || remoteStreams[a.session_key]?.getVideoTracks()?.length > 0);
            const bVideo = b.session_key === sessionKey
                ? isCameraOn
                : !!(voicePeerStates[b.session_key]?.is_camera_on || remoteStreams[b.session_key]?.getVideoTracks()?.length > 0);
            if (aVideo && !bVideo) return -1;
            if (!aVideo && bVideo) return 1;

            if (a.is_admin && !b.is_admin) return -1;
            if (!a.is_admin && b.is_admin) return 1;

            return 0;
        });
    }, [participants, speakingUsers, voicePeerStates, remoteStreams, isCameraOn, sessionKey]);

    const toggleMute = () => {
        if (!rawVoiceStreamRef.current) return;
        const newMuted = !isMuted;
        rawVoiceStreamRef.current.getAudioTracks().forEach(track => {
            track.enabled = !newMuted;
        });
        if (localVoiceStreamRef.current) {
            localVoiceStreamRef.current.getAudioTracks().forEach(track => {
                track.enabled = !newMuted;
            });
        }
        setIsMuted(newMuted);

        if (socketRef.current?.readyState === WebSocket.OPEN) {
            socketRef.current.send(JSON.stringify({
                action: 'voice_state_update',
                session_key: sessionKey,
                is_muted: newMuted,
                is_deafened: isDeafened,
                is_camera_on: isCameraOn
            }));
        }
    };

    const toggleDeafen = () => {
        const newDeaf = !isDeafened;
        setIsDeafened(newDeaf);

        if (rawVoiceStreamRef.current) {
            rawVoiceStreamRef.current.getAudioTracks().forEach(track => {
                track.enabled = !newDeaf;
            });
        }
        setIsMuted(newDeaf);

        if (socketRef.current?.readyState === WebSocket.OPEN) {
            socketRef.current.send(JSON.stringify({
                action: 'voice_state_update',
                session_key: sessionKey,
                is_muted: newDeaf,
                is_deafened: newDeaf,
                is_camera_on: isCameraOn
            }));
        }
    };

    const toggleCamera = async () => {
        if (!isVoiceConnected) {
            showToast("Join voice channel first to share webcam.");
            return;
        }
        if (!canVideo && !isAdmin) {
            showToast("Camera access restricted. Request permission from Host.");
            return;
        }

        if (isCameraOn) {
            if (localVoiceStreamRef.current) {
                localVoiceStreamRef.current.getVideoTracks().forEach(track => {
                    track.stop();
                    localVoiceStreamRef.current.removeTrack(track);
                });
            }
            if (localCameraVideoRef.current) localCameraVideoRef.current.srcObject = null;
            setIsCameraOn(false);

            if (socketRef.current?.readyState === WebSocket.OPEN) {
                socketRef.current.send(JSON.stringify({
                    action: 'voice_state_update',
                    session_key: sessionKey,
                    is_muted: isMuted,
                    is_deafened: isDeafened,
                    is_camera_on: false
                }));
            }
        } else {
            try {
                const videoStream = await navigator.mediaDevices.getUserMedia({ video: true });
                const videoTrack = videoStream.getVideoTracks()[0];

                if (localVoiceStreamRef.current) {
                    localVoiceStreamRef.current.addTrack(videoTrack);
                }

                if (localCameraVideoRef.current) {
                    localCameraVideoRef.current.srcObject = new MediaStream([videoTrack]);
                    localCameraVideoRef.current.play().catch(() => { });
                }

                Object.values(voicePeerConnectionsRef.current).forEach(pc => {
                    pc.addTrack(videoTrack, localVoiceStreamRef.current);
                });

                setIsCameraOn(true);

                if (socketRef.current?.readyState === WebSocket.OPEN) {
                    socketRef.current.send(JSON.stringify({
                        action: 'voice_state_update',
                        session_key: sessionKey,
                        is_muted: isMuted,
                        is_deafened: isDeafened,
                        is_camera_on: true
                    }));
                }
            } catch (err) {
                console.error("Camera access error", err);
                showToast("Webcam access denied or unavailable.");
            }
        }
    };

    // Push-to-Talk (Spacebar) Listener
    useEffect(() => {
        if (!isPttMode || !isVoiceConnected) return;

        const handleKeyDown = (e) => {
            if (e.code === 'Space' && !e.repeat && document.activeElement.tagName !== 'INPUT') {
                e.preventDefault();
                setIsPttActive(true);
                if (rawVoiceStreamRef.current) {
                    rawVoiceStreamRef.current.getAudioTracks().forEach(t => t.enabled = true);
                }
            }
        };

        const handleKeyUp = (e) => {
            if (e.code === 'Space' && document.activeElement.tagName !== 'INPUT') {
                e.preventDefault();
                setIsPttActive(false);
                if (rawVoiceStreamRef.current) {
                    rawVoiceStreamRef.current.getAudioTracks().forEach(t => t.enabled = false);
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        window.addEventListener('keyup', handleKeyUp);
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('keyup', handleKeyUp);
        };
    }, [isPttMode, isVoiceConnected]);

    // Send Floating Emoji Reaction
    const sendReaction = (emoji) => {
        if (socketRef.current?.readyState === WebSocket.OPEN) {
            socketRef.current.send(JSON.stringify({
                action: 'emoji_reaction',
                emoji: emoji,
                session_key: sessionKey,
                reaction_id: Math.random().toString(36)
            }));
        }
    };

    // Change Individual Participant Volume
    const handleVolumeChange = (targetSessionKey, volume) => {
        setUserVolumes(prev => ({ ...prev, [targetSessionKey]: volume }));
        const audioEl = remoteAudioElementsRef.current[targetSessionKey];
        if (audioEl) {
            audioEl.volume = Math.max(0, Math.min(1.0, volume / 100));
        }
    };

    // ----------------------------------------
    // 7. Screen Share Remote Playback Actions (Extension Bridge)
    // ----------------------------------------
    const handlePresentClick = () => {
        if (!hasExtension) {
            setIsExtensionModalOpen(true);
        } else {
            startScreenShare();
        }
    };

    const applyLocalHostMedia = useCallback((act, offset = 0) => {
        try {
            const videos = Array.from(document.querySelectorAll('video')).filter(
                v => v !== localScreenVideoRef.current && v !== remoteScreenVideoRef.current
            );
            videos.forEach(v => {
                if (act === 'play' || (act === 'toggle' && v.paused)) {
                    v.play().catch(() => {});
                } else if (act === 'pause' || (act === 'toggle' && !v.paused)) {
                    v.pause();
                } else if (act === 'seek' || act === 'seek_backward' || act === 'seek_forward') {
                    const off = offset || (act === 'seek_backward' ? -10 : act === 'seek_forward' ? 10 : 0);
                    v.currentTime = Math.max(0, (v.currentTime || 0) + off);
                }
            });
        } catch (err) {
            console.warn("Local host media error:", err);
        }
    }, []);
    applyLocalHostMediaRef.current = applyLocalHostMedia;

    const sendRemoteAction = useCallback((act, offset = 0) => {
        if (!isCurrentController && !canControl && !isAdmin) {
            showToast("✋ Please request control to control playback");
            return;
        }

        let normalizedAct = act;
        let normalizedOffset = offset;
        if (act === 'seek_backward') {
            normalizedAct = 'seek_backward';
            normalizedOffset = offset || -10;
        } else if (act === 'seek_forward') {
            normalizedAct = 'seek_forward';
            normalizedOffset = offset || 10;
        }

        if (socketRef.current?.readyState === WebSocket.OPEN) {
            socketRef.current.send(JSON.stringify({
                action: 'remote_media_action',
                media_action: normalizedAct,
                offset: normalizedOffset,
                session_key: sessionKey
            }));
        }

        if (isScreenSharingRef.current) {
            applyLocalHostMedia(normalizedAct, normalizedOffset);
            window.postMessage({
                source: 'WATCHPARTY_HOST',
                type: 'MEDIA_ACTION',
                action: normalizedAct,
                value: normalizedOffset
            }, '*');
        }
        showToast(`⚡ Sent ${normalizedAct.toUpperCase()}`);
    }, [isCurrentController, canControl, isAdmin, sessionKey, applyLocalHostMedia, showToast]);

    const sendManualPlay = useCallback(() => sendRemoteAction('play'), [sendRemoteAction]);
    const sendManualPause = useCallback(() => sendRemoteAction('pause'), [sendRemoteAction]);
    const sendSeekBackward = useCallback(() => sendRemoteAction('seek_backward', -10), [sendRemoteAction]);
    const sendSeekForward = useCallback(() => sendRemoteAction('seek_forward', 10), [sendRemoteAction]);
    const sendSeekRelative = useCallback((seconds) => {
        const act = seconds < 0 ? 'seek_backward' : 'seek_forward';
        sendRemoteAction(act, seconds);
    }, [sendRemoteAction]);

    // ----------------------------------------
    // 8. Admin Participant Permissions & RBAC
    // ----------------------------------------
    const togglePermission = (targetSessionKey, currentStatus) => {
        if (!isAdmin) return;
        const actionType = currentStatus ? 'revoke_permission' : 'grant_permission';
        if (socketRef.current?.readyState === WebSocket.OPEN) {
            socketRef.current.send(JSON.stringify({
                action: actionType,
                session_key: sessionKey,
                target_session_key: targetSessionKey
            }));
        }
    };

    const toggleVoicePermission = (targetSessionKey, currentStatus) => {
        if (!isAdmin) return;
        const actionType = currentStatus ? 'revoke_voice' : 'grant_voice';
        if (socketRef.current?.readyState === WebSocket.OPEN) {
            socketRef.current.send(JSON.stringify({
                action: actionType,
                session_key: sessionKey,
                target_session_key: targetSessionKey
            }));
        }
    };

    const toggleVideoPermission = (targetSessionKey, currentStatus) => {
        if (!isAdmin) return;
        const actionType = currentStatus ? 'revoke_video' : 'grant_video';
        if (socketRef.current?.readyState === WebSocket.OPEN) {
            socketRef.current.send(JSON.stringify({
                action: actionType,
                session_key: sessionKey,
                target_session_key: targetSessionKey
            }));
        }
    };

    const approveMediaRequest = (targetSessionKey) => {
        if (!isAdmin) return;
        if (socketRef.current?.readyState === WebSocket.OPEN) {
            socketRef.current.send(JSON.stringify({
                action: 'grant_all_media',
                session_key: sessionKey,
                target_session_key: targetSessionKey
            }));
        }
        setPendingMediaRequest(null);
        showToast("Granted Voice & Video access to member!");
    };

    const denyMediaRequest = (targetSessionKey) => {
        if (!isAdmin) return;
        if (socketRef.current?.readyState === WebSocket.OPEN) {
            socketRef.current.send(JSON.stringify({
                action: 'deny_media_access',
                session_key: sessionKey,
                target_session_key: targetSessionKey
            }));
        }
        setPendingMediaRequest(null);
        showToast("Declined media access request.");
    };

    const toggleAdmin = (targetSessionKey) => {
        if (!isAdmin) return;
        if (socketRef.current?.readyState === WebSocket.OPEN) {
            socketRef.current.send(JSON.stringify({
                action: 'toggle_admin',
                session_key: sessionKey,
                target_session_key: targetSessionKey
            }));
        }
    };

    const kickParticipant = (targetSessionKey, participantName) => {
        if (!isAdmin) return;
        if (!window.confirm(`Are you sure you want to kick ${participantName} from the room?`)) return;

        if (socketRef.current?.readyState === WebSocket.OPEN) {
            socketRef.current.send(JSON.stringify({
                action: 'kick_user',
                session_key: sessionKey,
                target_session_key: targetSessionKey
            }));
        }
    };

    const copyRoomCode = () => {
        navigator.clipboard.writeText(roomCode);
        setCopied(true);
        showToast("Room code copied to clipboard!");
        setTimeout(() => setCopied(false), 2000);
    };

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-screen bg-[#313338] text-[#949ba4] space-y-4 font-sans">
                <div className="w-9 h-9 border-3 border-[#5865f2] border-t-transparent rounded-full animate-spin"></div>
                <p className="font-semibold text-sm text-[#dbdee1]">Connecting to WatchParty Lounge...</p>
            </div>
        );
    }

    // Minimized Floating Music Player View (Discord Voice Dock Style)
    if (isMinimized) {
        return (
            <div className="relative min-h-screen bg-[#313338] font-sans">
                {/* Audio elements for remote voice peers stay active */}
                {Object.entries(remoteStreams).map(([peerKey, stream]) => (
                    <audio
                        key={peerKey}
                        autoPlay
                        muted={isDeafened}
                        ref={(el) => {
                            if (el) {
                                remoteAudioElementsRef.current[peerKey] = el;
                                el.srcObject = stream;
                                const customVol = userVolumes[peerKey];
                                if (customVol !== undefined) {
                                    el.volume = Math.max(0, Math.min(1.0, customVol / 100));
                                }
                            }
                        }}
                    />
                ))}

                {/* Background Home / Lobby View */}
                <Home isMinimizedView={true} activeRoomCode={roomCode} />

                {/* Floating Bottom Music-Player Style Bar */}
                <div className="fixed bottom-4 left-3 right-3 sm:left-1/2 sm:-translate-x-1/2 sm:w-[680px] z-50 bg-[#1e1f22]/95 border border-[#3f4147] px-4 py-2.5 rounded-xl flex items-center justify-between shadow-2xl backdrop-blur-md">
                    <div className="flex items-center space-x-3 min-w-0">
                        <div className="relative">
                            <div className="w-9 h-9 rounded-lg bg-[#5865f2] flex items-center justify-center font-bold text-white shadow-sm">
                                <Tv className="w-4 h-4 text-white" />
                            </div>
                            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[#23a55a] border-2 border-[#1e1f22]"></span>
                        </div>
                        <div className="min-w-0">
                            <div className="flex items-center space-x-2">
                                <span className="text-[10px] uppercase font-bold tracking-wider text-[#23a55a]">Voice Connected</span>
                                <span className="font-mono font-bold text-[#f2f3f5] text-xs">#{roomCode}</span>
                                {isAdmin && <span className="text-[#f0b232] text-[10px] font-bold">👑 Host</span>}
                            </div>
                            <div className="flex items-center space-x-2 text-[11px] text-[#949ba4] truncate">
                                <span>{participants.length} Members</span>
                                <span>•</span>
                                <span className="text-[#23a55a] font-medium truncate">
                                    {Object.keys(speakingUsers).length > 0
                                        ? `Speaking: ${participants.find(p => speakingUsers[p.session_key])?.display_name || 'Active'}`
                                        : 'Connected'}
                                </span>
                            </div>
                        </div>
                    </div>

                    <div className="flex items-center space-x-2 sm:space-x-2.5 flex-shrink-0">
                        {/* Mic Mute toggle */}
                        <button
                            onClick={toggleMute}
                            className={`p-2 rounded-lg border transition cursor-pointer ${isMuted
                                ? 'bg-[#da373c] text-white border-transparent'
                                : 'bg-[#2b2d31] hover:bg-[#35373c] text-[#dbdee1] border-[#3f4147]/60'
                                }`}
                            title={isMuted ? "Unmute Mic" : "Mute Mic"}
                        >
                            {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                        </button>

                        {/* Deafen toggle */}
                        <button
                            onClick={toggleDeafen}
                            className={`p-2 rounded-lg border transition cursor-pointer ${isDeafened
                                ? 'bg-[#da373c] text-white border-transparent'
                                : 'bg-[#2b2d31] hover:bg-[#35373c] text-[#dbdee1] border-[#3f4147]/60'
                                }`}
                            title={isDeafened ? "Undeafen Audio" : "Deafen Audio"}
                        >
                            {isDeafened ? <VolumeX className="w-4 h-4" /> : <Headphones className="w-4 h-4" />}
                        </button>

                        {/* Maximize Button to return to stage */}
                        <button
                            onClick={() => setIsMinimized(false)}
                            className="bg-[#5865f2] hover:bg-[#4752c4] px-3.5 py-2 rounded-lg text-white font-semibold text-xs flex items-center space-x-1.5 transition cursor-pointer shadow-sm"
                            title="Return to WatchParty Stage"
                        >
                            <Maximize2 className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Maximize Stage</span>
                        </button>

                        {/* Leave Room Button */}
                        <button
                            onClick={handleLeaveClick}
                            className="p-2 bg-[#da373c] hover:bg-[#a12828] text-white rounded-lg transition cursor-pointer"
                            title="Disconnect"
                        >
                            <PhoneOff className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="h-screen max-h-screen w-full overflow-hidden bg-[#313338] text-[#f2f3f5] flex flex-col selection:bg-[#5865f2] selection:text-white relative font-sans">
            {/* Audio elements for remote voice peers */}
            {Object.entries(remoteStreams).map(([peerKey, stream]) => (
                <audio
                    key={peerKey}
                    autoPlay
                    muted={isDeafened}
                    ref={(el) => {
                        if (el) {
                            remoteAudioElementsRef.current[peerKey] = el;
                            el.srcObject = stream;
                            const customVol = userVolumes[peerKey];
                            if (customVol !== undefined) {
                                el.volume = Math.max(0, Math.min(1.0, customVol / 100));
                            }
                        }
                    }}
                />
            ))}

            {/* Floating Toast Notification */}
            {toastMessage && (
                <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 animate-bounce">
                    <div className="bg-slate-900/95 text-white px-5 py-2 rounded-full border border-indigo-500/60 shadow-2xl backdrop-blur-md flex items-center space-x-2.5 text-xs sm:text-sm font-semibold tracking-wide">
                        <span className="w-2.5 h-2.5 rounded-full bg-indigo-400 animate-pulse"></span>
                        <span>{toastMessage}</span>
                    </div>
                </div>
            )}

            {/* Floating Animated Emoji Reactions */}
            <div className="fixed inset-0 pointer-events-none z-50 overflow-hidden">
                {floatingReactions.map((r) => (
                    <div
                        key={r.id}
                        style={{ left: `${r.left}%` }}
                        className="absolute bottom-20 animate-float-up flex flex-col items-center"
                    >
                        <span className="text-4xl filter drop-shadow-lg">{r.emoji}</span>
                        <span className="bg-black/70 backdrop-blur text-[10px] text-white px-2 py-0.5 rounded-full mt-1">
                            {r.sender_name}
                        </span>
                    </div>
                ))}
            </div>

            {/* Admin Floating Approval Banner for Media Requests */}
            {isAdmin && pendingMediaRequest && (
                <div className="fixed top-16 right-6 z-50 animate-fadeIn">
                    <div className="bg-slate-900/95 border border-indigo-500/50 p-4 rounded-2xl shadow-2xl backdrop-blur-md max-w-sm">
                        <div className="flex items-center space-x-2 text-indigo-400 mb-2">
                            <Hand className="w-4 h-4 animate-bounce" />
                            <h4 className="font-bold text-xs uppercase tracking-wide">Voice & Video Access Request</h4>
                        </div>
                        <p className="text-xs text-slate-300 mb-3">
                            <span className="font-semibold text-white">{pendingMediaRequest.display_name}</span> is requesting permission to turn on their microphone and webcam.
                        </p>
                        <div className="flex items-center space-x-2">
                            <button
                                onClick={() => approveMediaRequest(pendingMediaRequest.session_key)}
                                className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs py-2 rounded-xl transition flex items-center justify-center space-x-1"
                            >
                                <Check className="w-3.5 h-3.5" />
                                <span>Approve</span>
                            </button>
                            <button
                                onClick={() => denyMediaRequest(pendingMediaRequest.session_key)}
                                className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs py-2 rounded-xl transition border border-slate-700"
                            >
                                Deny
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Control Handover Request Floating Banner */}
            {isCurrentController && pendingControlRequest && (
                <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 animate-fadeIn w-full max-w-sm px-4">
                    <div className="bg-[#1e1f22]/95 border-2 border-[#5865f2] p-4 rounded-xl shadow-2xl backdrop-blur-md">
                        <div className="flex items-center space-x-2 text-[#5865f2] mb-2">
                            <Gamepad2 className="w-4 h-4 animate-bounce" />
                            <h4 className="font-bold text-xs uppercase tracking-wide">Playback Control Request</h4>
                        </div>
                        <p className="text-xs text-[#dbdee1] mb-3">
                            <span className="font-semibold text-white">{pendingControlRequest.requester_name}</span> is requesting control of the playback and presentation.
                        </p>
                        <div className="flex items-center space-x-2">
                            <button
                                onClick={() => grantControl(pendingControlRequest.requester_session_key, pendingControlRequest.requester_name)}
                                className="flex-1 bg-[#23a55a] hover:bg-[#1f914f] text-white font-bold text-xs py-2 rounded-lg transition flex items-center justify-center space-x-1 cursor-pointer shadow"
                            >
                                <Check className="w-3.5 h-3.5" />
                                <span>Grant Control</span>
                            </button>
                            <button
                                onClick={() => setPendingControlRequest(null)}
                                className="flex-1 bg-[#2b2d31] hover:bg-[#35373c] text-[#dbdee1] font-semibold text-xs py-2 rounded-lg transition border border-[#3f4147]/60 cursor-pointer"
                            >
                                Decline
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Top Navigation Bar (Discord Desktop Header Style) */}
            <header className="border-b border-[#1f2023] bg-[#1e1f22] px-4 sm:px-6 py-2.5 sticky top-0 z-30 shadow-sm">
                <div className="w-full max-w-[1750px] mx-auto flex items-center justify-between">
                    <div className="flex items-center space-x-2 sm:space-x-3">
                        <button
                            onClick={handleBackClick}
                            className="p-1.5 hover:bg-[#35373c] rounded text-[#949ba4] hover:text-[#f2f3f5] transition cursor-pointer"
                            title="Back / Options"
                        >
                            <ArrowLeft className="w-4 h-4" />
                        </button>
                        <button
                            onClick={() => setIsMinimized(true)}
                            className="p-1.5 hover:bg-[#35373c] rounded text-[#949ba4] hover:text-[#f2f3f5] transition cursor-pointer"
                            title="Minimize to Floating Bar"
                        >
                            <Minimize2 className="w-4 h-4 text-[#5865f2]" />
                        </button>
                        <div>
                            <div className="flex items-center space-x-2">
                                <span className="font-bold text-sm text-[#f2f3f5] flex items-center">
                                    <span className="text-[#949ba4] font-normal mr-1">#</span> Video Lounge
                                </span>
                            </div>
                            <div className="flex items-center space-x-1.5 text-[10px] text-[#949ba4]">
                                <span className={`w-2 h-2 rounded-full ${wsConnected ? 'bg-[#23a55a]' : 'bg-[#da373c]'}`}></span>
                                <span>{wsConnected ? 'Connected (Mesh)' : 'Reconnecting...'}</span>
                            </div>
                        </div>
                    </div>

                    {/* Channel Mode Badge, Controller Info & Admin Mute All */}
                    <div className="flex items-center space-x-2">
                        <div className="bg-[#2b2d31] border border-[#3f4147]/50 px-3 py-1 rounded flex items-center space-x-2">
                            <Video className="w-3.5 h-3.5 text-[#5865f2]" />
                            <span className="font-semibold text-xs text-[#dbdee1]">Lounge</span>

                            {/* Live stream status indicators */}
                            {activeTab === 'screenshare' && (
                                <span className="flex items-center space-x-1 bg-[#23a55a]/15 text-[#23a55a] border border-[#23a55a]/30 text-[10px] font-semibold px-2 py-0.5 rounded">
                                    <span className="w-1.5 h-1.5 rounded-full bg-[#23a55a] animate-ping"></span>
                                    <span>Screen Live</span>
                                </span>
                            )}
                        </div>

                        {/* Active Controller Pill in Header (Only shown during active presentation) */}
                        {(isScreenSharing || remoteScreenActive) && (
                            <div className="hidden lg:flex items-center space-x-1.5 bg-[#2b2d31] border border-[#5865f2]/40 px-2.5 py-1 rounded text-xs">
                                <Gamepad2 className="w-3.5 h-3.5 text-[#5865f2]" />
                                <span className="text-[#949ba4] text-[11px]">Controller:</span>
                                <span className="font-semibold text-white truncate max-w-[110px]">
                                    {activeControllerName || (participants.find(p => p.is_admin)?.display_name) || 'Host'}
                                </span>
                                {isCurrentController && (
                                    <span className="text-[#5865f2] font-bold text-[10px] bg-[#5865f2]/20 px-1 py-0.2 rounded">(You)</span>
                                )}
                            </div>
                        )}

                        {/* Fast View Toggle */}
                        {activeTab !== 'call' ? (
                            <button
                                onClick={() => setActiveTab('call')}
                                className="bg-[#2b2d31] hover:bg-[#35373c] text-xs font-medium text-[#dbdee1] px-2.5 py-1 rounded border border-[#3f4147]/50 flex items-center space-x-1.5 transition cursor-pointer"
                                title="Switch view to video call grid"
                            >
                                <Users className="w-3.5 h-3.5 text-[#5865f2]" />
                                <span className="hidden sm:inline">Grid View</span>
                            </button>
                        ) : (isScreenSharing || remoteScreenActive) ? (
                            <button
                                onClick={() => setActiveTab('screenshare')}
                                className="bg-[#2b2d31] hover:bg-[#35373c] text-xs font-medium text-[#23a55a] px-2.5 py-1 rounded border border-[#3f4147]/50 flex items-center space-x-1.5 transition cursor-pointer"
                                title="Return to active screen share"
                            >
                                <Monitor className="w-3.5 h-3.5 text-[#23a55a]" />
                                <span className="hidden sm:inline">View Screen</span>
                            </button>
                        ) : null}

                        {/* Admin Mute All Button */}
                        {isAdmin && (
                            <button
                                onClick={sendMuteAll}
                                className="bg-[#da373c]/15 hover:bg-[#da373c]/25 border border-[#da373c]/40 text-[#f23f43] px-2.5 py-1 rounded text-xs font-semibold transition cursor-pointer flex items-center space-x-1"
                                title="Mute all participants in the party"
                            >
                                <VolumeX className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">Mute All</span>
                            </button>
                        )}
                    </div>

                    {/* Room Code, Chat & Roster Toggles */}
                    <div className="flex items-center space-x-2">
                        {/* Control Handover / Request Quick Header Action (Only shown during active presentation) */}
                        {(isScreenSharing || remoteScreenActive) && (
                            <>
                                {isCurrentController ? (
                                    <button
                                        onClick={() => setIsHandoverModalOpen(true)}
                                        className="hidden md:flex items-center space-x-1.5 bg-[#5865f2]/20 hover:bg-[#5865f2]/30 text-[#5865f2] border border-[#5865f2]/50 px-2.5 py-1 rounded text-xs font-semibold transition cursor-pointer"
                                        title="Hand over control to another member"
                                    >
                                        <Gamepad2 className="w-3.5 h-3.5" />
                                        <span>Hand Over</span>
                                    </button>
                                ) : (
                                    <button
                                        onClick={requestControl}
                                        className="hidden md:flex items-center space-x-1.5 bg-[#2b2d31] hover:bg-[#35373c] text-[#f0b232] border border-[#f0b232]/40 px-2.5 py-1 rounded text-xs font-semibold transition cursor-pointer"
                                        title="Request playback & presentation control"
                                    >
                                        <Hand className="w-3.5 h-3.5" />
                                        <span>Request Control</span>
                                    </button>
                                )}

                                {isAdmin && activeControllerKey && activeControllerKey !== sessionKey && (
                                    <button
                                        onClick={takeBackControl}
                                        className="hidden sm:flex items-center space-x-1 bg-[#f0b232]/20 hover:bg-[#f0b232]/30 text-[#f0b232] border border-[#f0b232]/50 px-2.5 py-1 rounded text-xs font-semibold transition cursor-pointer"
                                        title="Take back control as Room Host"
                                    >
                                        <Crown className="w-3 h-3 fill-[#f0b232]" />
                                        <span>Take Back</span>
                                    </button>
                                )}
                            </>
                        )}

                        <div className="flex items-center space-x-1.5 bg-[#2b2d31] border border-[#3f4147]/50 px-2.5 py-1 rounded text-xs">
                            <span className="text-[#949ba4] font-medium hidden sm:inline">Code:</span>
                            <span className="font-mono font-bold text-[#5865f2]">{roomCode}</span>
                            <button
                                onClick={copyRoomCode}
                                className="p-0.5 hover:bg-[#35373c] rounded text-[#949ba4] hover:text-[#f2f3f5] transition cursor-pointer"
                                title="Copy 5-digit code"
                            >
                                {copied ? <Check className="w-3.5 h-3.5 text-[#23a55a]" /> : <Copy className="w-3.5 h-3.5" />}
                            </button>
                        </div>

                        {/* Live Chat Toggle Button */}
                        <button
                            onClick={() => {
                                setSidebarTab('chat');
                                setIsSidebarOpen(prev => (!prev ? true : sidebarTab === 'chat' ? false : true));
                                setUnreadChatCount(0);
                            }}
                            className={`relative flex items-center space-x-1.5 px-3 py-1 rounded text-xs font-medium border transition cursor-pointer ${isSidebarOpen && sidebarTab === 'chat'
                                ? 'bg-[#5865f2] text-white border-transparent shadow'
                                : 'bg-[#2b2d31] hover:bg-[#35373c] text-[#dbdee1] border-[#3f4147]/50'
                                }`}
                            title="Toggle Live Room Chat"
                        >
                            <MessageSquare className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Chat</span>
                            {unreadChatCount > 0 && (
                                <span className="bg-[#da373c] text-white text-[9px] font-bold px-1.5 py-0.2 rounded-full animate-pulse">
                                    {unreadChatCount}
                                </span>
                            )}
                        </button>

                        {/* Members Toggle Button */}
                        <button
                            onClick={() => {
                                setSidebarTab('members');
                                setIsSidebarOpen(prev => (!prev ? true : sidebarTab === 'members' ? false : true));
                            }}
                            className={`flex items-center space-x-1.5 px-3 py-1 rounded text-xs font-medium border transition cursor-pointer ${isSidebarOpen && sidebarTab === 'members'
                                ? 'bg-[#3f4147] text-white border-transparent'
                                : 'bg-[#2b2d31] hover:bg-[#35373c] text-[#dbdee1] border-[#3f4147]/50'
                                }`}
                            title="Toggle Members Roster"
                        >
                            <Users className="w-3.5 h-3.5" />
                            <span className="hidden md:inline">Members</span>
                            <span className="bg-[#1e1f22] px-1.5 py-0.2 rounded text-[10px] font-mono text-[#949ba4]">
                                {participants.length}
                            </span>
                        </button>
                    </div>
                </div>
            </header>

            {/* Main Stage & Video Viewport (Fluid, Widescreen Responsive) */}
            <main className="flex-1 min-h-0 flex flex-col justify-center items-center px-3 sm:px-6 py-2 sm:py-3 max-w-[1720px] mx-auto w-full pb-20 sm:pb-24 overflow-hidden">
                {/* Mini Speaker Strip when in Presentation Mode (YouTube or Screen Share) */}
                {activeTab !== 'call' && (
                    <div className="w-full mb-2 flex items-center space-x-2.5 overflow-x-auto py-1 flex-shrink-0">
                        {participants.map((p) => {
                            const isSelf = p.session_key === sessionKey;
                            const isSpeaking = !!speakingUsers[p.session_key];
                            const theme = getParticipantTheme(p.session_key, p.is_admin);
                            return (
                                <div
                                    key={p.session_key || p.id}
                                    className={`flex-shrink-0 px-3 py-1.5 rounded-md border flex items-center space-x-2 text-xs transition ${isSpeaking
                                        ? 'border-[#23a55a] ring-2 ring-[#23a55a]/60 bg-[#23a55a]/15 text-[#23a55a]'
                                        : 'bg-[#2b2d31] border-[#3f4147]/60 text-[#dbdee1]'
                                        }`}
                                >
                                    <div className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-[10px] text-white ${theme.avatarBg}`}>
                                        {p.display_name ? p.display_name.charAt(0).toUpperCase() : '?'}
                                    </div>
                                    <span className="font-medium">{p.display_name} {isSelf && '(You)'}</span>
                                    {isSpeaking && <span className="w-2 h-2 rounded-full bg-[#23a55a] animate-pulse"></span>}
                                </div>
                            );
                        })}
                    </div>
                )}

                {/* 16:9 Cinematic Video & Lounge Stage Container */}
                <div
                    ref={stageRef}
                    onMouseMove={handleStageMouseMove}
                    className={`relative w-full overflow-hidden flex items-center justify-center transition-all duration-200 ${isFullscreen
                        ? `fixed inset-0 w-full h-full max-h-none z-50 rounded-none border-0 bg-black aspect-auto ${!showStageControls ? 'cursor-none' : 'cursor-default'}`
                        : 'aspect-video max-h-[66vh] xl:max-h-[70vh] rounded-xl border border-[#3f4147]/60 shadow-2xl bg-[#1e1f22]'
                        }`}
                >
                    {/* Fullscreen, Cinema Mode, Crop Top Bar & PiP Toggle Buttons */}
                    <div className={`absolute top-3 right-3 z-30 flex items-center space-x-2 transition-all duration-300 pointer-events-auto ${isFullscreen && !showStageControls ? 'opacity-0 -translate-y-3 pointer-events-none' : 'opacity-100 translate-y-0'}`}>
                        {(isScreenSharing || remoteScreenActive) && (
                            <>
                                <button
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setCropTopBanner(prev => !prev);
                                    }}
                                    className={`p-2 rounded-lg border backdrop-blur-md shadow-lg transition cursor-pointer flex items-center space-x-1.5 text-xs ${
                                        cropTopBanner
                                            ? 'bg-[#5865f2] text-white border-[#5865f2]'
                                            : 'bg-[#1e1f22]/90 hover:bg-[#2b2d31] text-[#dbdee1] hover:text-white border-[#3f4147]/70'
                                    }`}
                                    title={cropTopBanner ? "Uncrop Top Bar (Show original feed)" : "Crop Top Bar (Hide 'Sharing to this tab' browser ribbon)"}
                                >
                                    <Crop className="w-4 h-4" />
                                    <span className="text-[11px] font-semibold hidden sm:inline">{cropTopBanner ? 'Uncrop' : 'Crop Top Bar'}</span>
                                </button>
                                <button
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        togglePiP();
                                    }}
                                    className="p-2 bg-[#1e1f22]/90 hover:bg-[#2b2d31] text-[#dbdee1] hover:text-white rounded-lg border border-[#3f4147]/70 backdrop-blur-md shadow-lg transition cursor-pointer flex items-center space-x-1.5 text-xs"
                                    title="Picture-in-Picture (Pop out floating video player)"
                                >
                                    <PictureInPicture className="w-4 h-4" />
                                    <span className="text-[11px] font-semibold hidden sm:inline">PiP</span>
                                </button>
                            </>
                        )}
                        {isFullscreen && (
                            <button
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setShowStageControls(false);
                                }}
                                className="p-2 bg-[#1e1f22]/90 hover:bg-[#2b2d31] text-[#dbdee1] hover:text-white rounded-lg border border-[#3f4147]/70 backdrop-blur-md shadow-lg transition cursor-pointer flex items-center space-x-1.5 text-xs"
                                title="Cinema Mode (Hide all text & controls for clean movie view)"
                            >
                                <EyeOff className="w-4 h-4 text-[#5865f2]" />
                                <span className="text-[11px] font-semibold hidden sm:inline">Cinema Mode</span>
                            </button>
                        )}
                        <button
                            onClick={toggleFullscreen}
                            className="p-2 bg-[#1e1f22]/90 hover:bg-[#2b2d31] text-[#dbdee1] hover:text-white rounded-lg border border-[#3f4147]/70 backdrop-blur-md shadow-lg transition cursor-pointer flex items-center space-x-1.5 text-xs"
                            title={isFullscreen ? "Exit Fullscreen (Esc)" : "Full Screen Stage (⛶)"}
                        >
                            {isFullscreen ? (
                                <>
                                    <Minimize2 className="w-4 h-4 text-[#f0b232]" />
                                    <span className="text-[11px] font-semibold hidden sm:inline">Exit Fullscreen</span>
                                </>
                            ) : (
                                <>
                                    <Maximize2 className="w-4 h-4 text-white" />
                                    <span className="text-[11px] font-semibold hidden sm:inline">Fullscreen ⛶</span>
                                </>
                            )}
                        </button>
                    </div>

                    {/* Stage Handover & Controller Status Overlay Badge (Only shown during active presentation when viewing Grid View) */}
                    {(isScreenSharing || remoteScreenActive) && activeTab !== 'screenshare' && (
                        <div className="absolute top-3 left-3 z-30 flex items-center space-x-2 pointer-events-auto">
                            <div className="bg-[#111214]/85 backdrop-blur-md border border-white/10 px-3 py-1.5 rounded-lg flex items-center space-x-2 text-xs shadow-lg">
                                <Gamepad2 className="w-3.5 h-3.5 text-[#5865f2]" />
                                <span className="text-[#949ba4] text-[11px] hidden sm:inline">Controller:</span>
                                <span className="font-semibold text-white truncate max-w-[120px]">
                                    {activeControllerName || (participants.find(p => p.is_admin)?.display_name) || 'Host'}
                                </span>
                                {isCurrentController ? (
                                    <span className="text-[#23a55a] font-bold text-[10px] bg-[#23a55a]/20 px-1.5 py-0.2 rounded">Controller (You)</span>
                                ) : null}
                            </div>

                            {isCurrentController ? (
                                <>
                                    <button
                                        onClick={() => setIsHandoverModalOpen(true)}
                                        className="bg-[#5865f2]/90 hover:bg-[#4752c4] text-white px-2.5 py-1.5 rounded-lg text-xs font-semibold backdrop-blur-md shadow-lg transition cursor-pointer flex items-center space-x-1"
                                        title="Hand over playback control to another participant"
                                    >
                                        <Gamepad2 className="w-3.5 h-3.5" />
                                        <span className="hidden md:inline">Hand Over</span>
                                    </button>
                                    {!isAdmin && (
                                        <button
                                            onClick={releaseControl}
                                            className="bg-[#da373c]/90 hover:bg-[#b82e32] text-white px-2.5 py-1.5 rounded-lg text-xs font-semibold backdrop-blur-md shadow-lg transition cursor-pointer flex items-center space-x-1"
                                            title="Release control and hand back to the Host"
                                        >
                                            <X className="w-3.5 h-3.5" />
                                            <span className="hidden md:inline">Release</span>
                                        </button>
                                    )}
                                </>
                            ) : (
                                <button
                                    onClick={requestControl}
                                    className="bg-[#2b2d31]/90 hover:bg-[#35373c] text-[#f0b232] border border-[#f0b232]/40 px-2.5 py-1.5 rounded-lg text-xs font-semibold backdrop-blur-md shadow-lg transition cursor-pointer flex items-center space-x-1"
                                    title="Request playback control"
                                >
                                    <Hand className="w-3.5 h-3.5" />
                                    <span className="hidden md:inline">Request Control</span>
                                </button>
                            )}

                            {isAdmin && activeControllerKey && activeControllerKey !== sessionKey && (
                                <button
                                    onClick={takeBackControl}
                                    className="bg-[#f0b232]/90 hover:bg-[#d99e2b] text-black px-2.5 py-1.5 rounded-lg text-xs font-bold backdrop-blur-md shadow-lg transition cursor-pointer flex items-center space-x-1"
                                    title="Take back room control as Host"
                                >
                                    <Crown className="w-3.5 h-3.5 fill-black" />
                                    <span className="hidden md:inline">Take Back</span>
                                </button>
                            )}
                        </div>
                    )}

                    {/* Fullscreen Mode In-Stage HUD (Controls, Chat & Reactions) */}
                    {isFullscreen && (
                        <div className={`absolute bottom-4 left-4 right-4 z-40 pointer-events-auto flex items-end justify-between transition-all duration-300 ${!showStageControls ? 'opacity-0 translate-y-3 pointer-events-none' : 'opacity-100 translate-y-0'}`}>
                            {/* Toggleable compact fullscreen chat drawer */}
                            <div className="max-w-md w-full">
                                {isFullscreenChatOpen && (
                                    <div className="bg-[#111214]/90 backdrop-blur-md border border-[#3f4147] rounded-xl p-3 mb-2 shadow-2xl text-xs max-h-56 flex flex-col animate-fadeIn">
                                        <div className="flex items-center justify-between pb-1.5 border-b border-[#3f4147]/60 mb-2">
                                            <span className="font-semibold text-white flex items-center space-x-1.5">
                                                <MessageSquare className="w-3.5 h-3.5 text-[#5865f2]" />
                                                <span>Fullscreen Chat (#{roomCode})</span>
                                            </span>
                                            <button
                                                onClick={() => setIsFullscreenChatOpen(false)}
                                                className="p-1 text-[#949ba4] hover:text-white rounded hover:bg-[#35373c]"
                                            >
                                                <X className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                        <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 max-h-32 mb-2">
                                            {chatMessages.slice(-15).map((m, idx) => (
                                                <div key={m.id || idx} className="text-xs">
                                                    <span className="font-bold text-[#5865f2] mr-1">{m.sender_name}:</span>
                                                    <span className="text-[#dbdee1]">{m.message}</span>
                                                </div>
                                            ))}
                                        </div>
                                        <form onSubmit={sendChatMessage} className="flex items-center space-x-1.5">
                                            <input
                                                type="text"
                                                value={chatInputText}
                                                onChange={(e) => setChatInputText(e.target.value)}
                                                placeholder="Type a chat message..."
                                                className="flex-1 bg-[#1e1f22] border border-[#3f4147] rounded text-xs px-2.5 py-1 text-white outline-none focus:border-[#5865f2]"
                                            />
                                            <button
                                                type="submit"
                                                className="bg-[#5865f2] hover:bg-[#4752c4] text-white p-1.5 rounded transition cursor-pointer"
                                            >
                                                <Send className="w-3 h-3" />
                                            </button>
                                        </form>
                                    </div>
                                )}
                                <button
                                    onClick={() => setIsFullscreenChatOpen(prev => !prev)}
                                    className="bg-[#111214]/85 hover:bg-[#2b2d31] text-white border border-white/10 px-3 py-1.5 rounded-lg text-xs font-semibold backdrop-blur-md shadow-lg transition cursor-pointer flex items-center space-x-1.5"
                                >
                                    <MessageSquare className="w-3.5 h-3.5 text-[#5865f2]" />
                                    <span>{isFullscreenChatOpen ? 'Hide Chat' : 'Chat'}</span>
                                    {unreadChatCount > 0 && (
                                        <span className="bg-[#da373c] text-white text-[9px] font-bold px-1.5 py-0.2 rounded-full">
                                            {unreadChatCount}
                                        </span>
                                    )}
                                </button>
                            </div>

                            {/* Quick Floating Reaction Buttons in Fullscreen */}
                            <div className="bg-[#111214]/85 backdrop-blur-md border border-white/10 px-2 py-1 rounded-xl flex items-center space-x-1 shadow-lg">
                                {['👍', '❤️', '😂', '🔥'].map(emoji => (
                                    <button
                                        key={emoji}
                                        onClick={() => sendReaction(emoji)}
                                        className="p-1 hover:bg-[#35373c] rounded text-base transition hover:scale-125 cursor-pointer"
                                    >
                                        {emoji}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                    {/* 1. Discord-Style Video Call Lounge View (Default Landing Mode) */}
                    <div className={`w-full h-full p-4 flex-col justify-between overflow-y-auto ${activeTab === 'call' ? 'flex' : 'hidden'}`}>
                        {(() => {
                            const PAGE_SIZE = 6;
                            const totalPages = Math.ceil(sortedParticipants.length / PAGE_SIZE) || 1;
                            const currentPage = Math.min(participantPage, totalPages - 1);
                            const visibleParticipants = sortedParticipants.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);

                            const gridColsClass =
                                visibleParticipants.length <= 1 ? 'grid-cols-1 max-w-xl mx-auto' :
                                    visibleParticipants.length === 2 ? 'grid-cols-1 sm:grid-cols-2 max-w-4xl mx-auto' :
                                        visibleParticipants.length === 3 ? 'grid-cols-1 sm:grid-cols-3 max-w-6xl mx-auto' :
                                            visibleParticipants.length === 4 ? 'grid-cols-2 max-w-4xl mx-auto' :
                                                'grid-cols-2 sm:grid-cols-3 max-w-6xl mx-auto';

                            return (
                                <>
                                    {/* Grid of participant tiles */}
                                    <div className={`grid gap-3 sm:gap-4 w-full flex-1 items-center justify-center ${gridColsClass}`}>
                                        {visibleParticipants.map((p) => {
                                            const isSelf = p.session_key === sessionKey;
                                            const isSpeaking = !!speakingUsers[p.session_key];
                                            const peerState = voicePeerStates[p.session_key] || {};
                                            const hasVideo = isSelf ? isCameraOn : (peerState.is_camera_on || (remoteStreams[p.session_key]?.getVideoTracks()?.length > 0));
                                            const theme = getParticipantTheme(p.session_key, p.is_admin);

                                            return (
                                                <div
                                                    key={p.session_key || p.id}
                                                    className={`relative w-full aspect-video rounded-lg overflow-hidden bg-[#2b2d31] border transition-all duration-200 flex flex-col items-center justify-center shadow-lg ${isSpeaking
                                                        ? 'border-[#23a55a] ring-2 ring-[#23a55a] shadow-[0_0_20px_rgba(35,165,90,0.35)]'
                                                        : `${theme.border} hover:border-[#5865f2]/50`
                                                        }`}
                                                >
                                                    {/* Live Video Feed (if camera on) */}
                                                    {hasVideo ? (
                                                        <video
                                                            ref={(el) => {
                                                                if (isSelf) {
                                                                    localCameraVideoRef.current = el;
                                                                    if (el && localVoiceStreamRef.current) {
                                                                        const videoTracks = localVoiceStreamRef.current.getVideoTracks();
                                                                        if (videoTracks.length > 0 && el.srcObject !== localVoiceStreamRef.current) {
                                                                            el.srcObject = new MediaStream([videoTracks[0]]);
                                                                            el.play().catch(() => { });
                                                                        }
                                                                    }
                                                                } else {
                                                                    if (el && remoteStreams[p.session_key] && el.srcObject !== remoteStreams[p.session_key]) {
                                                                        el.srcObject = remoteStreams[p.session_key];
                                                                        el.play().catch(() => { });
                                                                    }
                                                                }
                                                            }}
                                                            autoPlay
                                                            playsInline
                                                            muted={isSelf}
                                                            className="w-full h-full object-cover"
                                                        />
                                                    ) : (
                                                        /* Discord Avatar Tile */
                                                        <div className="flex flex-col items-center justify-center space-y-2.5">
                                                            <div className={`w-16 h-16 sm:w-20 sm:h-20 md:w-24 md:h-24 rounded-full flex items-center justify-center font-bold text-2xl sm:text-3xl transition-all duration-200 shadow-md ${isSpeaking
                                                                ? `${theme.avatarBg} text-white ring-4 ring-[#23a55a] shadow-[0_0_22px_rgba(35,165,90,0.45)]`
                                                                : `${theme.avatarBg} text-white border-2 border-[#1e1f22]`
                                                                }`}>
                                                                {p.display_name ? p.display_name.charAt(0).toUpperCase() : '?'}
                                                            </div>

                                                            {/* Soundwave Bouncing Bars when Speaking */}
                                                            {isSpeaking && (
                                                                <div className="flex items-end space-x-1 h-3.5">
                                                                    <span className="w-1 bg-[#23a55a] rounded-full soundwave-bar" style={{ animationDelay: '0.1s' }}></span>
                                                                    <span className="w-1 bg-[#23a55a] rounded-full soundwave-bar" style={{ animationDelay: '0.3s' }}></span>
                                                                    <span className="w-1 bg-[#23a55a] rounded-full soundwave-bar" style={{ animationDelay: '0.2s' }}></span>
                                                                </div>
                                                            )}
                                                        </div>
                                                    )}

                                                    {/* Bottom Status Pill */}
                                                    <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between pointer-events-none">
                                                        <div className={`px-2.5 py-1 rounded-md flex items-center space-x-1.5 text-[11px] font-medium backdrop-blur-md border ${p.is_admin
                                                            ? 'bg-[#111214]/85 text-[#f0b232] border-[#f0b232]/40 shadow-sm'
                                                            : 'bg-[#111214]/85 text-[#f2f3f5] border-white/10'
                                                            }`}>
                                                            <span>{p.display_name}</span>
                                                            {isSelf && <span className="text-[#5865f2] text-[10px] font-semibold">(You)</span>}
                                                            {p.is_admin && (
                                                                <span className="text-[#f0b232] text-[9px] uppercase tracking-wider font-bold flex items-center ml-0.5">
                                                                    <Crown className="w-3 h-3 mr-0.5 text-[#f0b232] fill-[#f0b232] inline" /> Host
                                                                </span>
                                                            )}
                                                        </div>

                                                        <div className="bg-[#111214]/85 backdrop-blur-md p-1.5 rounded-md flex items-center space-x-1 text-[#949ba4] border border-white/10">
                                                            {isSelf ? (
                                                                isMuted ? <MicOff className="w-3.5 h-3.5 text-[#f23f43]" /> : <Mic className="w-3.5 h-3.5 text-[#23a55a]" />
                                                            ) : (
                                                                peerState.is_muted ? <MicOff className="w-3.5 h-3.5 text-[#f23f43]" /> : <Mic className="w-3.5 h-3.5 text-[#949ba4]" />
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>

                                    {/* Pagination Controls (when more than 6 participants) */}
                                    {totalPages > 1 && (
                                        <div className="flex items-center justify-center space-x-3 my-1.5">
                                            <button
                                                type="button"
                                                onClick={() => setParticipantPage(prev => Math.max(0, prev - 1))}
                                                disabled={currentPage === 0}
                                                className={`p-1.5 rounded-md border transition ${currentPage === 0
                                                    ? 'opacity-40 cursor-not-allowed border-[#1f2023] text-[#949ba4]'
                                                    : 'bg-[#2b2d31] hover:bg-[#35373c] text-[#dbdee1] border-[#3f4147]/50 cursor-pointer'
                                                    }`}
                                                title="Previous page"
                                            >
                                                <ChevronLeft className="w-4 h-4" />
                                            </button>
                                            <span className="text-[11px] font-medium text-[#949ba4]">
                                                Page {currentPage + 1} of {totalPages} ({sortedParticipants.length} Members)
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => setParticipantPage(prev => Math.min(totalPages - 1, prev + 1))}
                                                disabled={currentPage >= totalPages - 1}
                                                className={`p-1.5 rounded-md border transition ${currentPage >= totalPages - 1
                                                    ? 'opacity-40 cursor-not-allowed border-[#1f2023] text-[#949ba4]'
                                                    : 'bg-[#2b2d31] hover:bg-[#35373c] text-[#dbdee1] border-[#3f4147]/50 cursor-pointer'
                                                    }`}
                                                title="Next page"
                                            >
                                                <ChevronRight className="w-4 h-4" />
                                            </button>
                                        </div>
                                    )}
                                </>
                            );
                        })()}

                        {/* Stage Bottom Presentation Invitation Banner */}
                        <div className="mt-3 py-2.5 px-4 bg-[#1e1f22] border border-[#3f4147]/60 rounded-lg flex items-center justify-between text-xs">
                            <div className="flex items-center space-x-2 text-[#dbdee1]">
                                <Sparkles className="w-4 h-4 text-[#5865f2]" />
                                <span>You are in <strong>Video Call Lounge</strong>. Click <strong>"Present"</strong> anytime to broadcast your screen to all viewers!</span>
                            </div>
                            <button
                                onClick={handlePresentClick}
                                className="flex items-center space-x-1.5 bg-[#5865f2] hover:bg-[#4752c4] text-white font-medium px-3.5 py-1.5 rounded-md shadow transition cursor-pointer"
                            >
                                <Monitor className="w-3.5 h-3.5" />
                                <span>Present Screen</span>
                            </button>
                        </div>
                    </div>

                    {/* 3. WebRTC Screen Share View (Local + Remote Rendering with Autoplay Resilience) */}
                    <div className={`absolute inset-0 w-full h-full items-center justify-center bg-black ${activeTab === 'screenshare' ? 'flex' : 'hidden'}`}>
                        {isScreenSharing ? (
                            <div className={`absolute inset-0 w-full h-full flex items-center justify-center bg-black ${cropTopBanner ? 'overflow-hidden' : ''}`}>
                                <video
                                    ref={localScreenVideoRef}
                                    onLoadedMetadata={(e) => e.currentTarget.play().catch(() => { })}
                                    autoPlay
                                    playsInline
                                    muted
                                    className={`w-full h-full object-contain ${cropTopBanner ? 'scale-[1.07] -translate-y-[3%] transition-transform duration-200' : 'transition-transform duration-200'}`}
                                />
                            </div>
                        ) : remoteScreenActive ? (
                            <div className={`absolute inset-0 w-full h-full flex items-center justify-center bg-black ${cropTopBanner ? 'overflow-hidden' : ''}`}>
                                <video
                                    ref={remoteScreenVideoRef}
                                    onLoadedMetadata={(e) => {
                                        const vid = e.currentTarget;
                                        if (typeof vid.requestVideoFrameCallback === 'function') {
                                            vid.requestVideoFrameCallback(() => {
                                                if (vid.videoWidth > 0 && vid.videoHeight > 0) {
                                                    hasRemoteVideoFrameRef.current = true;
                                                    setHasRemoteVideoFrame(true);
                                                }
                                            });
                                        }
                                        vid.play().catch(() => {
                                            vid.muted = true;
                                            setIsStreamMutedByAutoplay(true);
                                            vid.play().catch(() => { });
                                        });
                                    }}
                                    onLoadedData={(e) => {
                                        if (e.currentTarget.videoWidth > 0 && e.currentTarget.readyState >= 2) {
                                            hasRemoteVideoFrameRef.current = true;
                                            setHasRemoteVideoFrame(true);
                                        }
                                    }}
                                    onPlaying={(e) => {
                                        if (e.currentTarget.videoWidth > 0) {
                                            hasRemoteVideoFrameRef.current = true;
                                            setHasRemoteVideoFrame(true);
                                        }
                                    }}
                                    autoPlay
                                    playsInline
                                    className={`w-full h-full object-contain ${cropTopBanner ? 'scale-[1.07] -translate-y-[3%] transition-transform duration-200' : 'transition-transform duration-200'}`}
                                />
                                {isBlankVideoWarning && hasRemoteVideoFrame && (
                                    <div className="absolute top-3 left-3 z-40 bg-[#f0b232]/95 text-[#111214] px-3 py-1.5 rounded-lg text-[11px] font-semibold shadow-lg backdrop-blur-md flex items-center space-x-2 max-w-md pointer-events-auto">
                                        <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                                        <span>Host window is sending blank/occluded frames. Ask Host to share a <strong>Browser Tab</strong> or <strong>Entire Screen</strong>.</span>
                                    </div>
                                )}
                                {isStreamMutedByAutoplay && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            if (remoteScreenVideoRef.current) {
                                                remoteScreenVideoRef.current.muted = false;
                                                remoteScreenVideoRef.current.play().catch(() => { });
                                            }
                                            setIsStreamMutedByAutoplay(false);
                                        }}
                                        className="absolute top-3 left-3 z-40 bg-[#da373c]/90 hover:bg-[#b82e32] text-white px-3 py-1.5 rounded-full text-xs font-semibold shadow-lg backdrop-blur-md transition cursor-pointer flex items-center space-x-1.5"
                                    >
                                        <VolumeX className="w-3.5 h-3.5" />
                                        <span>Click to Unmute Stream</span>
                                    </button>
                                )}
                                {(!remoteScreenStream || !hasRemoteVideoFrame || viewerWebrtcStatus === 'failed') && (
                                    <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-black/75 text-center p-4 space-y-2.5 pointer-events-auto">
                                        <div className="w-8 h-8 border-2 border-[#5865f2] border-t-transparent rounded-full animate-spin"></div>
                                        <p className="text-xs font-semibold text-white">
                                            {viewerWebrtcStatus === 'failed'
                                                ? 'Video stream connection interrupted (check network/Brave Shields)'
                                                : `Connecting to ${streamerName || 'Host'}'s stream...`}
                                        </p>
                                        <p className="text-[10px] text-[#949ba4] font-mono">
                                            WebRTC: {viewerWebrtcStatus} • ICE: {viewerIceState}{viewerStatsInfo ? ` • ${viewerStatsInfo}` : ''}
                                        </p>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                if (socketRef.current?.readyState === WebSocket.OPEN && presenterSessionKeyRef.current) {
                                                    setViewerWebrtcStatus('connecting');
                                                    socketRef.current.send(JSON.stringify({
                                                        action: 'webrtc_viewer_ready',
                                                        session_key: sessionKey,
                                                        target_session_key: presenterSessionKeyRef.current
                                                    }));
                                                }
                                            }}
                                            className="px-3.5 py-1.5 bg-[#5865f2] hover:bg-[#4752c4] text-white rounded-lg text-xs font-semibold transition cursor-pointer shadow"
                                        >
                                            Retry Stream Connection
                                        </button>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="flex flex-col items-center justify-center text-center p-8 space-y-3">
                                <Monitor className="w-12 h-12 text-slate-600" />
                                <h3 className="text-base font-semibold text-slate-300">No Active Screen Share</h3>
                                <p className="text-xs text-slate-500 max-w-sm">
                                    {isAdmin
                                        ? 'Click "Present" in the bottom dock to stream your window or tab to all viewers.'
                                        : 'Waiting for an admin or member to start sharing.'}
                                </p>
                                {isAdmin && (
                                    <button
                                        onClick={() => {
                                            if (!hasExtension) {
                                                setIsExtensionModalOpen(true);
                                            } else {
                                                startScreenShare();
                                            }
                                        }}
                                        className="mt-2 flex items-center space-x-2 bg-indigo-600 hover:bg-indigo-500 text-white px-5 py-2.5 rounded-xl text-xs font-bold transition shadow-lg shadow-indigo-600/30 cursor-pointer"
                                    >
                                        <Share2 className="w-4 h-4" />
                                        <span>Start Screen Share</span>
                                    </button>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Single Cinema-Style Bottom Control Bar (Strictly shown ONLY during active presentation) */}
                    {(isScreenSharing || remoteScreenActive) && (
                        <div
                            onMouseEnter={() => setShowStageControls(true)}
                            className={`absolute bottom-4 left-1/2 -translate-x-1/2 z-50 transition-all duration-300 pointer-events-auto ${
                                !showStageControls ? 'opacity-0 translate-y-3 pointer-events-none' : 'opacity-100 translate-y-0'
                            }`}
                        >
                            <div className="bg-black/75 backdrop-blur-md border border-white/10 rounded-full px-5 py-2.5 shadow-2xl flex items-center space-x-3 text-xs">
                                {/* Playback Action Buttons (Only visible when control access is granted) */}
                                {isCurrentController && (
                                    <>
                                        <div className="flex items-center space-x-1.5">
                                            <button
                                                onClick={sendSeekBackward}
                                                className="p-2 bg-[#2b2d31]/80 hover:bg-[#35373c] text-[#dbdee1] hover:text-white rounded-full transition border border-white/10 cursor-pointer flex items-center justify-center"
                                                title="Rewind 10s (-10s)"
                                            >
                                                <RotateCcw className="w-3.5 h-3.5" />
                                            </button>
                                            <button
                                                onClick={sendManualPlay}
                                                className="p-2 bg-[#5865f2] hover:bg-[#4752c4] text-white rounded-full transition cursor-pointer shadow-md flex items-center justify-center"
                                                title="Play (Remote Extension)"
                                            >
                                                <Play className="w-3.5 h-3.5 fill-white" />
                                            </button>
                                            <button
                                                onClick={sendManualPause}
                                                className="p-2 bg-[#2b2d31]/80 hover:bg-[#35373c] text-[#dbdee1] hover:text-white rounded-full transition border border-white/10 cursor-pointer flex items-center justify-center"
                                                title="Pause (Remote Extension)"
                                            >
                                                <Pause className="w-3.5 h-3.5 fill-white" />
                                            </button>
                                            <button
                                                onClick={sendSeekForward}
                                                className="p-2 bg-[#2b2d31]/80 hover:bg-[#35373c] text-[#dbdee1] hover:text-white rounded-full transition border border-white/10 cursor-pointer flex items-center justify-center"
                                                title="Forward 10s (+10s)"
                                            >
                                                <RotateCw className="w-3.5 h-3.5" />
                                            </button>
                                        </div>

                                        <div className="h-4 w-px bg-white/20 mx-0.5"></div>
                                    </>
                                )}

                                {/* Controller Status & Handover / Request Actions */}
                                {isCurrentController ? (
                                    <div className="flex items-center space-x-2">
                                        <div className="flex items-center space-x-1.5 text-[#23a55a] font-semibold text-[11px]">
                                            <span className="w-2 h-2 rounded-full bg-[#23a55a] animate-pulse"></span>
                                            <span>Controller (You)</span>
                                        </div>
                                        <button
                                            onClick={() => setIsHandoverModalOpen(true)}
                                            className="bg-[#5865f2]/20 hover:bg-[#5865f2]/35 text-[#5865f2] border border-[#5865f2]/40 px-2.5 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer flex items-center space-x-1"
                                            title="Hand over playback control to another participant"
                                        >
                                            <Gamepad2 className="w-3 h-3" />
                                            <span className="hidden sm:inline">Hand Over</span>
                                        </button>
                                        {!isAdmin && (
                                            <button
                                                onClick={releaseControl}
                                                className="bg-[#da373c]/20 hover:bg-[#da373c]/35 text-[#da373c] border border-[#da373c]/40 px-2 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer flex items-center space-x-1"
                                                title="Release control back to Host"
                                            >
                                                <X className="w-3 h-3" />
                                                <span className="hidden sm:inline">Release</span>
                                            </button>
                                        )}
                                    </div>
                                ) : (
                                    <div className="flex items-center space-x-2">
                                        <span className="text-[#949ba4] text-[11px] truncate max-w-[120px] hidden sm:inline">
                                            Controller: <strong className="text-white">{activeControllerName || participants.find(p => p.is_admin)?.display_name || 'Host'}</strong>
                                        </span>
                                        <button
                                            onClick={requestControl}
                                            className="bg-[#5865f2] hover:bg-[#4752c4] text-white px-3 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer shadow-md flex items-center space-x-1.5"
                                            title="Request playback control"
                                        >
                                            <Hand className="w-3 h-3" />
                                            <span>Request Control</span>
                                        </button>
                                        {isAdmin && activeControllerKey && activeControllerKey !== sessionKey && (
                                            <button
                                                onClick={takeBackControl}
                                                className="bg-[#f0b232]/20 hover:bg-[#f0b232]/35 text-[#f0b232] border border-[#f0b232]/40 px-2 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer flex items-center space-x-1"
                                                title="Take back control as Host"
                                            >
                                                <Crown className="w-3 h-3 fill-[#f0b232]" />
                                                <span className="hidden sm:inline">Take Back</span>
                                            </button>
                                        )}
                                    </div>
                                )}

                                {/* Extension Ready Indicator Pill */}
                                {hasExtension ? (
                                    <span className="hidden md:flex items-center space-x-1 text-[10px] text-[#23a55a] bg-[#23a55a]/15 border border-[#23a55a]/30 px-2.5 py-0.5 rounded-full font-medium ml-1">
                                        <Check className="w-3 h-3" />
                                        <span>Remote Ready</span>
                                    </span>
                                ) : (
                                    <button
                                        onClick={() => setIsExtensionModalOpen(true)}
                                        className="hidden md:flex items-center space-x-1 text-[10px] text-[#5865f2] bg-[#5865f2]/15 hover:bg-[#5865f2]/25 border border-[#5865f2]/30 px-2.5 py-0.5 rounded-full font-medium transition cursor-pointer ml-1"
                                        title="Setup Remote Control Extension"
                                    >
                                        <Sparkles className="w-3 h-3" />
                                        <span>Helper</span>
                                    </button>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </main>

            {/* ------------------------------------------------------------- */}
            {/* FIXED BOTTOM CONTROL TOOLBAR (Discord Voice Dock)             */}
            {/* ------------------------------------------------------------- */}
            <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 bg-[#1e1f22]/95 backdrop-blur-md px-4 sm:px-5 py-2 rounded-xl border border-[#3f4147]/70 shadow-2xl flex items-center space-x-2.5 max-w-[95vw] overflow-x-auto">
                {/* 1. Mic Mute / Unmute & Device Selector Group */}
                <div className="relative flex items-center">
                    <button
                        onClick={isVoiceConnected ? toggleMute : joinVoiceChannel}
                        className={`relative p-2.5 rounded-l-md font-medium transition flex items-center justify-center cursor-pointer ${!isVoiceConnected
                            ? 'bg-[#2b2d31] hover:bg-[#35373c] text-[#dbdee1] border-l border-y border-[#3f4147]/60'
                            : isMuted
                                ? 'bg-[#da373c] hover:bg-[#b82e32] text-white border-l border-y border-[#da373c]'
                                : speakingUsers[sessionKey]
                                    ? 'bg-[#23a55a] text-white ring-2 ring-[#23a55a] shadow-[0_0_15px_rgba(35,165,90,0.5)]'
                                    : 'bg-[#2b2d31] hover:bg-[#35373c] text-[#23a55a] border-l border-y border-[#23a55a]/50'
                            }`}
                        title={!isVoiceConnected ? "Join Voice Channel" : (isMuted ? "Unmute Mic" : "Mute Mic")}
                    >
                        {!isVoiceConnected ? (
                            <Mic className="w-4 h-4" />
                        ) : isMuted ? (
                            <MicOff className="w-4 h-4" />
                        ) : (
                            <Mic className="w-4 h-4" />
                        )}
                    </button>

                    <button
                        onClick={() => {
                            loadAudioDevices();
                            setIsMicMenuOpen(prev => !prev);
                        }}
                        className={`p-2.5 rounded-r-md border-y border-r transition flex items-center justify-center cursor-pointer ${isMicMenuOpen
                            ? 'bg-[#5865f2] text-white border-[#5865f2]'
                            : 'bg-[#2b2d31] hover:bg-[#35373c] text-[#949ba4] hover:text-white border-[#3f4147]/60'
                            }`}
                        title="Microphone Settings & Bluetooth Device Selection"
                    >
                        {isMicMenuOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
                    </button>

                    {/* Microphone Device Popover */}
                    {isMicMenuOpen && (
                        <div
                            ref={micMenuRef}
                            className="absolute bottom-14 left-0 z-50 w-72 sm:w-80 bg-[#2b2d31] border border-[#3f4147] p-4 rounded-lg shadow-2xl animate-fadeIn text-xs"
                        >
                            <div className="flex items-center justify-between pb-2 mb-3 border-b border-[#3f4147]/60">
                                <div className="flex items-center space-x-2">
                                    <Mic className="w-4 h-4 text-[#5865f2]" />
                                    <h4 className="text-xs font-semibold text-white">Audio Input Devices</h4>
                                </div>
                                <span className="text-[10px] bg-[#1e1f22] text-[#949ba4] font-medium px-2 py-0.5 rounded">
                                    {audioDevices.length} Detected
                                </span>
                            </div>

                            {/* Live Audio Energy Level Bar */}
                            <div className="mb-3 p-2 rounded-md bg-[#1e1f22] border border-[#3f4147]/40">
                                <div className="flex items-center justify-between text-[10px] text-[#949ba4] mb-1 font-medium">
                                    <span>Mic Input Level:</span>
                                    <span className="text-[#23a55a] font-mono">{micEnergyLevel}%</span>
                                </div>
                                <div className="w-full h-1.5 bg-[#313338] rounded-full overflow-hidden">
                                    <div
                                        className="h-full bg-[#23a55a] rounded-full transition-all duration-100"
                                        style={{ width: `${Math.min(100, micEnergyLevel)}%` }}
                                    ></div>
                                </div>
                            </div>

                            {/* Device List */}
                            <div className="space-y-1 max-h-48 overflow-y-auto pr-1">
                                {audioDevices.length === 0 ? (
                                    <p className="text-xs text-[#949ba4] text-center py-2">
                                        No audio devices detected or permission not granted.
                                    </p>
                                ) : (
                                    audioDevices.map((dev, idx) => {
                                        const isSelected = selectedMicId === dev.deviceId || (!selectedMicId && idx === 0);
                                        const label = dev.label || `Microphone ${idx + 1}`;
                                        const isBluetooth = label.toLowerCase().includes('bluetooth') || label.toLowerCase().includes('airpod') || label.toLowerCase().includes('buds') || label.toLowerCase().includes('hands-free');

                                        return (
                                            <button
                                                key={dev.deviceId || idx}
                                                type="button"
                                                onClick={() => {
                                                    changeMicrophone(dev.deviceId);
                                                    setIsMicMenuOpen(false);
                                                }}
                                                className={`w-full text-left p-2 rounded-md text-xs flex items-center justify-between transition cursor-pointer border ${isSelected
                                                    ? 'bg-[#5865f2]/20 text-[#f2f3f5] border-[#5865f2]/60 font-medium'
                                                    : 'bg-[#1e1f22] text-[#dbdee1] border-transparent hover:bg-[#35373c] hover:text-white'
                                                    }`}
                                            >
                                                <div className="flex items-center space-x-2 truncate">
                                                    {isBluetooth ? (
                                                        <Headphones className="w-3.5 h-3.5 text-[#5865f2] flex-shrink-0" />
                                                    ) : (
                                                        <Mic className="w-3.5 h-3.5 text-[#949ba4] flex-shrink-0" />
                                                    )}
                                                    <span className="truncate">{label}</span>
                                                </div>
                                                {isSelected && <Check className="w-3.5 h-3.5 text-[#5865f2] flex-shrink-0 ml-1.5" />}
                                            </button>
                                        );
                                    })
                                )}
                            </div>

                            {/* Noise Gate Switch in popover */}
                            <div className="mt-3 pt-2.5 border-t border-[#3f4147]/60 flex items-center justify-between">
                                <span className="text-[11px] font-medium text-[#dbdee1] flex items-center space-x-1.5">
                                    <Sparkles className="w-3.5 h-3.5 text-[#23a55a]" />
                                    <span>Vocal Noise Gate</span>
                                </span>
                                <button
                                    type="button"
                                    onClick={toggleVoiceIsolation}
                                    className={`text-[10px] font-bold px-2 py-0.5 rounded transition cursor-pointer ${isVoiceIsolationEnabled
                                        ? 'bg-[#23a55a] text-white'
                                        : 'bg-[#1e1f22] text-[#949ba4] border border-[#3f4147]'
                                        }`}
                                >
                                    {isVoiceIsolationEnabled ? 'ACTIVE' : 'OFF'}
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                {/* 2. Deafen / Undeafen Audio Toggle */}
                {isVoiceConnected && (
                    <button
                        onClick={toggleDeafen}
                        className={`p-2.5 rounded-md font-medium transition border cursor-pointer ${isDeafened
                            ? 'bg-[#da373c] hover:bg-[#b82e32] text-white border-[#da373c]'
                            : 'bg-[#2b2d31] hover:bg-[#35373c] text-[#dbdee1] border-[#3f4147]/60'
                            }`}
                        title={isDeafened ? "Undeafen Audio" : "Deafen Audio"}
                    >
                        {isDeafened ? <VolumeX className="w-4 h-4" /> : <Headphones className="w-4 h-4" />}
                    </button>
                )}

                {/* 3. Camera On / Off Toggle */}
                {isVoiceConnected && (canVideo || isAdmin) && (
                    <button
                        onClick={toggleCamera}
                        className={`p-2.5 rounded-md font-medium transition border cursor-pointer ${isCameraOn
                            ? 'bg-[#23a55a] hover:bg-[#1f914f] text-white border-[#23a55a]'
                            : 'bg-[#2b2d31] hover:bg-[#35373c] text-[#dbdee1] border-[#3f4147]/60'
                            }`}
                        title={isCameraOn ? "Turn Camera Off" : "Turn Camera On"}
                    >
                        {isCameraOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                    </button>
                )}

                <div className="h-5 w-px bg-[#3f4147]/60"></div>

                {/* 4. "Present" / "Stop Presenting" Button */}
                {isScreenSharing ? (
                    <button
                        onClick={stopPresenting}
                        className="flex items-center space-x-1.5 bg-[#da373c] hover:bg-[#b82e32] text-white font-semibold text-xs px-3.5 py-2 rounded-md transition cursor-pointer"
                        title="Stop Presenting and return to Video Call Lounge"
                    >
                        <X className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Stop Presenting</span>
                    </button>
                ) : (
                    <button
                        onClick={handlePresentClick}
                        className="flex items-center space-x-1.5 bg-[#5865f2] hover:bg-[#4752c4] text-white font-semibold text-xs px-3.5 py-2 rounded-md transition cursor-pointer shadow-md"
                        title="Present Screen"
                    >
                        <Monitor className="w-3.5 h-3.5 text-white" />
                        <span className="hidden sm:inline">Present</span>
                    </button>
                )}

                {/* 5. AI Voice Isolation Toggle Pill */}
                {isVoiceConnected && (
                    <button
                        onClick={toggleVoiceIsolation}
                        className={`flex items-center space-x-1.5 px-3 py-2 rounded-md text-xs font-medium border transition cursor-pointer ${isVoiceIsolationEnabled
                            ? 'bg-[#23a55a]/15 text-[#23a55a] border-[#23a55a]/60'
                            : 'bg-[#2b2d31] hover:bg-[#35373c] text-[#dbdee1] border-[#3f4147]/60'
                            }`}
                        title="AI Voice Isolation (RNNoise WebAssembly 48kHz Neural Noise Suppression)"
                    >
                        <Sparkles className={`w-3.5 h-3.5 ${isVoiceIsolationEnabled ? 'text-[#23a55a] animate-pulse' : 'text-[#949ba4]'}`} />
                        <span className="hidden md:inline">Voice Isolation:</span>
                        <span>{isVoiceIsolationEnabled ? 'ON' : 'OFF'}</span>
                    </button>
                )}

                {/* 6. Push to Talk Toggle */}
                {isVoiceConnected && (
                    <button
                        onClick={() => setIsPttMode(!isPttMode)}
                        className={`px-3 py-2 rounded-md text-xs font-medium border transition cursor-pointer ${isPttMode
                            ? 'bg-[#5865f2]/20 text-white border-[#5865f2]'
                            : 'bg-[#2b2d31] hover:bg-[#35373c] text-[#dbdee1] border-[#3f4147]/60'
                            }`}
                        title="Push to Talk (Hold Spacebar)"
                    >
                        PTT {isPttMode ? (isPttActive ? 'ACTIVE' : 'ON') : 'OFF'}
                    </button>
                )}

                <div className="h-5 w-px bg-[#3f4147]/60"></div>

                {/* 7. Floating Emoji Reaction Buttons */}
                <div className="flex items-center space-x-1">
                    <button
                        onClick={() => sendReaction('👍')}
                        className="p-1.5 hover:bg-[#35373c] rounded-md transition text-base hover:scale-110 cursor-pointer"
                        title="React Thumbs Up"
                    >
                        👍
                    </button>
                    <button
                        onClick={() => sendReaction('❤️')}
                        className="p-1.5 hover:bg-[#35373c] rounded-md transition text-base hover:scale-110 cursor-pointer"
                        title="React Heart"
                    >
                        ❤️
                    </button>
                    <button
                        onClick={() => sendReaction('😂')}
                        className="p-1.5 hover:bg-[#35373c] rounded-md transition text-base hover:scale-110 cursor-pointer"
                        title="React Laughing"
                    >
                        😂
                    </button>
                    <button
                        onClick={() => sendReaction('🔥')}
                        className="p-1.5 hover:bg-[#35373c] rounded-md transition text-base hover:scale-110 cursor-pointer"
                        title="React Fire"
                    >
                        🔥
                    </button>
                </div>

                <div className="h-5 w-px bg-[#3f4147]/60"></div>

                {/* 8. Live Chat Drawer Toggle */}
                <button
                    onClick={() => {
                        setIsSidebarOpen(true);
                        setSidebarTab('chat');
                        setUnreadChatCount(0);
                    }}
                    className={`relative p-2.5 rounded-md transition cursor-pointer flex items-center justify-center ${isSidebarOpen && sidebarTab === 'chat'
                        ? 'bg-[#5865f2] text-white'
                        : 'bg-[#2b2d31] hover:bg-[#35373c] text-[#dbdee1]'
                        }`}
                    title="Live Room Chat"
                >
                    <MessageSquare className="w-4 h-4" />
                    {unreadChatCount > 0 && (
                        <span className="absolute -top-1 -right-1 bg-[#da373c] text-white text-[9px] font-bold px-1.5 py-0.2 rounded-full min-w-[16px] text-center shadow-xs">
                            {unreadChatCount > 99 ? '99+' : unreadChatCount}
                        </span>
                    )}
                </button>

                {/* 9. Stage Fullscreen Toggle */}
                <button
                    onClick={toggleFullscreen}
                    className="p-2.5 bg-[#2b2d31] hover:bg-[#35373c] text-[#dbdee1] hover:text-white rounded-md transition cursor-pointer flex items-center justify-center"
                    title={isFullscreen ? "Exit Fullscreen Stage (Esc)" : "Fullscreen Stage (⛶)"}
                >
                    {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                </button>

                <div className="h-5 w-px bg-[#3f4147]/60"></div>

                {/* 10. Leave Room Button */}
                <button
                    onClick={handleLeaveClick}
                    className="p-2.5 bg-[#da373c] hover:bg-[#b82e32] text-white rounded-md transition cursor-pointer flex items-center justify-center shadow-md"
                    title="Leave WatchParty"
                >
                    <PhoneOff className="w-4 h-4" />
                </button>
            </div>



            {/* ------------------------------------------------------------- */}
            {/* EXTENSION SETUP & ONBOARDING GUIDE MODAL                      */}
            {/* ------------------------------------------------------------- */}
            <ExtensionGuideModal
                isOpen={isExtensionModalOpen}
                onClose={() => setIsExtensionModalOpen(false)}
                onSkip={() => {
                    setIsExtensionModalOpen(false);
                    startScreenShare();
                }}
                hasExtension={hasExtension}
                onCheckNow={pingExtension}
            />

            {/* ------------------------------------------------------------- */}
            {/* HAND OVER CONTROL MODAL                                       */}
            {/* ------------------------------------------------------------- */}
            {isHandoverModalOpen && (
                <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-50 flex items-center justify-center p-4">
                    <div className="bg-[#313338] border border-[#3f4147] rounded-xl p-6 sm:p-7 max-w-md w-full relative animate-fadeIn shadow-2xl">
                        <div className="flex items-center justify-between pb-3.5 border-b border-[#3f4147]/60 mb-4">
                            <div className="flex items-center space-x-2.5">
                                <div className="w-8 h-8 rounded-md bg-[#5865f2]/20 border border-[#5865f2]/40 flex items-center justify-center">
                                    <Gamepad2 className="w-4 h-4 text-[#5865f2]" />
                                </div>
                                <div>
                                    <h3 className="font-semibold text-base text-white">Hand Over Control</h3>
                                    <p className="text-[10px] text-[#949ba4]">Pass playback & stream control to a viewer</p>
                                </div>
                            </div>
                            <button
                                onClick={() => setIsHandoverModalOpen(false)}
                                className="p-1.5 hover:bg-[#35373c] rounded-md text-[#949ba4] hover:text-white transition cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <p className="text-xs text-[#dbdee1] mb-4 leading-relaxed">
                            Select a participant to grant control over playback (play, pause, rewind/forward, and stage actions):
                        </p>

                        <div className="space-y-2 max-h-60 overflow-y-auto pr-1 mb-4">
                            {participants
                                .filter(p => p.session_key !== sessionKey)
                                .map(p => (
                                    <div
                                        key={p.session_key}
                                        className="flex items-center justify-between p-3 rounded-lg bg-[#2b2d31] border border-[#3f4147]/60 hover:border-[#5865f2]/50 transition"
                                    >
                                        <div className="flex items-center space-x-2.5">
                                            <div className="w-7 h-7 rounded-full bg-[#5865f2] flex items-center justify-center text-xs text-white font-bold">
                                                {p.display_name?.charAt(0).toUpperCase()}
                                            </div>
                                            <div>
                                                <p className="text-xs font-semibold text-white">{p.display_name}</p>
                                                <p className="text-[10px] text-[#949ba4]">{p.is_admin ? '👑 Host' : 'Viewer'}</p>
                                            </div>
                                        </div>
                                        <button
                                            onClick={() => handoverControl(p.session_key, p.display_name)}
                                            className="px-3 py-1.5 bg-[#5865f2] hover:bg-[#4752c4] text-white text-xs font-medium rounded-md transition cursor-pointer shadow-sm"
                                        >
                                            Give Control
                                        </button>
                                    </div>
                                ))}
                            {participants.filter(p => p.session_key !== sessionKey).length === 0 && (
                                <p className="text-xs text-center text-[#949ba4] py-4">No other participants in the room yet.</p>
                            )}
                        </div>

                        <button
                            onClick={() => setIsHandoverModalOpen(false)}
                            className="w-full bg-[#2b2d31] hover:bg-[#35373c] text-[#dbdee1] font-medium text-xs py-2 rounded-md transition cursor-pointer border border-[#3f4147]/60"
                        >
                            Cancel
                        </button>
                    </div>
                </div>
            )}

            {/* ------------------------------------------------------------- */}
            {/* HOST LEAVE MODAL (Admin Transfer & End Room Options)          */}
            {/* ------------------------------------------------------------- */}
            {isHostLeaveModalOpen && (
                <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-50 flex items-center justify-center p-4">
                    <div className="bg-[#313338] border border-[#3f4147] rounded-xl p-6 sm:p-7 max-w-md w-full relative animate-fadeIn shadow-2xl">
                        <div className="flex items-center space-x-3 pb-3 border-b border-[#3f4147]/60 mb-4">
                            <div className="w-9 h-9 rounded-md bg-[#f0b232]/20 border border-[#f0b232]/40 flex items-center justify-center">
                                <Crown className="w-5 h-5 text-[#f0b232]" />
                            </div>
                            <div>
                                <h3 className="font-semibold text-base text-white">Host Leaving Room</h3>
                                <p className="text-[11px] text-[#f0b232]">You are the Room Host</p>
                            </div>
                        </div>

                        <p className="text-xs text-[#dbdee1] mb-4 leading-relaxed">
                            Would you like to transfer host privileges to another member, or end this WatchParty for everyone?
                        </p>

                        {/* Candidate Member Selection */}
                        {participants.filter(p => p.session_key !== sessionKey).length > 0 && (
                            <div className="mb-4 p-3 rounded-lg bg-[#2b2d31] border border-[#3f4147]/60">
                                <label className="block text-[11px] font-semibold uppercase text-[#949ba4] mb-2">
                                    Promote Next Host:
                                </label>
                                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                                    {participants
                                        .filter(p => p.session_key !== sessionKey)
                                        .map((p, idx) => {
                                            const isSelected = (selectedTransferAdminKey === p.session_key) || (!selectedTransferAdminKey && idx === 0);
                                            return (
                                                <button
                                                    key={p.session_key}
                                                    type="button"
                                                    onClick={() => setSelectedTransferAdminKey(p.session_key)}
                                                    className={`w-full text-left p-2.5 rounded-md text-xs flex items-center justify-between transition cursor-pointer border ${isSelected
                                                        ? 'bg-[#5865f2]/20 text-white border-[#5865f2] font-medium'
                                                        : 'bg-[#1e1f22] text-[#dbdee1] border-transparent hover:bg-[#35373c]'
                                                        }`}
                                                >
                                                    <div className="flex items-center space-x-2">
                                                        <div className="w-6 h-6 rounded-full bg-[#5865f2] flex items-center justify-center text-[10px] text-white font-bold">
                                                            {p.display_name?.charAt(0).toUpperCase()}
                                                        </div>
                                                        <span>{p.display_name}</span>
                                                        {idx === 0 && (
                                                            <span className="text-[9px] bg-[#23a55a]/20 text-[#23a55a] px-1.5 py-0.5 rounded font-medium">
                                                                Joined 2nd (Recommended)
                                                            </span>
                                                        )}
                                                    </div>
                                                    {isSelected && <Check className="w-4 h-4 text-[#5865f2]" />}
                                                </button>
                                            );
                                        })}
                                </div>
                            </div>
                        )}

                        <div className="space-y-2">
                            {participants.filter(p => p.session_key !== sessionKey).length > 0 && (
                                <button
                                    onClick={handleHostTransferAndLeave}
                                    className="w-full bg-[#5865f2] hover:bg-[#4752c4] text-white font-medium text-xs py-2.5 rounded-md transition cursor-pointer flex items-center justify-center space-x-2 shadow-md"
                                >
                                    <ShieldCheck className="w-4 h-4 text-[#23a55a]" />
                                    <span>Transfer Host & Leave</span>
                                </button>
                            )}

                            <button
                                onClick={handleHostEndRoom}
                                className="w-full bg-[#da373c] hover:bg-[#b82e32] text-white font-medium text-xs py-2.5 rounded-md transition cursor-pointer flex items-center justify-center space-x-2"
                            >
                                <PhoneOff className="w-4 h-4" />
                                <span>End Party for Everyone</span>
                            </button>

                            <button
                                onClick={() => setIsHostLeaveModalOpen(false)}
                                className="w-full bg-[#2b2d31] hover:bg-[#35373c] text-[#dbdee1] font-medium text-xs py-2 rounded-md transition cursor-pointer border border-[#3f4147]/60"
                            >
                                Cancel
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ------------------------------------------------------------- */}
            {/* GUEST LEAVE CONFIRMATION MODAL                                */}
            {/* ------------------------------------------------------------- */}
            {isGuestLeaveModalOpen && (
                <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-50 flex items-center justify-center p-4">
                    <div className="bg-[#313338] border border-[#3f4147] rounded-xl p-6 max-w-sm w-full relative animate-fadeIn shadow-2xl">
                        <div className="flex items-center space-x-3 pb-3 border-b border-[#3f4147]/60 mb-3.5">
                            <div className="w-8 h-8 rounded-md bg-[#5865f2]/20 border border-[#5865f2]/40 flex items-center justify-center">
                                <PhoneOff className="w-4 h-4 text-[#5865f2]" />
                            </div>
                            <div>
                                <h3 className="font-semibold text-sm text-white">Leave WatchParty?</h3>
                                <p className="text-[10px] text-[#949ba4]">Choose how you want to exit</p>
                            </div>
                        </div>

                        <p className="text-xs text-[#dbdee1] mb-4 leading-relaxed">
                            You can leave completely or minimize to a floating background player while browsing the lobby.
                        </p>

                        <div className="space-y-2">
                            <button
                                onClick={() => {
                                    setIsGuestLeaveModalOpen(false);
                                    setIsMinimized(true);
                                }}
                                className="w-full bg-[#5865f2] hover:bg-[#4752c4] text-white font-medium text-xs py-2.5 rounded-md transition cursor-pointer flex items-center justify-center space-x-2 shadow-md"
                            >
                                <Minimize2 className="w-4 h-4" />
                                <span>Minimize to Floating Bar</span>
                            </button>

                            <button
                                onClick={handleGuestLeave}
                                className="w-full bg-[#da373c] hover:bg-[#b82e32] text-white font-medium text-xs py-2.5 rounded-md transition cursor-pointer flex items-center justify-center space-x-2"
                            >
                                <PhoneOff className="w-4 h-4" />
                                <span>Leave Party</span>
                            </button>

                            <button
                                onClick={() => setIsGuestLeaveModalOpen(false)}
                                className="w-full bg-[#2b2d31] hover:bg-[#35373c] text-[#dbdee1] font-medium text-xs py-2 rounded-md transition cursor-pointer border border-[#3f4147]/60"
                            >
                                Cancel
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ------------------------------------------------------------- */}
            {/* NAVIGATION PROTECTION MODAL (Prevent Accidental Tab Navigation) */}
            {/* ------------------------------------------------------------- */}
            {isNavConfirmModalOpen && (
                <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-50 flex items-center justify-center p-4">
                    <div className="bg-[#313338] border border-[#3f4147] rounded-xl p-6 max-w-sm w-full relative animate-fadeIn shadow-2xl">
                        <div className="flex items-center space-x-3 pb-3 border-b border-[#3f4147]/60 mb-3.5">
                            <div className="w-8 h-8 rounded-md bg-[#f0b232]/20 border border-[#f0b232]/40 flex items-center justify-center">
                                <AlertTriangle className="w-4 h-4 text-[#f0b232]" />
                            </div>
                            <div>
                                <h3 className="font-semibold text-sm text-white">Active WatchParty Lounge</h3>
                                <p className="text-[10px] text-[#f0b232]">Room: {roomCode}</p>
                            </div>
                        </div>

                        <p className="text-xs text-[#dbdee1] mb-4 leading-relaxed">
                            You cannot navigate back without leaving or minimizing. Minimize to keep chatting in the background, or leave properly.
                        </p>

                        <div className="space-y-2">
                            <button
                                onClick={() => {
                                    setIsNavConfirmModalOpen(false);
                                    setIsMinimized(true);
                                }}
                                className="w-full bg-[#5865f2] hover:bg-[#4752c4] text-white font-medium text-xs py-2.5 rounded-md transition cursor-pointer flex items-center justify-center space-x-2 shadow-md"
                            >
                                <Minimize2 className="w-4 h-4" />
                                <span>Minimize to Floating Bar</span>
                            </button>

                            <button
                                onClick={() => {
                                    setIsNavConfirmModalOpen(false);
                                    handleLeaveClick();
                                }}
                                className="w-full bg-[#da373c] hover:bg-[#b82e32] text-white font-medium text-xs py-2.5 rounded-md transition cursor-pointer flex items-center justify-center space-x-2"
                            >
                                <PhoneOff className="w-4 h-4" />
                                <span>Leave WatchParty</span>
                            </button>

                            <button
                                onClick={() => setIsNavConfirmModalOpen(false)}
                                className="w-full bg-[#2b2d31] hover:bg-[#35373c] text-[#dbdee1] font-medium text-xs py-2 rounded-md transition cursor-pointer border border-[#3f4147]/60"
                            >
                                Stay in Room
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ------------------------------------------------------------- */}
            {/* DUAL-TAB SIDEBAR: LIVE CHAT & PARTICIPANT ROSTER             */}
            {/* ------------------------------------------------------------- */}
            <div
                className={`fixed top-0 right-0 h-full w-88 max-w-[92vw] bg-[#2b2d31] border-l border-[#1f2023] z-50 transform transition-transform duration-300 ease-in-out shadow-2xl flex flex-col ${isSidebarOpen ? 'translate-x-0' : 'translate-x-full'
                    }`}
            >
                {/* Dual-Tab Header */}
                <div className="p-3 border-b border-[#1f2023] flex items-center justify-between bg-[#1e1f22]">
                    <div className="flex items-center space-x-1 bg-[#2b2d31] p-1 rounded-lg">
                        <button
                            onClick={() => {
                                setSidebarTab('chat');
                                setUnreadChatCount(0);
                            }}
                            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer ${sidebarTab === 'chat'
                                ? 'bg-[#5865f2] text-white shadow-xs'
                                : 'text-[#949ba4] hover:text-[#dbdee1] hover:bg-[#35373c]'
                                }`}
                        >
                            <MessageSquare className="w-3.5 h-3.5" />
                            <span>Chat</span>
                            {chatMessages.length > 0 && (
                                <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${sidebarTab === 'chat' ? 'bg-white/20 text-white' : 'bg-[#1e1f22] text-[#949ba4]'
                                    }`}>
                                    {chatMessages.length}
                                </span>
                            )}
                        </button>

                        <button
                            onClick={() => setSidebarTab('members')}
                            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer ${sidebarTab === 'members'
                                ? 'bg-[#5865f2] text-white shadow-xs'
                                : 'text-[#949ba4] hover:text-[#dbdee1] hover:bg-[#35373c]'
                                }`}
                        >
                            <Users className="w-3.5 h-3.5" />
                            <span>Members</span>
                            <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${sidebarTab === 'members' ? 'bg-white/20 text-white' : 'bg-[#1e1f22] text-[#949ba4]'
                                }`}>
                                {participants.length}
                            </span>
                        </button>
                    </div>

                    <div className="flex items-center space-x-1">
                        {sidebarTab === 'members' && isAdmin && (
                            <button
                                onClick={sendMuteAll}
                                className="text-[10px] bg-[#da373c]/20 hover:bg-[#da373c]/30 text-[#da373c] border border-[#da373c]/40 px-2 py-1 rounded font-medium transition flex items-center space-x-1 cursor-pointer"
                                title="Mute all participants"
                            >
                                <VolumeX className="w-3 h-3" />
                                <span className="hidden sm:inline">Mute All</span>
                            </button>
                        )}
                        <button
                            onClick={() => setIsSidebarOpen(false)}
                            className="p-1.5 hover:bg-[#35373c] rounded-md text-[#949ba4] hover:text-white transition cursor-pointer"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                </div>

                {/* Tab 1: Live Chat Content */}
                {sidebarTab === 'chat' && (
                    <div className="flex-1 flex flex-col min-h-0 bg-[#313338]">
                        {/* Messages Feed */}
                        <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
                            {chatMessages.length === 0 ? (
                                <div className="h-full flex flex-col items-center justify-center text-center p-6 text-[#949ba4]">
                                    <div className="w-12 h-12 rounded-full bg-[#2b2d31] flex items-center justify-center mb-3">
                                        <MessageSquare className="w-6 h-6 text-[#5865f2]" />
                                    </div>
                                    <p className="text-xs font-semibold text-white mb-1">Welcome to #{roomCode} Chat</p>
                                    <p className="text-[11px] leading-relaxed max-w-[200px]">
                                        This is the start of the #{roomCode} room chat. Send a message to get the party started!
                                    </p>
                                </div>
                            ) : (
                                chatMessages.map((msg, index) => {
                                    const isSelf = msg.sender_session_key === sessionKey || msg.sender === displayName;
                                    const timeStr = msg.timestamp
                                        ? new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                                        : '';
                                    return (
                                        <div
                                            key={msg.id || index}
                                            className="flex items-start space-x-2.5 animate-fadeIn"
                                        >
                                            <div className="w-7 h-7 rounded-full bg-[#5865f2] flex items-center justify-center text-xs text-white font-bold flex-shrink-0 mt-0.5">
                                                {msg.sender ? msg.sender.charAt(0).toUpperCase() : '?'}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center space-x-1.5 mb-1">
                                                    <span className="text-xs font-semibold text-white truncate max-w-[120px]">
                                                        {msg.sender}
                                                    </span>
                                                    {isSelf && (
                                                        <span className="text-[9px] bg-[#5865f2]/20 text-[#5865f2] px-1 py-0.2 rounded font-medium">
                                                            You
                                                        </span>
                                                    )}
                                                    {msg.sender_role === 'host' && (
                                                        <span className="flex items-center text-[9px] bg-[#f0b232]/20 text-[#f0b232] px-1 py-0.2 rounded font-semibold">
                                                            <Crown className="w-2.5 h-2.5 mr-0.5 fill-[#f0b232]" /> Host
                                                        </span>
                                                    )}
                                                    <span className="text-[10px] text-[#949ba4] ml-auto">
                                                        {timeStr}
                                                    </span>
                                                </div>
                                                <div className="text-xs text-[#dbdee1] bg-[#2b2d31] p-2.5 rounded-lg border border-[#3f4147]/50 break-words leading-relaxed select-text">
                                                    {msg.text || msg.message}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                            <div ref={messagesEndRef} />
                        </div>

                        {/* Quick Reaction Bar */}
                        <div className="px-3 pt-2 pb-1 border-t border-[#3f4147]/50 bg-[#2b2d31]/80 flex items-center justify-between">
                            <span className="text-[10px] text-[#949ba4] font-medium uppercase tracking-wider">Quick Reactions</span>
                            <div className="flex items-center space-x-1">
                                {['👍', '❤️', '😂', '🔥', '🎉', '🍿'].map((emoji) => (
                                    <button
                                        key={emoji}
                                        type="button"
                                        onClick={() => {
                                            if (socketRef.current?.readyState === WebSocket.OPEN) {
                                                socketRef.current.send(JSON.stringify({
                                                    action: 'chat_message',
                                                    session_key: sessionKey,
                                                    sender_name: displayName,
                                                    sender: displayName,
                                                    message: emoji,
                                                    text: emoji
                                                }));
                                            }
                                        }}
                                        className="text-sm p-1 hover:bg-[#35373c] rounded-md transition hover:scale-125 cursor-pointer"
                                        title={`React ${emoji}`}
                                    >
                                        {emoji}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Chat Input Form */}
                        <form
                            onSubmit={sendChatMessage}
                            className="p-3 border-t border-[#1f2023] bg-[#2b2d31] flex items-center space-x-2"
                        >
                            <input
                                type="text"
                                value={chatInputText}
                                onChange={(e) => setChatInputText(e.target.value)}
                                placeholder={`Message #${roomCode}...`}
                                className="flex-1 bg-[#1e1f22] border border-[#3f4147] rounded-md text-xs px-3 py-2 text-white outline-none placeholder-[#949ba4] focus:border-[#5865f2] transition"
                            />
                            <button
                                type="submit"
                                disabled={!chatInputText.trim()}
                                className="p-2 bg-[#5865f2] hover:bg-[#4752c4] disabled:opacity-40 disabled:hover:bg-[#5865f2] text-white rounded-md transition cursor-pointer flex items-center justify-center shadow-md flex-shrink-0"
                                title="Send Message (Enter)"
                            >
                                <Send className="w-3.5 h-3.5" />
                            </button>
                        </form>
                    </div>
                )}

                {/* Tab 2: Members Content */}
                {sidebarTab === 'members' && (
                    <div className="flex-1 flex flex-col min-h-0">
                        {/* Participant List with Individual Volume Sliders */}
                        <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
                            {participants.map((p) => {
                                const isSelf = p.session_key === sessionKey;
                                const isSpeaking = !!speakingUsers[p.session_key];
                                const currentVol = userVolumes[p.session_key] !== undefined ? userVolumes[p.session_key] : 100;
                                const theme = getParticipantTheme(p.session_key, p.is_admin);

                                return (
                                    <div
                                        key={p.session_key || p.id}
                                        className={`p-3 rounded-lg border transition ${isSelf
                                            ? 'bg-[#383a40] border-[#5865f2]/40'
                                            : 'bg-[#313338] border-[#3f4147]/50 hover:border-[#3f4147]'
                                            }`}
                                    >
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center space-x-2.5 min-w-0">
                                                <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs text-white transition-all ${theme.avatarBg} ${isSpeaking ? 'ring-2 ring-[#23a55a]' : ''
                                                    }`}>
                                                    {p.display_name ? p.display_name.charAt(0).toUpperCase() : '?'}
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="text-xs font-semibold text-white truncate flex items-center space-x-1.5">
                                                        <span>{p.display_name}</span>
                                                        {isSelf && <span className="text-[10px] text-[#5865f2] font-medium">(You)</span>}
                                                    </p>
                                                    <div className="flex items-center space-x-1.5 mt-0.5 text-[10px]">
                                                        {p.is_admin ? (
                                                            <span className="flex items-center text-[#f0b232] font-semibold uppercase tracking-wider">
                                                                <Crown className="w-3 h-3 mr-0.5 fill-[#f0b232]" /> Host
                                                            </span>
                                                        ) : p.can_control || (activeControllerKey && p.session_key === activeControllerKey) ? (
                                                            <span className="text-[#23a55a] font-medium">Controller</span>
                                                        ) : (
                                                            <span className="text-[#949ba4]">Viewer</span>
                                                        )}

                                                        <span className="text-[#4e5058]">•</span>
                                                        <span className={p.can_voice || p.is_admin ? "text-[#23a55a]" : "text-[#949ba4]"}>
                                                            {p.can_voice || p.is_admin ? "Mic On" : "Mic Locked"}
                                                        </span>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Admin 3-Dot Management Menu */}
                                            {isAdmin && !isSelf && (
                                                <div className="relative">
                                                    <button
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setOpenMenuSessionKey(openMenuSessionKey === p.session_key ? null : p.session_key);
                                                        }}
                                                        className="p-1 hover:bg-[#35373c] rounded text-[#949ba4] hover:text-white transition cursor-pointer"
                                                        title="Manage Participant"
                                                    >
                                                        <MoreVertical className="w-4 h-4" />
                                                    </button>

                                                    {openMenuSessionKey === p.session_key && (
                                                        <div
                                                            ref={menuRef}
                                                            className="absolute right-0 top-7 z-50 w-52 bg-[#111214] border border-[#3f4147] rounded-md shadow-2xl py-1 text-xs text-[#dbdee1]"
                                                            onClick={(e) => e.stopPropagation()}
                                                        >
                                                            <button
                                                                onClick={() => {
                                                                    handoverControl(p.session_key, p.display_name);
                                                                    setOpenMenuSessionKey(null);
                                                                }}
                                                                className="w-full text-left px-3 py-1.5 hover:bg-[#5865f2] hover:text-white flex items-center space-x-2 transition cursor-pointer"
                                                            >
                                                                <Gamepad2 className="w-3.5 h-3.5 text-[#5865f2]" />
                                                                <span>Hand Over Control</span>
                                                            </button>

                                                            <button
                                                                onClick={() => {
                                                                    togglePermission(p.session_key, p.can_control);
                                                                    setOpenMenuSessionKey(null);
                                                                }}
                                                                className="w-full text-left px-3 py-1.5 hover:bg-[#5865f2] hover:text-white flex items-center space-x-2 transition cursor-pointer"
                                                            >
                                                                {p.can_control ? <Lock className="w-3.5 h-3.5 text-[#f0b232]" /> : <Unlock className="w-3.5 h-3.5 text-[#23a55a]" />}
                                                                <span>{p.can_control ? 'Revoke Playback' : 'Grant Playback'}</span>
                                                            </button>

                                                            <button
                                                                onClick={() => {
                                                                    toggleVoicePermission(p.session_key, p.can_voice);
                                                                    setOpenMenuSessionKey(null);
                                                                }}
                                                                className="w-full text-left px-3 py-1.5 hover:bg-[#5865f2] hover:text-white flex items-center space-x-2 transition cursor-pointer"
                                                            >
                                                                {p.can_voice ? <MicOff className="w-3.5 h-3.5 text-[#f0b232]" /> : <Mic className="w-3.5 h-3.5 text-[#23a55a]" />}
                                                                <span>{p.can_voice ? 'Revoke Voice Access' : 'Grant Voice Access'}</span>
                                                            </button>

                                                            <button
                                                                onClick={() => {
                                                                    toggleVideoPermission(p.session_key, p.can_video);
                                                                    setOpenMenuSessionKey(null);
                                                                }}
                                                                className="w-full text-left px-3 py-1.5 hover:bg-[#5865f2] hover:text-white flex items-center space-x-2 transition cursor-pointer"
                                                            >
                                                                {p.can_video ? <VideoOff className="w-3.5 h-3.5 text-[#f0b232]" /> : <Video className="w-3.5 h-3.5 text-[#23a55a]" />}
                                                                <span>{p.can_video ? 'Revoke Webcam Access' : 'Grant Webcam Access'}</span>
                                                            </button>

                                                            <div className="border-t border-[#3f4147]/60 my-1"></div>

                                                            <button
                                                                onClick={() => {
                                                                    toggleAdmin(p.session_key);
                                                                    setOpenMenuSessionKey(null);
                                                                }}
                                                                className="w-full text-left px-3 py-1.5 hover:bg-[#5865f2] hover:text-white flex items-center space-x-2 transition cursor-pointer"
                                                            >
                                                                {p.is_admin ? <ShieldAlert className="w-3.5 h-3.5 text-[#da373c]" /> : <ShieldCheck className="w-3.5 h-3.5 text-[#5865f2]" />}
                                                                <span>{p.is_admin ? 'Demote from Admin' : 'Promote to Admin'}</span>
                                                            </button>

                                                            <div className="border-t border-[#3f4147]/60 my-1"></div>

                                                            <button
                                                                onClick={() => {
                                                                    kickParticipant(p.session_key, p.display_name);
                                                                    setOpenMenuSessionKey(null);
                                                                }}
                                                                className="w-full text-left px-3 py-1.5 hover:bg-[#da373c] hover:text-white flex items-center space-x-2 text-[#da373c] transition cursor-pointer"
                                                            >
                                                                <UserMinus className="w-3.5 h-3.5" />
                                                                <span>Kick Participant</span>
                                                            </button>
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>

                                        {/* Discord Individual User Volume Slider */}
                                        {!isSelf && (
                                            <div className="mt-2.5 pt-2 border-t border-[#3f4147]/50 flex items-center space-x-2">
                                                <Volume1 className="w-3.5 h-3.5 text-[#949ba4] flex-shrink-0" />
                                                <input
                                                    type="range"
                                                    min="0"
                                                    max="150"
                                                    value={currentVol}
                                                    onChange={(e) => handleVolumeChange(p.session_key, Number(e.target.value))}
                                                    className="w-full h-1 bg-[#1e1f22] rounded-lg appearance-none cursor-pointer accent-[#5865f2]"
                                                />
                                                <span className="text-[10px] text-[#949ba4] font-mono w-7 text-right">
                                                    {currentVol}%
                                                </span>
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>

                        {/* Footer */}
                        <div className="p-3 border-t border-[#1f2023] text-[11px] text-[#949ba4] text-center bg-[#1e1f22]">
                            {isAdmin ? "You are the Room Host. You have full RBAC control." : "Audio and controls managed by room host."}
                        </div>
                    </div>
                )}
            </div>

            {/* Backdrop overlay */}
            {isSidebarOpen && (
                <div
                    onClick={() => setIsSidebarOpen(false)}
                    className="fixed inset-0 bg-black/50 z-40 backdrop-blur-xs transition-opacity"
                ></div>
            )}
        </div>
    );
}
