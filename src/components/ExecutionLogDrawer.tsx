import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  X,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Clock,
  ChevronDown,
  ChevronRight,
  Laptop,
  Sparkles,
} from 'lucide-react';
import type { ExecutionLogEntry } from '../types';

interface ExecutionLogDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  entries: ExecutionLogEntry[];
  onClear: () => void;
  bridgeModeLabel: string;
}

const STATUS_META: Record<
  ExecutionLogEntry['status'],
  { label: string; className: string }
> = {
  running: {
    label: 'Running',
    className: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/35',
  },
  success: {
    label: 'Executed',
    className: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35',
  },
  simulated: {
    label: 'Simulated',
    className: 'bg-sky-500/15 text-sky-300 border-sky-400/35',
  },
  awaiting_approval: {
    label: 'Pending',
    className: 'bg-amber-500/15 text-amber-200 border-amber-400/35',
  },
  blocked: {
    label: 'Blocked',
    className: 'bg-red-500/15 text-red-300 border-red-400/35',
  },
  denied: {
    label: 'Denied',
    className: 'bg-slate-800 text-slate-300 border-slate-600/60',
  },
  error: {
    label: 'Error',
    className: 'bg-red-950/60 text-red-300 border-red-500/40',
  },
};

function safeStringify(val: unknown): string {
  try {
    return JSON.stringify(val, null, 2);
  } catch {
    return String(val);
  }
}

export const ExecutionLogDrawer: React.FC<ExecutionLogDrawerProps> = ({
  isOpen,
  onClose,
  entries,
  onClear,
  bridgeModeLabel,
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'issues'>('all');

  const visible =
    filter === 'issues'
      ? entries.filter((e) => ['blocked', 'denied', 'error', 'awaiting_approval'].includes(e.status))
      : entries;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.aside
          key="execution-log-drawer"
          initial={{ x: -420, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: -420, opacity: 0 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="fixed left-4 top-[68px] bottom-4 w-[390px] max-w-[calc(100vw-32px)] z-30 glass-surface rounded-2xl flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-cyan-500/15 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Activity className="w-4 h-4 text-cyan-400 shrink-0" />
              <span className="font-cyber text-sm font-semibold text-slate-100 truncate">
                Execution Log
              </span>
              <span className="font-mono text-[10px] text-cyan-300/90 tabular-nums">
                ({entries.length})
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={onClear}
                disabled={entries.length === 0}
                className="p-1.5 rounded-lg text-slate-400 hover:text-red-300 disabled:opacity-40 hover:bg-white/5 cursor-pointer"
                title="Clear execution log"
                aria-label="Clear execution log"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
                aria-label="Close execution log drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Bridge Mode & Filters */}
          <div className="px-3.5 py-2.5 border-b border-cyan-500/10 bg-slate-950/50 flex items-center justify-between gap-2 text-[10px] font-mono">
            <span className="flex items-center gap-1.5 text-slate-300 truncate">
              <Laptop className="w-3 h-3 text-cyan-400 shrink-0" />
              <span className="truncate">{bridgeModeLabel}</span>
            </span>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={`px-2 py-0.5 rounded-md border cursor-pointer ${
                  filter === 'all'
                    ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40'
                    : 'text-slate-400 border-transparent hover:text-slate-200'
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setFilter('issues')}
                className={`px-2 py-0.5 rounded-md border cursor-pointer ${
                  filter === 'issues'
                    ? 'bg-amber-500/20 text-amber-200 border-amber-400/40'
                    : 'text-slate-400 border-transparent hover:text-slate-200'
                }`}
              >
                Alerts
              </button>
            </div>
          </div>

          {/* Entries */}
          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {visible.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-4 text-slate-500">
                <Sparkles className="w-6 h-6 text-cyan-500/40 mb-2" />
                <p className="text-xs font-mono">No tool executions recorded yet.</p>
                <p className="text-[11px] text-slate-600 mt-1">
                  Every Gemini function call and Desktop Bridge command appears here in real time.
                </p>
              </div>
            ) : (
              visible.map((entry) => {
                const meta = STATUS_META[entry.status];
                const isExpanded = expandedId === entry.id;
                return (
                  <div
                    key={entry.id}
                    className="rounded-xl bg-slate-950/70 border border-slate-800/90 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : entry.id)}
                      className="w-full text-left px-3 py-2.5 flex items-start justify-between gap-2 hover:bg-slate-900/60 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {isExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          )}
                          <span className="font-mono text-xs font-semibold text-cyan-200 truncate">
                            {entry.toolName}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-300 leading-snug line-clamp-2 pl-5">
                          {entry.summary}
                        </p>
                        <div className="flex items-center gap-2 text-[10px] font-mono text-slate-500 pl-5">
                          <span className="flex items-center gap-1">
                            <Clock className="w-2.5 h-2.5" />
                            <span>{entry.timestamp}</span>
                          </span>
                          {entry.durationMs !== undefined && <span>{entry.durationMs}ms</span>}
                          <span className="capitalize">
                            {entry.source.replace(/_/g, ' ')}
                          </span>
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md font-mono text-[10px] border shrink-0 flex items-center gap-1 ${meta.className}`}
                      >
                        {entry.status === 'success' && <CheckCircle2 className="w-2.5 h-2.5" />}
                        {(entry.status === 'blocked' || entry.status === 'error') && (
                          <AlertTriangle className="w-2.5 h-2.5" />
                        )}
                        {entry.status === 'awaiting_approval' && (
                          <ShieldAlert className="w-2.5 h-2.5" />
                        )}
                        <span>{meta.label}</span>
                      </span>
                    </button>

                    {isExpanded && (
                      <div className="px-3 pb-3 pt-1 border-t border-slate-800/80 bg-black/50 space-y-2 font-mono text-[10px]">
                        <div>
                          <div className="text-slate-500 uppercase tracking-wider mb-1">
                            Arguments
                          </div>
                          <pre className="p-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 overflow-x-auto max-h-28">
                            {safeStringify(entry.args)}
                          </pre>
                        </div>
                        {entry.output !== undefined && (
                          <div>
                            <div className="text-slate-500 uppercase tracking-wider mb-1">
                              Result
                            </div>
                            <pre className="p-2 rounded-lg bg-slate-950 border border-slate-800 text-cyan-200 overflow-x-auto max-h-40">
                              {safeStringify(entry.output)}
                            </pre>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
};
