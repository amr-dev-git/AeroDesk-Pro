import React, { useState, useEffect, useRef } from 'react';
import {
  Monitor,
  Link2,
  Sliders,
  Activity,
  CheckCircle2,
  Eye,
  EyeOff,
  Play,
  Square,
  AppWindow,
  Layers,
  MousePointer,
  FolderSync,
  ClipboardCheck,
  Radio,
  Cpu,
  HardDrive,
  ArrowUp,
  ArrowDown,
  Clock,
  ClipboardPaste,
  Maximize2,
  Copy,
  Check,
  ShieldAlert,
  RefreshCw,
  UserPlus,
  Laptop,
  Smartphone,
  Lock,
  Globe,
} from 'lucide-react';
import {
  CaptureSurface,
  NavSection,
  PeerInfo,
  RegisteredDevice,
  SessionHistoryItem,
  StreamQualityConfig,
  StreamStats,
} from '../types/remote';
import { SignalingConnectionState } from '../services/signaling';

interface DashboardHomeProps {
  config: StreamQualityConfig;
  onUpdateConfig: (next: StreamQualityConfig) => void;
  stats: StreamStats;
  signalingState: SignalingConnectionState;
  signalingLatencyMs: number;
  role: 'host' | 'client';
  roomId: string;
  hostPin: string;
  onChangeHostPin: (pin: string) => void;
  captureSurface: CaptureSurface;
  onChangeCaptureSurface: (surface: CaptureSurface) => void;
  isHosting: boolean;
  hasRemoteStream: boolean;
  peers: PeerInfo[];
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  recentSessions: SessionHistoryItem[];
  onStartHosting: () => void;
  onStopHosting: () => void;
  onQuickConnect: (targetRoomId: string, pin: string) => void;
  onNavigate: (section: NavSection) => void;
  onClearHistory: () => void;
  connectionError: string | null;
  displayMediaSupported: boolean;
  deviceId: string;
  isDeviceRegistered: boolean;
  registeredDevices: RegisteredDevice[];
  onGenerateNewDeviceId: () => void;
}

export const DashboardHome: React.FC<DashboardHomeProps> = ({
  config,
  onUpdateConfig,
  stats,
  signalingState,
  signalingLatencyMs,
  role,
  roomId,
  hostPin,
  onChangeHostPin,
  captureSurface,
  onChangeCaptureSurface,
  isHosting,
  hasRemoteStream,
  peers,
  localStream,
  remoteStream,
  recentSessions,
  onStartHosting,
  onStopHosting,
  onQuickConnect,
  onNavigate,
  onClearHistory,
  connectionError,
  displayMediaSupported,
  deviceId,
  isDeviceRegistered,
  registeredDevices,
  onGenerateNewDeviceId,
}) => {
  const [quickRoomId, setQuickRoomId] = useState('');
  const [quickPin, setQuickPin] = useState('');
  const [showQuickPin, setShowQuickPin] = useState(false);
  const [copiedRoom, setCopiedRoom] = useState(false);
  const [jsMemoryPct, setJsMemoryPct] = useState<number | null>(null);
  const miniVideoRef = useRef<HTMLVideoElement>(null);
  const quickPinInputRef = useRef<HTMLInputElement>(null);

  const cpuThreads = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 0 : 0;

  useEffect(() => {
    const updateMemory = () => {
      const perf = performance as Performance & {
        memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number };
      };
      if (perf.memory && perf.memory.jsHeapSizeLimit > 0) {
        setJsMemoryPct(Math.round((perf.memory.usedJSHeapSize / perf.memory.jsHeapSizeLimit) * 100));
      } else {
        setJsMemoryPct(null);
      }
    };
    updateMemory();
    const timer = setInterval(updateMemory, 3000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const activeStream = role === 'host' ? localStream : remoteStream;
    if (miniVideoRef.current) {
      miniVideoRef.current.srcObject = activeStream || null;
      if (activeStream) {
        miniVideoRef.current.play().catch(() => {});
      }
    }
  }, [localStream, remoteStream, role, isHosting, hasRemoteStream]);

  const activeSessionCount = isHosting || hasRemoteStream ? Math.max(1, peers.length - 1) : 0;
  const currentBandwidthMbps =
    role === 'host' ? stats.outboundBitrateMbps : stats.inboundBitrateMbps;
  const activeLatency =
    isHosting || hasRemoteStream
      ? stats.latencyMs || signalingLatencyMs
      : signalingState === 'connected'
      ? signalingLatencyMs
      : 0;

  const systemStatusLabel = isHosting
    ? 'Hosting'
    : hasRemoteStream
    ? 'Connected'
    : signalingState === 'connected'
    ? 'Ready'
    : 'Offline';

  const handlePasteRoomId = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) setQuickRoomId(text.trim().toUpperCase().slice(0, 32));
    } catch {
      // Clipboard read denied or unsupported
    }
  };

  const handleCopyInvite = () => {
    const url = `${window.location.origin}${window.location.pathname}?room=${roomId}&role=client`;
    navigator.clipboard.writeText(url).then(() => {
      setCopiedRoom(true);
      setTimeout(() => setCopiedRoom(false), 2000);
    }).catch(() => {});
  };

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickRoomId.trim()) return;
    onQuickConnect(quickRoomId.trim().toUpperCase(), quickPin.trim());
  };

  const otherRegisteredDevices = registeredDevices.filter((d) => d.deviceId !== deviceId);

  const handleSelectRegisteredDevice = (dev: RegisteredDevice) => {
    if (dev.hasPin) {
      setQuickRoomId(dev.roomId);
      setQuickPin('');
      quickPinInputRef.current?.focus();
    } else {
      onQuickConnect(dev.roomId, '');
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      {/* Main Center Column (8 cols on XL) */}
      <div className="xl:col-span-8 space-y-5">
        {/* Hero Banner Card */}
        <section className="aero-hero-surface rounded-2xl p-6 sm:p-7 relative overflow-hidden">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center relative z-10">
            <div className="md:col-span-7 space-y-4">
              <div>
                <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                  AeroDesk <span className="text-cyan-400">Pro</span>
                </h1>
                <p className="mt-1.5 text-sm sm:text-base font-medium text-slate-200">
                  Secure · High-Performance · Open Source
                </p>
              </div>

              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-lg">
                PC-to-PC remote desktop, window streaming, file transfer and collaboration — fast,
                secure and reliable via peer-to-peer WebRTC.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('host')}
                  className="aero-btn-cyan px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap"
                >
                  <Monitor className="w-4 h-4" />
                  <span>Host (Share My PC)</span>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('connect')}
                  className="px-5 py-2.5 rounded-xl bg-[#0B142C]/85 border border-cyan-400/50 hover:border-cyan-300 text-white text-xs sm:text-sm font-semibold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap"
                >
                  <Link2 className="w-4 h-4 text-cyan-400" />
                  <span>Connect (Remote PC)</span>
                </button>
              </div>
            </div>

            {/* Bespoke Pure CSS/SVG Dual-Workstation Graphic */}
            <div className="hidden md:flex md:col-span-5 items-center justify-center relative h-44">
              <div className="absolute w-44 h-44 rounded-full border-2 border-cyan-400/40 shadow-[0_0_45px_rgba(34,211,238,0.35)]" />
              <div className="absolute w-56 h-56 rounded-full border border-indigo-400/20" />
              {/* Back Laptop */}
              <div className="relative translate-x-7 -translate-y-4 w-36 h-24 rounded-lg bg-gradient-to-br from-[#0F2149] to-[#1D4ED8]/60 border border-cyan-300/40 shadow-xl p-1.5 backdrop-blur-sm">
                <div className="w-full h-full rounded bg-gradient-to-tr from-blue-900/90 via-cyan-600/30 to-indigo-500/40 flex items-center justify-center">
                  <div className="w-10 h-10 rounded-full bg-cyan-400/20 border border-cyan-300/50 flex items-center justify-center">
                    <Monitor className="w-5 h-5 text-cyan-300" />
                  </div>
                </div>
              </div>
              {/* Front Laptop */}
              <div className="absolute -translate-x-6 translate-y-4 w-40 h-28 rounded-lg bg-gradient-to-br from-[#0B1736] to-[#0E346A] border border-cyan-400/60 shadow-[0_14px_30px_rgba(0,0,0,0.7)] p-1.5">
                <div className="w-full h-full rounded bg-gradient-to-br from-[#07142E] via-[#0B3C7A] to-[#0891B2]/50 flex flex-col justify-between p-2">
                  <div className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-400" />
                    <span className="w-1.5 h-1.5 rounded-full bg-purple-400" />
                  </div>
                  <div className="space-y-1">
                    <div className="h-1.5 w-3/4 rounded bg-cyan-300/40" />
                    <div className="h-1.5 w-1/2 rounded bg-blue-300/30" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 5 Real-Time Telemetry Stat Cards */}
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <div className="aero-glass rounded-xl p-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center text-cyan-400 shrink-0">
              <Monitor className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-lg font-bold text-white tabular-nums leading-tight">
                {activeSessionCount}
              </div>
              <div className="text-[11px] text-slate-400 truncate">Active Sessions</div>
            </div>
          </div>

          <div className="aero-glass rounded-xl p-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-blue-500/15 border border-blue-400/30 flex items-center justify-center text-blue-400 shrink-0">
              <Sliders className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-lg font-bold text-white tabular-nums leading-tight">
                {currentBandwidthMbps} <span className="text-xs font-medium text-slate-300">Mbps</span>
              </div>
              <div className="text-[11px] text-slate-400 truncate">Current Bandwidth</div>
            </div>
          </div>

          <div className="aero-glass rounded-xl p-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center text-emerald-400 shrink-0">
              <Activity className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-lg font-bold text-white tabular-nums leading-tight">
                {activeLatency} <span className="text-xs font-medium text-slate-300">ms</span>
              </div>
              <div className="text-[11px] text-slate-400 truncate">Latency (RTT)</div>
            </div>
          </div>

          <div className="aero-glass rounded-xl p-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-center text-cyan-300 shrink-0">
              <span className="text-[10px] font-mono font-extrabold">HD</span>
            </div>
            <div className="min-w-0">
              <div className="text-lg font-bold text-white tabular-nums leading-tight">
                {stats.resolution !== '—' ? stats.resolution : config.resolution === 'auto' ? 'Auto' : config.resolution}
              </div>
              <div className="text-[11px] text-slate-400 truncate">Stream Quality</div>
            </div>
          </div>

          <div className="aero-glass rounded-xl p-3.5 flex items-center gap-3 col-span-2 sm:col-span-1">
            <div className="w-9 h-9 rounded-lg bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center text-emerald-400 shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div
                className={`text-lg font-bold leading-tight ${
                  signalingState === 'connected' ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {systemStatusLabel}
              </div>
              <div className="text-[11px] text-slate-400 truncate">System Status</div>
            </div>
          </div>
        </section>

        {/* Connection Error Alert if any */}
        {connectionError && (
          <div className="flex items-center gap-2.5 p-3.5 rounded-xl bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200">
            <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{connectionError}</span>
          </div>
        )}

        {/* Lower Split Row: Quick Connect + Create Room (Host) */}
        <section className="grid grid-cols-1 md:grid-cols-12 gap-5">
          {/* Quick Connect Card (5 cols) */}
          <form onSubmit={handleQuickSubmit} className="md:col-span-5 aero-glass rounded-2xl p-5 flex flex-col justify-between space-y-4">
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Link2 className="w-4 h-4 text-cyan-400" />
                <span>Quick Connect</span>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Room ID</label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={quickRoomId}
                    onChange={(e) => setQuickRoomId(e.target.value.toUpperCase())}
                    placeholder="Enter Room ID"
                    maxLength={32}
                    className="w-full px-3 py-2 rounded-lg bg-[#060B1A]/90 border border-cyan-500/25 focus:border-cyan-400 text-xs text-white font-mono outline-none placeholder:text-slate-500"
                  />
                  <button
                    type="button"
                    onClick={handlePasteRoomId}
                    title="Paste Room ID from clipboard"
                    className="p-2 rounded-lg bg-[#0B1530] border border-cyan-500/25 hover:border-cyan-400 text-slate-300 hover:text-white transition-colors shrink-0"
                  >
                    <ClipboardPaste className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">PIN (Optional)</label>
                <div className="relative">
                  <input
                    ref={quickPinInputRef}
                    type={showQuickPin ? 'text' : 'password'}
                    value={quickPin}
                    onChange={(e) => setQuickPin(e.target.value)}
                    placeholder="Enter PIN"
                    maxLength={32}
                    className="w-full px-3 py-2 pr-9 rounded-lg bg-[#060B1A]/90 border border-cyan-500/25 focus:border-cyan-400 text-xs text-white font-mono outline-none placeholder:text-slate-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowQuickPin((s) => !s)}
                    className="absolute right-2.5 top-2 text-slate-400 hover:text-white"
                    aria-label={showQuickPin ? 'Hide PIN' : 'Show PIN'}
                  >
                    {showQuickPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={!quickRoomId.trim()}
              className="w-full aero-btn-cyan disabled:opacity-50 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <Link2 className="w-4 h-4" />
              <span>Connect Now</span>
            </button>
          </form>

          {/* Create Room (Host) Card (7 cols) */}
          <div className="md:col-span-7 aero-glass rounded-2xl p-5 flex flex-col justify-between space-y-4">
            <div className="space-y-3.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    <Monitor className="w-4 h-4 text-cyan-400" />
                    <span>Create Room (Host)</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Share your screen, an application window, or a browser tab
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={onGenerateNewDeviceId}
                    className="p-1.5 rounded-lg bg-[#0A132C] border border-cyan-500/30 hover:border-cyan-400 text-slate-300 hover:text-cyan-300 transition-colors cursor-pointer"
                    title="Generate new PC ID"
                    aria-label="Generate new PC ID"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyInvite}
                    className="px-2.5 py-1 rounded-lg bg-[#0A132C] border border-cyan-500/30 hover:border-cyan-400 text-[11px] font-mono text-cyan-300 flex items-center gap-1.5"
                    title="Copy Room Link"
                  >
                    {copiedRoom ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{roomId}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('devices')}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                      isDeviceRegistered
                        ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300 hover:bg-emerald-500/25'
                        : 'bg-cyan-500/15 border-cyan-400/40 text-cyan-300 hover:bg-cyan-500/25'
                    }`}
                  >
                    <UserPlus className="w-3 h-3" />
                    <span>{isDeviceRegistered ? 'Registered' : 'Register PC'}</span>
                  </button>
                </div>
              </div>

              {/* Capture Surface Selector */}
              <div className="grid grid-cols-3 gap-2.5">
                {(
                  [
                    { id: 'monitor', label: 'Full Screen', icon: Monitor },
                    { id: 'window', label: 'Window', icon: AppWindow },
                    { id: 'browser', label: 'App Tab', icon: Layers },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = captureSurface === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onChangeCaptureSurface(item.id)}
                      className={`relative p-3 rounded-xl border text-center transition-all flex flex-col items-center justify-center gap-1.5 ${
                        active
                          ? 'bg-cyan-500/15 border-cyan-400 text-white shadow-[0_0_16px_rgba(34,211,238,0.2)]'
                          : 'bg-[#070E22]/75 border-cyan-500/20 text-slate-300 hover:border-cyan-400/40 hover:text-white'
                      }`}
                    >
                      {active && (
                        <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-cyan-400 text-[#04101f] flex items-center justify-center">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                      )}
                      <Icon className={`w-5 h-5 ${active ? 'text-cyan-300' : 'text-slate-400'}`} />
                      <span className="text-xs font-semibold">{item.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Optional Host PIN + Permission Switches */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                <label className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#070E22]/80 border border-cyan-500/15 text-xs text-slate-200 cursor-pointer">
                  <span className="flex items-center gap-1.5 truncate">
                    <MousePointer className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">Allow Control</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={config.allowControl}
                    onChange={(e) => onUpdateConfig({ ...config, allowControl: e.target.checked })}
                    className="sr-only"
                  />
                  <span
                    className={`w-8 h-4.5 rounded-full p-0.5 transition-colors shrink-0 ${
                      config.allowControl ? 'bg-cyan-400' : 'bg-slate-700'
                    }`}
                  >
                    <span
                      className={`block w-3.5 h-3.5 rounded-full bg-white transition-transform ${
                        config.allowControl ? 'translate-x-3.5' : 'translate-x-0'
                      }`}
                    />
                  </span>
                </label>

                <label className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#070E22]/80 border border-cyan-500/15 text-xs text-slate-200 cursor-pointer">
                  <span className="flex items-center gap-1.5 truncate">
                    <FolderSync className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">File Transfer</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={config.allowFileTransfer}
                    onChange={(e) => onUpdateConfig({ ...config, allowFileTransfer: e.target.checked })}
                    className="sr-only"
                  />
                  <span
                    className={`w-8 h-4.5 rounded-full p-0.5 transition-colors shrink-0 ${
                      config.allowFileTransfer ? 'bg-cyan-400' : 'bg-slate-700'
                    }`}
                  >
                    <span
                      className={`block w-3.5 h-3.5 rounded-full bg-white transition-transform ${
                        config.allowFileTransfer ? 'translate-x-3.5' : 'translate-x-0'
                      }`}
                    />
                  </span>
                </label>

                <label className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#070E22]/80 border border-cyan-500/15 text-xs text-slate-200 cursor-pointer">
                  <span className="flex items-center gap-1.5 truncate">
                    <ClipboardCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">Clipboard Sync</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={config.allowClipboard}
                    onChange={(e) => onUpdateConfig({ ...config, allowClipboard: e.target.checked })}
                    className="sr-only"
                  />
                  <span
                    className={`w-8 h-4.5 rounded-full p-0.5 transition-colors shrink-0 ${
                      config.allowClipboard ? 'bg-cyan-400' : 'bg-slate-700'
                    }`}
                  >
                    <span
                      className={`block w-3.5 h-3.5 rounded-full bg-white transition-transform ${
                        config.allowClipboard ? 'translate-x-3.5' : 'translate-x-0'
                      }`}
                    />
                  </span>
                </label>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={hostPin}
                  onChange={(e) => onChangeHostPin(e.target.value)}
                  placeholder="Optional Session PIN (leave empty for open room)"
                  maxLength={32}
                  className="flex-1 px-3 py-1.5 rounded-lg bg-[#060B1A]/90 border border-cyan-500/20 text-xs text-white font-mono outline-none focus:border-cyan-400 placeholder:text-slate-500"
                />
              </div>
            </div>

            {!isHosting ? (
              <button
                type="button"
                onClick={onStartHosting}
                disabled={!displayMediaSupported}
                className="w-full aero-btn-cyan disabled:opacity-50 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>
                  {displayMediaSupported ? 'Start Hosting' : 'Hosting Unavailable (Browser Unsupported)'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onStopHosting}
                className="w-full bg-rose-600 hover:bg-rose-500 text-white py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-[0_0_20px_rgba(225,29,72,0.4)]"
              >
                <Square className="w-4 h-4 fill-current" />
                <span>Stop Hosting ({roomId})</span>
              </button>
            )}
          </div>
        </section>

        {/* Registered PCs Quick Connect Bar */}
        <section className="aero-glass rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Globe className="w-4 h-4 text-cyan-400" />
              <span>Registered PCs</span>
              <span className="text-xs font-mono font-normal text-slate-400">
                ({registeredDevices.filter((d) => d.online).length} online)
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('devices')}
              className="text-xs text-cyan-400 hover:text-cyan-300 font-semibold cursor-pointer"
            >
              {isDeviceRegistered ? 'Manage PCs' : 'Register This PC'}
            </button>
          </div>

          {otherRegisteredDevices.length === 0 ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-400 py-1">
              <span>
                Your PC ID is <span className="font-mono text-cyan-300">{deviceId}</span>. Register each computer in{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('devices')}
                  className="text-cyan-300 underline hover:text-cyan-200 cursor-pointer"
                >
                  Devices
                </button>{' '}
                to see multiple PCs here for 1-click connect.
              </span>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {otherRegisteredDevices.slice(0, 6).map((dev) => (
                <div
                  key={dev.deviceId}
                  className="p-3 rounded-xl bg-[#070E22]/85 border border-cyan-500/20 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-blue-500/15 border border-blue-400/30 flex items-center justify-center text-cyan-300 shrink-0">
                      {dev.deviceType === 'mobile' ? (
                        <Smartphone className="w-4 h-4" />
                      ) : (
                        <Laptop className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{dev.name}</div>
                      <div className="text-[11px] font-mono text-cyan-300 flex items-center gap-1 truncate">
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            dev.online ? 'bg-emerald-400' : 'bg-slate-500'
                          }`}
                        />
                        <span className="truncate">{dev.deviceId}</span>
                        {dev.hasPin && <Lock className="w-3 h-3 text-amber-400 shrink-0" />}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSelectRegisteredDevice(dev)}
                    className="px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/30 text-cyan-300 text-[11px] font-semibold shrink-0 cursor-pointer"
                  >
                    {dev.hasPin ? 'PIN' : 'Connect'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Right Column (4 cols on XL) */}
      <div className="xl:col-span-4 space-y-5">
        {/* Live Session Panel */}
        <div className="aero-glass rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Radio className={`w-4 h-4 ${isHosting || hasRemoteStream ? 'text-emerald-400 animate-pulse' : 'text-cyan-400'}`} />
              <span>Live Session</span>
            </div>
            {(isHosting || hasRemoteStream) && (
              <button
                type="button"
                onClick={() => onNavigate('sessions')}
                className="text-xs text-cyan-400 hover:text-cyan-300 flex items-center gap-1 font-semibold"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Open View</span>
              </button>
            )}
          </div>

          {isHosting || hasRemoteStream ? (
            <div className="space-y-3">
              <div className="relative rounded-xl overflow-hidden border border-cyan-500/30 bg-black aspect-video">
                <video
                  ref={miniVideoRef}
                  autoPlay
                  playsInline
                  muted={role === 'host'}
                  className="w-full h-full object-contain"
                />
                <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between text-[10px] font-mono bg-black/75 px-2 py-1 rounded text-slate-200">
                  <span>{role === 'host' ? `Hosting ${roomId}` : `Connected ${roomId}`}</span>
                  <span className="text-emerald-400">{stats.fps || 0} FPS · {stats.resolution}</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="py-6 flex flex-col items-center text-center">
              <div className="w-12 h-12 rounded-xl bg-white/5 border border-cyan-500/20 flex items-center justify-center text-slate-400 mb-3">
                <Monitor className="w-6 h-6" />
              </div>
              <div className="text-sm font-semibold text-white">No active session</div>
              <p className="text-xs text-slate-400 mt-1 max-w-[230px]">
                Connect to a device or start hosting to see live streaming here.
              </p>
            </div>
          )}
        </div>

        {/* System & Network Panel (Real Browser & WebRTC Metrics Only) */}
        <div className="aero-glass rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Activity className="w-4 h-4 text-cyan-400" />
              <span>System & Network</span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('diagnostics')}
              className="text-[11px] text-cyan-400 hover:text-cyan-300 font-medium"
            >
              Details
            </button>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <div className="flex items-center justify-between text-slate-300 mb-1">
                <span className="flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-slate-400" />
                  <span>Browser CPU Threads</span>
                </span>
                <span className="font-mono font-semibold text-white tabular-nums">
                  {cpuThreads > 0 ? `${cpuThreads} Cores` : 'Restricted'}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400"
                  style={{ width: `${Math.min(100, Math.max(15, cpuThreads * 6))}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-slate-300 mb-1">
                <span className="flex items-center gap-1.5">
                  <HardDrive className="w-3.5 h-3.5 text-slate-400" />
                  <span>JS Heap Memory</span>
                </span>
                <span className="font-mono font-semibold text-white tabular-nums">
                  {jsMemoryPct !== null ? `${jsMemoryPct}%` : 'Sandbox Hidden'}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-blue-500"
                  style={{ width: `${jsMemoryPct !== null ? jsMemoryPct : 0}%` }}
                />
              </div>
            </div>

            <div className="pt-1 flex items-center justify-between text-slate-300">
              <span className="flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-slate-400" />
                <span>WebRTC Network</span>
              </span>
              <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums">
                <span className="flex items-center gap-0.5 text-cyan-300">
                  <ArrowUp className="w-3 h-3" />
                  {stats.outboundBitrateMbps.toFixed(1)} Mbps
                </span>
                <span className="flex items-center gap-0.5 text-emerald-300">
                  <ArrowDown className="w-3 h-3" />
                  {stats.inboundBitrateMbps.toFixed(1)} Mbps
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Recent Sessions Panel */}
        <div className="aero-glass rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Clock className="w-4 h-4 text-cyan-400" />
              <span>Recent Sessions</span>
            </div>
            {recentSessions.length > 0 && (
              <button
                type="button"
                onClick={onClearHistory}
                className="text-[11px] text-slate-400 hover:text-white"
              >
                Clear
              </button>
            )}
          </div>

          {recentSessions.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400">No recent sessions</div>
          ) : (
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {recentSessions.slice(0, 5).map((item) => (
                <div
                  key={item.id}
                  className="p-2.5 rounded-xl bg-[#070E22]/75 border border-cyan-500/15 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-mono font-semibold text-white truncate">
                      {item.roomId} · <span className="text-cyan-300 capitalize">{item.role}</span>
                    </div>
                    <div className="text-[10px] text-slate-400 truncate">
                      {item.peerName} · {new Date(item.startedAt).toLocaleTimeString()}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onQuickConnect(item.roomId, '')}
                    className="px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 text-[11px] font-semibold shrink-0"
                  >
                    Rejoin
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
