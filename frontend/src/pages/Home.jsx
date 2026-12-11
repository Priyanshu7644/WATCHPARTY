import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import API from '../services/api';
import AuthModal from '../components/AuthModal';
import FriendsManager from '../components/FriendsManager';
import {
    Tv,
    Play,
    Plus,
    Key,
    Users,
    Shield,
    Volume2,
    VolumeX,
    Mic,
    MicOff,
    Video,
    VideoOff,
    Monitor,
    Globe,
    Lock,
    Unlock,
    Sparkles,
    Radio,
    Search,
    RefreshCw,
    X,
    Check,
    ArrowRight,
    Film,
    ChevronRight,
    SlidersHorizontal,
    MessageSquare,
    Headphones,
    Settings,
    Crown,
    LogIn,
    LogOut,
    UserPlus,
    Copy,
    ChevronDown,
    ExternalLink
} from 'lucide-react';

function getOrCreateSessionKey() {
    let key = localStorage.getItem('session_key');
    if (!key) {
        key = 'sess_' + Math.random().toString(36).substring(2, 11) + '_' + Date.now().toString(36);
        localStorage.setItem('session_key', key);
    }
    return key;
}

export default function Home({ isMinimizedView = false, activeRoomCode = null }) {
    const navigate = useNavigate();

    // Authenticated User & Social State
    const [currentUser, setCurrentUser] = useState(() => {
        try {
            const saved = localStorage.getItem('current_user');
            if (saved) return JSON.parse(saved);

            // If user previously set a name or acted as guest, initialize guest profile
            const savedName = localStorage.getItem('display_name');
            if (savedName && savedName !== 'Member') {
                return {
                    display_name: savedName,
                    username: savedName.toLowerCase().replace(/[^a-z0-9_]/g, '') || 'guest',
                    tag: `${savedName}#GUEST`,
                    auth_provider: 'guest',
                    is_guest: true,
                    is_online: true
                };
            }
            return null;
        } catch {
            return null;
        }
    });
    const profileMenuRef = useRef(null);
    const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
    const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
    const [mainNavTab, setMainNavTab] = useState('lounges'); // 'lounges' | 'friends'
    const [friendsList, setFriendsList] = useState([]);
    const [copiedMyTag, setCopiedMyTag] = useState(false);

    // Close profile dropdown when clicking outside
    useEffect(() => {
        const handleClickOutside = (e) => {
            if (profileMenuRef.current && !profileMenuRef.current.contains(e.target)) {
                setIsProfileMenuOpen(false);
            }
        };
        if (isProfileMenuOpen) {
            document.addEventListener('mousedown', handleClickOutside);
        }
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [isProfileMenuOpen]);

    // Player Identity
    const [displayName, setDisplayName] = useState(() => {
        if (currentUser?.display_name) return currentUser.display_name;
        return localStorage.getItem('display_name') || 'Member';
    });
    const [isEditingName, setIsEditingName] = useState(false);

    // Public Lounges List
    const [publicRooms, setPublicRooms] = useState([]);
    const [isLoadingRooms, setIsLoadingRooms] = useState(true);
    const [searchFilter, setSearchFilter] = useState('');

    // Mobile / Tablet Tab State ('lounges' | 'friends' | 'actions')
    const [mobileTab, setMobileTab] = useState('lounges');

    // Modals
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [isJoinModalOpen, setIsJoinModalOpen] = useState(false);

    // Create Room Options
    const [partyName, setPartyName] = useState('');
    const [isPublic, setIsPublic] = useState(true);
    const [initialMode, setInitialMode] = useState('call'); // 'call', 'screenshare', 'youtube'
    const [muteAllOnJoin, setMuteAllOnJoin] = useState(true);
    const [requireApprovalForVoice, setRequireApprovalForVoice] = useState(true);
    const [requireApprovalForVideo, setRequireApprovalForVideo] = useState(true);
    const [maxParticipants, setMaxParticipants] = useState(100);
    const [isCustomLimit, setIsCustomLimit] = useState(false);
    const [customLimitInput, setCustomLimitInput] = useState('');
    const [youtubeUrlInput, setYoutubeUrlInput] = useState('');

    const areAllPermissionsChecked = Boolean(muteAllOnJoin && requireApprovalForVoice && requireApprovalForVideo);
    const toggleSelectAllPermissions = () => {
        const nextVal = !areAllPermissionsChecked;
        setMuteAllOnJoin(nextVal);
        setRequireApprovalForVoice(nextVal);
        setRequireApprovalForVideo(nextVal);
    };

    // Join Modal State
    const [joinCodeInput, setJoinCodeInput] = useState('');
    const [errorMsg, setErrorMsg] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Load Public Rooms
    const fetchPublicRooms = async () => {
        setIsLoadingRooms(true);
        try {
            const res = await API.get('rooms/public/');
            setPublicRooms(res.data.rooms || []);
        } catch (err) {
            console.error("Failed to fetch public rooms", err);
        } finally {
            setIsLoadingRooms(false);
        }
    };

    useEffect(() => {
        fetchPublicRooms();
        const interval = setInterval(fetchPublicRooms, 10000);
        return () => clearInterval(interval);
    }, []);

    // Check token and refresh profile on mount
    useEffect(() => {
        const token = localStorage.getItem('auth_token');
        if (token) {
            API.get('auth/me/')
                .then(res => {
                    setCurrentUser(res.data.user);
                    localStorage.setItem('current_user', JSON.stringify(res.data.user));
                    if (res.data.user.display_name) {
                        setDisplayName(res.data.user.display_name);
                        localStorage.setItem('display_name', res.data.user.display_name);
                    }
                })
                .catch(err => {
                    if (err.response?.status === 401) {
                        localStorage.removeItem('auth_token');
                        localStorage.removeItem('current_user');
                        setCurrentUser(null);
                    }
                });
        }
    }, []);

    // Fetch friends list for Active Now panel
    const fetchFriends = async () => {
        if (!currentUser) return;
        try {
            const res = await API.get('friends/');
            setFriendsList(res.data.friends || []);
        } catch (e) {
            // Silently handle
        }
    };

    useEffect(() => {
        if (currentUser) {
            fetchFriends();
            const interval = setInterval(fetchFriends, 8000);
            return () => clearInterval(interval);
        }
    }, [currentUser]);

    // Logout
    const handleLogout = async () => {
        try {
            await API.post('auth/logout/');
        } catch (e) {
            // Silently handle
        }
        localStorage.removeItem('auth_token');
        localStorage.removeItem('current_user');
        localStorage.removeItem('display_name');
        localStorage.removeItem('session_key');
        setCurrentUser(null);
        setDisplayName('Member');
        setIsProfileMenuOpen(false);
        setFriendsList([]);
    };

    // Save Display Name
    const handleSaveName = (newName) => {
        const trimmed = newName.trim();
        if (trimmed) {
            setDisplayName(trimmed);
            localStorage.setItem('display_name', trimmed);
        }
        setIsEditingName(false);
    };

    // Quick Join a Room
    const handleQuickJoin = async (roomCode) => {
        let name = displayName.trim();
        if (!name || name === 'Member') {
            const saved = localStorage.getItem('display_name');
            if (saved && saved !== 'Member') {
                name = saved;
            } else {
                name = prompt('Enter your username to join the lounge:') || 'Guest_' + Math.floor(1000 + Math.random() * 9000);
            }
            setDisplayName(name);
            localStorage.setItem('display_name', name);
        }

        if (isMinimizedView && activeRoomCode) {
            if (roomCode.toUpperCase() === activeRoomCode.toUpperCase()) {
                window.dispatchEvent(new CustomEvent('restore_watchparty_room'));
                return;
            }
            if (!window.confirm(`You are currently connected to WatchParty lounge #${activeRoomCode}. Leave it and join #${roomCode}?`)) {
                return;
            }
        }

        setIsSubmitting(true);
        setErrorMsg('');
        try {
            const sessionKey = getOrCreateSessionKey();
            const res = await API.post(`rooms/join/${roomCode}/`, {
                display_name: name,
                session_key: sessionKey
            });

            localStorage.setItem('session_key', sessionKey);
            localStorage.setItem('display_name', name);
            navigate(`/room/${res.data.room.room_code}`);
        } catch (err) {
            console.error(err);
            setErrorMsg(err.response?.data?.error || 'Failed to join room. Verify code and capacity.');
            setIsJoinModalOpen(true);
        } finally {
            setIsSubmitting(false);
        }
    };

    // Create Room Handler
    const handleCreateRoomSubmit = async (e) => {
        e.preventDefault();
        let name = displayName.trim();
        if (!name || name === 'Member') {
            name = localStorage.getItem('display_name') || 'Host_' + Math.floor(1000 + Math.random() * 9000);
            setDisplayName(name);
            localStorage.setItem('display_name', name);
        }

        setIsSubmitting(true);
        setErrorMsg('');
        try {
            const sessionKey = getOrCreateSessionKey();
            const finalLimit = isCustomLimit
                ? (parseInt(customLimitInput, 10) || maxParticipants || 100)
                : (maxParticipants || 100);

            const payload = {
                display_name: name,
                session_key: sessionKey,
                name: partyName.trim() || `${name}'s Lounge`,
                is_public: isPublic,
                initial_mode: initialMode,
                mute_all_on_join: muteAllOnJoin,
                require_approval_voice: requireApprovalForVoice,
                require_approval_for_voice: requireApprovalForVoice,
                require_approval_video: requireApprovalForVideo,
                require_approval_for_video: requireApprovalForVideo,
                max_participants: finalLimit,
                video_id: initialMode === 'youtube' && youtubeUrlInput.trim() ? youtubeUrlInput.trim() : 'dQw4w9WgXcQ'
            };

            const res = await API.post('rooms/create/', payload);
            localStorage.setItem('session_key', sessionKey);
            localStorage.setItem('display_name', name);
            navigate(`/room/${res.data.room.room_code}`);
        } catch (err) {
            console.error(err);
            setErrorMsg(err.response?.data?.error || 'Failed to create room. Please try again.');
        } finally {
            setIsSubmitting(false);
        }
    };

    // Join with Code Handler
    const handleJoinWithCodeSubmit = async (e) => {
        e.preventDefault();
        const code = joinCodeInput.trim().toUpperCase();
        if (!code) {
            setErrorMsg('Please enter a 5-character code.');
            return;
        }
        await handleQuickJoin(code);
    };

    const filteredRooms = publicRooms.filter(r =>
        r.name?.toLowerCase().includes(searchFilter.toLowerCase()) ||
        r.room_code?.toLowerCase().includes(searchFilter.toLowerCase())
    );

    return (
        <div className="h-screen max-h-screen w-full overflow-hidden bg-[#313338] text-[#f2f3f5] flex flex-col selection:bg-[#5865f2] selection:text-white font-sans">
            {/* ============================================================= */}
            {/* DISCORD TOP NAVIGATION BAR (Lobby Tabs & Social Profile Dock) */}
            {/* ============================================================= */}
            <header className="flex-shrink-0 border-b border-[#1f2023] bg-[#2b2d31] px-4 sm:px-6 py-2.5 relative z-20 shadow-sm">
                <div className="w-full max-w-[1750px] mx-auto flex items-center justify-between">
                    {/* Brand & Tabs */}
                    <div className="flex items-center space-x-4 sm:space-x-6">
                        <div className="flex items-center space-x-2.5 cursor-pointer" onClick={() => { setMainNavTab('lounges'); navigate('/'); }}>
                            <div className="w-8 h-8 rounded-lg bg-[#5865f2] flex items-center justify-center text-white shadow-sm">
                                <Tv className="w-4 h-4" />
                            </div>
                            <span className="font-bold text-base text-[#f2f3f5] tracking-tight">
                                WatchParty
                            </span>
                        </div>

                        {/* Desktop Discord Main Tabs */}
                        <div className="hidden lg:flex items-center space-x-2 text-xs font-semibold">
                            <button
                                onClick={() => setMainNavTab('lounges')}
                                className={`px-3 py-1.5 rounded-md transition cursor-pointer flex items-center space-x-1.5 ${mainNavTab === 'lounges'
                                    ? 'bg-[#3f4147] text-white'
                                    : 'text-[#949ba4] hover:text-[#dbdee1] hover:bg-[#35373c]'
                                    }`}
                            >
                                <Tv className="w-3.5 h-3.5" />
                                <span>Lounges</span>
                            </button>

                            <button
                                onClick={() => {
                                    if (!currentUser) {
                                        setIsAuthModalOpen(true);
                                    } else {
                                        setMainNavTab('friends');
                                    }
                                }}
                                className={`px-3 py-1.5 rounded-md transition cursor-pointer flex items-center space-x-1.5 ${mainNavTab === 'friends'
                                    ? 'bg-[#3f4147] text-white'
                                    : 'text-[#949ba4] hover:text-[#dbdee1] hover:bg-[#35373c]'
                                    }`}
                            >
                                <Users className="w-3.5 h-3.5" />
                                <span>Friends</span>
                                {currentUser && friendsList.filter(f => f.is_online).length > 0 && (
                                    <span className="w-2 h-2 rounded-full bg-[#23a55a]"></span>
                                )}
                            </button>

                            <span className="text-[#949ba4] px-3 py-1 rounded-md flex items-center space-x-1.5 text-xs font-medium">
                                <span className="w-2 h-2 rounded-full bg-[#23a55a] animate-pulse"></span>
                                <span>Online ({publicRooms.length})</span>
                            </span>
                        </div>

                        {/* Mobile / Tablet Tab Switcher between Lounges, Friends & Start Party */}
                        <div className="flex lg:hidden items-center bg-[#1e1f22] p-0.5 rounded-lg border border-[#3f4147]/50 text-xs">
                            <button
                                type="button"
                                onClick={() => { setMainNavTab('lounges'); setMobileTab('lounges'); }}
                                className={`px-2.5 sm:px-3 py-1 rounded-md font-medium transition cursor-pointer ${mainNavTab === 'lounges' && mobileTab === 'lounges'
                                    ? 'bg-[#5865f2] text-white shadow-sm'
                                    : 'text-[#949ba4] hover:text-[#f2f3f5]'
                                    }`}
                            >
                                Lounges
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    if (!currentUser) {
                                        setIsAuthModalOpen(true);
                                    } else {
                                        setMainNavTab('friends');
                                    }
                                }}
                                className={`px-2.5 sm:px-3 py-1 rounded-md font-medium transition cursor-pointer ${mainNavTab === 'friends'
                                    ? 'bg-[#5865f2] text-white shadow-sm'
                                    : 'text-[#949ba4] hover:text-[#f2f3f5]'
                                    }`}
                            >
                                Friends
                            </button>
                            <button
                                type="button"
                                onClick={() => { setMainNavTab('lounges'); setMobileTab('actions'); }}
                                className={`px-2.5 sm:px-3 py-1 rounded-md font-medium transition cursor-pointer ${mainNavTab === 'lounges' && mobileTab === 'actions'
                                    ? 'bg-[#5865f2] text-white shadow-sm'
                                    : 'text-[#949ba4] hover:text-[#f2f3f5]'
                                    }`}
                            >
                                Start Party
                            </button>
                        </div>
                    </div>

                    {/* Right User Dock (Discord profile style with Password & OTP Auth) */}
                    <div className="flex items-center space-x-3 relative">
                        {!currentUser ? (
                            <button
                                onClick={() => setIsAuthModalOpen(true)}
                                className="bg-[#5865f2] hover:bg-[#4752c4] text-white text-xs font-semibold px-3 py-1.5 rounded-md flex items-center space-x-1.5 transition cursor-pointer shadow-sm"
                            >
                                <LogIn className="w-3.5 h-3.5" />
                                <span>Log In / Sign Up</span>
                            </button>
                        ) : (
                            <div className="relative" ref={profileMenuRef}>
                                <div
                                    onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
                                    className="flex items-center space-x-2.5 bg-[#1e1f22] hover:bg-[#2b2d31] px-3 py-1.5 rounded-xl border border-[#3f4147] cursor-pointer transition shadow-sm"
                                >
                                    <div className="relative">
                                        {currentUser.avatar_url ? (
                                            <img
                                                src={currentUser.avatar_url}
                                                alt={currentUser.display_name || 'User'}
                                                referrerPolicy="no-referrer"
                                                className="w-7 h-7 rounded-full object-cover bg-[#5865f2]"
                                            />
                                        ) : (
                                            <div className="w-7 h-7 rounded-full bg-[#5865f2] flex items-center justify-center font-bold text-xs text-white">
                                                {currentUser.display_name?.charAt(0).toUpperCase()}
                                            </div>
                                        )}
                                        <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#23a55a] border-2 border-[#1e1f22]"></span>
                                    </div>

                                    <div className="text-left hidden sm:block">
                                        <div className="text-xs font-bold text-[#f2f3f5] leading-none">
                                            {currentUser.display_name}
                                        </div>
                                        <div className="text-[10px] text-[#949ba4] font-mono leading-none mt-1">
                                            {currentUser.tag || `${currentUser.display_name}#GUEST`}
                                        </div>
                                    </div>
                                    <ChevronDown className="w-3.5 h-3.5 text-[#949ba4]" />
                                </div>

                                {/* User Profile Dropdown Popover */}
                                {isProfileMenuOpen && (
                                    <div className="absolute right-0 top-12 z-50 w-64 bg-[#1e1f22] border border-[#3f4147] rounded-2xl shadow-2xl p-4 text-xs animate-fadeIn text-[#dbdee1]">
                                        <div className="flex items-center space-x-3 pb-3 border-b border-[#3f4147]/50 mb-3">
                                            {currentUser.avatar_url ? (
                                                <img
                                                    src={currentUser.avatar_url}
                                                    alt={currentUser.display_name || 'User'}
                                                    referrerPolicy="no-referrer"
                                                    className="w-10 h-10 rounded-full object-cover bg-[#5865f2] flex-shrink-0"
                                                />
                                            ) : (
                                                <div className="w-10 h-10 rounded-full bg-[#5865f2] flex items-center justify-center font-bold text-sm text-white flex-shrink-0">
                                                    {currentUser.display_name?.charAt(0).toUpperCase()}
                                                </div>
                                            )}
                                            <div className="min-w-0 flex-1">
                                                <h4 className="font-bold text-white text-sm truncate">
                                                    {currentUser.display_name}
                                                </h4>
                                                <span className="text-[11px] font-mono text-[#5865f2] font-semibold">
                                                    {currentUser.tag || `${currentUser.display_name}#GUEST`}
                                                </span>
                                            </div>
                                        </div>

                                        <div className="space-y-2 mb-3 text-[11px] text-[#949ba4]">
                                            {currentUser.email && (
                                                <div className="flex items-center justify-between">
                                                    <span>Email:</span>
                                                    <span className="text-white truncate max-w-[130px]">{currentUser.email}</span>
                                                </div>
                                            )}
                                            <div className="flex items-center justify-between">
                                                <span>Status:</span>
                                                <span className="text-[#23a55a] font-semibold flex items-center space-x-1">
                                                    <span className="w-1.5 h-1.5 rounded-full bg-[#23a55a]"></span>
                                                    <span>Online</span>
                                                </span>
                                            </div>
                                            <div className="flex items-center justify-between">
                                                <span>Signed in as:</span>
                                                <span className="text-white uppercase font-bold text-[10px] bg-[#2b2d31] px-2 py-0.5 rounded border border-[#3f4147]/60">
                                                    {currentUser.auth_provider || 'User'}
                                                </span>
                                            </div>
                                        </div>

                                        <div className="space-y-1 pt-2 border-t border-[#3f4147]/50">
                                            {currentUser.is_guest && (
                                                <button
                                                    onClick={() => {
                                                        setIsProfileMenuOpen(false);
                                                        setIsAuthModalOpen(true);
                                                    }}
                                                    className="w-full text-left px-2.5 py-2 hover:bg-[#5865f2]/15 text-[#5865f2] rounded-lg transition cursor-pointer flex items-center space-x-2 font-semibold"
                                                >
                                                    <Sparkles className="w-3.5 h-3.5" />
                                                    <span>Create Account / Login</span>
                                                </button>
                                            )}

                                            <button
                                                onClick={() => {
                                                    navigator.clipboard.writeText(currentUser.tag || currentUser.display_name);
                                                    setCopiedMyTag(true);
                                                    setTimeout(() => setCopiedMyTag(false), 2000);
                                                }}
                                                className="w-full text-left px-2.5 py-2 hover:bg-[#2b2d31] rounded-lg transition cursor-pointer flex items-center space-x-2 text-white font-medium"
                                            >
                                                {copiedMyTag ? <Check className="w-3.5 h-3.5 text-[#23a55a]" /> : <Copy className="w-3.5 h-3.5 text-[#949ba4]" />}
                                                <span>{copiedMyTag ? 'Copied Tag!' : 'Copy Tag'}</span>
                                            </button>

                                            <button
                                                onClick={handleLogout}
                                                className="w-full text-left px-2.5 py-2 hover:bg-[#da373c]/15 rounded-lg transition cursor-pointer flex items-center space-x-2 text-[#da373c] font-semibold"
                                            >
                                                <LogOut className="w-3.5 h-3.5" />
                                                <span>Log Out</span>
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </header>

            {/* ============================================================= */}
            {/* MAIN DISCORD-STYLE VIEWPORT (Lounges View OR Friends Manager)  */}
            {/* ============================================================= */}
            <main className="flex-1 min-h-0 overflow-hidden w-full max-w-[1750px] mx-auto p-3 sm:p-4 lg:p-5 flex flex-col lg:flex-row items-stretch gap-3 sm:gap-4 relative z-10">
                {/* VIEW A: DISCORD FRIENDS MANAGER */}
                {mainNavTab === 'friends' ? (
                    <FriendsManager
                        currentUser={currentUser}
                        onOpenAuth={() => setIsAuthModalOpen(true)}
                        onJoinRoom={handleQuickJoin}
                    />
                ) : (
                    /* VIEW B: DISCORD LOUNGES & ACTION STAGE */
                    <>
                        {/* LEFT PANEL: PUBLIC LOUNGES / PARTIES (Scrollable) */}
                        <div className={`w-full lg:w-[380px] xl:w-[410px] h-full min-h-0 flex-col bg-[#2b2d31] border border-[#3f4147]/50 rounded-xl p-3 sm:p-4 shadow-md flex-shrink-0 ${mobileTab === 'lounges' ? 'flex' : 'hidden lg:flex'
                            }`}>
                            {/* Fixed Search & Header inside left panel */}
                            <div className="flex-shrink-0">
                                <div className="relative mb-3">
                                    <Search className="w-4 h-4 text-[#949ba4] absolute left-3 top-1/2 -translate-y-1/2" />
                                    <input
                                        type="text"
                                        placeholder="Find a public lounge..."
                                        value={searchFilter}
                                        onChange={(e) => setSearchFilter(e.target.value)}
                                        className="w-full bg-[#1e1f22] text-[#dbdee1] placeholder-[#80848e] rounded-md pl-9 pr-3 py-1.5 text-xs outline-none border border-transparent focus:border-[#5865f2] transition"
                                    />
                                </div>

                                <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#3f4147]/40">
                                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#949ba4]">
                                        Public Lounges — {publicRooms.length}
                                    </span>
                                    <button
                                        onClick={fetchPublicRooms}
                                        className="p-1 hover:bg-[#35373c] rounded text-[#949ba4] hover:text-[#f2f3f5] transition cursor-pointer"
                                        title="Refresh lounges"
                                    >
                                        <RefreshCw className={`w-3.5 h-3.5 ${isLoadingRooms ? 'animate-spin text-[#5865f2]' : ''}`} />
                                    </button>
                                </div>
                            </div>

                            {/* Scrollable Lounges List */}
                            <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-1 discord-scrollbar">
                                {isLoadingRooms && publicRooms.length === 0 ? (
                                    <div className="py-14 flex flex-col items-center justify-center space-y-2 text-[#949ba4] text-xs">
                                        <div className="w-6 h-6 border-2 border-[#5865f2] border-t-transparent rounded-full animate-spin"></div>
                                        <span>Scanning active channels...</span>
                                    </div>
                                ) : filteredRooms.length === 0 ? (
                                    <div className="py-16 px-4 text-center text-[#949ba4] text-xs flex flex-col items-center justify-center space-y-2">
                                        <Globe className="w-8 h-8 text-[#4e5058] mb-1" />
                                        <p className="font-semibold text-[#dbdee1]">No active public lounges</p>
                                        <p className="text-[11px]">Click "Create a Lounge" to start one!</p>
                                    </div>
                                ) : (
                                    filteredRooms.map((room) => {
                                        const count = room.participant_count || room.participants?.length || 1;
                                        const maxCap = room.max_participants || 24;
                                        const isFull = count >= maxCap;

                                        return (
                                            <div
                                                key={room.room_code || room.id}
                                                className="bg-[#1e1f22]/70 hover:bg-[#35373c] p-3 rounded-lg border border-[#3f4147]/40 transition group flex items-center justify-between space-x-3"
                                            >
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex items-center space-x-2 mb-1">
                                                        <span className="w-2 h-2 rounded-full bg-[#23a55a]"></span>
                                                        <h4 className="text-xs font-bold text-[#f2f3f5] truncate group-hover:text-white">
                                                            {room.name || `Lounge #${room.room_code}`}
                                                        </h4>
                                                    </div>
                                                    <div className="flex items-center space-x-2 text-[11px] text-[#949ba4]">
                                                        <span className="font-mono text-[#5865f2] font-semibold">
                                                            #{room.room_code}
                                                        </span>
                                                        <span>•</span>
                                                        <span>{count}/{maxCap} Online</span>
                                                        <span>•</span>
                                                        <span className="capitalize">
                                                            {room.initial_mode === 'call' ? 'Video' : 'YouTube'}
                                                        </span>
                                                    </div>
                                                </div>

                                                <button
                                                    onClick={() => handleQuickJoin(room.room_code)}
                                                    disabled={isFull || isSubmitting}
                                                    className={`bg-[#5865f2] hover:bg-[#4752c4] text-white px-3 py-1.5 rounded-md font-medium text-xs transition cursor-pointer flex items-center space-x-1 ${isFull ? 'opacity-50 cursor-not-allowed' : ''
                                                        }`}
                                                >
                                                    <span>{isFull ? 'Full' : 'Join'}</span>
                                                    {!isFull && <ChevronRight className="w-3.5 h-3.5" />}
                                                </button>
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        </div>

                        {/* CENTER STAGE: WELCOME & ON-SCREEN ACTIONS (Fixed) */}
                        <div className={`flex-1 h-full min-h-0 flex-col items-center justify-center p-4 sm:p-6 lg:p-8 bg-[#2b2d31] border border-[#3f4147]/50 rounded-xl shadow-md text-center overflow-y-auto lg:overflow-hidden ${mobileTab === 'actions' ? 'flex' : 'hidden lg:flex'
                            }`}>
                            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-[#5865f2] flex items-center justify-center text-white mb-3 sm:mb-4 shadow-lg shadow-[#5865f2]/20 flex-shrink-0">
                                <Tv className="w-7 h-7 sm:w-8 sm:h-8" />
                            </div>

                            <h2 className="text-xl sm:text-2xl lg:text-3xl font-bold text-[#f2f3f5] tracking-tight mb-2 flex-shrink-0">
                                Watch, Stream & Talk Together
                            </h2>
                            <p className="text-xs sm:text-sm text-[#949ba4] max-w-md mx-auto leading-relaxed mb-4 sm:mb-6 flex-shrink-0">
                                Jump into a video lounge with your friends. Share your screen at 60FPS HD, synchronize YouTube videos, and talk with real-time vocal noise suppression.
                            </p>

                            {errorMsg && (
                                <div className="mb-4 bg-[#da373c]/20 border border-[#da373c]/50 text-[#f23f43] text-xs px-4 py-2 rounded-md font-medium flex-shrink-0">
                                    {errorMsg}
                                </div>
                            )}

                            {/* Primary Action Buttons */}
                            <div className="flex flex-col sm:flex-row items-center gap-3 w-full max-w-sm mb-5 sm:mb-6 flex-shrink-0">
                                <button
                                    onClick={() => setIsCreateModalOpen(true)}
                                    className="bg-[#5865f2] hover:bg-[#4752c4] text-white w-full py-2.5 px-5 rounded-md font-semibold text-sm transition flex items-center justify-center space-x-2 cursor-pointer shadow-sm"
                                >
                                    <Plus className="w-4 h-4" />
                                    <span>Create a Lounge</span>
                                </button>
                                <button
                                    onClick={() => setIsJoinModalOpen(true)}
                                    className="bg-[#4e5058] hover:bg-[#6d6f78] text-[#f2f3f5] w-full py-2.5 px-5 rounded-md font-semibold text-sm transition flex items-center justify-center space-x-2 cursor-pointer"
                                >
                                    <Key className="w-4 h-4" />
                                    <span>Join with Code</span>
                                </button>
                            </div>

                            {/* Feature Badges */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 w-full max-w-xl text-left flex-shrink-0">
                                <div className="bg-[#1e1f22] p-3 rounded-lg border border-[#3f4147]/40 flex items-center space-x-3">
                                    <div className="w-8 h-8 rounded-lg bg-[#23a55a]/15 text-[#23a55a] flex items-center justify-center shrink-0">
                                        <Mic className="w-4 h-4" />
                                    </div>
                                    <div className="min-w-0">
                                        <h5 className="font-semibold text-xs text-[#f2f3f5]">Voice Isolation</h5>
                                        <p className="text-[10px] text-[#949ba4] truncate">Strict vocal noise gate</p>
                                    </div>
                                </div>

                                <div className="bg-[#1e1f22] p-3 rounded-lg border border-[#3f4147]/40 flex items-center space-x-3">
                                    <div className="w-8 h-8 rounded-lg bg-[#5865f2]/15 text-[#5865f2] flex items-center justify-center shrink-0">
                                        <Monitor className="w-4 h-4" />
                                    </div>
                                    <div className="min-w-0">
                                        <h5 className="font-semibold text-xs text-[#f2f3f5]">60FPS Presenting</h5>
                                        <p className="text-[10px] text-[#949ba4] truncate">Screen share & YouTube</p>
                                    </div>
                                </div>

                                <div className="bg-[#1e1f22] p-3 rounded-lg border border-[#3f4147]/40 flex items-center space-x-3">
                                    <div className="w-8 h-8 rounded-lg bg-[#f0b232]/15 text-[#f0b232] flex items-center justify-center shrink-0">
                                        <Key className="w-4 h-4" />
                                    </div>
                                    <div className="min-w-0">
                                        <h5 className="font-semibold text-xs text-[#f2f3f5]">5-Digit Code</h5>
                                        <p className="text-[10px] text-[#949ba4] truncate">Fast, easy to share</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </>
                )}

                {/* --------------------------------------------------------- */}
                {/* RIGHT PANEL: ACTIVE NOW (With Real Friends Online Status) */}
                {/* --------------------------------------------------------- */}
                <div className="w-72 hidden xl:flex flex-col h-full min-h-0 bg-[#2b2d31] border border-[#3f4147]/50 rounded-xl p-4 shadow-md flex-shrink-0">
                    <div className="flex items-center justify-between mb-3 flex-shrink-0">
                        <h3 className="font-bold text-sm text-[#f2f3f5]">
                            Active Now
                        </h3>
                        {currentUser && (
                            <span className="text-[10px] text-[#23a55a] font-bold bg-[#23a55a]/10 px-2 py-0.5 rounded-full">
                                {friendsList.filter(f => f.is_online).length} Friends Online
                            </span>
                        )}
                    </div>

                    {/* Active Friends List or Empty Card */}
                    <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1 discord-scrollbar">
                        {!currentUser ? (
                            <div className="bg-[#1e1f22] p-4 rounded-lg border border-[#3f4147]/30 text-center space-y-2.5">
                                <Users className="w-8 h-8 text-[#5865f2] mx-auto" />
                                <h4 className="font-semibold text-xs text-[#f2f3f5]">
                                    See Your Friends Here
                                </h4>
                                <p className="text-[11px] text-[#949ba4] leading-relaxed">
                                    Sign in or use OTP to see which lounges your friends are streaming in!
                                </p>
                                <button
                                    onClick={() => setIsAuthModalOpen(true)}
                                    className="bg-[#5865f2] hover:bg-[#4752c4] text-white text-xs font-semibold px-4 py-1.5 rounded-md transition cursor-pointer shadow-sm w-full"
                                >
                                    Log In / Sign Up
                                </button>
                            </div>
                        ) : friendsList.filter(f => f.is_online).length === 0 ? (
                            <div className="bg-[#1e1f22] p-4 rounded-lg border border-[#3f4147]/30 text-center space-y-2">
                                <h4 className="font-semibold text-xs text-[#f2f3f5]">
                                    It's quiet for now...
                                </h4>
                                <p className="text-[11px] text-[#949ba4] leading-relaxed">
                                    When friends start an activity—like sharing a screen or hanging out in voice—you'll see them here!
                                </p>
                                <button
                                    onClick={() => setMainNavTab('friends')}
                                    className="text-xs text-[#5865f2] hover:underline font-medium block pt-1 cursor-pointer"
                                >
                                    + Add More Friends
                                </button>
                            </div>
                        ) : (
                            friendsList.filter(f => f.is_online).map((f) => (
                                <div
                                    key={f.id}
                                    className="bg-[#1e1f22] p-3 rounded-lg border border-[#3f4147]/40 space-y-2"
                                >
                                    <div className="flex items-center space-x-2.5 min-w-0">
                                        <div className="relative flex-shrink-0">
                                            <div className="w-8 h-8 rounded-full bg-[#5865f2] flex items-center justify-center font-bold text-xs text-white">
                                                {f.display_name?.charAt(0).toUpperCase()}
                                            </div>
                                            <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#23a55a] border-2 border-[#1e1f22]"></span>
                                        </div>
                                        <div className="min-w-0">
                                            <h5 className="font-bold text-xs text-white truncate">
                                                {f.display_name}
                                            </h5>
                                            <span className="text-[10px] font-mono text-[#949ba4]">
                                                #{f.discriminator}
                                            </span>
                                        </div>
                                    </div>

                                    {f.current_room_code ? (
                                        <div className="bg-[#2b2d31] p-2 rounded-md flex items-center justify-between">
                                            <div className="text-[10px] text-[#23a55a] font-medium flex items-center space-x-1">
                                                <span className="w-1.5 h-1.5 rounded-full bg-[#23a55a] animate-pulse"></span>
                                                <span>In Lounge #{f.current_room_code}</span>
                                            </div>
                                            <button
                                                onClick={() => handleQuickJoin(f.current_room_code)}
                                                className="bg-[#5865f2] hover:bg-[#4752c4] text-white text-[10px] font-bold px-2 py-0.5 rounded transition cursor-pointer"
                                            >
                                                Join
                                            </button>
                                        </div>
                                    ) : (
                                        <div className="text-[10px] text-[#949ba4]">
                                            Online in Lobby
                                        </div>
                                    )}
                                </div>
                            ))
                        )}
                    </div>

                    <div className="mt-auto pt-3 border-t border-[#3f4147]/40 text-xs text-[#949ba4] space-y-2 flex-shrink-0">
                        <div className="flex items-center justify-between text-[11px]">
                            <span>WebRTC P2P Mesh</span>
                            <span className="text-[#23a55a] font-semibold flex items-center">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#23a55a] mr-1.5"></span>
                                Connected
                            </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px]">
                            <span>Daphne ASGI Backend</span>
                            <span className="text-[#23a55a] font-semibold">Active</span>
                        </div>
                    </div>
                </div>
            </main>

            {/* ============================================================= */}
            {/* AUTH MODAL (Password + Mobile/Email OTP + Guest Profile)        */}
            {/* ============================================================= */}
            <AuthModal
                isOpen={isAuthModalOpen}
                onClose={() => setIsAuthModalOpen(false)}
                onAuthSuccess={(user) => {
                    setCurrentUser(user);
                    setDisplayName(user.display_name);
                    fetchFriends();
                }}
                onContinueAsGuest={(guestName) => {
                    setIsAuthModalOpen(false);
                    const name = guestName || displayName || 'Guest';
                    const guestUser = {
                        display_name: name,
                        username: name.toLowerCase().replace(/[^a-z0-9_]/g, '') || 'guest',
                        tag: `${name}#GUEST`,
                        auth_provider: 'guest',
                        is_guest: true,
                        is_online: true
                    };
                    setCurrentUser(guestUser);
                    setDisplayName(name);
                    localStorage.setItem('current_user', JSON.stringify(guestUser));
                    localStorage.setItem('display_name', name);
                }}
            />

            {/* ============================================================= */}
            {/* CREATE LOUNGE MODAL (Discord Style)                           */}
            {/* ============================================================= */}
            {isCreateModalOpen && (
                <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-[#313338] border border-[#3f4147] rounded-lg p-6 max-w-md w-full relative shadow-2xl max-h-[90vh] overflow-y-auto">
                        <div className="flex items-center justify-between pb-3 border-b border-[#3f4147]/60 mb-4">
                            <div>
                                <h3 className="font-bold text-base text-[#f2f3f5]">Create WatchParty Lounge</h3>
                                <p className="text-xs text-[#949ba4]">Set up your video lounge and invite friends</p>
                            </div>
                            <button
                                onClick={() => setIsCreateModalOpen(false)}
                                className="p-1 text-[#949ba4] hover:text-[#f2f3f5] rounded hover:bg-[#35373c] transition"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <form onSubmit={handleCreateRoomSubmit} className="space-y-4 text-xs">
                            {/* Host Username */}
                            <div>
                                <label className="block text-[#dbdee1] font-bold uppercase tracking-wider text-[10px] mb-1.5">
                                    Your Username / Display Name *
                                </label>
                                <input
                                    type="text"
                                    placeholder="Enter your username (e.g. Alex)"
                                    value={displayName}
                                    onChange={(e) => {
                                        setDisplayName(e.target.value);
                                        localStorage.setItem('display_name', e.target.value);
                                    }}
                                    className="w-full bg-[#1e1f22] text-[#dbdee1] placeholder-[#80848e] rounded px-3 py-2 border border-[#3f4147]/60 focus:border-[#5865f2] outline-none"
                                    required
                                />
                            </div>

                            {/* Party Name */}
                            <div>
                                <label className="block text-[#dbdee1] font-bold uppercase tracking-wider text-[10px] mb-1.5">
                                    Lounge Name
                                </label>
                                <input
                                    type="text"
                                    placeholder={`e.g. ${displayName || 'My'}'s Video Lounge`}
                                    value={partyName}
                                    onChange={(e) => setPartyName(e.target.value)}
                                    className="w-full bg-[#1e1f22] text-[#dbdee1] placeholder-[#80848e] rounded px-3 py-2 border border-[#3f4147]/60 focus:border-[#5865f2] outline-none"
                                />
                            </div>

                            {/* Public vs Private */}
                            <div className="flex items-center justify-between bg-[#2b2d31] p-3 rounded-lg border border-[#3f4147]/40">
                                <div>
                                    <h4 className="font-semibold text-[#f2f3f5]">Visibility</h4>
                                    <p className="text-[10px] text-[#949ba4]">
                                        {isPublic ? 'Visible in public lounges list.' : 'Private (invite with 5-character code).'}
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setIsPublic(!isPublic)}
                                    className={`px-3 py-1 rounded font-semibold text-xs transition ${isPublic
                                        ? 'bg-[#23a55a]/20 text-[#23a55a] border border-[#23a55a]/40'
                                        : 'bg-[#f0b232]/20 text-[#f0b232] border border-[#f0b232]/40'
                                        }`}
                                >
                                    {isPublic ? 'Public' : 'Private'}
                                </button>
                            </div>

                            {/* Starting Mode */}
                            <div>
                                <label className="block text-[#dbdee1] font-bold uppercase tracking-wider text-[10px] mb-1.5">
                                    Starting Mode
                                </label>
                                <div className="grid grid-cols-2 gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setInitialMode('call')}
                                        className={`p-3 rounded-lg border text-left transition ${initialMode === 'call'
                                            ? 'bg-[#2b2d31] border-[#5865f2] text-white'
                                            : 'bg-[#1e1f22] border-[#3f4147]/40 text-[#949ba4] hover:text-[#f2f3f5]'
                                            }`}
                                    >
                                        <div className="flex items-center space-x-1.5 font-semibold text-xs mb-1">
                                            <Video className="w-3.5 h-3.5 text-[#5865f2]" />
                                            <span>Video Lounge</span>
                                        </div>
                                        <p className="text-[10px] text-[#949ba4]">Start in video & voice grid</p>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => setInitialMode('youtube')}
                                        className={`p-3 rounded-lg border text-left transition ${initialMode === 'youtube'
                                            ? 'bg-[#2b2d31] border-[#5865f2] text-white'
                                            : 'bg-[#1e1f22] border-[#3f4147]/40 text-[#949ba4] hover:text-[#f2f3f5]'
                                            }`}
                                    >
                                        <div className="flex items-center space-x-1.5 font-semibold text-xs mb-1">
                                            <Tv className="w-3.5 h-3.5 text-[#eb459e]" />
                                            <span>YouTube Cinema</span>
                                        </div>
                                        <p className="text-[10px] text-[#949ba4]">Start on synced video player</p>
                                    </button>
                                </div>
                            </div>

                            {/* Permissions */}
                            <div className="bg-[#2b2d31] p-3 rounded-lg border border-[#3f4147]/40 space-y-2.5">
                                <div className="flex items-center justify-between pb-1.5 border-b border-[#3f4147]/30">
                                    <h4 className="font-semibold text-[#f2f3f5] text-xs flex items-center space-x-1.5">
                                        <Shield className="w-3.5 h-3.5 text-[#5865f2]" />
                                        <span>Permissions</span>
                                    </h4>
                                    <label className="flex items-center space-x-1.5 cursor-pointer text-[11px] text-[#5865f2] hover:text-[#7983f5] font-semibold transition select-none">
                                        <input
                                            type="checkbox"
                                            checked={areAllPermissionsChecked}
                                            onChange={toggleSelectAllPermissions}
                                            className="w-3.5 h-3.5 accent-[#5865f2] rounded cursor-pointer"
                                        />
                                        <span>{areAllPermissionsChecked ? 'Deselect All' : 'Select All'}</span>
                                    </label>
                                </div>

                                <div className="flex items-center justify-between">
                                    <span className="text-[#dbdee1]">Mute Everyone on Join</span>
                                    <input
                                        type="checkbox"
                                        checked={muteAllOnJoin}
                                        onChange={(e) => setMuteAllOnJoin(e.target.checked)}
                                        className="w-4 h-4 accent-[#5865f2] rounded cursor-pointer"
                                    />
                                </div>

                                <div className="flex items-center justify-between">
                                    <span className="text-[#dbdee1]">Require Host Approval for Voice</span>
                                    <input
                                        type="checkbox"
                                        checked={requireApprovalForVoice}
                                        onChange={(e) => setRequireApprovalForVoice(e.target.checked)}
                                        className="w-4 h-4 accent-[#5865f2] rounded cursor-pointer"
                                    />
                                </div>

                                <div className="flex items-center justify-between">
                                    <span className="text-[#dbdee1]">Require Host Approval for Webcam</span>
                                    <input
                                        type="checkbox"
                                        checked={requireApprovalForVideo}
                                        onChange={(e) => setRequireApprovalForVideo(e.target.checked)}
                                        className="w-4 h-4 accent-[#5865f2] rounded cursor-pointer"
                                    />
                                </div>
                            </div>

                            {/* Participant Limit */}
                            <div className="bg-[#2b2d31] p-3 rounded-lg border border-[#3f4147]/40 space-y-2">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <h4 className="font-semibold text-[#f2f3f5]">Participant Limit</h4>
                                        <p className="text-[10px] text-[#949ba4]">Maximum concurrent users</p>
                                    </div>
                                    <div className="flex items-center space-x-1.5">
                                        {[10, 24, 50, 100].map((cap) => (
                                            <button
                                                key={cap}
                                                type="button"
                                                onClick={() => {
                                                    setIsCustomLimit(false);
                                                    setMaxParticipants(cap);
                                                }}
                                                className={`px-2.5 py-1 rounded font-semibold text-xs transition cursor-pointer ${
                                                    !isCustomLimit && maxParticipants === cap
                                                        ? 'bg-[#5865f2] text-white shadow-sm'
                                                        : 'bg-[#1e1f22] text-[#949ba4] hover:text-[#f2f3f5] hover:bg-[#232428]'
                                                }`}
                                            >
                                                {cap}
                                            </button>
                                        ))}
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setIsCustomLimit(true);
                                                if (!customLimitInput) {
                                                    setCustomLimitInput(String(maxParticipants || 100));
                                                }
                                            }}
                                            className={`px-2.5 py-1 rounded font-semibold text-xs transition cursor-pointer ${
                                                isCustomLimit
                                                    ? 'bg-[#5865f2] text-white shadow-sm'
                                                    : 'bg-[#1e1f22] text-[#949ba4] hover:text-[#f2f3f5] hover:bg-[#232428]'
                                            }`}
                                        >
                                            Custom
                                        </button>
                                    </div>
                                </div>

                                {/* Custom Limit Input Field */}
                                {isCustomLimit && (
                                    <div className="flex items-center justify-between pt-1.5 border-t border-[#3f4147]/30 text-xs">
                                        <span className="text-[#949ba4] text-[11px]">Custom maximum capacity:</span>
                                        <div className="flex items-center space-x-2">
                                            <input
                                                type="number"
                                                min="1"
                                                max="10000"
                                                value={customLimitInput}
                                                onChange={(e) => {
                                                    const val = e.target.value;
                                                    setCustomLimitInput(val);
                                                    const num = parseInt(val, 10);
                                                    if (!isNaN(num) && num > 0) {
                                                        setMaxParticipants(num);
                                                    }
                                                }}
                                                placeholder="e.g. 150"
                                                className="w-24 px-2 py-1 bg-[#1e1f22] border border-[#3f4147] rounded text-white text-xs focus:outline-none focus:border-[#5865f2] text-right font-mono"
                                                autoFocus
                                            />
                                            <span className="text-[#949ba4] text-[11px]">users</span>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Submit Button */}
                            <div className="pt-2 flex items-center justify-end space-x-2">
                                <button
                                    type="button"
                                    onClick={() => setIsCreateModalOpen(false)}
                                    className="px-4 py-2 text-[#dbdee1] hover:underline font-medium cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={isSubmitting}
                                    className="bg-[#5865f2] hover:bg-[#4752c4] text-white px-5 py-2 rounded font-semibold cursor-pointer shadow-sm"
                                >
                                    {isSubmitting ? 'Creating...' : 'Create Lounge'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ============================================================= */}
            {/* JOIN WITH CODE MODAL (Discord Style)                          */}
            {/* ============================================================= */}
            {isJoinModalOpen && (
                <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-[#313338] border border-[#3f4147] rounded-lg p-6 max-w-sm w-full relative shadow-2xl">
                        <div className="flex items-center justify-between pb-3 border-b border-[#3f4147]/60 mb-4">
                            <div>
                                <h3 className="font-bold text-base text-[#f2f3f5]">Join a Lounge</h3>
                                <p className="text-xs text-[#949ba4]">Enter 5-character room code</p>
                            </div>
                            <button
                                onClick={() => setIsJoinModalOpen(false)}
                                className="p-1 text-[#949ba4] hover:text-[#f2f3f5] rounded hover:bg-[#35373c] transition"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <form onSubmit={handleJoinWithCodeSubmit} className="space-y-4 text-xs">
                            <div>
                                <label className="block text-[#dbdee1] font-bold uppercase tracking-wider text-[10px] mb-1.5">
                                    Your Username / Display Name *
                                </label>
                                <input
                                    type="text"
                                    placeholder="Enter your username (e.g. Alex)"
                                    value={displayName}
                                    onChange={(e) => {
                                        setDisplayName(e.target.value);
                                        localStorage.setItem('display_name', e.target.value);
                                    }}
                                    className="w-full bg-[#1e1f22] text-[#dbdee1] placeholder-[#80848e] rounded px-3 py-2 border border-[#3f4147]/60 focus:border-[#5865f2] outline-none mb-3"
                                    required
                                />
                            </div>

                            <div>
                                <label className="block text-[#dbdee1] font-bold uppercase tracking-wider text-[10px] mb-1.5">
                                    5-Character Room Code
                                </label>
                                <input
                                    type="text"
                                    placeholder="e.g. 7K9X2"
                                    maxLength={5}
                                    value={joinCodeInput}
                                    onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                                    className="w-full bg-[#1e1f22] px-3 py-2 text-center font-mono font-bold text-xl text-[#5865f2] placeholder-[#4e5058] rounded border border-[#3f4147]/60 focus:border-[#5865f2] outline-none uppercase tracking-widest"
                                    autoFocus
                                />
                            </div>

                            <div className="flex items-center justify-end space-x-2 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setIsJoinModalOpen(false)}
                                    className="px-4 py-2 text-[#dbdee1] hover:underline font-medium cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={isSubmitting || joinCodeInput.trim().length !== 5}
                                    className="bg-[#5865f2] hover:bg-[#4752c4] text-white px-5 py-2 rounded font-semibold cursor-pointer disabled:opacity-50"
                                >
                                    {isSubmitting ? 'Joining...' : 'Join Lounge'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
