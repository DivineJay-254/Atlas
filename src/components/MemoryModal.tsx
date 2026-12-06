import React, { useState } from 'react';
import {
  Brain,
  Plus,
  Trash2,
  X,
  Clock,
  Activity,
  FileText,
  Sparkles,
  BookOpen,
  Flame,
  RefreshCw,
} from 'lucide-react';
import { LearningCategory, MemoryState } from '../types';

interface MemoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  memory: MemoryState | null;
  onAddContext: (note: string) => Promise<void>;
  onDeleteContext: (id: string) => Promise<void>;
  onTeachFact: (content: string, category: LearningCategory) => Promise<void>;
  onDeleteLearnedFact: (id: string) => Promise<void>;
  onConsolidateLearning: () => Promise<void>;
  onClearMemory: () => Promise<void>;
}

type MemoryTab = 'learned' | 'journal' | 'context' | 'history';

const CATEGORY_BADGE: Record<LearningCategory, string> = {
  preference: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35',
  habit: 'bg-purple-500/15 text-purple-300 border-purple-500/35',
  workflow: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  fact: 'bg-blue-500/15 text-blue-300 border-blue-500/35',
  correction: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
};

export const MemoryModal: React.FC<MemoryModalProps> = ({
  isOpen,
  onClose,
  memory,
  onAddContext,
  onDeleteContext,
  onTeachFact,
  onDeleteLearnedFact,
  onConsolidateLearning,
  onClearMemory,
}) => {
  const [activeTab, setActiveTab] = useState<MemoryTab>('learned');
  const [newNote, setNewNote] = useState('');
  const [newFact, setNewFact] = useState('');
  const [newFactCategory, setNewFactCategory] = useState<LearningCategory>('preference');
  const [isSaving, setIsSaving] = useState(false);
  const [isConsolidating, setIsConsolidating] = useState(false);

  if (!isOpen) return null;

  const learnedFacts = (memory?.learnedFacts || [])
    .slice()
    .sort((a, b) => b.reinforcementCount - a.reinforcementCount || b.lastReinforcedAt.localeCompare(a.lastReinforcedAt));
  const reflections = (memory?.dailyReflections || []).slice().reverse();
  const streakDays = memory?.learningStats?.streakDays || 0;

  const handleAddContext = async (e: React.FormEvent) => {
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

  const handleTeachFact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFact.trim() || isSaving) return;
    setIsSaving(true);
    try {
      await onTeachFact(newFact.trim(), newFactCategory);
      setNewFact('');
    } finally {
      setIsSaving(false);
    }
  };

  const handleConsolidate = async () => {
    if (isConsolidating) return;
    setIsConsolidating(true);
    try {
      await onConsolidateLearning();
    } finally {
      setIsConsolidating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
      <div className="w-full max-w-4xl bg-slate-950 border border-cyan-500/30 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[86vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-900 border-b border-cyan-500/20 gap-3 flex-wrap">
          <div className="flex items-center space-x-3">
            <Brain className="w-5 h-5 text-cyan-400 shrink-0" />
            <div>
              <h2 className="font-cyber text-lg font-bold text-slate-100 tracking-wide">
                ADAPTIVE MEMORY &amp; DAILY SELF-LEARNING
              </h2>
              <p className="font-mono text-xs text-slate-400">
                atlas_memory.json · {learnedFacts.length} learned fact(s) · {streakDays} day streak
              </p>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            <span className="px-2.5 py-1 rounded-lg bg-amber-950/50 border border-amber-500/35 text-amber-300 font-mono text-xs flex items-center space-x-1">
              <Flame className="w-3.5 h-3.5" />
              <span>{streakDays}d</span>
            </span>
            <button
              onClick={handleConsolidate}
              disabled={isConsolidating}
              className="px-3 py-1.5 bg-cyan-500/20 hover:bg-cyan-500/30 disabled:opacity-50 text-cyan-200 border border-cyan-400/40 rounded-lg font-mono text-xs flex items-center space-x-1.5 cursor-pointer"
              title="Synthesize today's directives into daily learnings"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isConsolidating ? 'animate-spin' : ''}`} />
              <span>{isConsolidating ? 'Learning...' : 'Learn Now'}</span>
            </button>
            <button
              onClick={onClearMemory}
              className="px-3 py-1.5 bg-red-950/50 hover:bg-red-900/60 text-red-300 border border-red-500/30 rounded-lg font-mono text-xs flex items-center space-x-1 cursor-pointer"
              title="Reset memory logs"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Purge</span>
            </button>
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-red-400 transition-colors p-1 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 py-2.5 bg-slate-900/60 border-b border-slate-800 flex items-center gap-2 overflow-x-auto">
          {(
            [
              { id: 'learned', label: `Learned Knowledge (${learnedFacts.length})`, icon: Sparkles },
              { id: 'journal', label: `Daily Journal (${reflections.length})`, icon: BookOpen },
              { id: 'context', label: 'Context Notes', icon: FileText },
              { id: 'history', label: `History (${memory?.directives?.length || 0})`, icon: Clock },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg font-mono text-xs font-semibold flex items-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/45'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {activeTab === 'learned' && (
            <div className="space-y-4">
              <form onSubmit={handleTeachFact} className="flex flex-wrap items-center gap-2">
                <select
                  value={newFactCategory}
                  onChange={(e) => setNewFactCategory(e.target.value as LearningCategory)}
                  className="bg-slate-900 border border-cyan-500/30 rounded-lg px-2.5 py-2 text-xs font-mono text-cyan-200 focus:outline-none cursor-pointer"
                >
                  <option value="preference">Preference</option>
                  <option value="habit">Habit</option>
                  <option value="workflow">Workflow</option>
                  <option value="fact">Fact</option>
                  <option value="correction">Correction</option>
                </select>
                <input
                  type="text"
                  value={newFact}
                  onChange={(e) => setNewFact(e.target.value)}
                  placeholder="Teach Atlas directly (e.g., Always summarize logs concisely)..."
                  className="flex-1 min-w-[220px] bg-black/60 border border-cyan-500/30 rounded-lg px-3 py-2 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                />
                <button
                  type="submit"
                  disabled={!newFact.trim() || isSaving}
                  className="px-3.5 py-2 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-slate-950 rounded-lg font-mono text-xs font-semibold flex items-center space-x-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Teach</span>
                </button>
              </form>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {learnedFacts.map((fact) => (
                  <div
                    key={fact.id}
                    className="bg-slate-900/60 border border-slate-800 rounded-xl p-3 flex items-start justify-between gap-2.5"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap font-mono text-[10px]">
                        <span
                          className={`px-1.5 py-0.5 rounded border uppercase font-semibold ${
                            CATEGORY_BADGE[fact.category] || CATEGORY_BADGE.fact
                          }`}
                        >
                          {fact.category}
                        </span>
                        <span className="text-slate-400">×{fact.reinforcementCount}</span>
                        <span className="text-slate-500">
                          {Math.round(fact.confidence * 100)}% conf · {fact.source.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="text-xs text-slate-200 leading-relaxed">{fact.content}</p>
                    </div>
                    <button
                      onClick={() => onDeleteLearnedFact(fact.id)}
                      className="text-slate-500 hover:text-red-400 p-1 cursor-pointer shrink-0"
                      title="Forget this item"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {learnedFacts.length === 0 && (
                <div className="text-center py-8 bg-slate-900/40 border border-slate-800 rounded-xl">
                  <Sparkles className="w-6 h-6 text-cyan-400 mx-auto mb-2" />
                  <p className="text-xs font-mono text-slate-300">
                    Atlas automatically learns your preferences, habits, and workflows as you talk.
                  </p>
                  <p className="text-[11px] font-mono text-slate-500 mt-1">
                    Or teach Atlas a rule above to lock it in right away.
                  </p>
                </div>
              )}
            </div>
          )}

          {activeTab === 'journal' && (
            <div className="space-y-3">
              {reflections.map((entry) => (
                <div
                  key={entry.date}
                  className="bg-slate-900/60 border border-slate-800 rounded-xl p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center space-x-2">
                      <BookOpen className="w-4 h-4 text-cyan-400" />
                      <span className="font-mono text-xs font-bold text-cyan-300">{entry.date}</span>
                    </div>
                    <span className="font-mono text-[11px] text-slate-400">
                      {entry.interactionCount} interaction(s)
                    </span>
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed">{entry.summary}</p>
                  {entry.keyLearnings.length > 0 && (
                    <ul className="space-y-1 text-xs text-slate-300 font-mono">
                      {entry.keyLearnings.map((item, idx) => (
                        <li key={idx} className="flex items-start space-x-2">
                          <span className="text-cyan-400">•</span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {entry.topTopics.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {entry.topTopics.map((topic, idx) => (
                        <span
                          key={idx}
                          className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 font-mono text-[10px] text-cyan-300"
                        >
                          {topic}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              {reflections.length === 0 && (
                <div className="text-center py-8 bg-slate-900/40 border border-slate-800 rounded-xl">
                  <p className="text-xs font-mono text-slate-400">
                    No daily journal entries yet. Click &quot;Learn Now&quot; to synthesize today&apos;s reflection.
                  </p>
                </div>
              )}
            </div>
          )}

          {activeTab === 'context' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-4">
                <h3 className="font-mono text-xs uppercase tracking-wider text-cyan-300 mb-2 flex items-center space-x-1.5">
                  <FileText className="w-3.5 h-3.5" />
                  <span>Project &amp; User Context Notes</span>
                </h3>

                <form onSubmit={handleAddContext} className="flex items-center gap-2 mb-3">
                  <input
                    type="text"
                    value={newNote}
                    onChange={(e) => setNewNote(e.target.value)}
                    placeholder="Add persistent context..."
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

                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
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
                </div>
              </div>

              <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-4">
                <h3 className="font-mono text-xs uppercase tracking-wider text-cyan-300 mb-2 flex items-center space-x-1.5">
                  <Activity className="w-3.5 h-3.5" />
                  <span>Saved Diagnostic Snapshots</span>
                </h3>
                <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1 font-mono text-[11px]">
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
          )}

          {activeTab === 'history' && (
            <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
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
                <p className="text-xs font-mono text-slate-500 text-center py-6">
                  No directives logged yet. Interactions will persist here automatically.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
