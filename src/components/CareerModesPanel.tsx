import React, { useState } from 'react';
import { Briefcase } from 'lucide-react';
import {
  CAREER_MODES,
  buildCareerPlan,
  careerMode,
  dailyTool,
  loadCareerMode,
  saveCareerMode,
  suggestCareerMode,
  type CareerModeId,
} from '../services/careerModes';

interface Props {
  onUsePrompt: (prompt: string) => void;
}

// Career modes live in More tools, so the first run stays simple.
// Everyday is the default. Picking a career only changes the playbook
// Atlas plans with. Nothing runs from this panel. It fills the
// message box with a clear, approval gated prompt the person edits.
export const CareerModesPanel: React.FC<Props> = ({ onUsePrompt }) => {
  const [modeId, setModeId] = useState<CareerModeId>(() => loadCareerMode());
  const [goal, setGoal] = useState('');
  const mode = careerMode(modeId);
  const suggested = goal.trim() ? suggestCareerMode(goal) : null;

  const pick = (id: CareerModeId) => {
    setModeId(id);
    saveCareerMode(id);
  };

  return (
    <section className="bg-slate-900/70 border border-slate-800 rounded-xl p-3 space-y-2" aria-label="Career modes">
      <h3 className="text-slate-100 flex items-center gap-1.5">
        <Briefcase className="w-3.5 h-3.5 text-cyan-400" />
        Career modes
      </h3>
      <p className="text-[11px] text-slate-400 leading-relaxed">
        Atlas can work as a full software engineer, and as a daily partner for editors, data workers,
        office teams, designers, business owners, students, and support. Everyday stays the simple default.
      </p>
      <label className="block text-slate-400" htmlFor="career-mode">Your work</label>
      <select
        id="career-mode"
        value={modeId}
        onChange={(e) => pick(e.target.value as CareerModeId)}
        className="w-full bg-slate-950 border border-cyan-500/30 text-cyan-200 rounded-lg px-2 py-1.5 text-[11px] focus:outline-none cursor-pointer"
      >
        {CAREER_MODES.map((item) => (
          <option key={item.id} value={item.id}>{item.label}</option>
        ))}
      </select>
      <p className="text-[11px] text-slate-400 leading-relaxed">{mode.tagline}</p>
      <p className="text-[11px] text-slate-500 leading-relaxed">
        Daily tools: {mode.tools.map((id) => dailyTool(id).label).join(', ')}
      </p>
      <label className="block text-slate-400" htmlFor="career-goal">Goal, in your words</label>
      <textarea
        id="career-goal"
        value={goal}
        onChange={(e) => setGoal(e.target.value)}
        rows={2}
        placeholder="Example: build the login feature and push it to GitHub properly"
        className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-slate-200"
      />
      {suggested && suggested.id !== modeId && suggested.id !== 'everyday' && (
        <button
          type="button"
          onClick={() => pick(suggested.id)}
          className="text-[11px] text-cyan-300 underline cursor-pointer"
        >
          That sounds like {suggested.label}. Switch?
        </button>
      )}
      <div className="space-y-1.5">
        {mode.workflows.map((flow) => (
          <div key={flow.id} className="flex items-center justify-between gap-2">
            <span className="text-slate-300">
              {flow.title} <span className="text-slate-500">({flow.hint})</span>
            </span>
            <button
              type="button"
              onClick={() => onUsePrompt(buildCareerPlan(modeId, flow.id, goal).prompt)}
              className="px-2 py-1 rounded-lg bg-cyan-950/60 border border-cyan-500/30 text-cyan-200 cursor-pointer shrink-0"
            >
              Use
            </button>
          </div>
        ))}
      </div>
      <p className="text-[11px] text-slate-500 leading-relaxed">
        Atlas shows the plan first and pauses for approval before sending, publishing, pushing, deleting, or paying.
      </p>
    </section>
  );
};
