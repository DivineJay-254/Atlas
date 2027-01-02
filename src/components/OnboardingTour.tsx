import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react';
import { TOUR_STEPS, t, type AtlasLanguage } from '../services/i18n';

interface Props {
  language: AtlasLanguage;
  onDone: () => void;
}

export const OnboardingTour: React.FC<Props> = ({ language, onDone }) => {
  const steps = TOUR_STEPS[language];
  const [index, setIndex] = useState(0);
  const step = steps[index];
  const last = index === steps.length - 1;

  return (
    <div
      className="fixed inset-0 z-[90] bg-slate-950/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={step.title}
    >
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md glass-surface rounded-3xl p-6 relative"
      >
        <button
          type="button"
          onClick={onDone}
          aria-label={t(language, 'tourSkip')}
          className="absolute top-4 right-4 p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
        <div className="font-mono text-[11px] text-cyan-300">
          {index + 1} / {steps.length}
        </div>
        <h2 className="mt-2 text-xl font-bold text-white">{step.title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-300">{step.body}</p>
        <div className="mt-5 flex gap-1.5" aria-hidden="true">
          {steps.map((s, i) => (
            <span key={s.title} className={`h-1.5 flex-1 rounded-full ${i <= index ? 'bg-cyan-400' : 'bg-slate-700'}`} />
          ))}
        </div>
        <div className="mt-6 flex items-center gap-2">
          <button
            type="button"
            onClick={onDone}
            className="px-3 py-2 rounded-xl text-xs text-slate-400 hover:text-white cursor-pointer"
          >
            {t(language, 'tourSkip')}
          </button>
          <div className="flex-1" />
          {index > 0 && (
            <button
              type="button"
              onClick={() => setIndex(index - 1)}
              className="px-3 py-2 rounded-xl border border-slate-700 text-xs text-slate-200 flex items-center gap-1 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> {t(language, 'tourBack')}
            </button>
          )}
          <button
            type="button"
            autoFocus
            onClick={() => (last ? onDone() : setIndex(index + 1))}
            className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold flex items-center gap-1 cursor-pointer"
          >
            {last ? <Check className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
            {last ? t(language, 'tourDone') : t(language, 'tourNext')}
          </button>
        </div>
      </motion.div>
    </div>
  );
};
