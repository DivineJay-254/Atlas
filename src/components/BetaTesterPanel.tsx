import React, { useState } from 'react';
import { safeFetchJson } from '../utils/safeFetchJson';

interface BetaTesterPanelProps {
  onRunDemo: () => void;
  onSendDirective: (text: string) => void;
}

// Beta tester page inside Atlas. Broad audience, plain language, and a
// feedback form that feeds the local learning loop.
export function BetaTesterPanel({ onRunDemo, onSendDirective }: BetaTesterPanelProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [useCase, setUseCase] = useState('');
  const [platform, setPlatform] = useState('');
  const [feedback, setFeedback] = useState('');
  const [note, setNote] = useState('');

  const joinBeta = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await safeFetchJson<any>('/api/beta/interest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, useCase, platform }),
    });
    setNote(res.ok ? (res.data?.message || 'Saved. Thank you for testing Atlas.') : res.error || 'Could not save beta interest.');
    if (res.ok) { setName(''); setEmail(''); setUseCase(''); setPlatform(''); }
  };

  const sendFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!feedback.trim()) return;
    const res = await safeFetchJson<any>('/api/learning/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'idea', text: feedback.trim(), context: 'beta tester page' }),
    });
    setNote(res.ok ? (res.data?.message || 'Feedback saved.') : res.error || 'Could not save feedback.');
    if (res.ok) setFeedback('');
  };

  const inputClass = 'w-full bg-slate-900 border border-cyan-500/30 rounded-xl px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400';

  return (
    <div className="space-y-3 text-xs font-mono">
      <div className="bg-slate-900/70 border border-cyan-500/20 rounded-xl p-3 space-y-2">
        <h3 className="text-cyan-200 text-sm font-bold">Test Atlas early</h3>
        <p className="text-slate-300 leading-relaxed">
          Atlas is for anybody who uses the internet and needs help: students, creators,
          small business owners, freelancers, newcomers, data workers, and busy people at home.
          Talk to Atlas, give it a goal, approve the steps that matter, and tell it what to improve.
        </p>
        <div className="flex flex-wrap gap-1.5">
          <button onClick={onRunDemo} className="px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold cursor-pointer">Run Demo</button>
          <button onClick={() => onSendDirective('What can you do')} className="px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-cyan-500/40 text-cyan-200 cursor-pointer">What can you do</button>
          <button onClick={() => onSendDirective('Morning briefing')} className="px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-cyan-500/40 text-cyan-200 cursor-pointer">Morning briefing</button>
        </div>
        <ol className="list-decimal ml-4 space-y-1 text-slate-400">
          <li>Run the demo.</li>
          <li>Give Atlas one real goal from your day.</li>
          <li>Approve or stop each important step.</li>
          <li>Send feedback below. Atlas learns from it.</li>
        </ol>
      </div>

      <form onSubmit={joinBeta} className="bg-slate-900/70 border border-slate-800 rounded-xl p-3 space-y-2">
        <div className="text-slate-200 font-bold">Join the beta list</div>
        <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name, optional" />
        <input className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email, optional" type="email" />
        <input className={inputClass} value={platform} onChange={(e) => setPlatform(e.target.value)} placeholder="Computer, for example Windows, Mac, Chromebook" />
        <textarea className={inputClass} value={useCase} onChange={(e) => setUseCase(e.target.value)} placeholder="What would you like Atlas to help with?" rows={3} />
        <button type="submit" className="px-2.5 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold cursor-pointer">Save beta interest</button>
        <p className="text-[10px] text-slate-500">Submitting saves these details for beta follow up. On your own computer they stay local. On the hosted copy they are stored only when the durable store is configured, and Atlas tells you either way.</p>
      </form>

      <form onSubmit={sendFeedback} className="bg-slate-900/70 border border-slate-800 rounded-xl p-3 space-y-2">
        <div className="text-slate-200 font-bold">Help Atlas improve</div>
        <textarea className={inputClass} value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="What did you try, what happened, and what should Atlas do better?" rows={3} />
        <button type="submit" disabled={!feedback.trim()} className="px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-slate-950 font-bold cursor-pointer">Save feedback</button>
      </form>

      {note && <p className="text-cyan-300 bg-slate-900/80 px-2.5 py-1.5 rounded-lg border border-cyan-500/20">{note}</p>}
    </div>
  );
}
