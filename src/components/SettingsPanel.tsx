import React from 'react';
import { Settings as SettingsIcon, Sliders, ShieldCheck } from 'lucide-react';
import { CodecCapabilityInfo, StreamQualityConfig } from '../types/remote';

interface SettingsPanelProps {
  config: StreamQualityConfig;
  onUpdateConfig: (next: StreamQualityConfig) => void;
  supportedCodecs: CodecCapabilityInfo[];
}

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  config,
  onUpdateConfig,
  supportedCodecs,
}) => {
  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      <section className="aero-glass rounded-2xl p-6 space-y-6">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <SettingsIcon className="w-4 h-4 text-cyan-400" />
            <span>Stream Quality, Permissions & Connection Settings</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Adjust capture resolution, frame rate, max bitrate, verified browser codecs, and session permissions.
          </p>
        </div>

        {/* Resolution */}
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider">
            Target Capture Resolution
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {(
              [
                { id: 'auto', label: 'Auto (Native)', sub: 'Match window' },
                { id: '720p', label: '720p HD', sub: '1280×720' },
                { id: '1080p', label: '1080p FHD', sub: '1920×1080' },
                { id: '1440p', label: '1440p QHD', sub: '2560×1440' },
              ] as const
            ).map((res) => (
              <button
                key={res.id}
                type="button"
                onClick={() => onUpdateConfig({ ...config, resolution: res.id })}
                className={`p-3 rounded-xl border text-left transition-all ${
                  config.resolution === res.id
                    ? 'bg-cyan-500/15 border-cyan-400 text-white'
                    : 'bg-[#060B1A] border-cyan-500/20 text-slate-300 hover:border-cyan-400/40'
                }`}
              >
                <div className="text-xs font-bold">{res.label}</div>
                <div className="text-[11px] font-mono text-slate-400">{res.sub}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Frame Rate & Bitrate */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider">
              Target Frame Rate
            </label>
            <div className="grid grid-cols-3 gap-2">
              {([15, 30, 60] as const).map((fps) => (
                <button
                  key={fps}
                  type="button"
                  onClick={() => onUpdateConfig({ ...config, frameRate: fps })}
                  className={`py-2 rounded-xl border text-xs font-bold transition-colors ${
                    config.frameRate === fps
                      ? 'aero-btn-cyan border-transparent'
                      : 'bg-[#060B1A] border-cyan-500/20 text-slate-300'
                  }`}
                >
                  {fps} FPS
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                Max Video Bitrate
              </label>
              <span className="font-mono text-xs font-bold text-cyan-300">{config.bitrateMbps} Mbps</span>
            </div>
            <input
              type="range"
              min={2}
              max={50}
              step={2}
              value={config.bitrateMbps}
              onChange={(e) => onUpdateConfig({ ...config, bitrateMbps: Number(e.target.value) })}
              className="w-full accent-cyan-400 cursor-pointer"
            />
            <div className="flex justify-between text-[10px] font-mono text-slate-500">
              <span>2 Mbps (Low)</span>
              <span>15 Mbps (Standard)</span>
              <span>50 Mbps (High)</span>
            </div>
          </div>
        </div>

        {/* Preferred Codec (Strictly browser-verified) */}
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider">
            Preferred Video Codec (Detected in This Browser)
          </label>
          <select
            value={config.preferredCodec}
            onChange={(e) => onUpdateConfig({ ...config, preferredCodec: e.target.value })}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#060B1A] border border-cyan-500/25 text-xs text-white font-mono outline-none focus:border-cyan-400"
          >
            {supportedCodecs.map((c) => (
              <option key={c.mimeType} value={c.mimeType}>
                {c.label} ({c.mimeType})
              </option>
            ))}
          </select>
        </div>

        {/* Media & Permission Toggles */}
        <div className="pt-3 border-t border-cyan-500/15 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-white uppercase tracking-wider">
            <ShieldCheck className="w-4 h-4 text-cyan-400" />
            <span>Media & Security Permissions</span>
          </div>

          {(
            [
              {
                key: 'adaptiveQuality',
                title: 'Adaptive Streaming Quality',
                desc: 'Automatically lower target bitrate when WebRTC detects packet loss or high RTT.',
              },
              {
                key: 'enableAudio',
                title: 'Capture System / Tab Audio',
                desc: 'Request audio track alongside screen/tab capture when supported by browser.',
              },
              {
                key: 'allowControl',
                title: 'Allow Remote Control Input',
                desc: 'Permit connected clients to send pointer and keyboard events to the session.',
              },
              {
                key: 'allowFileTransfer',
                title: 'Allow File Transfers',
                desc: 'Permit peer-to-peer file upload and download packets in the active room.',
              },
              {
                key: 'allowClipboard',
                title: 'Allow Clipboard Synchronization',
                desc: 'Permit bidirectional clipboard snippet sharing in the active room.',
              },
            ] as const
          ).map((toggle) => (
            <label
              key={toggle.key}
              className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-[#070E22]/80 border border-cyan-500/15 cursor-pointer"
            >
              <div>
                <div className="text-xs font-semibold text-white">{toggle.title}</div>
                <div className="text-[11px] text-slate-400">{toggle.desc}</div>
              </div>
              <input
                type="checkbox"
                checked={config[toggle.key]}
                onChange={(e) => onUpdateConfig({ ...config, [toggle.key]: e.target.checked })}
                className="w-4 h-4 accent-cyan-400 rounded cursor-pointer shrink-0"
              />
            </label>
          ))}
        </div>
      </section>
    </div>
  );
};
