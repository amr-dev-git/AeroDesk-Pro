import React, { useState } from 'react';
import { ClipboardCheck, Copy, Send, ClipboardPaste, AlertCircle, Check } from 'lucide-react';
import { ClipboardItem } from '../types/remote';
import { webrtcManager } from '../services/webrtc';

interface ClipboardPanelProps {
  allowClipboard: boolean;
  history: ClipboardItem[];
  onAddHistory: (item: ClipboardItem) => void;
  onLog: (level: 'info' | 'warn' | 'error' | 'success', message: string) => void;
}

export const ClipboardPanel: React.FC<ClipboardPanelProps> = ({
  allowClipboard,
  history,
  onAddHistory,
  onLog,
}) => {
  const [textInput, setTextInput] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; message: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const showFeedback = (type: 'ok' | 'err', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 3500);
  };

  const handleReadLocalClipboard = async () => {
    if (!navigator.clipboard?.readText) {
      showFeedback('err', 'Browser Clipboard read API is unavailable in this context. Paste manually below.');
      return;
    }
    try {
      const text = await navigator.clipboard.readText();
      if (!text) {
        showFeedback('err', 'Local clipboard is empty.');
        return;
      }
      setTextInput(text);
      showFeedback('ok', 'Read text from your local clipboard.');
    } catch {
      showFeedback('err', 'Clipboard read permission denied by browser. Use Ctrl+V in the text box below.');
      onLog('warn', 'Browser denied navigator.clipboard.readText() permission.');
    }
  };

  const handleSendClipboard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!allowClipboard) {
      showFeedback('err', 'Clipboard synchronization is disabled by the Host.');
      return;
    }
    if (!textInput.trim()) return;

    const payload = { text: textInput, timestamp: Date.now() };
    webrtcManager.sendData('remote_clipboard', payload);
    onAddHistory({
      id: 'clip_' + Math.random().toString(36).substring(2, 9),
      text: textInput,
      direction: 'sent',
      timestamp: Date.now(),
    });
    onLog('info', `Sent clipboard text (${textInput.length} chars) to remote peer.`);
    showFeedback('ok', 'Sent text to remote peer.');
    setTextInput('');
  };

  const handleCopyItem = async (item: ClipboardItem) => {
    if (!navigator.clipboard?.writeText) {
      showFeedback('err', 'Clipboard write API unavailable in this browser.');
      return;
    }
    try {
      await navigator.clipboard.writeText(item.text);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId(null), 2000);
      showFeedback('ok', 'Copied to local system clipboard.');
    } catch {
      showFeedback('err', 'Failed to write to local clipboard due to browser permissions.');
    }
  };

  return (
    <div className="space-y-5 max-w-5xl mx-auto">
      <section className="aero-glass rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-cyan-400" />
              <span>Permission-Controlled Clipboard Sync</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Exchange text snippets securely between connected peers. Browser security requires explicit permission for
              automatic clipboard reads.
            </p>
          </div>
          <span className={`text-xs font-mono ${allowClipboard ? 'text-emerald-400' : 'text-rose-400'}`}>
            {allowClipboard ? 'Sync Enabled' : 'Disabled by Host'}
          </span>
        </div>

        {feedback && (
          <div
            className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
              feedback.type === 'ok'
                ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200'
                : 'bg-amber-950/50 border-amber-500/40 text-amber-200'
            }`}
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{feedback.message}</span>
          </div>
        )}

        <form onSubmit={handleSendClipboard} className="space-y-3">
          <textarea
            rows={4}
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            placeholder="Paste or type text to send to the connected peer..."
            className="w-full p-3.5 rounded-xl bg-[#060B1A] border border-cyan-500/25 focus:border-cyan-400 text-xs text-white font-mono outline-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleReadLocalClipboard}
              className="px-4 py-2 rounded-xl bg-[#0B1530] border border-cyan-500/30 hover:border-cyan-400 text-xs font-semibold text-slate-200 flex items-center gap-1.5"
            >
              <ClipboardPaste className="w-3.5 h-3.5 text-cyan-400" />
              <span>Read Local Clipboard</span>
            </button>

            <button
              type="submit"
              disabled={!allowClipboard || !textInput.trim()}
              className="aero-btn-cyan disabled:opacity-40 px-5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send to Remote Peer</span>
            </button>
          </div>
        </form>
      </section>

      <section className="aero-glass rounded-2xl p-6 space-y-3">
        <h3 className="text-sm font-bold text-white">Synced Clipboard History</h3>
        {history.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400">No clipboard items synced in this session.</div>
        ) : (
          <div className="space-y-2.5">
            {history.map((item) => (
              <div
                key={item.id}
                className="p-3.5 rounded-xl bg-[#070E22]/80 border border-cyan-500/20 flex items-start justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 text-[10px] font-mono text-slate-400">
                    <span className={item.direction === 'sent' ? 'text-cyan-300' : 'text-emerald-300'}>
                      {item.direction === 'sent' ? 'SENT' : 'RECEIVED'}
                    </span>
                    <span>·</span>
                    <span>{new Date(item.timestamp).toLocaleTimeString()}</span>
                  </div>
                  <pre className="text-xs font-mono text-slate-200 whitespace-pre-wrap break-all">{item.text}</pre>
                </div>

                <button
                  type="button"
                  onClick={() => handleCopyItem(item)}
                  className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-slate-200 flex items-center gap-1 shrink-0"
                >
                  {copiedId === item.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
