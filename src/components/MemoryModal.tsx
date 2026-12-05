import React, { useState } from 'react';
import { Brain, Plus, Trash2, X, Clock, Activity, FileText } from 'lucide-react';
import { MemoryState } from '../types';

interface MemoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  memory: MemoryState | null;
  onAddContext: (note: string) => Promise<void>;
  onDeleteContext: (id: string) => Promise<void>;
  onClearMemory: () => Promise<void>;
}

export const MemoryModal: React.FC<MemoryModalProps> = ({
  isOpen,
  onClose,
  memory,
  onAddContext,
  onDeleteContext,
  onClearMemory,
}) => {
  const [newNote, setNewNote] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  if (!isOpen) return null;

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNote.trim() || isSaving) return;
    setIsSaving(true);
    try {
      await onAddContext(newNote.trim());
      setNewNote('');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
      <div className="w-full max-w-4xl bg-slate-950 border border-cyan-500/30 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-900 border-b border-cyan-500/20">
          <div className="flex items-center space-x-3">
            <Brain className="w-5 h-5 text-cyan-400" />
            <div>
              <h2 className="font-cyber text-lg font-bold text-slate-100 tracking-wide">
                PERSISTENT LONG-TERM MEMORY & CONTEXT ENGINE
              </h2>
              <p className="font-mono text-xs text-slate-400">
                atlas_memory.json · Auto-injected into Gemini system instructions across sessions
              </p>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            <button
              onClick={onClearMemory}
              className="px-3 py-1.5 bg-red-950/50 hover:bg-red-900/60 text-red-300 border border-red-500/30 rounded-lg font-mono text-xs flex items-center space-x-1 cursor-pointer"
              title="Reset directive and diagnostic logs"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Purge Logs</span>
            </button>
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-red-400 transition-colors p-1 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Project Context & Preferences */}
          <div className="space-y-4">
            <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-4">
              <h3 className="font-mono text-xs uppercase tracking-wider text-cyan-300 mb-2 flex items-center space-x-1.5">
                <FileText className="w-3.5 h-3.5" />
                <span>Project & User Context Notes</span>
              </h3>

              <form onSubmit={handleAdd} className="flex items-center gap-2 mb-3">
                <input
                  type="text"
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                  placeholder="Add persistent context (e.g., Working on Rust API)..."
                  className="flex-1 bg-black/60 border border-cyan-500/30 rounded-lg px-3 py-2 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                />
                <button
                  type="submit"
                  disabled={!newNote.trim() || isSaving}
                  className="px-3 py-2 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-slate-950 rounded-lg font-mono text-xs font-semibold flex items-center space-x-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Save</span>
                </button>
              </form>

              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {(memory?.projectContext || []).map((item) => (
                  <div
                    key={item.id}
                    className="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5 flex items-start justify-between gap-2 text-xs"
                  >
                    <span className="text-slate-200 leading-relaxed">{item.note}</span>
                    <button
                      onClick={() => onDeleteContext(item.id)}
                      className="text-slate-500 hover:text-red-400 p-0.5 cursor-pointer shrink-0"
                      title="Remove context note"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
                {(memory?.projectContext || []).length === 0 && (
                  <p className="text-xs font-mono text-slate-500">No context notes stored yet.</p>
                )}
              </div>
            </div>

            {/* Diagnostic Log */}
            <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-4">
              <h3 className="font-mono text-xs uppercase tracking-wider text-cyan-300 mb-2 flex items-center space-x-1.5">
                <Activity className="w-3.5 h-3.5" />
                <span>Saved Diagnostic Snapshots</span>
              </h3>
              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1 font-mono text-[11px]">
                {(memory?.diagnostics || [])
                  .slice()
                  .reverse()
                  .map((d) => (
                    <div
                      key={d.id}
                      className="flex items-center justify-between bg-slate-950/60 px-2.5 py-1.5 rounded border border-slate-800 text-slate-300"
                    >
                      <span className="truncate max-w-[180px]">{d.summary}</span>
                      <span className="text-cyan-300">
                        CPU {d.cpu}% · RAM {d.memory}%
                      </span>
                    </div>
                  ))}
                {(memory?.diagnostics || []).length === 0 && (
                  <p className="text-slate-500">No diagnostic snapshots logged yet.</p>
                )}
              </div>
            </div>
          </div>

          {/* Persisted Directive History */}
          <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-4 flex flex-col">
            <h3 className="font-mono text-xs uppercase tracking-wider text-cyan-300 mb-3 flex items-center space-x-1.5">
              <Clock className="w-3.5 h-3.5" />
              <span>Persisted Directive History ({memory?.directives?.length || 0})</span>
            </h3>
            <div className="flex-1 overflow-y-auto space-y-2 max-h-[380px] pr-1">
              {(memory?.directives || [])
                .slice()
                .reverse()
                .map((d) => (
                  <div
                    key={d.id}
                    className={`p-2.5 rounded-lg border text-xs ${
                      d.role === 'user'
                        ? 'bg-cyan-950/30 border-cyan-500/30 text-cyan-100'
                        : 'bg-slate-950/70 border-slate-800 text-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between font-mono text-[10px] text-slate-400 mb-1">
                      <span>{d.role === 'user' ? `COMMANDER (${d.commanderTitle || 'Sir'})` : 'ATLAS'}</span>
                      <span>{d.timestamp}</span>
                    </div>
                    <p className="leading-relaxed">{d.content}</p>
                    {d.tools && d.tools.length > 0 && (
                      <div className="mt-1 font-mono text-[10px] text-cyan-400">
                        Tools: {d.tools.join(' → ')}
                      </div>
                    )}
                  </div>
                ))}
              {(memory?.directives || []).length === 0 && (
                <p className="text-xs font-mono text-slate-500">
                  No directives logged yet. Interactions will persist here automatically.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
