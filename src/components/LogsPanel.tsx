import React, { useState } from 'react';
import { ScrollText, Trash2, Download, Search } from 'lucide-react';
import { LogEntry } from '../types/remote';

interface LogsPanelProps {
  logs: LogEntry[];
  onClearLogs: () => void;
}

export const LogsPanel: React.FC<LogsPanelProps> = ({ logs, onClearLogs }) => {
  const [filterLevel, setFilterLevel] = useState<'all' | LogEntry['level']>('all');
  const [search, setSearch] = useState('');

  const filtered = logs.filter((entry) => {
    if (filterLevel !== 'all' && entry.level !== filterLevel) return false;
    if (
      search.trim() &&
      !entry.message.toLowerCase().includes(search.toLowerCase()) &&
      !entry.source.toLowerCase().includes(search.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const handleExport = () => {
    const content = JSON.stringify(logs, null, 2);
    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aerodesk-logs-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      <section className="aero-glass rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <ScrollText className="w-4 h-4 text-cyan-400" />
              <span>Session & Signaling Event Logs</span>
            </h2>
            <p className="text-xs text-slate-400">
              Real-time audit trail of WebSocket signaling, WebRTC handshakes, security checks, and transfers.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExport}
              disabled={logs.length === 0}
              className="px-3 py-1.5 rounded-lg bg-[#0B1530] border border-cyan-500/30 text-xs text-slate-200 hover:text-white flex items-center gap-1.5 disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON</span>
            </button>
            <button
              type="button"
              onClick={onClearLogs}
              disabled={logs.length === 0}
              className="px-3 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300 hover:bg-rose-500/25 flex items-center gap-1.5 disabled:opacity-40"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[#060B1A] border border-cyan-500/20">
            {(['all', 'info', 'success', 'warn', 'error'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setFilterLevel(lvl)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize transition-colors ${
                  filterLevel === lvl ? 'bg-cyan-500/25 text-cyan-200' : 'text-slate-400 hover:text-white'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter logs..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#060B1A] border border-cyan-500/25 text-xs text-white outline-none focus:border-cyan-400"
            />
          </div>
        </div>

        {/* Log List */}
        <div className="rounded-xl bg-[#050914] border border-cyan-500/20 divide-y divide-cyan-500/10 max-h-[480px] overflow-y-auto font-mono text-xs">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-slate-500">No matching log entries.</div>
          ) : (
            filtered.map((entry) => (
              <div key={entry.id} className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center gap-2">
                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    {new Date(entry.timestamp).toLocaleTimeString()}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] uppercase font-bold ${
                      entry.level === 'error'
                        ? 'bg-rose-500/20 text-rose-300'
                        : entry.level === 'warn'
                        ? 'bg-amber-500/20 text-amber-300'
                        : entry.level === 'success'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-cyan-500/20 text-cyan-300'
                    }`}
                  >
                    {entry.level}
                  </span>
                  <span className="text-[11px] text-blue-300 font-semibold w-24 truncate">
                    {entry.source}
                  </span>
                </div>
                <span className="text-slate-200 break-words">{entry.message}</span>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};
