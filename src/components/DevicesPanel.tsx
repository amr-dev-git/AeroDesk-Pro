import React, { useState, useEffect } from 'react';
import {
  MonitorSmartphone,
  Laptop,
  Smartphone,
  Plus,
  Trash2,
  Link2,
  Check,
  Copy,
  RefreshCw,
  ShieldCheck,
  Lock,
  UserPlus,
  Globe,
  AlertCircle,
} from 'lucide-react';
import { PeerInfo, RegisteredDevice, SavedDevice } from '../types/remote';
import { SignalingConnectionState } from '../services/signaling';

interface DevicesPanelProps {
  currentDevice: SavedDevice;
  deviceId: string;
  isDeviceRegistered: boolean;
  signalingState: SignalingConnectionState;
  registrationError: string | null;
  registeredDevices: RegisteredDevice[];
  onRegisterDevice: (name: string, desiredDeviceId: string) => void;
  onUnregisterDevice: () => void;
  onGenerateNewDeviceId: () => string;
  onlinePeers: PeerInfo[];
  savedDevices: SavedDevice[];
  onAddSavedDevice: (name: string, roomId: string) => void;
  onRemoveSavedDevice: (id: string) => void;
  onConnectToRoom: (roomId: string) => void;
}

export const DevicesPanel: React.FC<DevicesPanelProps> = ({
  currentDevice,
  deviceId,
  isDeviceRegistered,
  signalingState,
  registrationError,
  registeredDevices,
  onRegisterDevice,
  onUnregisterDevice,
  onGenerateNewDeviceId,
  onlinePeers,
  savedDevices,
  onAddSavedDevice,
  onRemoveSavedDevice,
  onConnectToRoom,
}) => {
  const [nameInput, setNameInput] = useState(currentDevice.name);
  const [idInput, setIdInput] = useState(deviceId);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newRoomId, setNewRoomId] = useState('');

  useEffect(() => {
    setNameInput(currentDevice.name);
  }, [currentDevice.name]);

  useEffect(() => {
    setIdInput(deviceId);
  }, [deviceId]);

  const handleCopy = (val: string) => {
    navigator.clipboard
      .writeText(val)
      .then(() => {
        setCopiedId(val);
        setTimeout(() => setCopiedId((prev) => (prev === val ? null : prev)), 1800);
      })
      .catch(() => {});
  };

  const handleRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onRegisterDevice(nameInput.trim() || currentDevice.name, idInput.trim().toUpperCase());
  };

  const handleNewId = () => {
    const next = onGenerateNewDeviceId();
    setIdInput(next);
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newRoomId.trim()) return;
    onAddSavedDevice(newName.trim(), newRoomId.trim().toUpperCase());
    setNewName('');
    setNewRoomId('');
  };

  const onlineRegisteredCount = registeredDevices.filter((d) => d.online).length;

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      {/* Register This PC */}
      <section className="aero-glass rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center text-cyan-300 shrink-0">
              {currentDevice.deviceType === 'mobile' ? (
                <Smartphone className="w-6 h-6" />
              ) : (
                <Laptop className="w-6 h-6" />
              )}
            </div>
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <span>Register This PC</span>
                {isDeviceRegistered && (
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                )}
              </h2>
              <div className="text-xs text-slate-400 mt-0.5">
                {currentDevice.os} · {currentDevice.browser} · Give each PC a unique ID so all PCs appear live
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs shrink-0">
            <span
              className={`w-2 h-2 rounded-full ${
                isDeviceRegistered && signalingState === 'connected'
                  ? 'bg-emerald-400'
                  : isDeviceRegistered
                  ? 'bg-amber-400'
                  : 'bg-slate-500'
              }`}
            />
            <span
              className={`font-semibold ${
                isDeviceRegistered && signalingState === 'connected'
                  ? 'text-emerald-400'
                  : isDeviceRegistered
                  ? 'text-amber-300'
                  : 'text-slate-400'
              }`}
            >
              {isDeviceRegistered && signalingState === 'connected'
                ? 'Registered Online'
                : isDeviceRegistered
                ? 'Registered (Offline)'
                : 'Not Registered'}
            </span>
          </div>
        </div>

        <form onSubmit={handleRegisterSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-4">
            <label className="block text-[11px] font-semibold text-slate-300 mb-1.5">
              Device Name
            </label>
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              maxLength={48}
              placeholder="e.g. Office PC, Home Laptop"
              className="w-full px-3 py-2 rounded-lg bg-[#060B1A] border border-cyan-500/25 focus:border-cyan-400 text-xs text-white outline-none"
            />
          </div>

          <div className="md:col-span-4">
            <label className="block text-[11px] font-semibold text-slate-300 mb-1.5">
              PC ID (Unique)
            </label>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={idInput}
                onChange={(e) => setIdInput(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
                maxLength={32}
                placeholder="PC-12345"
                className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-[#060B1A] border border-cyan-500/25 focus:border-cyan-400 text-xs font-mono text-cyan-300 outline-none"
              />
              <button
                type="button"
                onClick={handleNewId}
                title="Generate new unique PC ID"
                className="p-2 rounded-lg bg-[#0B1530] border border-cyan-500/25 hover:border-cyan-400 text-slate-300 hover:text-cyan-300 transition-colors shrink-0"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleCopy(idInput)}
                title="Copy PC ID"
                className="p-2 rounded-lg bg-[#0B1530] border border-cyan-500/25 hover:border-cyan-400 text-slate-300 hover:text-cyan-300 transition-colors shrink-0"
              >
                {copiedId === idInput ? (
                  <Check className="w-4 h-4 text-emerald-400" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          <div className="md:col-span-4 flex items-center gap-2">
            <button
              type="submit"
              disabled={!idInput.trim() || signalingState !== 'connected'}
              className="flex-1 aero-btn-cyan disabled:opacity-50 py-2 px-4 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{isDeviceRegistered ? 'Update PC' : 'Register PC'}</span>
            </button>
            {isDeviceRegistered && (
              <button
                type="button"
                onClick={onUnregisterDevice}
                className="px-3 py-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-semibold cursor-pointer shrink-0"
              >
                Unregister
              </button>
            )}
          </div>
        </form>

        {registrationError && (
          <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{registrationError}</span>
          </div>
        )}
      </section>

      {/* Live Registered PCs Directory */}
      <section className="aero-glass rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Globe className="w-4 h-4 text-cyan-400" />
            <span>Registered PCs Directory</span>
          </div>
          <div className="text-xs font-mono text-slate-400">
            {onlineRegisteredCount} online · {registeredDevices.length} registered
          </div>
        </div>

        {registeredDevices.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            No PCs registered yet. Click <span className="text-cyan-300 font-semibold">Register PC</span> above on each computer to see distinct PC IDs live here.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {registeredDevices.map((dev) => {
              const isSelf = dev.deviceId === deviceId;
              return (
                <div
                  key={dev.deviceId}
                  className={`p-3.5 rounded-xl border flex flex-col justify-between gap-3 ${
                    isSelf
                      ? 'bg-cyan-500/10 border-cyan-400/45'
                      : 'bg-[#070E22]/85 border-cyan-500/20'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-blue-500/15 border border-blue-400/30 flex items-center justify-center text-cyan-300 shrink-0">
                        {dev.deviceType === 'mobile' ? (
                          <Smartphone className="w-4 h-4" />
                        ) : (
                          <Laptop className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                          <span className="truncate">{dev.name}</span>
                          {isSelf && (
                            <span className="text-[10px] font-medium text-cyan-300 shrink-0">
                              (This PC)
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono text-cyan-300 truncate flex items-center gap-1">
                          <span>{dev.deviceId}</span>
                          {dev.hasPin && (
                            <Lock className="w-3 h-3 text-amber-400 shrink-0" aria-label="PIN protected" />
                          )}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`flex items-center gap-1 text-[10px] font-semibold shrink-0 ${
                        dev.online ? 'text-emerald-400' : 'text-slate-400'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          dev.online ? 'bg-emerald-400' : 'bg-slate-500'
                        }`}
                      />
                      {dev.online ? 'Online' : 'Offline'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span className="truncate">
                      {dev.os} · {dev.browser}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopy(dev.deviceId)}
                        title="Copy PC ID"
                        className="p-1.5 rounded-lg bg-[#0B1530] border border-cyan-500/20 hover:border-cyan-400 text-slate-300 hover:text-white"
                      >
                        {copiedId === dev.deviceId ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                      </button>
                      {!isSelf && (
                        <button
                          type="button"
                          onClick={() => onConnectToRoom(dev.roomId)}
                          className="px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/30 text-cyan-300 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Link2 className="w-3 h-3" />
                          <span>Connect</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Online Peers in Active Room */}
        <section className="lg:col-span-6 aero-glass rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <MonitorSmartphone className="w-4 h-4 text-cyan-400" />
              <span>Active Room Peers</span>
            </div>
            <span className="text-xs font-mono text-slate-400">{onlinePeers.length} connected</span>
          </div>

          {onlinePeers.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              No peers currently connected in your active room.
            </div>
          ) : (
            <div className="space-y-2.5">
              {onlinePeers.map((peer) => (
                <div
                  key={peer.id}
                  className="p-3.5 rounded-xl bg-[#070E22]/80 border border-cyan-500/20 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-blue-500/15 border border-blue-400/30 flex items-center justify-center text-blue-300 shrink-0">
                      {peer.deviceType === 'mobile' ? (
                        <Smartphone className="w-4 h-4" />
                      ) : (
                        <Laptop className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{peer.name}</div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {peer.os || 'Unknown OS'} · {peer.browser || 'Browser'} ·{' '}
                        <span className="text-cyan-300 capitalize">{peer.role}</span>
                      </div>
                    </div>
                  </div>
                  <span className="flex items-center gap-1.5 text-[11px] text-emerald-400 font-semibold shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    Online
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Saved Remote Devices */}
        <section className="lg:col-span-6 aero-glass rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">Saved Devices</h3>
            <span className="text-xs text-slate-400">Stored in browser localStorage</span>
          </div>

          <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Device label (e.g. Office PC)"
              maxLength={40}
              className="sm:col-span-5 px-3 py-2 rounded-lg bg-[#060B1A] border border-cyan-500/25 text-xs text-white outline-none focus:border-cyan-400"
            />
            <input
              type="text"
              value={newRoomId}
              onChange={(e) => setNewRoomId(e.target.value.toUpperCase())}
              placeholder="Room ID"
              maxLength={32}
              className="sm:col-span-4 px-3 py-2 rounded-lg bg-[#060B1A] border border-cyan-500/25 text-xs text-white font-mono outline-none focus:border-cyan-400"
            />
            <button
              type="submit"
              className="sm:col-span-3 aero-btn-cyan py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Save</span>
            </button>
          </form>

          {savedDevices.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400">
              No saved devices yet. Add a workstation Room ID above for one-click reconnection.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto">
              {savedDevices.map((dev) => (
                <div
                  key={dev.id}
                  className="p-3 rounded-xl bg-[#070E22]/80 border border-cyan-500/15 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">{dev.name}</div>
                    <div className="text-[11px] font-mono text-slate-400 truncate">
                      Room: {dev.lastRoomId || '—'} · {dev.os}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {dev.lastRoomId && (
                      <button
                        type="button"
                        onClick={() => onConnectToRoom(dev.lastRoomId!)}
                        className="px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/30 text-cyan-300 text-[11px] font-semibold flex items-center gap-1"
                      >
                        <Link2 className="w-3 h-3" />
                        <span>Connect</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onRemoveSavedDevice(dev.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10"
                      aria-label="Remove saved device"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
