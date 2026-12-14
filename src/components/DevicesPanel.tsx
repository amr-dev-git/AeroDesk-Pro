import React, { useState } from 'react';
import {
  MonitorSmartphone,
  Laptop,
  Smartphone,
  Plus,
  Trash2,
  Link2,
  Check,
  Edit3,
} from 'lucide-react';
import { PeerInfo, SavedDevice } from '../types/remote';

interface DevicesPanelProps {
  currentDevice: SavedDevice;
  onRenameCurrentDevice: (name: string) => void;
  onlinePeers: PeerInfo[];
  savedDevices: SavedDevice[];
  onAddSavedDevice: (name: string, roomId: string) => void;
  onRemoveSavedDevice: (id: string) => void;
  onConnectToRoom: (roomId: string) => void;
}

export const DevicesPanel: React.FC<DevicesPanelProps> = ({
  currentDevice,
  onRenameCurrentDevice,
  onlinePeers,
  savedDevices,
  onAddSavedDevice,
  onRemoveSavedDevice,
  onConnectToRoom,
}) => {
  const [newName, setNewName] = useState('');
  const [newRoomId, setNewRoomId] = useState('');
  const [editingCurrent, setEditingCurrent] = useState(false);
  const [currentNameInput, setCurrentNameInput] = useState(currentDevice.name);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newRoomId.trim()) return;
    onAddSavedDevice(newName.trim(), newRoomId.trim().toUpperCase());
    setNewName('');
    setNewRoomId('');
  };

  const handleSaveCurrentName = (e: React.FormEvent) => {
    e.preventDefault();
    if (currentNameInput.trim()) {
      onRenameCurrentDevice(currentNameInput.trim().slice(0, 32));
    }
    setEditingCurrent(false);
  };

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      {/* Local Workstation Registration */}
      <section className="aero-glass rounded-2xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center text-cyan-300 shrink-0">
              {currentDevice.deviceType === 'mobile' ? (
                <Smartphone className="w-6 h-6" />
              ) : (
                <Laptop className="w-6 h-6" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2">
                {editingCurrent ? (
                  <form onSubmit={handleSaveCurrentName} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={currentNameInput}
                      onChange={(e) => setCurrentNameInput(e.target.value)}
                      maxLength={32}
                      className="px-2.5 py-1 rounded-lg bg-[#060B1A] border border-cyan-400 text-sm text-white outline-none"
                    />
                    <button type="submit" className="p-1.5 rounded-lg aero-btn-cyan">
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  </form>
                ) : (
                  <>
                    <h2 className="text-base font-bold text-white">{currentDevice.name}</h2>
                    <button
                      type="button"
                      onClick={() => {
                        setCurrentNameInput(currentDevice.name);
                        setEditingCurrent(true);
                      }}
                      className="text-slate-400 hover:text-cyan-300"
                      aria-label="Rename this device"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
              <div className="text-xs text-slate-400 mt-0.5">
                This Browser Device · {currentDevice.os} · {currentDevice.browser}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span className="text-emerald-400 font-semibold">Registered Locally</span>
          </div>
        </div>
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
