import React from 'react';
import {
  LayoutGrid,
  Link2,
  Share2,
  MonitorSmartphone,
  FolderSync,
  ClipboardCheck,
  AppWindow,
  Activity,
  ScrollText,
  Wifi,
} from 'lucide-react';
import { NavSection } from '../types/remote';
import { SignalingConnectionState } from '../services/signaling';

interface SidebarProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  signalingState: SignalingConnectionState;
  latencyMs: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  onNavigate,
  signalingState,
  latencyMs,
  mobileOpen,
  onCloseMobile,
}) => {
  const navItems: { id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutGrid },
    { id: 'connect', label: 'Connect', icon: Link2 },
    { id: 'host', label: 'Share/Host', icon: Share2 },
    { id: 'devices', label: 'My Devices', icon: MonitorSmartphone },
    { id: 'files', label: 'File Transfer', icon: FolderSync },
    { id: 'clipboard', label: 'Clipboard', icon: ClipboardCheck },
    { id: 'virtual-desktop', label: 'Virtual Desktop', icon: AppWindow },
    { id: 'diagnostics', label: 'Diagnostics', icon: Activity },
    { id: 'logs', label: 'Logs', icon: ScrollText },
  ];

  const handleSelect = (id: NavSection) => {
    onNavigate(id);
    onCloseMobile();
  };

  const signalBars =
    signalingState !== 'connected' ? 0 : latencyMs <= 60 ? 4 : latencyMs <= 140 ? 3 : latencyMs <= 260 ? 2 : 1;

  const sidebarContent = (
    <aside className="w-60 h-full flex flex-col justify-between px-3 py-4 bg-[#070D1F]/90 border-r border-cyan-500/15 backdrop-blur-xl select-none">
      {/* Navigation Items */}
      <nav className="space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                isActive
                  ? 'aero-nav-active text-white font-semibold'
                  : 'text-slate-300 hover:text-white hover:bg-white/5 border border-transparent'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-cyan-300' : 'text-slate-400'}`} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Bottom Signaling Status Card & Version */}
      <div className="space-y-3 pt-4">
        <div className="p-3.5 rounded-xl aero-glass-subtle">
          <div className="flex items-center justify-between mb-1">
            <div className="flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-full ${
                  signalingState === 'connected'
                    ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                    : signalingState === 'connecting'
                    ? 'bg-amber-400 animate-pulse'
                    : 'bg-rose-500'
                }`}
              />
              <span className="text-xs font-medium text-slate-200">Signaling Server</span>
            </div>

            {/* Signal Strength Bars */}
            <div className="flex items-end gap-0.5 h-3.5" aria-hidden="true">
              {[1, 2, 3, 4].map((bar) => (
                <span
                  key={bar}
                  style={{ height: `${bar * 25}%` }}
                  className={`w-1 rounded-xs ${
                    bar <= signalBars ? 'bg-emerald-400' : 'bg-slate-700'
                  }`}
                />
              ))}
            </div>
          </div>

          <div
            className={`text-xs font-semibold mb-1.5 ${
              signalingState === 'connected'
                ? 'text-emerald-400'
                : signalingState === 'connecting'
                ? 'text-amber-300'
                : 'text-rose-400'
            }`}
          >
            {signalingState === 'connected'
              ? 'Connected'
              : signalingState === 'connecting'
              ? 'Connecting...'
              : 'Disconnected'}
          </div>

          <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
            <span>RTT: {signalingState === 'connected' && latencyMs > 0 ? `${latencyMs} ms` : '—'}</span>
            <Wifi className="w-3 h-3 text-slate-500" />
          </div>
        </div>

        <div className="px-2 text-[11px] text-slate-400 leading-relaxed">
          <div>AeroDesk Pro v1.0.0</div>
          <div>Open Source (Apache-2.0)</div>
        </div>
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop Sticky Sidebar */}
      <div className="hidden lg:block shrink-0">{sidebarContent}</div>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-xs" onClick={onCloseMobile} />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
};
