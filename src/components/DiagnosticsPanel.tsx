import React, { useState, useEffect } from 'react';
import { Activity, RotateCw, CheckCircle2, XCircle, Cpu } from 'lucide-react';
import { CodecCapabilityInfo, StreamStats } from '../types/remote';
import { SignalingConnectionState } from '../services/signaling';
import { webrtcManager } from '../services/webrtc';

interface DiagnosticsPanelProps {
  stats: StreamStats;
  signalingState: SignalingConnectionState;
  signalingLatencyMs: number;
  supportedCodecs: CodecCapabilityInfo[];
}

export const DiagnosticsPanel: React.FC<DiagnosticsPanelProps> = ({
  stats,
  signalingState,
  signalingLatencyMs,
  supportedCodecs,
}) => {
  const [probing, setProbing] = useState(true);
  const [rttHistory, setRttHistory] = useState<number[]>([]);
  const [latestHttpRtt, setLatestHttpRtt] = useState<number | null>(null);
  const [turnConfigured, setTurnConfigured] = useState<boolean>(false);

  const displayMediaOk = webrtcManager.isDisplayMediaSupported();
  const rtcSupported = typeof RTCPeerConnection !== 'undefined';
  const clipboardReadOk = typeof navigator !== 'undefined' && Boolean(navigator.clipboard?.readText);
  const touchSupported = typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0);

  useEffect(() => {
    fetch('/api/ice-servers')
      .then((r) => r.json())
      .then((d) => setTurnConfigured(Boolean(d.turnConfigured)))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!probing) return;
    const probe = async () => {
      const start = performance.now();
      try {
        const res = await fetch('/api/diagnostic/echo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ t: Date.now() }),
        });
        if (res.ok) {
          const rtt = Math.max(1, Math.round(performance.now() - start));
          setLatestHttpRtt(rtt);
          setRttHistory((prev) => [...prev.slice(-19), rtt]);
        }
      } catch {
        // Ignore transient offline error
      }
    };
    probe();
    const timer = setInterval(probe, 2500);
    return () => clearInterval(timer);
  }, [probing]);

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      {/* WebRTC & ICE States */}
      <section className="aero-glass rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-cyan-400" />
              <span>WebRTC & Network Diagnostics</span>
            </h2>
            <p className="text-xs text-slate-400">
              Live connection states, ICE states, verified browser codecs, and real server echo RTT probes.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setProbing((p) => !p)}
            className="px-3 py-1.5 rounded-lg bg-[#0B1530] border border-cyan-500/30 text-xs font-semibold text-cyan-300 flex items-center gap-1.5"
          >
            <RotateCw className={`w-3.5 h-3.5 ${probing ? 'animate-spin' : ''}`} />
            <span>{probing ? 'Probing RTT' : 'Probe Paused'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs">
          <div className="p-3 rounded-xl bg-[#060B1A] border border-cyan-500/20">
            <div className="text-[10px] text-slate-400 uppercase">PeerConnection</div>
            <div className="text-sm font-bold text-cyan-300 mt-0.5">{stats.connectionState}</div>
          </div>
          <div className="p-3 rounded-xl bg-[#060B1A] border border-cyan-500/20">
            <div className="text-[10px] text-slate-400 uppercase">ICE Connection</div>
            <div className="text-sm font-bold text-emerald-300 mt-0.5">{stats.iceConnectionState}</div>
          </div>
          <div className="p-3 rounded-xl bg-[#060B1A] border border-cyan-500/20">
            <div className="text-[10px] text-slate-400 uppercase">ICE Gathering</div>
            <div className="text-sm font-bold text-blue-300 mt-0.5">{stats.iceGatheringState}</div>
          </div>
          <div className="p-3 rounded-xl bg-[#060B1A] border border-cyan-500/20">
            <div className="text-[10px] text-slate-400 uppercase">Signaling WS</div>
            <div className="text-sm font-bold text-white mt-0.5">{signalingState}</div>
          </div>
        </div>

        {/* Measured WebRTC Stats & HTTP RTT Graph */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 p-4 rounded-xl bg-[#060B1A] border border-cyan-500/20 space-y-3">
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="text-slate-300">Server Echo HTTP RTT</span>
              <span className="text-emerald-400 font-bold">
                {latestHttpRtt !== null ? `${latestHttpRtt} ms` : 'Measuring...'} (WS: {signalingLatencyMs || '—'} ms)
              </span>
            </div>

            <div className="h-24 flex items-end gap-1.5 pt-2">
              {rttHistory.length === 0 ? (
                <div className="w-full text-center text-xs text-slate-500 self-center">Waiting for samples...</div>
              ) : (
                rttHistory.map((val, idx) => {
                  const pct = Math.min(100, Math.max(12, (val / 100) * 100));
                  return (
                    <div key={idx} className="flex-1 flex flex-col items-center justify-end h-full group relative">
                      <div
                        style={{ height: `${pct}%` }}
                        className={`w-full rounded-t ${
                          val <= 50 ? 'bg-emerald-400' : val <= 120 ? 'bg-cyan-400' : 'bg-amber-400'
                        }`}
                      />
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="lg:col-span-5 p-4 rounded-xl bg-[#060B1A] border border-cyan-500/20 space-y-2 text-xs font-mono">
            <div className="text-slate-300 font-sans font-bold mb-1">Active RTP Measurements</div>
            <div className="flex justify-between"><span className="text-slate-400">Resolution:</span><span className="text-white">{stats.resolution}</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Measured FPS:</span><span className="text-cyan-300">{stats.fps}</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Outbound:</span><span className="text-cyan-300">{stats.outboundBitrateMbps} Mbps</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Inbound:</span><span className="text-emerald-300">{stats.inboundBitrateMbps} Mbps</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Packet Loss:</span><span className="text-slate-200">{stats.packetLossPercent}%</span></div>
            <div className="flex justify-between"><span className="text-slate-400">TURN Relay:</span><span className="text-slate-200">{turnConfigured ? 'Configured' : 'STUN Only'}</span></div>
          </div>
        </div>
      </section>

      {/* Browser Capability & Verified Codec List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <section className="aero-glass rounded-2xl p-6 space-y-3">
          <h3 className="text-sm font-bold text-white">Runtime API Capabilities</h3>
          <div className="space-y-2.5 text-xs">
            {[
              { label: 'WebRTC RTCPeerConnection', ok: rtcSupported },
              { label: 'Screen & Window Capture (getDisplayMedia)', ok: displayMediaOk },
              { label: 'Clipboard Read API', ok: clipboardReadOk },
              { label: 'Touch / Mobile Gesture Events', ok: touchSupported },
            ].map((item) => (
              <div key={item.label} className="p-3 rounded-xl bg-[#070E22]/80 border border-cyan-500/15 flex items-center justify-between">
                <span className="text-slate-200">{item.label}</span>
                {item.ok ? (
                  <span className="flex items-center gap-1 text-emerald-400 font-semibold">
                    <CheckCircle2 className="w-4 h-4" /> Supported
                  </span>
                ) : (
                  <span className="flex items-center gap-1 text-amber-400 font-semibold">
                    <XCircle className="w-4 h-4" /> Unavailable
                  </span>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="aero-glass rounded-2xl p-6 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Cpu className="w-4 h-4 text-cyan-400" />
            <span>Verified Browser Video Codecs</span>
          </h3>
          <p className="text-xs text-slate-400">
            Reported dynamically by <code className="text-cyan-300">RTCRtpSender.getCapabilities('video')</code>:
          </p>
          <div className="space-y-2 max-h-56 overflow-y-auto">
            {supportedCodecs.map((c) => (
              <div key={c.mimeType} className="p-2.5 rounded-lg bg-[#070E22]/80 border border-cyan-500/15 text-xs flex items-center justify-between">
                <span className="font-mono font-semibold text-white">{c.label}</span>
                <span className="font-mono text-[11px] text-slate-400">{c.mimeType}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
