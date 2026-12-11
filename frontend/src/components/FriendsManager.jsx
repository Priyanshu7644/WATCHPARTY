import React, { useState, useEffect } from 'react';
import API from '../services/api';
import {
    Users,
    UserPlus,
    Check,
    X,
    Search,
    Copy,
    Share2,
    Tv,
    MessageSquare,
    MoreVertical,
    Clock,
    UserX,
    ExternalLink,
    Shield,
    Sparkles,
    Lock
} from 'lucide-react';

export default function FriendsManager({ currentUser, onOpenAuth, onJoinRoom }) {
    // Friends Sub-tabs: 'online' | 'all' | 'pending' | 'add'
    const [activeTab, setActiveTab] = useState('online');

    // Friends Data
    const [friends, setFriends] = useState([]);
    const [incomingRequests, setIncomingRequests] = useState([]);
    const [outgoingRequests, setOutgoingRequests] = useState([]);
    const [isLoading, setIsLoading] = useState(false);
    const [searchFilter, setSearchFilter] = useState('');

    // Add Friend Input
    const [targetTagInput, setTargetTagInput] = useState('');
    const [requestFeedback, setRequestFeedback] = useState({ text: '', type: '' });
    const [isSendingRequest, setIsSendingRequest] = useState(false);
    const [copiedTag, setCopiedTag] = useState(false);

    // Fetch Friends & Pending Requests
    const fetchFriendsData = async () => {
        if (!currentUser) return;
        setIsLoading(true);
        try {
            const res = await API.get('friends/');
            setFriends(res.data.friends || []);
            setIncomingRequests(res.data.incoming_requests || []);
            setOutgoingRequests(res.data.outgoing_requests || []);
        } catch (err) {
            console.error('Failed to fetch friends data', err);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        if (currentUser) {
            fetchFriendsData();
            const interval = setInterval(fetchFriendsData, 6000);
            return () => clearInterval(interval);
        }
    }, [currentUser]);

    // Handle Send Friend Request
    const handleSendFriendRequest = async (e) => {
        e.preventDefault();
        const target = targetTagInput.trim();
        if (!target) return;

        setIsSendingRequest(true);
        setRequestFeedback({ text: '', type: '' });
        try {
            const res = await API.post('friends/request/', { target });
            setRequestFeedback({
                text: res.data.message || 'Friend request sent successfully!',
                type: 'success'
            });
            setTargetTagInput('');
            fetchFriendsData();
        } catch (err) {
            setRequestFeedback({
                text: err.response?.data?.error || 'Failed to send friend request. Check the tag or username.',
                type: 'error'
            });
        } finally {
            setIsSendingRequest(false);
        }
    };

    // Handle Respond (Accept / Decline) Request
    const handleRespondRequest = async (requestId, action) => {
        try {
            await API.post('friends/respond/', {
                request_id: requestId,
                action
            });
            fetchFriendsData();
        } catch (err) {
            console.error('Failed to respond to friend request', err);
        }
    };

    // Handle Remove Friend
    const handleRemoveFriend = async (friendId, friendName) => {
        if (!window.confirm(`Are you sure you want to remove ${friendName} from your friends list?`)) return;
        try {
            await API.post('friends/remove/', { friend_id: friendId });
            fetchFriendsData();
        } catch (err) {
            console.error('Failed to remove friend', err);
        }
    };

    // Copy Current User's Tag
    const copyMyTag = () => {
        if (!currentUser?.tag) return;
        navigator.clipboard.writeText(currentUser.tag);
        setCopiedTag(true);
        setTimeout(() => setCopiedTag(false), 2000);
    };

    // Filter friends by name or tag
    const filteredFriends = friends.filter(f =>
        f.display_name?.toLowerCase().includes(searchFilter.toLowerCase()) ||
        f.tag?.toLowerCase().includes(searchFilter.toLowerCase()) ||
        f.username?.toLowerCase().includes(searchFilter.toLowerCase())
    );

    const onlineFriends = filteredFriends.filter(f => f.is_online);
    const displayedFriends = activeTab === 'online' ? onlineFriends : filteredFriends;

    // If User is Not Logged In, show Discord Sign-In Prompt
    if (!currentUser) {
        return (
            <div className="flex-1 h-full min-h-0 flex flex-col items-center justify-center p-6 bg-[#2b2d31] border border-[#3f4147]/50 rounded-xl shadow-md text-center text-[#f2f3f5]">
                <div className="w-16 h-16 rounded-2xl bg-[#5865f2]/20 border border-[#5865f2]/40 flex items-center justify-center text-[#5865f2] mb-4 shadow-lg">
                    <Lock className="w-8 h-8" />
                </div>
                <h3 className="text-xl sm:text-2xl font-bold mb-2">Friends & Social Lounge</h3>
                <p className="text-xs sm:text-sm text-[#949ba4] max-w-md mx-auto leading-relaxed mb-6">
                    Log in with your account or email / mobile OTP to add friends, see who is online in real-time, and jump directly into their WatchParty lounges!
                </p>
                <button
                    onClick={onOpenAuth}
                    className="bg-[#5865f2] hover:bg-[#4752c4] text-white font-semibold text-xs sm:text-sm px-6 py-2.5 rounded-md transition cursor-pointer shadow-md flex items-center space-x-2"
                >
                    <UserPlus className="w-4 h-4" />
                    <span>Sign In to Access Friends</span>
                </button>
            </div>
        );
    }

    return (
        <div className="flex-1 h-full min-h-0 flex flex-col bg-[#2b2d31] border border-[#3f4147]/50 rounded-xl shadow-md overflow-hidden text-[#f2f3f5]">
            {/* Top Sub-Navigation Bar matching Discord Desktop */}
            <div className="flex-shrink-0 px-4 py-2.5 border-b border-[#1f2023] bg-[#2b2d31] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center space-x-1 sm:space-x-2 text-xs font-semibold overflow-x-auto">
                    <div className="flex items-center space-x-1.5 pr-3 border-r border-[#3f4147]/60 text-[#dbdee1]">
                        <Users className="w-4 h-4 text-[#949ba4]" />
                        <span className="font-bold">Friends</span>
                    </div>

                    {/* Sub-tab: Online */}
                    <button
                        onClick={() => setActiveTab('online')}
                        className={`px-3 py-1.5 rounded-md transition cursor-pointer flex items-center space-x-1.5 ${activeTab === 'online'
                            ? 'bg-[#3f4147] text-white'
                            : 'text-[#949ba4] hover:text-[#dbdee1] hover:bg-[#35373c]'
                            }`}
                    >
                        <span>Online</span>
                        <span className="bg-[#1e1f22] px-1.5 py-0.2 rounded text-[10px] text-[#23a55a] font-mono">
                            {onlineFriends.length}
                        </span>
                    </button>

                    {/* Sub-tab: All */}
                    <button
                        onClick={() => setActiveTab('all')}
                        className={`px-3 py-1.5 rounded-md transition cursor-pointer flex items-center space-x-1.5 ${activeTab === 'all'
                            ? 'bg-[#3f4147] text-white'
                            : 'text-[#949ba4] hover:text-[#dbdee1] hover:bg-[#35373c]'
                            }`}
                    >
                        <span>All</span>
                        <span className="bg-[#1e1f22] px-1.5 py-0.2 rounded text-[10px] text-[#949ba4] font-mono">
                            {friends.length}
                        </span>
                    </button>

                    {/* Sub-tab: Pending */}
                    <button
                        onClick={() => setActiveTab('pending')}
                        className={`px-3 py-1.5 rounded-md transition cursor-pointer flex items-center space-x-1.5 ${activeTab === 'pending'
                            ? 'bg-[#3f4147] text-white'
                            : 'text-[#949ba4] hover:text-[#dbdee1] hover:bg-[#35373c]'
                            }`}
                    >
                        <span>Pending</span>
                        {incomingRequests.length > 0 && (
                            <span className="bg-[#da373c] text-white px-1.5 py-0.2 rounded-full text-[10px] font-bold">
                                {incomingRequests.length}
                            </span>
                        )}
                    </button>

                    {/* Sub-tab: Add Friend (Discord Blurple) */}
                    <button
                        onClick={() => setActiveTab('add')}
                        className={`px-3 py-1.5 rounded-md font-bold transition cursor-pointer flex items-center space-x-1.5 ${activeTab === 'add'
                            ? 'bg-[#23a55a] text-white shadow-sm'
                            : 'bg-[#5865f2] hover:bg-[#4752c4] text-white'
                            }`}
                    >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Add Friend</span>
                    </button>
                </div>

                {/* My Tag Share Chip */}
                <div
                    onClick={copyMyTag}
                    className="flex items-center space-x-2 bg-[#1e1f22] hover:bg-[#1a1b1e] border border-[#3f4147]/50 px-2.5 py-1 rounded-md text-xs cursor-pointer transition text-[#dbdee1]"
                    title="Click to copy your unique tag"
                >
                    <span className="text-[10px] text-[#949ba4]">Your Tag:</span>
                    <span className="font-mono font-bold text-[#5865f2]">{currentUser.tag}</span>
                    {copiedTag ? <Check className="w-3.5 h-3.5 text-[#23a55a]" /> : <Copy className="w-3.5 h-3.5 text-[#949ba4]" />}
                </div>
            </div>

            {/* Main Content Area */}
            <div className="flex-1 min-h-0 overflow-y-auto p-4 discord-scrollbar">
                {/* --------------------------------------------------------- */}
                {/* 1. ADD FRIEND VIEW                                        */}
                {/* --------------------------------------------------------- */}
                {activeTab === 'add' && (
                    <div className="max-w-2xl mx-auto py-4">
                        <div className="mb-4">
                            <h4 className="font-bold text-sm uppercase tracking-wide text-white mb-1">
                                Add Friend
                            </h4>
                            <p className="text-xs text-[#949ba4]">
                                You can add friends with their Discord-style tag handle (e.g. <span className="font-mono text-[#5865f2]">username#1234</span>) or username.
                            </p>
                        </div>

                        {/* Add Friend Form */}
                        <form onSubmit={handleSendFriendRequest} className="relative mb-4">
                            <input
                                type="text"
                                placeholder="Enter a Username#0000 or username..."
                                value={targetTagInput}
                                onChange={(e) => setTargetTagInput(e.target.value)}
                                className="w-full bg-[#1e1f22] text-[#f2f3f5] placeholder-[#80848e] rounded-lg pl-4 pr-36 py-3 text-xs sm:text-sm outline-none border border-[#3f4147]/60 focus:border-[#5865f2] transition"
                                autoFocus
                            />
                            <button
                                type="submit"
                                disabled={isSendingRequest || !targetTagInput.trim()}
                                className="absolute right-1.5 top-1/2 -translate-y-1/2 bg-[#5865f2] hover:bg-[#4752c4] text-white text-xs font-semibold px-4 py-2 rounded-md transition cursor-pointer disabled:opacity-50"
                            >
                                {isSendingRequest ? 'Sending...' : 'Send Request'}
                            </button>
                        </form>

                        {/* Feedback Banner */}
                        {requestFeedback.text && (
                            <div className={`p-3 rounded-md text-xs font-medium mb-5 flex items-center space-x-2 ${requestFeedback.type === 'success'
                                ? 'bg-[#23a55a]/15 border border-[#23a55a]/40 text-[#23a55a]'
                                : 'bg-[#da373c]/15 border border-[#da373c]/40 text-[#f23f43]'
                                }`}>
                                {requestFeedback.type === 'success' ? <Check className="w-4 h-4 flex-shrink-0" /> : <X className="w-4 h-4 flex-shrink-0" />}
                                <span>{requestFeedback.text}</span>
                            </div>
                        )}

                        {/* Invite / Share Link Card */}
                        <div className="bg-[#1e1f22] p-4 rounded-xl border border-[#3f4147]/40 flex items-center justify-between">
                            <div className="flex items-center space-x-3">
                                <div className="w-10 h-10 rounded-xl bg-[#5865f2]/20 flex items-center justify-center text-[#5865f2]">
                                    <Share2 className="w-5 h-5" />
                                </div>
                                <div>
                                    <h5 className="font-semibold text-xs text-white">Share Your WatchParty Tag</h5>
                                    <p className="text-[11px] text-[#949ba4]">
                                        Share <strong className="text-white font-mono">{currentUser.tag}</strong> with friends so they can add you.
                                    </p>
                                </div>
                            </div>
                            <button
                                onClick={copyMyTag}
                                className="bg-[#2b2d31] hover:bg-[#35373c] text-white text-xs font-medium px-3.5 py-1.5 rounded-md border border-[#3f4147]/60 transition cursor-pointer flex items-center space-x-1.5"
                            >
                                {copiedTag ? <Check className="w-3.5 h-3.5 text-[#23a55a]" /> : <Copy className="w-3.5 h-3.5" />}
                                <span>{copiedTag ? 'Copied!' : 'Copy Tag'}</span>
                            </button>
                        </div>
                    </div>
                )}

                {/* --------------------------------------------------------- */}
                {/* 2. PENDING REQUESTS VIEW                                  */}
                {/* --------------------------------------------------------- */}
                {activeTab === 'pending' && (
                    <div className="max-w-3xl mx-auto space-y-6">
                        {/* Incoming Requests */}
                        <div>
                            <h4 className="font-bold text-xs uppercase tracking-wider text-[#949ba4] mb-3">
                                Incoming Friend Requests — {incomingRequests.length}
                            </h4>

                            {incomingRequests.length === 0 ? (
                                <p className="text-xs text-[#949ba4] py-4 text-center bg-[#1e1f22]/50 rounded-lg border border-[#3f4147]/30">
                                    No incoming friend requests.
                                </p>
                            ) : (
                                <div className="space-y-2">
                                    {incomingRequests.map((req) => (
                                        <div
                                            key={req.request_id}
                                            className="bg-[#1e1f22] p-3 rounded-lg border border-[#3f4147]/40 flex items-center justify-between"
                                        >
                                            <div className="flex items-center space-x-3 min-w-0">
                                                <div className="w-9 h-9 rounded-full bg-[#5865f2] flex items-center justify-center font-bold text-xs text-white">
                                                    {req.from_user?.display_name?.charAt(0).toUpperCase()}
                                                </div>
                                                <div className="min-w-0">
                                                    <h5 className="font-bold text-xs text-white truncate">
                                                        {req.from_user?.display_name}
                                                    </h5>
                                                    <span className="text-[11px] font-mono text-[#949ba4]">
                                                        {req.from_user?.tag}
                                                    </span>
                                                </div>
                                            </div>

                                            <div className="flex items-center space-x-2">
                                                <button
                                                    onClick={() => handleRespondRequest(req.request_id, 'accept')}
                                                    className="p-2 bg-[#23a55a] hover:bg-[#1f914f] text-white rounded-md transition cursor-pointer"
                                                    title="Accept Request"
                                                >
                                                    <Check className="w-4 h-4" />
                                                </button>
                                                <button
                                                    onClick={() => handleRespondRequest(req.request_id, 'decline')}
                                                    className="p-2 bg-[#da373c] hover:bg-[#b82e32] text-white rounded-md transition cursor-pointer"
                                                    title="Decline Request"
                                                >
                                                    <X className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Outgoing Requests */}
                        <div>
                            <h4 className="font-bold text-xs uppercase tracking-wider text-[#949ba4] mb-3">
                                Outgoing Requests — {outgoingRequests.length}
                            </h4>

                            {outgoingRequests.length === 0 ? (
                                <p className="text-xs text-[#949ba4] py-4 text-center bg-[#1e1f22]/50 rounded-lg border border-[#3f4147]/30">
                                    No outgoing friend requests pending.
                                </p>
                            ) : (
                                <div className="space-y-2">
                                    {outgoingRequests.map((req) => (
                                        <div
                                            key={req.request_id}
                                            className="bg-[#1e1f22] p-3 rounded-lg border border-[#3f4147]/40 flex items-center justify-between"
                                        >
                                            <div className="flex items-center space-x-3 min-w-0">
                                                <div className="w-9 h-9 rounded-full bg-[#4e5058] flex items-center justify-center font-bold text-xs text-white">
                                                    {req.to_user?.display_name?.charAt(0).toUpperCase()}
                                                </div>
                                                <div className="min-w-0">
                                                    <h5 className="font-bold text-xs text-white truncate">
                                                        {req.to_user?.display_name}
                                                    </h5>
                                                    <span className="text-[11px] font-mono text-[#949ba4]">
                                                        {req.to_user?.tag}
                                                    </span>
                                                </div>
                                            </div>

                                            <span className="text-[11px] bg-[#2b2d31] text-[#949ba4] px-2.5 py-1 rounded font-medium">
                                                Pending Response
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* --------------------------------------------------------- */}
                {/* 3. FRIENDS LIST (Online & All Tabs)                       */}
                {/* --------------------------------------------------------- */}
                {(activeTab === 'online' || activeTab === 'all') && (
                    <div className="max-w-3xl mx-auto">
                        {/* Search Bar */}
                        <div className="relative mb-4">
                            <Search className="w-4 h-4 text-[#949ba4] absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                                type="text"
                                placeholder="Search friends..."
                                value={searchFilter}
                                onChange={(e) => setSearchFilter(e.target.value)}
                                className="w-full bg-[#1e1f22] text-[#dbdee1] placeholder-[#80848e] rounded-md pl-9 pr-3 py-2 text-xs outline-none border border-transparent focus:border-[#5865f2] transition"
                            />
                        </div>

                        <div className="mb-3 text-[11px] font-bold uppercase tracking-wider text-[#949ba4]">
                            {activeTab === 'online' ? `Online — ${onlineFriends.length}` : `All Friends — ${friends.length}`}
                        </div>

                        {displayedFriends.length === 0 ? (
                            <div className="py-16 text-center text-[#949ba4] text-xs space-y-3 bg-[#1e1f22]/40 rounded-xl border border-[#3f4147]/30">
                                <Users className="w-10 h-10 text-[#4e5058] mx-auto" />
                                <p className="font-semibold text-white">
                                    {activeTab === 'online' ? 'No friends currently online' : 'No friends yet'}
                                </p>
                                <p className="text-[11px] max-w-sm mx-auto">
                                    {activeTab === 'online'
                                        ? 'When your friends log in or join a WatchParty lounge, their live status will show up here!'
                                        : 'Click "Add Friend" above to add friends using their username#tag!'}
                                </p>
                                <button
                                    onClick={() => setActiveTab('add')}
                                    className="bg-[#5865f2] hover:bg-[#4752c4] text-white text-xs font-semibold px-4 py-2 rounded-md transition cursor-pointer"
                                >
                                    Add Your First Friend
                                </button>
                            </div>
                        ) : (
                            <div className="space-y-2">
                                {displayedFriends.map((f) => (
                                    <div
                                        key={f.id}
                                        className="bg-[#1e1f22] hover:bg-[#35373c] p-3 rounded-lg border border-[#3f4147]/40 transition flex items-center justify-between group"
                                    >
                                        <div className="flex items-center space-x-3 min-w-0">
                                            {/* Avatar with Online Dot */}
                                            <div className="relative flex-shrink-0">
                                                <div className="w-10 h-10 rounded-full bg-[#5865f2] flex items-center justify-center font-bold text-sm text-white">
                                                    {f.display_name?.charAt(0).toUpperCase()}
                                                </div>
                                                <span className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[#1e1f22] ${f.is_online ? 'bg-[#23a55a]' : 'bg-[#80848e]'
                                                    }`}></span>
                                            </div>

                                            <div className="min-w-0">
                                                <div className="flex items-center space-x-1.5">
                                                    <h5 className="font-bold text-xs text-white truncate">
                                                        {f.display_name}
                                                    </h5>
                                                    <span className="text-[10px] font-mono text-[#949ba4]">
                                                        #{f.discriminator}
                                                    </span>
                                                    {f.age && (
                                                        <span className="text-[10px] bg-[#2b2d31] text-[#949ba4] px-1.5 py-0.2 rounded font-medium">
                                                            {f.age}y
                                                        </span>
                                                    )}
                                                </div>

                                                {/* Live Activity & Room Presence */}
                                                <div className="flex items-center space-x-1.5 mt-0.5 text-[11px]">
                                                    {f.current_room_code ? (
                                                        <span className="text-[#23a55a] font-medium flex items-center space-x-1">
                                                            <span className="w-1.5 h-1.5 rounded-full bg-[#23a55a] animate-pulse"></span>
                                                            <span>In Lounge <strong>#{f.current_room_code}</strong></span>
                                                        </span>
                                                    ) : f.is_online ? (
                                                        <span className="text-[#23a55a] font-medium">Online</span>
                                                    ) : (
                                                        <span className="text-[#80848e]">Offline</span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        {/* Friend Actions */}
                                        <div className="flex items-center space-x-2">
                                            {/* Jump into Friend's Room Button */}
                                            {f.current_room_code && (
                                                <button
                                                    onClick={() => onJoinRoom(f.current_room_code)}
                                                    className="bg-[#5865f2] hover:bg-[#4752c4] text-white text-xs font-semibold px-3 py-1.5 rounded-md transition cursor-pointer flex items-center space-x-1 shadow-sm"
                                                    title={`Join ${f.display_name} in lounge #${f.current_room_code}`}
                                                >
                                                    <Tv className="w-3.5 h-3.5" />
                                                    <span>Join Lounge</span>
                                                </button>
                                            )}

                                            <button
                                                onClick={() => handleRemoveFriend(f.id, f.display_name)}
                                                className="p-1.5 hover:bg-[#da373c]/20 hover:text-[#f23f43] rounded text-[#949ba4] transition cursor-pointer opacity-0 group-hover:opacity-100"
                                                title="Remove Friend"
                                            >
                                                <UserX className="w-4 h-4" />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}

