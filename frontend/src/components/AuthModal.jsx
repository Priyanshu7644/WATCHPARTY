import React, { useState, useEffect } from 'react';
import { GoogleLogin } from '@react-oauth/google';
import API from '../services/api';
import {
    X,
    Mail,
    Phone,
    User,
    Lock,
    CheckCircle,
    Loader2,
    ArrowRight,
    ArrowLeft,
    Shield
} from 'lucide-react';

export default function AuthModal({ isOpen, onClose, onAuthSuccess, onContinueAsGuest }) {
    // View Modes: 'login' | 'register' | 'otp' | 'guest'
    const [viewMode, setViewMode] = useState('login');

    // Password Visibility Toggle
    const [showPassword, setShowPassword] = useState(false);

    // Standard Login State (Email ID / Username + Password)
    const [loginIdentifier, setLoginIdentifier] = useState('');
    const [loginPassword, setLoginPassword] = useState('');

    // Register State (Full Name, Email, Username, Password, Age)
    const [regName, setRegName] = useState('');
    const [regEmail, setRegEmail] = useState('');
    const [regUsername, setRegUsername] = useState('');
    const [regPassword, setRegPassword] = useState('');
    const [regAge, setRegAge] = useState('');

    // OTP State (Email/Mobile -> Send Code -> Verify)
    const [otpChannel, setOtpChannel] = useState('email'); // 'email' | 'phone'
    const [otpIdentifier, setOtpIdentifier] = useState('');
    const [otpCode, setOtpCode] = useState('');
    const [otpStep, setOtpStep] = useState('input'); // 'input' | 'verify' | 'profile'
    const [resendCooldown, setResendCooldown] = useState(0);

    // Guest Mode State
    const [guestNameInput, setGuestNameInput] = useState(() => {
        const saved = localStorage.getItem('display_name');
        return saved && !saved.startsWith('Guest_') && saved !== 'Member' ? saved : '';
    });

    // Feedback & Loading
    const [loading, setLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');
    const [successMsg, setSuccessMsg] = useState('');

    // Resend cooldown timer for OTP
    useEffect(() => {
        let timer;
        if (resendCooldown > 0) {
            timer = setInterval(() => setResendCooldown((prev) => prev - 1), 1000);
        }
        return () => clearInterval(timer);
    }, [resendCooldown]);

    if (!isOpen) return null;

    // Helper: Persist Authenticated User Credentials
    const persistUserSession = (authData) => {
        const token = authData.auth_token;
        const sessionKey = authData.session_key || token;
        const user = authData.user || {};

        localStorage.setItem('auth_token', token);
        localStorage.setItem('session_key', sessionKey);
        localStorage.setItem('display_name', user.display_name || 'Member');
        localStorage.setItem('email', user.email || '');
        localStorage.setItem('avatar', user.avatar_url || '');
        localStorage.setItem('current_user', JSON.stringify(user));

        if (onAuthSuccess) {
            onAuthSuccess(user);
        }
    };

    // -----------------------------------------------------------------
    // 0. GOOGLE IDENTITY SERVICES SIGN-IN HANDLER
    // -----------------------------------------------------------------
    const googleClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();

    const handleGoogleSuccess = async (credentialResponse) => {
        setErrorMsg('');
        setSuccessMsg('');

        const credential = credentialResponse?.credential;
        if (!credential) {
            setErrorMsg('Google did not return an ID credential.');
            return;
        }

        setLoading(true);
        try {
            const res = await API.post('auth/google/', { credential });
            persistUserSession(res.data);
            setSuccessMsg(res.data.message || 'Signed in with Google successfully!');
            setTimeout(() => onClose(), 300);
        } catch (err) {
            console.error('Google Sign-In error', err);
            setErrorMsg(err.response?.data?.error || 'Google Sign-In failed. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    const renderGoogleAuthSection = () => (
        <div className="mb-4">
            {googleClientId ? (
                <div className={`flex justify-center w-full overflow-hidden rounded-full ${loading ? 'opacity-60 pointer-events-none' : ''}`}>
                    <GoogleLogin
                        onSuccess={handleGoogleSuccess}
                        onError={() => setErrorMsg('Google Sign-In was cancelled or failed.')}
                        theme="filled_black"
                        shape="pill"
                        size="large"
                        text="continue_with"
                        width="356"
                    />
                </div>
            ) : (
                <div className="space-y-1.5">
                    <button
                        type="button"
                        disabled
                        className="w-full bg-[#2b2d31] border border-[#3f4147] text-[#949ba4] font-semibold py-2.5 px-4 rounded-full flex items-center justify-center space-x-2.5 text-sm opacity-60 cursor-not-allowed"
                        title="Configure VITE_GOOGLE_CLIENT_ID in frontend/.env to enable"
                    >
                        <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                            <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-1.6H12z" />
                        </svg>
                        <span>Continue with Google</span>
                    </button>
                    <p className="text-[11px] text-[#949ba4] text-center">
                        Set <code className="text-[#dbdee1]">VITE_GOOGLE_CLIENT_ID</code> in <code className="text-[#dbdee1]">frontend/.env</code> to enable Google Sign-In.
                    </p>
                </div>
            )}

            <div className="relative my-4">
                <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-[#3f4147]/70"></div>
                </div>
                <div className="relative flex justify-center text-xs font-medium">
                    <span className="bg-[#1e1f22] px-3 text-[#949ba4]">or continue with email</span>
                </div>
            </div>
        </div>
    );

    // -----------------------------------------------------------------
    // 1. STANDARD PASSWORD LOGIN HANDLER
    // -----------------------------------------------------------------
    const handleLoginSubmit = async (e) => {
        e.preventDefault();
        setErrorMsg('');
        setSuccessMsg('');

        const id = loginIdentifier.trim();
        const pwd = loginPassword.trim();

        if (!id) {
            setErrorMsg('Please enter your active Email ID / Username.');
            return;
        }
        if (!pwd) {
            setErrorMsg('Please enter your password.');
            return;
        }

        setLoading(true);
        try {
            const res = await API.post('auth/login/', {
                identifier: id,
                password: pwd
            });

            persistUserSession(res.data);
            setSuccessMsg(res.data.message || 'Logged in successfully!');
            setTimeout(() => onClose(), 400);
        } catch (err) {
            console.error('Login error', err);
            setErrorMsg(err.response?.data?.error || 'Invalid credentials. Please verify your Email/Username and password.');
        } finally {
            setLoading(false);
        }
    };

    // -----------------------------------------------------------------
    // 2. REGISTER FOR FREE HANDLER
    // -----------------------------------------------------------------
    const handleRegisterSubmit = async (e) => {
        e.preventDefault();
        setErrorMsg('');
        setSuccessMsg('');

        const email = regEmail.trim().toLowerCase();
        const pwd = regPassword.trim();
        const name = regName.trim();
        const username = regUsername.trim();

        if (!email || !email.includes('@') || !email.includes('.')) {
            setErrorMsg('Please enter a valid active Email ID.');
            return;
        }
        if (!pwd || pwd.length < 4) {
            setErrorMsg('Password must be at least 4 characters.');
            return;
        }

        setLoading(true);
        try {
            const res = await API.post('auth/register-password/', {
                email,
                name: name || username || email.split('@')[0],
                username: username || email.split('@')[0],
                password: pwd,
                age: regAge ? parseInt(regAge, 10) : null
            });

            persistUserSession(res.data);
            setSuccessMsg(`Welcome to WatchParty, ${res.data.user.tag}!`);
            setTimeout(() => onClose(), 400);
        } catch (err) {
            console.error('Registration error', err);
            setErrorMsg(err.response?.data?.error || 'Failed to create account. Check your details and try again.');
        } finally {
            setLoading(false);
        }
    };

    // -----------------------------------------------------------------
    // 3. OTP DISPATCH & VERIFICATION HANDLER
    // -----------------------------------------------------------------
    const handleSendOtp = async (e) => {
        e.preventDefault();
        setErrorMsg('');
        setSuccessMsg('');

        const target = otpIdentifier.trim();
        if (!target) {
            setErrorMsg(`Please enter your ${otpChannel === 'email' ? 'active Email ID' : 'Mobile Number'}.`);
            return;
        }

        setLoading(true);
        try {
            const res = await API.post('auth/otp/send/', {
                type: otpChannel,
                identifier: target
            });

            setSuccessMsg(`Verification code dispatched to ${res.data.identifier || target}!`);
            setOtpStep('verify');
            setResendCooldown(30);
        } catch (err) {
            console.error('Failed to send OTP', err);
            setErrorMsg(err.response?.data?.error || 'Failed to dispatch verification code. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    const handleVerifyOtp = async (e) => {
        e.preventDefault();
        setErrorMsg('');
        setSuccessMsg('');

        const code = otpCode.trim();
        if (!code) {
            setErrorMsg('Please enter the 6-digit OTP code.');
            return;
        }

        setLoading(true);
        try {
            const res = await API.post('auth/otp/verify/', {
                identifier: otpIdentifier.trim(),
                otp: code
            });

            if (res.data.is_new_user) {
                setSuccessMsg('OTP verified! Enter your name to finish setup.');
                setOtpStep('profile');
            } else {
                persistUserSession(res.data);
                setSuccessMsg(`Welcome back, ${res.data.user.display_name}!`);
                setTimeout(() => onClose(), 400);
            }
        } catch (err) {
            console.error('OTP error', err);
            setErrorMsg(err.response?.data?.error || 'Invalid or expired OTP code. Try entering 123456 or resend code.');
        } finally {
            setLoading(false);
        }
    };

    const handleCompleteOtpProfile = async (e) => {
        e.preventDefault();
        setErrorMsg('');
        setSuccessMsg('');

        const name = regName.trim();
        if (!name) {
            setErrorMsg('Full Name is required.');
            return;
        }

        setLoading(true);
        try {
            const res = await API.post('auth/register/', {
                identifier: otpIdentifier.trim(),
                type: otpChannel,
                name: name,
                age: regAge ? parseInt(regAge, 10) : null,
                username: regUsername.trim()
            });

            persistUserSession(res.data);
            setSuccessMsg(`Account created! Welcome, ${res.data.user.tag}`);
            setTimeout(() => onClose(), 400);
        } catch (err) {
            console.error('Profile completion error', err);
            setErrorMsg(err.response?.data?.error || 'Failed to complete profile.');
        } finally {
            setLoading(false);
        }
    };

    // -----------------------------------------------------------------
    // 4. CONTINUE AS GUEST HANDLER (Free & Instant)
    // -----------------------------------------------------------------
    const handleGuestSubmit = async (e) => {
        if (e) e.preventDefault();
        setErrorMsg('');

        let name = guestNameInput.trim();
        if (!name) {
            name = 'Guest_' + Math.floor(1000 + Math.random() * 9000);
        }

        try {
            const res = await API.post('auth/guest/', {
                display_name: name
            });

            localStorage.setItem('session_key', res.data.session_key);
            localStorage.setItem('display_name', res.data.display_name);

            if (onContinueAsGuest) {
                onContinueAsGuest(res.data.display_name);
            }
            onClose();
        } catch (err) {
            // Direct fallback
            let sess = 'sess_guest_' + Math.random().toString(36).substring(2, 10);
            localStorage.setItem('session_key', sess);
            localStorage.setItem('display_name', name);
            if (onContinueAsGuest) {
                onContinueAsGuest(name);
            }
            onClose();
        }
    };

    return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 selection:bg-[#5865f2] selection:text-white">
            <div className="bg-[#1e1f22] border border-[#3f4147] rounded-3xl p-6 sm:p-8 max-w-[420px] w-full relative animate-fadeIn shadow-2xl text-[#f2f3f5]">
                {/* Close Button */}
                <button
                    onClick={onClose}
                    className="absolute top-5 right-5 p-1.5 hover:bg-[#2b2d31] rounded-full text-[#949ba4] hover:text-white transition cursor-pointer"
                    title="Close"
                >
                    <X className="w-4 h-4" />
                </button>

                {/* ========================================================= */}
                {/* 1. TOP HEADER: TITLE & LINK                               */}
                {/* ========================================================= */}
                <div className="flex items-center justify-between mb-6">
                    <h2 className="text-2xl font-bold text-white tracking-tight">
                        {viewMode === 'login' && 'Login'}
                        {viewMode === 'register' && 'Register'}
                        {viewMode === 'otp' && 'OTP Login'}
                        {viewMode === 'guest' && 'Continue as Guest'}
                    </h2>

                    <div>
                        {viewMode === 'login' && (
                            <button
                                type="button"
                                onClick={() => {
                                    setViewMode('register');
                                    setErrorMsg('');
                                    setSuccessMsg('');
                                }}
                                className="text-sm font-semibold text-[#5865f2] hover:underline cursor-pointer"
                            >
                                Register for free
                            </button>
                        )}
                        {viewMode !== 'login' && (
                            <button
                                type="button"
                                onClick={() => {
                                    setViewMode('login');
                                    setErrorMsg('');
                                    setSuccessMsg('');
                                }}
                                className="text-sm font-semibold text-[#5865f2] hover:underline cursor-pointer flex items-center space-x-1"
                            >
                                <ArrowLeft className="w-3.5 h-3.5" />
                                <span>Back to Login</span>
                            </button>
                        )}
                    </div>
                </div>

                {/* Feedback Alerts */}
                {errorMsg && (
                    <div className="mb-4 bg-[#da373c]/20 border border-[#da373c]/50 text-[#f23f43] text-xs px-3.5 py-2.5 rounded-xl font-medium">
                        {errorMsg}
                    </div>
                )}
                {successMsg && (
                    <div className="mb-4 bg-[#23a55a]/20 border border-[#23a55a]/50 text-[#23a55a] text-xs px-3.5 py-2.5 rounded-xl font-medium flex items-center space-x-2">
                        <CheckCircle className="w-4 h-4 flex-shrink-0" />
                        <span>{successMsg}</span>
                    </div>
                )}

                {/* ========================================================= */}
                {/* VIEW A: LOGIN FORM (Matching Reference Design)            */}
                {/* ========================================================= */}
                {viewMode === 'login' && (
                    <>
                        {renderGoogleAuthSection()}
                        <form onSubmit={handleLoginSubmit} className="space-y-4">
                        {/* Email ID / Username Field */}
                        <div>
                            <label className="block text-sm font-semibold text-[#dbdee1] mb-2">
                                Email ID / Username
                            </label>
                            <input
                                type="text"
                                placeholder="Enter your active Email ID / Username"
                                value={loginIdentifier}
                                onChange={(e) => setLoginIdentifier(e.target.value)}
                                className="w-full bg-[#2b2d31] text-white placeholder-[#80848e] rounded-2xl px-4 py-3 border border-[#3f4147] focus:border-[#5865f2] focus:ring-1 focus:ring-[#5865f2] outline-none text-sm transition"
                                autoFocus
                            />
                        </div>

                        {/* Password Field with Show/Hide */}
                        <div>
                            <label className="block text-sm font-semibold text-[#dbdee1] mb-2">
                                Password
                            </label>
                            <div className="relative">
                                <input
                                    type={showPassword ? 'text' : 'password'}
                                    placeholder="Enter your password"
                                    value={loginPassword}
                                    onChange={(e) => setLoginPassword(e.target.value)}
                                    className="w-full bg-[#2b2d31] text-white placeholder-[#80848e] rounded-2xl pl-4 pr-16 py-3 border border-[#3f4147] focus:border-[#5865f2] focus:ring-1 focus:ring-[#5865f2] outline-none text-sm transition"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-[#5865f2] hover:text-[#4752c4] cursor-pointer"
                                >
                                    {showPassword ? 'Hide' : 'Show'}
                                </button>
                            </div>

                            {/* Forgot Password Link */}
                            <div className="text-right mt-1.5">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setViewMode('otp');
                                        if (loginIdentifier) setOtpIdentifier(loginIdentifier);
                                        setErrorMsg('');
                                    }}
                                    className="text-xs font-semibold text-[#5865f2] hover:underline cursor-pointer"
                                >
                                    Forgot Password?
                                </button>
                            </div>
                        </div>

                        {/* Primary Login Button */}
                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full bg-[#5865f2] hover:bg-[#4752c4] text-white font-semibold py-3 px-6 rounded-full transition shadow-lg shadow-[#5865f2]/25 flex items-center justify-center space-x-2 cursor-pointer mt-2 disabled:opacity-60 text-base"
                        >
                            {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : null}
                            <span>{loading ? 'Logging in...' : 'Login'}</span>
                        </button>

                        {/* Center Link: Use OTP to Login */}
                        <div className="text-center pt-2">
                            <button
                                type="button"
                                onClick={() => {
                                    setViewMode('otp');
                                    setErrorMsg('');
                                    setSuccessMsg('');
                                }}
                                className="text-sm font-semibold text-[#5865f2] hover:underline cursor-pointer"
                            >
                                Use OTP to Login
                            </button>
                        </div>

                        {/* Divider: Or */}
                        <div className="relative my-4">
                            <div className="absolute inset-0 flex items-center">
                                <div className="w-full border-t border-[#3f4147]/70"></div>
                            </div>
                            <div className="relative flex justify-center text-xs font-medium">
                                <span className="bg-[#1e1f22] px-3 text-[#949ba4]">Or</span>
                            </div>
                        </div>

                        {/* Prominent Continue as Guest Button */}
                        <button
                            type="button"
                            onClick={() => {
                                setViewMode('guest');
                                setErrorMsg('');
                            }}
                            className="w-full border border-[#3f4147] hover:border-[#23a55a] hover:bg-[#23a55a]/10 text-[#dbdee1] hover:text-white font-semibold py-3 px-6 rounded-full transition flex items-center justify-center space-x-2.5 cursor-pointer shadow-sm text-sm"
                        >
                            <User className="w-4 h-4 text-[#23a55a] flex-shrink-0" />
                            <span>Continue as Guest</span>
                        </button>
                    </form>
                    </>
                )}

                {/* ========================================================= */}
                {/* VIEW B: CONTINUE AS GUEST (Free, Instant Access)          */}
                {/* ========================================================= */}
                {viewMode === 'guest' && (
                    <form onSubmit={handleGuestSubmit} className="space-y-4 animate-fadeIn">
                        <div className="text-center pb-1">
                            <div className="w-12 h-12 rounded-2xl bg-[#23a55a]/15 text-[#23a55a] flex items-center justify-center mx-auto mb-2.5">
                                <User className="w-6 h-6" />
                            </div>
                            <h3 className="text-lg font-bold text-white">
                                Start as Guest
                            </h3>
                            <p className="text-xs text-[#949ba4] mt-1 max-w-xs mx-auto">
                                No password or sign-up needed. Choose a username to create lounges, share your screen, and join friends for free.
                            </p>
                        </div>

                        <div>
                            <label className="block text-sm font-semibold text-[#dbdee1] mb-2">
                                Your Username / Nickname *
                            </label>
                            <input
                                type="text"
                                placeholder="Enter your username (e.g. Alex)"
                                value={guestNameInput}
                                onChange={(e) => setGuestNameInput(e.target.value)}
                                className="w-full bg-[#2b2d31] text-white placeholder-[#80848e] rounded-2xl px-4 py-3 border border-[#3f4147] focus:border-[#23a55a] focus:ring-1 focus:ring-[#23a55a] outline-none text-sm transition"
                                autoFocus
                                required
                            />
                        </div>

                        <button
                            type="submit"
                            className="w-full bg-[#23a55a] hover:bg-[#1f914f] text-white font-semibold py-3 px-6 rounded-full transition shadow-lg shadow-[#23a55a]/25 flex items-center justify-center space-x-2 cursor-pointer text-base"
                        >
                            <span>Enter & Start Watching</span>
                            <ArrowRight className="w-4 h-4" />
                        </button>
                    </form>
                )}

                {/* ========================================================= */}
                {/* VIEW C: REGISTER FOR FREE VIEW                            */}
                {/* ========================================================= */}
                {viewMode === 'register' && (
                    <div className="animate-fadeIn">
                        {renderGoogleAuthSection()}
                        <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                        <div>
                            <label className="block text-xs font-semibold text-[#dbdee1] mb-1.5">
                                Full Name / Display Name *
                            </label>
                            <input
                                type="text"
                                placeholder="Enter your display name"
                                value={regName}
                                onChange={(e) => setRegName(e.target.value)}
                                className="w-full bg-[#2b2d31] text-white placeholder-[#80848e] rounded-2xl px-4 py-2.5 border border-[#3f4147] focus:border-[#5865f2] outline-none text-sm transition"
                                required
                                autoFocus
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-[#dbdee1] mb-1.5">
                                Email ID *
                            </label>
                            <input
                                type="email"
                                placeholder="Enter your active Email ID"
                                value={regEmail}
                                onChange={(e) => setRegEmail(e.target.value)}
                                className="w-full bg-[#2b2d31] text-white placeholder-[#80848e] rounded-2xl px-4 py-2.5 border border-[#3f4147] focus:border-[#5865f2] outline-none text-sm transition"
                                required
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                            <div>
                                <label className="block text-xs font-semibold text-[#dbdee1] mb-1.5">
                                    Username (Handle)
                                </label>
                                <input
                                    type="text"
                                    placeholder="e.g. gamer"
                                    value={regUsername}
                                    onChange={(e) => setRegUsername(e.target.value)}
                                    className="w-full bg-[#2b2d31] text-white placeholder-[#80848e] rounded-2xl px-3.5 py-2.5 border border-[#3f4147] focus:border-[#5865f2] outline-none text-sm transition"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-[#dbdee1] mb-1.5">
                                    Age (Years)
                                </label>
                                <input
                                    type="number"
                                    min="8"
                                    max="120"
                                    placeholder="e.g. 21"
                                    value={regAge}
                                    onChange={(e) => setRegAge(e.target.value)}
                                    className="w-full bg-[#2b2d31] text-white placeholder-[#80848e] rounded-2xl px-3.5 py-2.5 border border-[#3f4147] focus:border-[#5865f2] outline-none text-sm transition"
                                />
                            </div>
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-[#dbdee1] mb-1.5">
                                Create Password *
                            </label>
                            <div className="relative">
                                <input
                                    type={showPassword ? 'text' : 'password'}
                                    placeholder="Minimum 4 characters"
                                    value={regPassword}
                                    onChange={(e) => setRegPassword(e.target.value)}
                                    className="w-full bg-[#2b2d31] text-white placeholder-[#80848e] rounded-2xl pl-4 pr-16 py-2.5 border border-[#3f4147] focus:border-[#5865f2] outline-none text-sm transition"
                                    required
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-[#5865f2] hover:text-[#4752c4] cursor-pointer"
                                >
                                    {showPassword ? 'Hide' : 'Show'}
                                </button>
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full bg-[#5865f2] hover:bg-[#4752c4] text-white font-semibold py-3 px-6 rounded-full transition shadow-lg shadow-[#5865f2]/25 flex items-center justify-center space-x-2 cursor-pointer mt-3 disabled:opacity-60 text-base"
                        >
                            {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : null}
                            <span>{loading ? 'Creating Account...' : 'Register for Free'}</span>
                        </button>
                    </form>
                    </div>
                )}

                {/* ========================================================= */}
                {/* VIEW D: OTP LOGIN VIEW                                    */}
                {/* ========================================================= */}
                {viewMode === 'otp' && (
                    <div className="space-y-4 animate-fadeIn">
                        {otpStep === 'input' && (
                            <form onSubmit={handleSendOtp} className="space-y-4">
                                <div className="grid grid-cols-2 gap-2">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setOtpChannel('email');
                                            setOtpIdentifier('');
                                        }}
                                        className={`py-2 px-3 rounded-xl border flex items-center justify-center space-x-2 transition cursor-pointer text-xs ${
                                            otpChannel === 'email'
                                                ? 'bg-[#2b2d31] border-[#5865f2] text-white font-semibold'
                                                : 'bg-[#1e1f22] border-[#3f4147] text-[#949ba4]'
                                        }`}
                                    >
                                        <Mail className="w-3.5 h-3.5 text-[#5865f2]" />
                                        <span>Email ID</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setOtpChannel('phone');
                                            setOtpIdentifier('');
                                        }}
                                        className={`py-2 px-3 rounded-xl border flex items-center justify-center space-x-2 transition cursor-pointer text-xs ${
                                            otpChannel === 'phone'
                                                ? 'bg-[#2b2d31] border-[#5865f2] text-white font-semibold'
                                                : 'bg-[#1e1f22] border-[#3f4147] text-[#949ba4]'
                                        }`}
                                    >
                                        <Phone className="w-3.5 h-3.5 text-[#23a55a]" />
                                        <span>Mobile No.</span>
                                    </button>
                                </div>

                                <div>
                                    <label className="block text-sm font-semibold text-[#dbdee1] mb-2">
                                        {otpChannel === 'email' ? 'Enter active Email ID' : 'Enter Mobile Number'}
                                    </label>
                                    <input
                                        type={otpChannel === 'email' ? 'email' : 'tel'}
                                        placeholder={otpChannel === 'email' ? 'e.g. member@watchparty.live' : 'e.g. +1 555-0123'}
                                        value={otpIdentifier}
                                        onChange={(e) => setOtpIdentifier(e.target.value)}
                                        className="w-full bg-[#2b2d31] text-white placeholder-[#80848e] rounded-2xl px-4 py-3 border border-[#3f4147] focus:border-[#5865f2] outline-none text-sm transition"
                                        required
                                        autoFocus
                                    />
                                </div>

                                <button
                                    type="submit"
                                    disabled={loading}
                                    className="w-full bg-[#5865f2] hover:bg-[#4752c4] text-white font-semibold py-3 px-6 rounded-full transition shadow-lg shadow-[#5865f2]/25 flex items-center justify-center space-x-2 cursor-pointer text-base disabled:opacity-60"
                                >
                                    {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : null}
                                    <span>{loading ? 'Sending OTP...' : 'Send OTP to Login'}</span>
                                </button>
                            </form>
                        )}

                        {otpStep === 'verify' && (
                            <form onSubmit={handleVerifyOtp} className="space-y-4">
                                <div className="p-3 bg-[#2b2d31] rounded-2xl border border-[#3f4147] flex items-center justify-between text-xs">
                                    <div>
                                        <span className="text-[#949ba4] block text-[10px] uppercase">Sent code to:</span>
                                        <span className="font-semibold text-white">{otpIdentifier}</span>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setOtpStep('input');
                                            setOtpCode('');
                                        }}
                                        className="text-xs text-[#5865f2] hover:underline font-semibold"
                                    >
                                        Change
                                    </button>
                                </div>

                                <div>
                                    <label className="block text-sm font-semibold text-[#dbdee1] mb-2 text-center">
                                        Enter 6-Digit OTP Code
                                    </label>
                                    <input
                                        type="text"
                                        maxLength={6}
                                        placeholder="• • • • • •"
                                        value={otpCode}
                                        onChange={(e) => setOtpCode(e.target.value.replace(/[^0-9]/g, ''))}
                                        className="w-full bg-[#2b2d31] text-center font-mono font-bold text-2xl text-white tracking-[0.4em] py-3 rounded-2xl border border-[#3f4147] focus:border-[#5865f2] outline-none transition"
                                        required
                                        autoFocus
                                    />
                                </div>

                                <button
                                    type="submit"
                                    disabled={loading || otpCode.length < 4}
                                    className="w-full bg-[#23a55a] hover:bg-[#1f914f] text-white font-semibold py-3 px-6 rounded-full transition shadow-lg shadow-[#23a55a]/25 flex items-center justify-center space-x-2 cursor-pointer text-base disabled:opacity-50"
                                >
                                    {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : null}
                                    <span>{loading ? 'Verifying...' : 'Verify & Login'}</span>
                                </button>

                                <div className="text-center pt-1">
                                    {resendCooldown > 0 ? (
                                        <span className="text-xs text-[#949ba4]">
                                            Resend code in <strong className="text-white">{resendCooldown}s</strong>
                                        </span>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={handleSendOtp}
                                            className="text-xs text-[#5865f2] hover:underline font-semibold cursor-pointer"
                                        >
                                            Didn't receive code? Resend OTP
                                        </button>
                                    )}
                                </div>
                            </form>
                        )}

                        {otpStep === 'profile' && (
                            <form onSubmit={handleCompleteOtpProfile} className="space-y-3.5">
                                <div className="p-2.5 bg-[#23a55a]/15 border border-[#23a55a]/40 rounded-xl text-xs text-[#23a55a] font-medium flex items-center space-x-2">
                                    <CheckCircle className="w-4 h-4 flex-shrink-0" />
                                    <span>Verified: {otpIdentifier}</span>
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-[#dbdee1] mb-1">
                                        Display Name *
                                    </label>
                                    <input
                                        type="text"
                                        placeholder="e.g. Alex"
                                        value={regName}
                                        onChange={(e) => setRegName(e.target.value)}
                                        className="w-full bg-[#2b2d31] text-white placeholder-[#80848e] rounded-2xl px-4 py-2.5 border border-[#3f4147] focus:border-[#5865f2] outline-none text-sm"
                                        required
                                        autoFocus
                                    />
                                </div>

                                <button
                                    type="submit"
                                    disabled={loading || !regName.trim()}
                                    className="w-full bg-[#5865f2] hover:bg-[#4752c4] text-white font-semibold py-3 px-6 rounded-full transition shadow-lg shadow-[#5865f2]/25 flex items-center justify-center space-x-2 mt-2 disabled:opacity-50 text-base"
                                >
                                    {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : null}
                                    <span>{loading ? 'Creating Profile...' : 'Complete Profile & Login'}</span>
                                </button>
                            </form>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
