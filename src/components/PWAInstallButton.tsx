import React, { useState } from 'react';
import { Download, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { canInstall, isInstalled, isPhone, guidance, promptInstall } = usePWAInstall();
  const [showSteps, setShowSteps] = useState(false);

  if (isInstalled) return null;
  // Desktop keeps the old quiet behavior. Phones always get a path, even
  // when iOS or the browser does not offer an install prompt event.
  if (!canInstall && !isPhone) return null;

  const handleClick = () => {
    if (canInstall) {
      void promptInstall();
      return;
    }
    setShowSteps((value) => !value);
  };

  return (
    <span className="relative shrink-0">
      <button
        onClick={handleClick}
        className="px-2 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-cyan-200 font-mono text-[10px] font-semibold flex items-center space-x-1 cursor-pointer transition-colors whitespace-nowrap"
        title={guidance.title}
        aria-expanded={canInstall ? undefined : showSteps}
      >
        {isPhone ? <Smartphone className="w-3 h-3" /> : <Download className="w-3 h-3" />}
        <span>{isPhone ? 'Install on phone' : 'Install App'}</span>
      </button>
      {showSteps && !canInstall && (
        <span className="absolute right-0 top-full z-50 mt-2 block w-72 max-w-[85vw] rounded-2xl border border-cyan-400/30 bg-slate-950 p-4 text-left shadow-2xl">
          <span className="block text-sm font-semibold text-white">{guidance.title}</span>
          <span className="mt-2 block space-y-1.5 text-xs leading-relaxed text-slate-300">
            {guidance.steps.map((step, index) => (
              <span key={step} className="block">
                {index + 1}. {step}
              </span>
            ))}
          </span>
          <span className="mt-3 block text-xs leading-relaxed text-amber-200">{guidance.note}</span>
        </span>
      )}
    </span>
  );
};
