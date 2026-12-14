import React, { useRef, useState } from 'react';
import {
  FolderSync,
  Upload,
  Download,
  X,
  CheckCircle2,
  AlertCircle,
  Ban,
  File as FileIcon,
} from 'lucide-react';
import { FileTransferItem } from '../types/remote';
import { webrtcManager } from '../services/webrtc';

interface FileTransferPanelProps {
  transfers: FileTransferItem[];
  allowFileTransfer: boolean;
  isPeerConnected: boolean;
  onLog: (level: 'info' | 'warn' | 'error' | 'success', message: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const FileTransferPanel: React.FC<FileTransferPanelProps> = ({
  transfers,
  allowFileTransfer,
  isPeerConnected,
  onLog,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    if (!allowFileTransfer) {
      onLog('warn', 'File transfer blocked: File Transfer permission is disabled.');
      return;
    }

    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i];
      onLog('info', `Starting transfer for "${file.name}" (${formatBytes(file.size)})`);
      const res = await webrtcManager.sendFile(file);
      if (res.status === 'failed') {
        onLog('error', res.error || `Transfer failed for ${file.name}`);
      } else if (res.status === 'completed') {
        onLog('success', `Sent "${file.name}" successfully.`);
      }
    }
  };

  return (
    <div className="space-y-5 max-w-5xl mx-auto">
      <section className="aero-glass rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <FolderSync className="w-4 h-4 text-cyan-400" />
              <span>Peer-to-Peer File Transfer</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Chunked binary transfer over WebRTC DataChannel (50 MB max per file, sanitized filenames).
            </p>
          </div>

          <div className="text-xs font-mono">
            {allowFileTransfer ? (
              <span className="text-emerald-400">Permission: Enabled</span>
            ) : (
              <span className="text-rose-400">Permission: Disabled by Host</span>
            )}
          </div>
        </div>

        {/* Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleFiles(e.dataTransfer.files);
          }}
          className={`rounded-2xl border-2 border-dashed p-8 text-center transition-all ${
            isDragging
              ? 'border-cyan-400 bg-cyan-500/10'
              : 'border-cyan-500/25 bg-[#060B1A]/75 hover:border-cyan-400/50'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              handleFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <div className="w-12 h-12 rounded-xl bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center text-cyan-300 mx-auto mb-3">
            <Upload className="w-6 h-6" />
          </div>
          <div className="text-sm font-semibold text-white mb-1">
            Drop files here or select from your computer
          </div>
          <p className="text-xs text-slate-400 mb-4">
            {isPeerConnected
              ? 'Connected peer will receive files directly with instant Download link.'
              : 'Connect a Host and Client in a room first to deliver files between PCs.'}
          </p>
          <button
            type="button"
            disabled={!allowFileTransfer}
            onClick={() => fileInputRef.current?.click()}
            className="aero-btn-cyan disabled:opacity-40 px-5 py-2 rounded-xl text-xs font-bold cursor-pointer"
          >
            Select Files to Send
          </button>
        </div>
      </section>

      {/* Transfer Queue */}
      <section className="aero-glass rounded-2xl p-6 space-y-4">
        <h3 className="text-sm font-bold text-white">Transfer Queue</h3>

        {transfers.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">No file transfers yet.</div>
        ) : (
          <div className="space-y-3">
            {transfers.map((item) => (
              <div
                key={item.id}
                className="p-3.5 rounded-xl bg-[#070E22]/85 border border-cyan-500/20 space-y-2"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileIcon className="w-4 h-4 text-cyan-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">{item.name}</div>
                      <div className="text-[11px] font-mono text-slate-400">
                        {formatBytes(item.size)} · {item.direction === 'upload' ? 'Sending' : 'Receiving'} ·{' '}
                        <span className="capitalize">{item.status}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {item.status === 'transferring' && (
                      <button
                        type="button"
                        onClick={() => webrtcManager.cancelFileTransfer(item.id)}
                        className="px-2.5 py-1 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-300 hover:bg-rose-500/30 text-[11px] font-semibold flex items-center gap-1"
                      >
                        <X className="w-3 h-3" />
                        <span>Cancel</span>
                      </button>
                    )}

                    {item.status === 'completed' && item.downloadUrl && (
                      <a
                        href={item.downloadUrl}
                        download={item.name}
                        className="px-3 py-1 rounded-lg aero-btn-cyan text-[11px] font-bold flex items-center gap-1"
                      >
                        <Download className="w-3 h-3" />
                        <span>Save File</span>
                      </a>
                    )}

                    {item.status === 'completed' && !item.downloadUrl && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    )}

                    {item.status === 'cancelled' && <Ban className="w-4 h-4 text-amber-400" />}
                    {item.status === 'failed' && <AlertCircle className="w-4 h-4 text-rose-400" />}
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    style={{ width: `${item.progress}%` }}
                    className={`h-full transition-all ${
                      item.status === 'failed'
                        ? 'bg-rose-500'
                        : item.status === 'cancelled'
                        ? 'bg-amber-500'
                        : 'bg-gradient-to-r from-cyan-400 to-blue-500'
                    }`}
                  />
                </div>
                {item.error && <div className="text-[11px] text-rose-300">{item.error}</div>}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
