import React, { useState, useEffect, useRef } from 'react';
import {
  Monitor,
  Link2,
  Share2,
  Radio,
  Maximize2,
  Minimize2,
  MousePointer,
  Keyboard,
  Clipboard,
  Copy,
  Check,
  Eye,
  EyeOff,
  Smartphone,
  Sliders,
  ShieldAlert,
  Play,
  Square,
  AppWindow,
  Layers,
  Touchpad,
  CornerDownLeft,
  Delete,
} from 'lucide-react';
import {
  CaptureSurface,
  PeerInfo,
  RemoteInputEvent,
  StreamQualityConfig,
  StreamStats,
} from '../types/remote';
import { webrtcManager } from '../services/webrtc';

interface RemoteSessionViewProps {
  mode: 'connect' | 'host' | 'sessions';
  config: StreamQualityConfig;
  onUpdateConfig: (next: StreamQualityConfig) => void;
  stats: StreamStats;
  role: 'host' | 'client';
  roomId: string;
  hostPin: string;
  onChangeHostPin: (pin: string) => void;
  captureSurface: CaptureSurface;
  onChangeCaptureSurface: (surface: CaptureSurface) => void;
  isHosting: boolean;
  hasRemoteStream: boolean;
  isPeerConnected: boolean;
  peers: PeerInfo[];
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  remoteCursor: { x: number; y: number } | null;
  lastRemoteInputLabel: string | null;
  connectionError: string | null;
  displayMediaSupported: boolean;
  onStartHosting: () => void;
  onStopHosting: () => void;
  onJoinRoom: (roomId: string, pin: string) => void;
  onDisconnect: () => void;
  onOpenSettings: () => void;
}

export const RemoteSessionView: React.FC<RemoteSessionViewProps> = ({
  mode,
  config,
  onUpdateConfig,
  stats,
  role,
  roomId,
  hostPin,
  onChangeHostPin,
  captureSurface,
  onChangeCaptureSurface,
  isHosting,
  hasRemoteStream,
  isPeerConnected,
  peers,
  localStream,
  remoteStream,
  remoteCursor,
  lastRemoteInputLabel,
  connectionError,
  displayMediaSupported,
  onStartHosting,
  onStopHosting,
  onJoinRoom,
  onDisconnect,
  onOpenSettings,
}) => {
  const [joinRoomInput, setJoinRoomInput] = useState(roomId);
  const [joinPinInput, setJoinPinInput] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);

  // Mobile / Android touch & trackpad state
  const [touchpadMode, setTouchpadMode] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [mobileTextInput, setMobileTextInput] = useState('');
  const [touchFeedback, setTouchFeedback] = useState<{ x: number; y: number; label: string } | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Virtual cursor position for relative touchpad mode
  const virtualPosRef = useRef<{ x: number; y: number }>({ x: 0.5, y: 0.5 });
  const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const lastTapTimeRef = useRef<number>(0);
  const lastTouchAtRef = useRef<number>(0);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setJoinRoomInput(roomId);
  }, [roomId]);

  useEffect(() => {
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = localStream || null;
      if (localStream) localVideoRef.current.play().catch(() => {});
    }
  }, [localStream, isHosting, role]);

  useEffect(() => {
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStream || null;
      if (remoteStream) remoteVideoRef.current.play().catch(() => {});
    }
  }, [remoteStream, hasRemoteStream, role]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Forward physical desktop keyboard events when client is viewing stream and focused on viewport
  const handleViewportKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (role !== 'client' || !hasRemoteStream || !config.allowControl) return;
    if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
    e.preventDefault();
    webrtcManager.sendInput({
      type: 'keydown',
      key: e.key,
      code: e.code,
      altKey: e.altKey,
      ctrlKey: e.ctrlKey,
      shiftKey: e.shiftKey,
      metaKey: e.metaKey,
    });
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (role !== 'client' || !hasRemoteStream || !config.allowControl) return;
    if (Date.now() - lastTouchAtRef.current < 600) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    virtualPosRef.current = { x, y };
    webrtcManager.sendInput({ type: 'mousemove', x, y });
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (role !== 'client' || !hasRemoteStream || !config.allowControl) return;
    if (Date.now() - lastTouchAtRef.current < 600) return;
    e.currentTarget.focus();
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    webrtcManager.sendInput({ type: 'mousedown', button: e.button, x, y });
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (role !== 'client' || !hasRemoteStream || !config.allowControl) return;
    webrtcManager.sendInput({ type: 'wheel', deltaY: e.deltaY });
  };

  // Android / Touch-to-Mouse Gestures on Video Surface
  const showGestureHint = (x: number, y: number, label: string) => {
    setTouchFeedback({ x, y, label });
    setTimeout(() => setTouchFeedback(null), 900);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    lastTouchAtRef.current = Date.now();
    if (role !== 'client' || !hasRemoteStream || !config.allowControl) return;
    const touch = e.touches[0];
    if (!touch) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const normX = Math.min(1, Math.max(0, (touch.clientX - rect.left) / rect.width));
    const normY = Math.min(1, Math.max(0, (touch.clientY - rect.top) / rect.height));

    touchStartRef.current = { x: normX, y: normY, time: Date.now() };
    webrtcManager.sendInput({ type: 'mousemove', x: normX, y: normY });

    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = setTimeout(() => {
      // Long press -> Right click
      webrtcManager.sendInput({ type: 'mousedown', button: 2, x: normX, y: normY });
      showGestureHint(normX, normY, 'Right Click');
    }, 550);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (role !== 'client' || !hasRemoteStream || !config.allowControl) return;
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    const touch = e.touches[0];
    if (!touch) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const normX = Math.min(1, Math.max(0, (touch.clientX - rect.left) / rect.width));
    const normY = Math.min(1, Math.max(0, (touch.clientY - rect.top) / rect.height));
    virtualPosRef.current = { x: normX, y: normY };
    webrtcManager.sendInput({ type: 'mousemove', x: normX, y: normY });
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    lastTouchAtRef.current = Date.now();
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    if (role !== 'client' || !hasRemoteStream || !config.allowControl) return;
    const start = touchStartRef.current;
    if (!start) return;

    const elapsed = Date.now() - start.time;
    if (elapsed < 350) {
      const now = Date.now();
      if (now - lastTapTimeRef.current < 320) {
        webrtcManager.sendInput({ type: 'dblclick', button: 0, x: start.x, y: start.y });
        showGestureHint(start.x, start.y, 'Double Tap');
      } else {
        webrtcManager.sendInput({ type: 'mousedown', button: 0, x: start.x, y: start.y });
        showGestureHint(start.x, start.y, 'Tap Click');
      }
      lastTapTimeRef.current = now;
    }
    touchStartRef.current = null;
  };

  // Virtual Trackpad Relative Movement
  const trackpadLastRef = useRef<{ x: number; y: number } | null>(null);
  const handleTrackpadMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (role !== 'client' || !hasRemoteStream || !config.allowControl) return;
    const touch = e.touches[0];
    if (!touch) return;
    if (!trackpadLastRef.current) {
      trackpadLastRef.current = { x: touch.clientX, y: touch.clientY };
      return;
    }
    const dx = (touch.clientX - trackpadLastRef.current.x) / 360;
    const dy = (touch.clientY - trackpadLastRef.current.y) / 220;
    trackpadLastRef.current = { x: touch.clientX, y: touch.clientY };

    const nextX = Math.min(1, Math.max(0, virtualPosRef.current.x + dx));
    const nextY = Math.min(1, Math.max(0, virtualPosRef.current.y + dy));
    virtualPosRef.current = { x: nextX, y: nextY };
    webrtcManager.sendInput({ type: 'mousemove', x: nextX, y: nextY });
  };

  const handleSendMobileText = (e: React.FormEvent) => {
    e.preventDefault();
    if (role !== 'client' || !hasRemoteStream || !config.allowControl) return;
    if (!mobileTextInput) return;
    webrtcManager.sendInput({ type: 'text', text: mobileTextInput });
    setMobileTextInput('');
  };

  const toggleFullscreen = () => {
    if (!viewportRef.current) return;
    if (!document.fullscreenElement) {
      viewportRef.current.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  const handleCopyInvite = () => {
    const url = `${window.location.origin}${window.location.pathname}?room=${roomId}&role=client`;
    navigator.clipboard.writeText(url).then(() => {
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2000);
    }).catch(() => {});
  };

  const handleConnectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinRoomInput.trim()) return;
    onJoinRoom(joinRoomInput.trim().toUpperCase(), joinPinInput.trim());
  };

  const sendSpecialKey = (label: string, key: string, code: string, ctrlKey = false) => {
    if (role !== 'client' || !hasRemoteStream || !config.allowControl) return;
    webrtcManager.sendInput({ type: 'keydown', key, code, ctrlKey });
    webrtcManager.sendData('session_command', { command: label, code });
  };

  return (
    <div className="space-y-5">
      {/* Top Controls Strip depending on active sub-view */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Host or Connect Control Card */}
        <div className="lg:col-span-8 aero-glass rounded-2xl p-5 space-y-4">
          {mode === 'connect' || (mode === 'sessions' && role === 'client') ? (
            <form onSubmit={handleConnectSubmit} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-white flex items-center gap-2">
                    <Link2 className="w-4 h-4 text-cyan-400" />
                    <span>Connect to Remote PC</span>
                  </h2>
                  <p className="text-xs text-slate-400">
                    Enter the Room ID and optional PIN provided by the Host workstation.
                  </p>
                </div>
                {isPeerConnected && (
                  <button
                    type="button"
                    onClick={onDisconnect}
                    className="px-3 py-1.5 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-300 hover:bg-rose-500/30 text-xs font-semibold"
                  >
                    Disconnect
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-5">
                  <label className="block text-[11px] text-slate-400 mb-1">Room ID</label>
                  <input
                    type="text"
                    value={joinRoomInput}
                    onChange={(e) => setJoinRoomInput(e.target.value.toUpperCase())}
                    placeholder="e.g. PC-4821"
                    maxLength={32}
                    className="w-full px-3 py-2 rounded-lg bg-[#060B1A] border border-cyan-500/25 focus:border-cyan-400 text-xs text-white font-mono outline-none"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-[11px] text-slate-400 mb-1">Session PIN (Optional)</label>
                  <div className="relative">
                    <input
                      type={showPin ? 'text' : 'password'}
                      value={joinPinInput}
                      onChange={(e) => setJoinPinInput(e.target.value)}
                      placeholder="Enter PIN"
                      maxLength={32}
                      className="w-full px-3 py-2 pr-8 rounded-lg bg-[#060B1A] border border-cyan-500/25 focus:border-cyan-400 text-xs text-white font-mono outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPin((s) => !s)}
                      className="absolute right-2.5 top-2 text-slate-400 hover:text-white"
                    >
                      {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div className="sm:col-span-3 flex items-end">
                  <button
                    type="submit"
                    className="w-full aero-btn-cyan py-2 px-4 rounded-lg text-xs font-bold cursor-pointer"
                  >
                    Connect Now
                  </button>
                </div>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-white flex items-center gap-2">
                    <Share2 className="w-4 h-4 text-cyan-400" />
                    <span>Host & Share Workstation</span>
                  </h2>
                  <p className="text-xs text-slate-400">
                    Share your screen, specific application window, or browser tab over peer-to-peer WebRTC.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-lg bg-[#060B1A] border border-cyan-500/30 font-mono text-xs text-cyan-300">
                    Room: {roomId}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyInvite}
                    className="px-3 py-1 rounded-lg bg-[#0B1530] border border-cyan-500/30 hover:border-cyan-400 text-xs text-white flex items-center gap-1.5"
                  >
                    {copiedInvite ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedInvite ? 'Copied Link' : 'Copy Invite'}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-5">
                  <label className="block text-[11px] text-slate-400 mb-1">Capture Source Hint</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'monitor', label: 'Screen', icon: Monitor },
                        { id: 'window', label: 'Window', icon: AppWindow },
                        { id: 'browser', label: 'Tab', icon: Layers },
                      ] as const
                    ).map((s) => {
                      const Icon = s.icon;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => onChangeCaptureSurface(s.id)}
                          className={`py-2 px-2 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 ${
                            captureSurface === s.id
                              ? 'bg-cyan-500/20 border-cyan-400 text-white'
                              : 'bg-[#060B1A] border-cyan-500/20 text-slate-300'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          <span>{s.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="sm:col-span-4">
                  <label className="block text-[11px] text-slate-400 mb-1">Optional Host PIN</label>
                  <input
                    type="text"
                    value={hostPin}
                    onChange={(e) => onChangeHostPin(e.target.value)}
                    placeholder="No PIN (Open)"
                    maxLength={32}
                    className="w-full px-3 py-2 rounded-lg bg-[#060B1A] border border-cyan-500/25 text-xs text-white font-mono outline-none focus:border-cyan-400"
                  />
                </div>

                <div className="sm:col-span-3">
                  {!isHosting ? (
                    <button
                      type="button"
                      onClick={onStartHosting}
                      disabled={!displayMediaSupported}
                      className="w-full aero-btn-cyan disabled:opacity-50 py-2 px-4 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Start Share</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onStopHosting}
                      className="w-full bg-rose-600 hover:bg-rose-500 text-white py-2 px-4 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                      <span>Stop Share</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Live Telemetry & Permission Summary Card */}
        <div className="lg:col-span-4 aero-glass rounded-2xl p-5 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white uppercase tracking-wider">WebRTC Session Stats</span>
            <button
              type="button"
              onClick={onOpenSettings}
              className="text-xs text-cyan-400 hover:text-cyan-300 flex items-center gap-1 font-semibold"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Quality</span>
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 font-mono text-xs">
            <div className="p-2.5 rounded-xl bg-[#060B1A]/90 border border-cyan-500/15">
              <div className="text-[10px] text-slate-400">FPS</div>
              <div className="text-sm font-bold text-cyan-300 tabular-nums">
                {isHosting || hasRemoteStream ? stats.fps : '—'}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-[#060B1A]/90 border border-cyan-500/15">
              <div className="text-[10px] text-slate-400">RTT</div>
              <div className="text-sm font-bold text-emerald-400 tabular-nums">
                {isHosting || hasRemoteStream ? `${stats.latencyMs}ms` : '—'}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-[#060B1A]/90 border border-cyan-500/15">
              <div className="text-[10px] text-slate-400">Bitrate</div>
              <div className="text-sm font-bold text-blue-300 tabular-nums">
                {isHosting || hasRemoteStream
                  ? `${(role === 'host' ? stats.outboundBitrateMbps : stats.inboundBitrateMbps).toFixed(1)}M`
                  : '—'}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-cyan-500/10">
            <span>Codec: <span className="font-mono text-slate-200">{stats.codec}</span></span>
            <span>Peers: <span className="font-mono text-emerald-400">{peers.length}</span></span>
          </div>
        </div>
      </div>

      {connectionError && (
        <div className="flex items-center gap-2.5 p-3.5 rounded-xl bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200">
          <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{connectionError}</span>
        </div>
      )}

      {!displayMediaSupported && role === 'host' && (
        <div className="flex items-center gap-2.5 p-3.5 rounded-xl bg-amber-950/50 border border-amber-500/35 text-xs text-amber-200">
          <Smartphone className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            This mobile/Android browser does not expose <code className="text-amber-100">getDisplayMedia()</code> for
            screen hosting. You can still use this device as a <strong>Client Controller</strong> with touch-to-mouse
            and the Virtual Trackpad.
          </span>
        </div>
      )}

      {/* Main Remote Desktop Video Viewport */}
      <div
        ref={viewportRef}
        tabIndex={0}
        onKeyDown={handleViewportKeyDown}
        className={`relative w-full rounded-2xl border border-cyan-500/25 bg-[#040711] overflow-hidden shadow-2xl outline-none ${
          isFullscreen ? 'fixed inset-0 z-50 rounded-none flex flex-col' : 'h-[540px] sm:h-[620px]'
        }`}
      >
        {/* Top Floating Stream Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 bg-[#070D1F]/95 border-b border-cyan-500/20 text-xs">
          <div className="flex items-center gap-2.5">
            <span
              className={`w-2 h-2 rounded-full ${
                isHosting || hasRemoteStream ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'
              }`}
            />
            <span className="font-semibold text-white">
              {role === 'host' ? 'Host Stream Preview' : 'Remote Desktop Feed'}
            </span>
            <span className="text-slate-500">·</span>
            <span className="font-mono text-[11px] text-cyan-300">
              {stats.resolution !== '—' ? stats.resolution : config.resolution}
            </span>
            <span className="hidden sm:inline text-[11px] text-slate-400">
              (Browser WebRTC Mode)
            </span>
            {lastRemoteInputLabel && role === 'host' && (
              <span className="hidden md:inline px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 font-mono text-[10px]">
                {lastRemoteInputLabel}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {role === 'client' && (
              <>
                {!config.allowControl && (
                  <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-amber-300 text-[10px] font-mono">
                    View Only
                  </span>
                )}
                <button
                  type="button"
                  disabled={!config.allowControl}
                  onClick={() => setTouchpadMode((v) => !v)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 border transition-colors disabled:opacity-40 ${
                    touchpadMode
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                      : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
                  }`}
                >
                  <Touchpad className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Trackpad</span>
                </button>

                <button
                  type="button"
                  disabled={!config.allowControl}
                  onClick={() => setKeyboardOpen((v) => !v)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 border transition-colors disabled:opacity-40 ${
                    keyboardOpen
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                      : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
                  }`}
                >
                  <Keyboard className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Keyboard</span>
                </button>

                <button
                  type="button"
                  disabled={!config.allowControl}
                  onClick={() => sendSpecialKey('Alt+Tab', 'Tab', 'Tab')}
                  className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] text-slate-300 hover:text-white disabled:opacity-40"
                >
                  Alt+Tab
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => onUpdateConfig({ ...config, adaptiveQuality: !config.adaptiveQuality })}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border ${
                config.adaptiveQuality
                  ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                  : 'bg-white/5 border-white/10 text-slate-400'
              }`}
              title="Toggle Adaptive Bitrate"
            >
              Adaptive {config.adaptiveQuality ? 'On' : 'Off'}
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200"
              aria-label="Toggle Fullscreen"
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Video Rendering Area */}
        <div
          onMouseMove={handleMouseMove}
          onMouseDown={handleMouseDown}
          onWheel={handleWheel}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onContextMenu={(e) => e.preventDefault()}
          className="relative flex-1 h-[calc(100%-44px)] w-full flex items-center justify-center bg-[#03060F] cursor-crosshair touch-none select-none"
        >
          {role === 'host' ? (
            isHosting && localStream ? (
              <video ref={localVideoRef} autoPlay playsInline muted className="w-full h-full object-contain" />
            ) : (
              <div className="flex flex-col items-center text-center p-6 max-w-md">
                <div className="w-16 h-16 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400 mb-4">
                  <Monitor className="w-8 h-8" />
                </div>
                <h3 className="text-base font-bold text-white mb-2">Ready to Stream Window or Screen</h3>
                <p className="text-xs text-slate-400 mb-5 leading-relaxed">
                  Click <strong>Start Share</strong> above to pick any OS window, screen, or browser tab.
                  Note: Browser WebRTC streams visual video and relays remote input coordinates to the session; OS-level
                  cursor injection requires a companion native host agent.
                </p>
                {displayMediaSupported && (
                  <button
                    type="button"
                    onClick={onStartHosting}
                    className="aero-btn-cyan px-5 py-2.5 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Select Window or Screen
                  </button>
                )}
              </div>
            )
          ) : hasRemoteStream && remoteStream ? (
            <video ref={remoteVideoRef} autoPlay playsInline className="w-full h-full object-contain" />
          ) : (
            <div className="flex flex-col items-center text-center p-6 max-w-md">
              <div className="w-14 h-14 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400 mb-3">
                <Radio className="w-7 h-7 animate-pulse" />
              </div>
              <h3 className="text-base font-bold text-white mb-1.5">Waiting for Host Stream</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Joined Room <span className="font-mono text-cyan-300 font-semibold">{roomId}</span>. Once the Host PC
                starts sharing a screen or application window, the live stream will appear here automatically.
              </p>
            </div>
          )}

          {/* Remote Client Pointer Overlay on Host Preview */}
          {role === 'host' && remoteCursor && isHosting && (
            <div
              style={{ left: `${remoteCursor.x * 100}%`, top: `${remoteCursor.y * 100}%` }}
              className="absolute pointer-events-none z-20 -translate-x-1 -translate-y-1 transition-all duration-75"
            >
              <MousePointer className="w-5 h-5 text-cyan-400 fill-cyan-400 drop-shadow-[0_0_8px_rgba(34,211,238,0.8)]" />
              <div className="ml-4 -mt-1 px-1.5 py-0.5 rounded bg-cyan-500 text-[#04101f] font-mono text-[10px] font-bold whitespace-nowrap">
                Remote Pointer
              </div>
            </div>
          )}

          {/* Touch Gesture Ripple Feedback */}
          {touchFeedback && (
            <div
              style={{ left: `${touchFeedback.x * 100}%`, top: `${touchFeedback.y * 100}%` }}
              className="absolute pointer-events-none z-30 -translate-x-1/2 -translate-y-1/2"
            >
              <div className="w-8 h-8 rounded-full border-2 border-cyan-400 bg-cyan-400/20 animate-ping" />
              <div className="mt-1 px-2 py-0.5 rounded bg-black/80 text-cyan-300 font-mono text-[10px] whitespace-nowrap">
                {touchFeedback.label}
              </div>
            </div>
          )}
        </div>

        {/* Mobile / Android Virtual Trackpad & Soft Keyboard Drawer */}
        {role === 'client' && (touchpadMode || keyboardOpen) && (
          <div className="p-3 bg-[#070D1F]/95 border-t border-cyan-500/25 space-y-3">
            {keyboardOpen && (
              <div className="space-y-2">
                <form onSubmit={handleSendMobileText} className="flex gap-2">
                  <input
                    type="text"
                    value={mobileTextInput}
                    onChange={(e) => setMobileTextInput(e.target.value)}
                    placeholder="Type text on Android/mobile keyboard and press Send..."
                    className="flex-1 px-3 py-2 rounded-lg bg-[#050914] border border-cyan-500/30 text-xs text-white outline-none"
                  />
                  <button type="submit" className="aero-btn-cyan px-3.5 py-2 rounded-lg text-xs font-bold">
                    Send
                  </button>
                </form>
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => sendSpecialKey('Esc', 'Escape', 'Escape')}
                    className="px-2.5 py-1.5 rounded bg-white/10 text-slate-200"
                  >
                    Esc
                  </button>
                  <button
                    type="button"
                    onClick={() => sendSpecialKey('Tab', 'Tab', 'Tab')}
                    className="px-2.5 py-1.5 rounded bg-white/10 text-slate-200"
                  >
                    Tab
                  </button>
                  <button
                    type="button"
                    onClick={() => sendSpecialKey('Enter', 'Enter', 'Enter')}
                    className="px-2.5 py-1.5 rounded bg-white/10 text-slate-200 flex items-center gap-1"
                  >
                    <CornerDownLeft className="w-3 h-3" /> Enter
                  </button>
                  <button
                    type="button"
                    onClick={() => sendSpecialKey('Backspace', 'Backspace', 'Backspace')}
                    className="px-2.5 py-1.5 rounded bg-white/10 text-slate-200 flex items-center gap-1"
                  >
                    <Delete className="w-3 h-3" /> Backspace
                  </button>
                  <button
                    type="button"
                    onClick={() => sendSpecialKey('Ctrl+C', 'c', 'KeyC', true)}
                    className="px-2.5 py-1.5 rounded bg-white/10 text-slate-200"
                  >
                    Ctrl+C
                  </button>
                  <button
                    type="button"
                    onClick={() => sendSpecialKey('Ctrl+V', 'v', 'KeyV', true)}
                    className="px-2.5 py-1.5 rounded bg-white/10 text-slate-200"
                  >
                    Ctrl+V
                  </button>
                </div>
              </div>
            )}

            {touchpadMode && (
              <div className="space-y-2">
                <div
                  onTouchStart={(e) => {
                    const t = e.touches[0];
                    if (t) trackpadLastRef.current = { x: t.clientX, y: t.clientY };
                  }}
                  onTouchMove={handleTrackpadMove}
                  onTouchEnd={() => {
                    trackpadLastRef.current = null;
                  }}
                  className="h-32 rounded-xl bg-[#050914] border border-cyan-500/30 flex items-center justify-center text-xs text-slate-400 touch-none select-none"
                >
                  Virtual Trackpad — Slide finger to move remote pointer
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <button
                    type="button"
                    disabled={!config.allowControl}
                    onClick={() => {
                      if (!config.allowControl || !hasRemoteStream) return;
                      webrtcManager.sendInput({
                        type: 'mousedown',
                        button: 0,
                        x: virtualPosRef.current.x,
                        y: virtualPosRef.current.y,
                      });
                    }}
                    className="py-2 rounded-lg bg-white/10 hover:bg-white/15 disabled:opacity-40 text-white font-semibold"
                  >
                    Left Click
                  </button>
                  <button
                    type="button"
                    disabled={!config.allowControl}
                    onClick={() => {
                      if (!config.allowControl || !hasRemoteStream) return;
                      webrtcManager.sendInput({ type: 'wheel', deltaY: 120 });
                    }}
                    className="py-2 rounded-lg bg-white/10 hover:bg-white/15 disabled:opacity-40 text-slate-200 font-semibold"
                  >
                    Scroll Down
                  </button>
                  <button
                    type="button"
                    disabled={!config.allowControl}
                    onClick={() => {
                      if (!config.allowControl || !hasRemoteStream) return;
                      webrtcManager.sendInput({
                        type: 'mousedown',
                        button: 2,
                        x: virtualPosRef.current.x,
                        y: virtualPosRef.current.y,
                      });
                    }}
                    className="py-2 rounded-lg bg-white/10 hover:bg-white/15 disabled:opacity-40 text-white font-semibold"
                  >
                    Right Click
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
