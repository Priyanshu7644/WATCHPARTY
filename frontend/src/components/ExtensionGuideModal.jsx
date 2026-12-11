import React, { useState } from 'react';
import {
    Download,
    Check,
    Copy,
    X,
    ChevronLeft,
    ChevronRight,
    Sparkles,
    ShieldCheck,
    FolderArchive,
    FolderOpen,
    ToggleRight,
    ExternalLink,
    RefreshCw
} from 'lucide-react';

export default function ExtensionGuideModal({
    isOpen,
    onClose,
    onSkip,
    hasExtension,
    onCheckNow
}) {
    const [currentStep, setCurrentStep] = useState(0);
    const [copiedUrl, setCopiedUrl] = useState(null);
    const [isChecking, setIsChecking] = useState(false);

    if (!isOpen) return null;

    const copyToClipboard = (text, type) => {
        navigator.clipboard.writeText(text);
        setCopiedUrl(type);
        setTimeout(() => setCopiedUrl(null), 2500);
    };

    const handleCheckNow = () => {
        setIsChecking(true);
        if (onCheckNow) onCheckNow();
        setTimeout(() => setIsChecking(false), 1200);
    };

    return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-xs z-50 flex items-center justify-center p-4">
            <div className="bg-[#313338] border border-[#3f4147] rounded-2xl p-6 sm:p-7 max-w-xl w-full relative animate-fadeIn shadow-2xl flex flex-col max-h-[92vh] overflow-y-auto">
                {/* Header */}
                <div className="flex items-start justify-between pb-4 border-b border-[#3f4147]/60 mb-5">
                    <div className="flex items-center space-x-3">
                        <div className="w-10 h-10 rounded-xl bg-[#5865f2]/20 border border-[#5865f2]/40 flex items-center justify-center flex-shrink-0">
                            <Sparkles className="w-5 h-5 text-[#5865f2]" />
                        </div>
                        <div>
                            <div className="flex items-center space-x-2">
                                <h3 className="font-bold text-base sm:text-lg text-white">
                                    WatchParty Remote Control Helper
                                </h3>
                                <span className="bg-[#5865f2]/20 text-[#5865f2] text-[10px] font-bold px-2 py-0.5 rounded-full border border-[#5865f2]/30">
                                    Optional
                                </span>
                            </div>
                            <p className="text-xs text-[#949ba4]">
                                Allows viewers with granted control to play, pause & seek videos in your shared tabs.
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-1.5 hover:bg-[#35373c] rounded-lg text-[#949ba4] hover:text-white transition cursor-pointer"
                        title="Close"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Already Installed Success Banner */}
                {hasExtension && (
                    <div className="mb-4 p-3 bg-[#23a55a]/15 border border-[#23a55a]/50 rounded-xl flex items-center justify-between animate-fadeIn">
                        <div className="flex items-center space-x-2 text-xs text-[#23a55a] font-medium">
                            <ShieldCheck className="w-4 h-4 flex-shrink-0" />
                            <span>Extension detected and connected! Remote control is active.</span>
                        </div>
                        <button
                            onClick={onClose}
                            className="text-xs font-semibold bg-[#23a55a] text-white px-3 py-1 rounded-md shadow hover:bg-[#1f914f] transition"
                        >
                            Got It
                        </button>
                    </div>
                )}

                {/* Step Progress Indicators */}
                <div className="grid grid-cols-3 gap-2 mb-6">
                    {[
                        { title: '1. Download', subtitle: 'Get .zip package' },
                        { title: '2. Extensions', subtitle: 'Developer mode' },
                        { title: '3. Load Unpacked', subtitle: 'Ready in 1 click' },
                    ].map((step, idx) => (
                        <button
                            key={idx}
                            onClick={() => setCurrentStep(idx)}
                            className={`p-2 rounded-lg text-left transition cursor-pointer border ${
                                currentStep === idx
                                    ? 'bg-[#5865f2]/20 border-[#5865f2] text-white'
                                    : currentStep > idx
                                    ? 'bg-[#2b2d31] border-[#23a55a]/40 text-[#23a55a]'
                                    : 'bg-[#2b2d31]/60 border-transparent text-[#949ba4] hover:bg-[#2b2d31]'
                            }`}
                        >
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-bold">{step.title}</span>
                                {currentStep > idx && <Check className="w-3.5 h-3.5 text-[#23a55a]" />}
                            </div>
                            <span className="text-[10px] text-[#949ba4] block mt-0.5 truncate">{step.subtitle}</span>
                        </button>
                    ))}
                </div>

                {/* Carousel Content Body */}
                <div className="flex-1 min-h-[220px]">
                    {/* STEP 1: Download & Unzip */}
                    {currentStep === 0 && (
                        <div className="space-y-4 animate-fadeIn">
                            {/* SVG Illustration */}
                            <div className="w-full h-28 bg-[#1e1f22] rounded-xl border border-[#3f4147]/60 flex items-center justify-center p-3 relative overflow-hidden">
                                <svg className="w-full h-full max-w-sm" viewBox="0 0 320 90" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    {/* Browser box */}
                                    <rect x="20" y="10" width="120" height="70" rx="8" fill="#2B2D31" stroke="#3F4147" strokeWidth="2"/>
                                    <circle cx="35" cy="22" r="3" fill="#DA373C"/>
                                    <circle cx="45" cy="22" r="3" fill="#F0B232"/>
                                    <circle cx="55" cy="22" r="3" fill="#23A55A"/>
                                    <rect x="32" y="34" width="96" height="36" rx="4" fill="#1E1F22"/>
                                    <path d="M80 42v16m0 0l-4-4m4 4l4-4" stroke="#5865F2" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>

                                    {/* Arrow */}
                                    <path d="M155 45h25m0 0l-5-5m5 5l-5 5" stroke="#949BA4" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>

                                    {/* Unzipped Folder box */}
                                    <rect x="195" y="10" width="105" height="70" rx="8" fill="#2B2D31" stroke="#5865F2" strokeWidth="2"/>
                                    <path d="M210 28h22l6 6h42c3 0 5 2 5 5v26c0 3-2 5-5 5h-68c-3 0-5-2-5-5v-37z" fill="#5865F2" fillOpacity="0.2" stroke="#5865F2" strokeWidth="1.5"/>
                                    <text x="247" y="58" fill="#DBDEE1" fontSize="9" fontWeight="bold" textAnchor="middle">watchparty-remote</text>
                                </svg>
                            </div>

                            <div>
                                <h4 className="text-sm font-semibold text-white mb-1">
                                    Step 1: Download the Bridge Extension package
                                </h4>
                                <p className="text-xs text-[#dbdee1] leading-relaxed">
                                    Download the lightweight extension archive and unzip it anywhere on your computer (for example, in your Downloads or Documents folder).
                                </p>
                            </div>

                            <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-1">
                                <a
                                    href="/watchparty-remote-extension.zip"
                                    download="watchparty-remote-extension.zip"
                                    className="w-full sm:w-auto flex-1 bg-[#5865f2] hover:bg-[#4752c4] text-white text-xs font-semibold py-2.5 px-4 rounded-xl flex items-center justify-center space-x-2 transition shadow-md cursor-pointer"
                                >
                                    <Download className="w-4 h-4" />
                                    <span>Download Extension (.zip)</span>
                                </a>
                                <div className="text-[11px] text-[#949ba4] bg-[#2b2d31] px-3 py-2 rounded-xl border border-[#3f4147]/60 flex items-center space-x-1.5 w-full sm:w-auto">
                                    <FolderArchive className="w-3.5 h-3.5 text-[#f0b232] flex-shrink-0" />
                                    <span>Right-click &gt; "Extract All"</span>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* STEP 2: Open Extensions & Enable Developer Mode */}
                    {currentStep === 1 && (
                        <div className="space-y-4 animate-fadeIn">
                            {/* SVG Illustration */}
                            <div className="w-full h-28 bg-[#1e1f22] rounded-xl border border-[#3f4147]/60 flex items-center justify-center p-3 relative overflow-hidden">
                                <svg className="w-full h-full max-w-sm" viewBox="0 0 320 90" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    {/* Browser address bar */}
                                    <rect x="20" y="14" width="280" height="28" rx="6" fill="#2B2D31" stroke="#3F4147" strokeWidth="1.5"/>
                                    <text x="35" y="32" fill="#949BA4" fontSize="11" fontFamily="monospace">chrome://extensions</text>

                                    {/* Toggle Switch */}
                                    <rect x="235" y="52" width="60" height="24" rx="12" fill="#5865F2"/>
                                    <circle cx="283" cy="64" r="9" fill="white"/>
                                    <text x="145" y="68" fill="#DBDEE1" fontSize="11" fontWeight="bold">Developer mode</text>
                                    <circle cx="20" cy="64" r="8" fill="#5865F2" fillOpacity="0.2"/>
                                    <path d="M16 64l3 3 5-5" stroke="#5865F2" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                                </svg>
                            </div>

                            <div>
                                <h4 className="text-sm font-semibold text-white mb-1">
                                    Step 2: Open Extensions & turn ON "Developer mode"
                                </h4>
                                <p className="text-xs text-[#dbdee1] leading-relaxed">
                                    Chrome and Edge security policies prevent web pages from opening internal URLs directly. Copy the link below and paste it into a new browser tab, then toggle <strong>Developer mode</strong> in the top-right corner.
                                </p>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                                <button
                                    onClick={() => copyToClipboard('chrome://extensions', 'chrome')}
                                    className="bg-[#2b2d31] hover:bg-[#35373c] border border-[#3f4147] text-white p-2.5 rounded-xl text-xs flex items-center justify-between transition cursor-pointer"
                                >
                                    <span className="font-mono text-[#5865f2] font-semibold">chrome://extensions</span>
                                    {copiedUrl === 'chrome' ? (
                                        <span className="text-[#23a55a] font-bold text-[11px] flex items-center space-x-1">
                                            <Check className="w-3.5 h-3.5" />
                                            <span>Copied!</span>
                                        </span>
                                    ) : (
                                        <Copy className="w-3.5 h-3.5 text-[#949ba4]" />
                                    )}
                                </button>

                                <button
                                    onClick={() => copyToClipboard('edge://extensions', 'edge')}
                                    className="bg-[#2b2d31] hover:bg-[#35373c] border border-[#3f4147] text-white p-2.5 rounded-xl text-xs flex items-center justify-between transition cursor-pointer"
                                >
                                    <span className="font-mono text-[#23a55a] font-semibold">edge://extensions</span>
                                    {copiedUrl === 'edge' ? (
                                        <span className="text-[#23a55a] font-bold text-[11px] flex items-center space-x-1">
                                            <Check className="w-3.5 h-3.5" />
                                            <span>Copied!</span>
                                        </span>
                                    ) : (
                                        <Copy className="w-3.5 h-3.5 text-[#949ba4]" />
                                    )}
                                </button>
                            </div>
                        </div>
                    )}

                    {/* STEP 3: Load Unpacked & Connect */}
                    {currentStep === 2 && (
                        <div className="space-y-4 animate-fadeIn">
                            {/* SVG Illustration */}
                            <div className="w-full h-28 bg-[#1e1f22] rounded-xl border border-[#3f4147]/60 flex items-center justify-center p-3 relative overflow-hidden">
                                <svg className="w-full h-full max-w-sm" viewBox="0 0 320 90" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    {/* Load unpacked button */}
                                    <rect x="20" y="25" width="115" height="38" rx="8" fill="#5865F2"/>
                                    <text x="77" y="48" fill="white" fontSize="11" fontWeight="bold" textAnchor="middle">Load unpacked</text>

                                    {/* Arrow */}
                                    <path d="M150 44h20m0 0l-4-4m4 4l-4 4" stroke="#949BA4" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>

                                    {/* Folder select */}
                                    <rect x="185" y="16" width="115" height="56" rx="8" fill="#2B2D31" stroke="#23A55A" strokeWidth="1.5"/>
                                    <path d="M198 32h16l4 4h30c2 0 4 2 4 4v16c0 2-2 4-4 4h-50c-2 0-4-2-4-4v-24z" fill="#23A55A" fillOpacity="0.2" stroke="#23A55A" strokeWidth="1.2"/>
                                    <text x="242" y="58" fill="#23A55A" fontSize="9" fontWeight="bold" textAnchor="middle">watchparty-remote</text>
                                </svg>
                            </div>

                            <div>
                                <h4 className="text-sm font-semibold text-white mb-1">
                                    Step 3: Click "Load unpacked" & choose the folder
                                </h4>
                                <p className="text-xs text-[#dbdee1] leading-relaxed">
                                    In the Extensions tab, click <strong>"Load unpacked"</strong> in the top-left, select the extracted <code>watchparty-remote-extension</code> folder, and return to this WatchParty window.
                                </p>
                            </div>

                            <div className="p-3 bg-[#1e1f22] border border-[#3f4147]/60 rounded-xl flex items-center justify-between">
                                <div className="flex items-center space-x-2">
                                    <div className={`w-3 h-3 rounded-full ${hasExtension ? 'bg-[#23a55a]' : 'bg-[#f0b232] animate-pulse'}`}></div>
                                    <span className="text-xs font-medium text-white">
                                        Status: {hasExtension ? 'Extension Connected & Ready!' : 'Waiting for Extension...'}
                                    </span>
                                </div>
                                <button
                                    onClick={handleCheckNow}
                                    disabled={isChecking}
                                    className="bg-[#2b2d31] hover:bg-[#35373c] text-[#dbdee1] text-xs font-semibold px-3 py-1.5 rounded-lg border border-[#3f4147] transition flex items-center space-x-1.5 cursor-pointer"
                                >
                                    <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin text-[#5865f2]' : ''}`} />
                                    <span>{isChecking ? 'Checking...' : 'Check Connection'}</span>
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer Navigation Bar */}
                <div className="pt-4 mt-6 border-t border-[#3f4147]/60 flex items-center justify-between">
                    <button
                        onClick={onSkip}
                        className="text-xs text-[#949ba4] hover:text-white transition font-medium cursor-pointer px-2 py-1"
                    >
                        Skip & Share Screen Directly
                    </button>

                    <div className="flex items-center space-x-2">
                        <button
                            onClick={() => setCurrentStep(prev => Math.max(0, prev - 1))}
                            disabled={currentStep === 0}
                            className="px-3 py-1.5 bg-[#2b2d31] hover:bg-[#35373c] disabled:opacity-40 text-[#dbdee1] rounded-lg text-xs font-medium transition cursor-pointer border border-[#3f4147]/60 flex items-center space-x-1"
                        >
                            <ChevronLeft className="w-3.5 h-3.5" />
                            <span>Previous</span>
                        </button>

                        {currentStep < 2 ? (
                            <button
                                onClick={() => setCurrentStep(prev => Math.min(2, prev + 1))}
                                className="px-4 py-1.5 bg-[#5865f2] hover:bg-[#4752c4] text-white rounded-lg text-xs font-semibold transition cursor-pointer flex items-center space-x-1 shadow"
                            >
                                <span>Next</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                        ) : (
                            <button
                                onClick={hasExtension ? onClose : handleCheckNow}
                                className="px-4 py-1.5 bg-[#23a55a] hover:bg-[#1f914f] text-white rounded-lg text-xs font-semibold transition cursor-pointer flex items-center space-x-1 shadow"
                            >
                                <Check className="w-3.5 h-3.5" />
                                <span>{hasExtension ? 'Done' : "I've Installed It — Check"}</span>
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
