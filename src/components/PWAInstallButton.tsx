import React from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { canInstall, isInstalled, promptInstall } = usePWAInstall();

  if (isInstalled || !canInstall) return null;

  return (
    <button
      onClick={() => void promptInstall()}
      className="px-2 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-cyan-200 font-mono text-[10px] font-semibold flex items-center space-x-1 cursor-pointer transition-colors whitespace-nowrap shrink-0"
      title="Install Atlas as a standalone app (Chromebook / Desktop PWA)"
    >
      <Download className="w-3 h-3" />
      <span>Install App</span>
    </button>
  );
};
