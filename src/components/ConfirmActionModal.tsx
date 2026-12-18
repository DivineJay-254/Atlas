import React from 'react';
import { ShieldAlert, CheckCircle2, XCircle, Terminal } from 'lucide-react';
import type { PendingConfirmationAction } from '../types';

interface ConfirmActionModalProps {
  action: PendingConfirmationAction | null;
  isNativeBridge: boolean;
  onApprove: (action: PendingConfirmationAction) => void;
  onDeny: (action: PendingConfirmationAction) => void;
}

export const ConfirmActionModal: React.FC<ConfirmActionModalProps> = ({
  action,
  isNativeBridge,
  onApprove,
  onDeny,
}) => {
  if (!action) return null;

  const isHigh = action.severity === 'high';

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div
        className={`w-full max-w-md glass-surface rounded-3xl overflow-hidden border ${
          isHigh ? 'border-red-500/50' : 'border-amber-400/50'
        }`}
      >
        <div
          className={`px-5 py-4 border-b flex items-center gap-3 ${
            isHigh
              ? 'bg-red-950/40 border-red-500/25'
              : 'bg-amber-950/35 border-amber-500/25'
          }`}
        >
          <div
            className={`p-2 rounded-xl border ${
              isHigh
                ? 'bg-red-500/20 border-red-400/40 text-red-300'
                : 'bg-amber-500/20 border-amber-400/40 text-amber-300'
            }`}
          >
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-cyber text-base font-semibold text-white">
              Safe Mode Confirmation
            </h3>
            <p className="text-[11px] font-mono text-slate-300">
              {isHigh ? 'Destructive / Privileged Action' : 'Action Approval Required'}
            </p>
          </div>
        </div>

        <div className="p-5 space-y-3.5">
          <p className="text-xs text-slate-200 leading-relaxed">{action.reason}</p>

          <div className="rounded-xl bg-black/75 border border-cyan-500/20 p-3 space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
              <span className="flex items-center gap-1.5">
                <Terminal className="w-3 h-3 text-cyan-400" />
                <span>{action.toolName}</span>
              </span>
              <span>{isNativeBridge ? 'Native Bridge' : 'Browser Simulation'}</span>
            </div>
            <pre className="text-xs font-mono text-cyan-200 whitespace-pre-wrap break-all">
              {action.commandPreview}
            </pre>
          </div>

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => onDeny(action)}
              className="flex-1 py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-red-950/60 border border-slate-700 hover:border-red-500/40 text-slate-200 hover:text-red-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <XCircle className="w-4 h-4" />
              <span>Deny</span>
            </button>
            <button
              type="button"
              onClick={() => onApprove(action)}
              className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Approve</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
