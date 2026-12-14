import React, { useEffect, useRef, useState } from 'react';
import {
  AppWindow,
  PictureInPicture2,
  Info,
  CheckCircle2,
  XCircle,
  Monitor,
  Share2,
} from 'lucide-react';
import { webrtcManager } from '../services/webrtc';
import { CaptureSurface, StreamStats } from '../types/remote';

interface VirtualDesktopProps {
  role: 'host' | 'client';
  isHosting: boolean;
  hasRemoteStream: boolean;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  stats: StreamStats;
  captureSurface: CaptureSurface;
  displayMediaSupported: boolean;
  onStartWindowShare: () => void;
}

export const VirtualDesktop: React.FC<VirtualDesktopProps> = ({
  role,
  isHosting,
  hasRemoteStream,
  localStream,
  remoteStream,
  stats,
  displayMediaSupported,
  onStartWindowShare,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [pipError, setPipError] = useState<string | null>(null);
  const activeStream = role === 'host' ? localStream : remoteStream;
  const trackInfo = webrtcManager.getCaptureTrackInfo();

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.srcObject = activeStream || null;
      if (activeStream) {
        videoRef.current.play().catch(() => {});
      }
    }
  }, [activeStream]);

  const handleTogglePictureInPicture = async () => {
    setPipError(null);
    if (!videoRef.current || !activeStream) {
      setPipError('Start hosting or connect to a stream before popping out Picture-in-Picture.');
      return;
    }
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (typeof videoRef.current.requestPictureInPicture === 'function') {
        await videoRef.current.requestPictureInPicture();
      } else {
        setPipError('Picture-in-Picture is not supported by this browser.');
      }
    } catch {
      setPipError('Browser blocked Picture-in-Picture activation.');
    }
  };

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      {/* Browser Workspace Header */}
      <section className="aero-glass rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <AppWindow className="w-4 h-4 text-cyan-400" />
              <span>Browser Windowed Stream Workspace</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Real browser-supported window capture, Picture-in-Picture pop-out, and transparent platform boundary
              reporting.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {displayMediaSupported && (
              <button
                type="button"
                onClick={onStartWindowShare}
                className="px-3.5 py-2 rounded-xl bg-[#0B1530] border border-cyan-500/35 hover:border-cyan-400 text-xs font-semibold text-white flex items-center gap-1.5"
              >
                <Share2 className="w-3.5 h-3.5 text-cyan-400" />
                <span>Pick Application Window</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleTogglePictureInPicture}
              className="aero-btn-cyan px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <PictureInPicture2 className="w-3.5 h-3.5" />
              <span>Pop-Out Stream (PiP)</span>
            </button>
          </div>
        </div>

        {pipError && (
          <div className="p-3 rounded-xl bg-amber-950/50 border border-amber-500/35 text-xs text-amber-200">
            {pipError}
          </div>
        )}

        {/* Active Captured Surface Preview & Track Metadata */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-8 rounded-xl border border-cyan-500/20 bg-[#040711] overflow-hidden min-h-[300px] flex items-center justify-center">
            {activeStream ? (
              <video ref={videoRef} autoPlay playsInline muted={role === 'host'} className="w-full h-full max-h-[420px] object-contain" />
            ) : (
              <div className="p-6 text-center max-w-sm">
                <Monitor className="w-10 h-10 text-slate-500 mx-auto mb-2.5" />
                <div className="text-sm font-semibold text-white">No Active Window Stream</div>
                <p className="text-xs text-slate-400 mt-1">
                  Start hosting a window or connect to a peer to view and pop out the live WebRTC stream here.
                </p>
              </div>
            )}
          </div>

          <div className="lg:col-span-4 rounded-xl bg-[#070E22]/85 border border-cyan-500/20 p-4 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="text-xs font-bold text-white uppercase tracking-wider">Captured Track Details</div>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">Surface Type:</span>
                  <span className="font-mono text-cyan-300">{trackInfo?.surface || (hasRemoteStream ? 'remote-video' : 'None')}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Track Label:</span>
                  <span className="font-mono text-slate-200 truncate max-w-[160px]">{trackInfo?.label || '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Measured Size:</span>
                  <span className="font-mono text-slate-200">
                    {trackInfo?.width && trackInfo?.height ? `${trackInfo.width}×${trackInfo.height}` : stats.resolution}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Frame Rate:</span>
                  <span className="font-mono text-emerald-400">
                    {isHosting || hasRemoteStream ? `${trackInfo?.frameRate || stats.fps} FPS` : '—'}
                  </span>
                </div>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-blue-950/40 border border-blue-500/25 text-[11px] text-slate-300 leading-relaxed flex gap-2">
              <Info className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
              <span>
                AeroDesk Pro runs strictly inside the browser WebRTC sandbox. It does not simulate an OS desktop or
                inject OS-level hardware events without a native companion agent.
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Explicit Browser vs Native OS Capability Boundary */}
      <section className="aero-glass rounded-2xl p-6 space-y-4">
        <h3 className="text-sm font-bold text-white">Browser Sandbox Capabilities vs. Native OS Agent</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="p-4 rounded-xl bg-[#070E22]/80 border border-emerald-500/25 space-y-2.5">
            <div className="font-bold text-emerald-300">Supported Directly in Desktop/Mobile Browsers</div>
            <ul className="space-y-1.5 text-slate-300">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                <span>Desktop screen, single OS window, or browser tab capture via getDisplayMedia()</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                <span>Peer-to-peer WebRTC media streaming, Picture-in-Picture pop-out, and fullscreen</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                <span>Bidirectional RTCDataChannel remote pointer telemetry, touch gestures, file & clipboard sync</span>
              </li>
            </ul>
          </div>

          <div className="p-4 rounded-xl bg-[#070E22]/80 border border-amber-500/25 space-y-2.5">
            <div className="font-bold text-amber-300">Requires Companion Native OS Agent (Not Browser-Capable)</div>
            <ul className="space-y-1.5 text-slate-300">
              <li className="flex items-start gap-2">
                <XCircle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                <span>OS-level mouse/keyboard cursor synthesis outside the browser tab (SetCursorPos / SendInput)</span>
              </li>
              <li className="flex items-start gap-2">
                <XCircle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                <span>Unattended background access, lock-screen Ctrl+Alt+Del, or UAC elevation prompts</span>
              </li>
              <li className="flex items-start gap-2">
                <XCircle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                <span>Programmatic OS window enumeration or Android background screen hosting without user consent</span>
              </li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
};
