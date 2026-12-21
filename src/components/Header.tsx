import React, { useState } from 'react';
import {
  Home,
  Monitor,
  Activity,
  FolderOpen,
  Settings,
  Bell,
  Menu,
  X,
  ChevronDown,
  Check,
  Copy,
  LogOut,
} from 'lucide-react';
import { AeroLogo } from './AeroLogo';
import { PWAInstallButton } from './PWAInstallButton';
import { LogEntry, NavSection } from '../types/remote';
import { SignalingConnectionState } from '../services/signaling';

interface HeaderProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  signalingState: SignalingConnectionState;
  deviceName: string;
  deviceId: string;
  isDeviceRegistered: boolean;
  userEmail?: string | null;
  onSignOut: () => void;
  onChangeDeviceName: (name: string) => void;
  notifications: LogEntry[];
  onClearNotifications: () => void;
  mobileSidebarOpen: boolean;
  onToggleMobileSidebar: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeSection,
  onNavigate,
  signalingState,
  deviceName,
  deviceId,
  isDeviceRegistered,
  userEmail,
  onSignOut,
  onChangeDeviceName,
  notifications,
  onClearNotifications,
  mobileSidebarOpen,
  onToggleMobileSidebar,
}) => {
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [editingName, setEditingName] = useState(deviceName);
  const [copiedId, setCopiedId] = useState(false);

  const topNavItems: { id: NavSection; label: string; icon: React.ComponentType<{ className?: string }>; matchSections: NavSection[] }[] = [
    { id: 'dashboard', label: 'Home', icon: Home, matchSections: ['dashboard', 'connect', 'host', 'virtual-desktop', 'diagnostics', 'logs', 'clipboard'] },
    { id: 'devices', label: 'Devices', icon: Monitor, matchSections: ['devices'] },
    { id: 'sessions', label: 'Sessions', icon: Activity, matchSections: ['sessions'] },
    { id: 'files', label: 'Files', icon: FolderOpen, matchSections: ['files'] },
    { id: 'settings', label: 'Settings', icon: Settings, matchSections: ['settings'] },
  ];

  const initials = deviceName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('') || 'PC';

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = editingName.trim().slice(0, 32);
    if (cleaned) {
      onChangeDeviceName(cleaned);
    }
    setShowProfileMenu(false);
  };

  return (
    <header className="sticky top-0 z-40 h-16 px-4 lg:px-6 border-b border-cyan-500/20 bg-[#070D1F]/90 backdrop-blur-xl flex items-center justify-between gap-4">
      {/* Left: Mobile Menu Button + Brand */}
      <div className="flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={onToggleMobileSidebar}
          className="lg:hidden p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
          aria-label="Toggle navigation menu"
        >
          {mobileSidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>

        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          className="flex items-center gap-2.5 text-left group"
        >
          <AeroLogo className="w-8 h-8 shrink-0 drop-shadow-[0_0_10px_rgba(34,211,238,0.45)]" />
          <div className="leading-tight">
            <div className="text-base sm:text-lg font-bold tracking-tight text-white whitespace-nowrap">
              AeroDesk <span className="text-cyan-400">Pro</span>
            </div>
            <div className="hidden sm:block text-[11px] text-slate-400 whitespace-nowrap">
              Remote Desktop · Window Streaming · File Transfer
            </div>
          </div>
        </button>
      </div>

      {/* Center: Top Navigation Tabs (Home, Devices, Sessions, Files, Settings) */}
      <nav className="hidden md:flex items-center h-full gap-1">
        {topNavItems.map((item) => {
          const Icon = item.icon;
          const isActive = item.matchSections.includes(activeSection);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`relative h-full px-4 flex items-center gap-2 text-sm font-medium transition-all whitespace-nowrap shrink-0 ${
                isActive
                  ? 'text-cyan-300 bg-gradient-to-t from-cyan-500/15 to-transparent'
                  : 'text-slate-300 hover:text-white hover:bg-white/5'
              }`}
            >
              <Icon className={`w-4 h-4 ${isActive ? 'text-cyan-400' : 'text-slate-400'}`} />
              <span>{item.label}</span>
              {isActive && (
                <span className="absolute bottom-0 left-2 right-2 h-0.5 bg-gradient-to-r from-cyan-400 to-blue-500 shadow-[0_0_10px_#22d3ee]" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Right: PWA Install, Notification Bell & Local Device Profile */}
      <div className="flex items-center gap-3 shrink-0 relative">
        <PWAInstallButton />

        {/* Notifications Button */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setShowNotifications((v) => !v);
              setShowProfileMenu(false);
            }}
            className="relative p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Session notifications"
          >
            <Bell className="w-4 h-4" />
            {notifications.length > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
                {notifications.length > 9 ? '9+' : notifications.length}
              </span>
            )}
          </button>

          {showNotifications && (
            <div className="absolute right-0 mt-2 w-80 aero-glass rounded-xl p-3 z-50">
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-cyan-500/15">
                <span className="text-xs font-semibold text-white">Recent Activity</span>
                {notifications.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearNotifications}
                    className="text-[11px] text-cyan-400 hover:text-cyan-300"
                  >
                    Clear
                  </button>
                )}
              </div>
              {notifications.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">No new notifications</p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {notifications.slice(0, 6).map((n) => (
                    <div key={n.id} className="p-2 rounded-lg bg-white/5 border border-white/5 text-xs">
                      <div className="flex items-center justify-between text-[10px] text-slate-400 mb-0.5">
                        <span className="font-semibold text-cyan-300">{n.source}</span>
                        <span className="font-mono">{new Date(n.timestamp).toLocaleTimeString()}</span>
                      </div>
                      <div className="text-slate-200">{n.message}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Device Profile Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setShowProfileMenu((v) => !v);
              setShowNotifications(false);
              setEditingName(deviceName);
            }}
            className="flex items-center gap-2.5 pl-1.5 pr-2.5 py-1 rounded-full bg-[#0C1734]/90 border border-cyan-500/25 hover:border-cyan-400/50 transition-colors"
          >
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-cyan-500/30 to-blue-600/40 border border-cyan-400/50 flex items-center justify-center text-xs font-bold text-white">
              {initials}
            </div>
            <div className="hidden sm:block text-left leading-tight">
              <div className="text-xs font-semibold text-white max-w-[110px] truncate">{deviceName}</div>
              <div className="flex items-center gap-1 text-[10px] text-slate-300">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    signalingState === 'connected'
                      ? 'bg-emerald-400'
                      : signalingState === 'connecting'
                      ? 'bg-amber-400'
                      : 'bg-slate-500'
                  }`}
                />
                <span>{signalingState === 'connected' ? 'Online' : signalingState === 'connecting' ? 'Connecting' : 'Offline'}</span>
              </div>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
          </button>

          {showProfileMenu && (
            <div className="absolute right-0 mt-2 w-64 aero-glass rounded-xl p-3.5 z-50">
              <div className="flex items-center justify-between text-xs font-semibold text-white mb-2">
                <span>Local Device Identity</span>
                <span className={`text-[10px] font-medium ${isDeviceRegistered ? 'text-emerald-400' : 'text-slate-400'}`}>
                  {isDeviceRegistered ? 'Registered' : 'Local'}
                </span>
              </div>
              <div className="flex items-center justify-between px-2.5 py-1.5 mb-2.5 rounded-lg bg-[#060B1A] border border-cyan-500/20">
                <span className="text-[11px] font-mono text-cyan-300 truncate">{deviceId}</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard
                      .writeText(deviceId)
                      .then(() => {
                        setCopiedId(true);
                        setTimeout(() => setCopiedId(false), 1500);
                      })
                      .catch(() => {});
                  }}
                  className="text-slate-400 hover:text-cyan-300 shrink-0"
                  title="Copy PC ID"
                >
                  {copiedId ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
              <form onSubmit={handleSaveName} className="space-y-2.5">
                <input
                  type="text"
                  value={editingName}
                  onChange={(e) => setEditingName(e.target.value)}
                  maxLength={32}
                  placeholder="Enter workstation name"
                  className="w-full px-3 py-1.5 rounded-lg bg-[#060B1A] border border-cyan-500/30 text-xs text-white outline-none focus:border-cyan-400"
                />
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowProfileMenu(false);
                      onNavigate('devices');
                    }}
                    className="text-[11px] text-cyan-400 hover:text-cyan-300"
                  >
                    Register / Devices
                  </button>
                  <button
                    type="submit"
                    className="flex items-center gap-1 px-3 py-1 rounded-lg aero-btn-cyan text-xs font-semibold"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Save</span>
                  </button>
                </div>
              </form>
              <div className="mt-3 pt-2.5 border-t border-cyan-500/15 space-y-2">
                {userEmail && (
                  <div className="text-[11px] font-mono text-slate-400 truncate" title={userEmail}>
                    {userEmail}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setShowProfileMenu(false);
                    onSignOut();
                  }}
                  className="w-full py-1.5 px-3 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
