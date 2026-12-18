import React from 'react';
import {
  AppWindow,
  FolderKanban,
  Sliders,
  Terminal,
  Monitor,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { AtlasPermissions, PermissionKey } from '../types';

interface PermissionsModalProps {
  isOpen: boolean;
  isOnboarding?: boolean;
  permissions: AtlasPermissions;
  safeMode: boolean;
  onChangePermissions: (next: AtlasPermissions) => void;
  onChangeSafeMode: (next: boolean) => void;
  onComplete: () => void;
  onClose?: () => void;
}

const PERMISSION_ITEMS: Array<{
  key: PermissionKey;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  caution?: string;
}> = [
  {
    key: 'apps',
    label: 'Apps & Windows',
    description: 'Launch applications, switch focus, and organize active windows.',
    icon: AppWindow,
  },
  {
    key: 'files',
    label: 'Files & Folders',
    description: 'List, create, move, organize, or trash files (delete always asks first).',
    icon: FolderKanban,
  },
  {
    key: 'systemSettings',
    label: 'System Settings',
    description: 'Adjust volume, display brightness, Wi-Fi, and Bluetooth toggles.',
    icon: Sliders,
  },
  {
    key: 'terminal',
    label: 'Terminal & Shell',
    description: 'Run shell commands and manage processes via the desktop bridge.',
    icon: Terminal,
    caution: 'Always asks confirmation when Safe Mode is on',
  },
  {
    key: 'screenCapture',
    label: 'Screen Capture & Vision',
    description: 'Inspect shared screen frames or uploaded screenshots for visual help.',
    icon: Monitor,
  },
];

export const PermissionsModal: React.FC<PermissionsModalProps> = ({
  isOpen,
  isOnboarding = false,
  permissions,
  safeMode,
  onChangePermissions,
  onChangeSafeMode,
  onComplete,
  onClose,
}) => {
  if (!isOpen) return null;

  const toggle = (key: PermissionKey) => {
    onChangePermissions({
      ...permissions,
      [key]: !permissions[key],
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div className="w-full max-w-lg glass-surface rounded-3xl overflow-hidden border border-cyan-500/25">
        {/* Header */}
        <div className="px-6 py-4 border-b border-cyan-500/15 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-cyber text-lg font-semibold text-white">
                {isOnboarding ? 'Configure Atlas Permissions' : 'Control Permissions'}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Choose exactly what Atlas is allowed to control on your device. You can change these anytime in Settings.
              </p>
            </div>
          </div>
          {!isOnboarding && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              aria-label="Close permissions dialog"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Permission toggles */}
        <div className="p-6 space-y-2.5 max-h-[60vh] overflow-y-auto">
          {PERMISSION_ITEMS.map((item) => {
            const Icon = item.icon;
            const enabled = Boolean(permissions[item.key]);
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => toggle(item.key)}
                className={`w-full text-left flex items-center justify-between gap-3 p-3.5 rounded-2xl border transition-colors cursor-pointer ${
                  enabled
                    ? 'bg-cyan-950/35 border-cyan-400/40'
                    : 'bg-slate-950/55 border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={`p-2 rounded-xl border shrink-0 ${
                      enabled
                        ? 'bg-cyan-500/20 border-cyan-400/40 text-cyan-200'
                        : 'bg-slate-900 border-slate-800 text-slate-500'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-100">{item.label}</div>
                    <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                      {item.description}
                    </p>
                    {item.caution && (
                      <p className="text-[10px] font-mono text-amber-300/90 mt-1">
                        {item.caution}
                      </p>
                    )}
                  </div>
                </div>
                <div
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                    enabled ? 'bg-cyan-400' : 'bg-slate-700'
                  }`}
                  aria-hidden="true"
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-slate-950 shadow transition-transform ${
                      enabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </div>
              </button>
            );
          })}

          {/* Safe Mode toggle */}
          <div className="pt-2">
            <button
              type="button"
              onClick={() => onChangeSafeMode(!safeMode)}
              className={`w-full text-left flex items-center justify-between gap-3 p-3.5 rounded-2xl border transition-colors cursor-pointer ${
                safeMode
                  ? 'bg-emerald-950/30 border-emerald-400/40'
                  : 'bg-amber-950/25 border-amber-500/35'
              }`}
            >
              <div className="min-w-0">
                <div className="text-sm font-medium text-slate-100">
                  Safe Mode Confirmation Gate
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Prompt Approve / Deny before running shell commands, file deletions, or process kills.
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-lg font-mono text-[10px] font-semibold border shrink-0 ${
                  safeMode
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                    : 'bg-amber-500/20 text-amber-200 border-amber-400/40'
                }`}
              >
                {safeMode ? 'ON' : 'REDUCED'}
              </span>
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-cyan-500/15 bg-slate-950/40 flex items-center justify-end gap-2.5">
          {!isOnboarding && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-300 cursor-pointer"
            >
              Close
            </button>
          )}
          <button
            type="button"
            onClick={onComplete}
            className="px-5 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-xs font-semibold cursor-pointer glow-cyan-sm"
          >
            {isOnboarding ? 'Save & Enter Atlas' : 'Save Permissions'}
          </button>
        </div>
      </div>
    </div>
  );
};
