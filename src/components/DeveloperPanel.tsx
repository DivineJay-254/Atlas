import React, { useMemo, useRef, useState } from 'react';
import { Code2, FolderSearch, ShieldCheck, TerminalSquare } from 'lucide-react';
import {
  DEVELOPER_PROMPTS,
  loadDeveloperMode,
  previewTerminalCommand,
  projectScanPrompt,
  saveDeveloperMode,
  scanProject,
  type ProjectScan,
} from '../services/developerMode';

interface DeveloperPanelProps {
  onSendDirective: (prompt: string) => void;
  onRunApprovedCommand: (command: string) => Promise<any>;
}

const RISK_STYLE: Record<string, string> = {
  low: 'border-emerald-400/40 text-emerald-300 bg-emerald-500/10',
  medium: 'border-amber-400/40 text-amber-300 bg-amber-500/10',
  high: 'border-red-400/40 text-red-300 bg-red-500/10',
  blocked: 'border-red-500/60 text-red-200 bg-red-500/20',
};

export function DeveloperPanel({ onSendDirective, onRunApprovedCommand }: DeveloperPanelProps) {
  const [enabled, setEnabled] = useState<boolean>(() => loadDeveloperMode());
  const [context, setContext] = useState('');
  const [command, setCommand] = useState('git status');
  const [approvedExact, setApprovedExact] = useState('');
  const [commandResult, setCommandResult] = useState('');
  const [running, setRunning] = useState(false);
  const [scan, setScan] = useState<ProjectScan | null>(null);
  const [scanNote, setScanNote] = useState('');
  const folderRef = useRef<HTMLInputElement | null>(null);

  const preview = useMemo(() => previewTerminalCommand(command), [command]);
  const approved = approvedExact === preview.command && preview.command.length > 0;

  const toggle = () => {
    const next = !enabled;
    setEnabled(next);
    saveDeveloperMode(next);
    if (!next) {
      setApprovedExact('');
      setCommandResult('');
    }
  };

  const runCommand = async () => {
    if (!approved || !preview.canRunFromAtlas || running) return;
    setRunning(true);
    setCommandResult('Sending the approved command to Atlas. Safe Mode may ask once more.');
    try {
      const res = await onRunApprovedCommand(preview.command);
      const text = res?.stdout || res?.message || res?.error || 'Command finished. Check the execution log for detail.';
      setCommandResult(String(text).slice(0, 1200));
    } catch (err: any) {
      setCommandResult(err?.message || 'Command failed. Nothing else was run.');
    } finally {
      setRunning(false);
      setApprovedExact('');
    }
  };

  const handleScanFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const list = Array.from(files).slice(0, 5000);
    const names = list.map((f) => (f as any).webkitRelativePath || f.name);
    const pkg = list.find((f) => f.name === 'package.json' && f.size <= 200000);
    let pkgText = '';
    if (pkg) {
      try { pkgText = await pkg.text(); } catch { pkgText = ''; }
    }
    const result = scanProject(names, pkgText);
    setScan(result);
    setScanNote(files.length > 5000 ? 'Scanned the first 5000 files by name only.' : 'Scanned by file name only. Nothing was uploaded.');
  };

  return (
    <section className="bg-slate-900/70 border border-cyan-500/25 rounded-xl p-3 space-y-3" aria-label="Developer mode">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-slate-100 flex items-center space-x-1.5 font-semibold">
            <Code2 className="w-4 h-4 text-cyan-400" />
            <span>Developer mode</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
            For developers too, without making Atlas harder for everyone else. Code review, debugging,
            tests, Git, docs, a project scan, and terminal commands with preview and approval.
          </p>
        </div>
        <button
          type="button"
          onClick={toggle}
          aria-pressed={enabled}
          className={`px-2.5 py-1 rounded-lg border cursor-pointer text-[11px] shrink-0 ${
            enabled
              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
              : 'bg-slate-950 border-slate-700 text-slate-400'
          }`}
        >
          {enabled ? 'On' : 'Off'}
        </button>
      </div>

      {!enabled && (
        <p className="text-[11px] text-slate-500">
          Off by default. Turn it on only when you want developer tools. Ordinary Atlas stays simple.
        </p>
      )}

      {enabled && (
        <div className="space-y-3">
          <div>
            <label className="text-[11px] text-slate-300" htmlFor="atlas-dev-context">
              Optional context, error text, or goal
            </label>
            <textarea
              id="atlas-dev-context"
              value={context}
              onChange={(e) => setContext(e.target.value)}
              rows={3}
              placeholder="Paste an error, a file name, or what you are building. Do not paste secrets or API keys."
              className="mt-1 w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-[11px] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
            />
            <div className="grid grid-cols-2 gap-1.5 mt-2">
              {DEVELOPER_PROMPTS.map((prompt) => (
                <button
                  key={prompt.id}
                  type="button"
                  onClick={() => onSendDirective(prompt.build(context))}
                  className="text-left px-2.5 py-2 rounded-lg bg-cyan-950/50 hover:bg-cyan-900/60 border border-cyan-500/30 cursor-pointer"
                >
                  <span className="block text-[11px] text-cyan-100 font-semibold">{prompt.label}</span>
                  <span className="block text-[10px] text-slate-400 mt-0.5">{prompt.hint}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-slate-800 pt-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-200 flex items-center space-x-1.5">
                <FolderSearch className="w-3.5 h-3.5 text-cyan-400" />
                <span>Project scan</span>
              </span>
              <button
                type="button"
                onClick={() => folderRef.current?.click()}
                className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 text-cyan-200 cursor-pointer text-[11px]"
              >
                Choose project folder
              </button>
            </div>
            <input
              ref={folderRef}
              type="file"
              multiple
              className="hidden"
              {...({ webkitdirectory: '' } as any)}
              onChange={(e) => void handleScanFiles(e.target.files)}
            />
            <p className="text-[10px] text-slate-500">
              Atlas reads file names, plus package.json scripts and dependency names if present. Code files are not read or uploaded.
            </p>
            {scan && (
              <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5 space-y-1.5">
                <p className="text-[11px] text-slate-300 leading-relaxed">{scan.summary}</p>
                {scanNote && <p className="text-[10px] text-slate-500">{scanNote}</p>}
                {scan.risks.map((risk) => (
                  <p key={risk} className="text-[11px] text-amber-300">{risk}</p>
                ))}
                {scan.suggestedCommands.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {scan.suggestedCommands.map((cmd) => (
                      <button
                        key={cmd}
                        type="button"
                        onClick={() => { setCommand(cmd); setApprovedExact(''); }}
                        className="px-2 py-1 rounded-md bg-slate-900 border border-slate-700 text-cyan-200 text-[10px] cursor-pointer"
                      >
                        Preview: {cmd}
                      </button>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => onSendDirective(projectScanPrompt(scan))}
                  className="px-2.5 py-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-cyan-100 cursor-pointer text-[11px]"
                >
                  Ask Atlas for next steps
                </button>
              </div>
            )}
          </div>

          <div className="border-t border-slate-800 pt-3 space-y-2">
            <span className="text-[11px] text-slate-200 flex items-center space-x-1.5">
              <TerminalSquare className="w-3.5 h-3.5 text-cyan-400" />
              <span>Terminal command preview</span>
            </span>
            <input
              value={command}
              onChange={(e) => { setCommand(e.target.value); setApprovedExact(''); }}
              placeholder="git status"
              spellCheck={false}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-[11px] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
            />
            <div className={`rounded-lg border px-2.5 py-2 ${RISK_STYLE[preview.risk]}`}>
              <p className="text-[11px] font-semibold flex items-center space-x-1.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Risk: {preview.risk}. {preview.summary}</span>
              </p>
              {preview.warnings.map((warning) => (
                <p key={warning} className="text-[11px] mt-1">{warning}</p>
              ))}
              {preview.command && (
                <code className="block mt-2 text-[11px] text-slate-100 break-all">{preview.command}</code>
              )}
            </div>
            <label className="flex items-start gap-2 text-[11px] text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={approved}
                disabled={!preview.canRunFromAtlas}
                onChange={(e) => setApprovedExact(e.target.checked ? preview.command : '')}
                className="mt-0.5 accent-cyan-400"
              />
              <span>I read this exact command and approve Atlas running it on this computer. Editing the command clears approval.</span>
            </label>
            <button
              type="button"
              disabled={!approved || !preview.canRunFromAtlas || running}
              onClick={() => void runCommand()}
              className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-100 disabled:opacity-40 cursor-pointer text-[11px]"
            >
              {running ? 'Running...' : 'Run approved command'}
            </button>
            <p className="text-[10px] text-slate-500">
              Hosted Atlas cannot run commands on your laptop. Local Atlas still applies permissions and Safe Mode approval.
            </p>
            {commandResult && (
              <pre className="whitespace-pre-wrap break-words bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-[11px] text-slate-300 max-h-40 overflow-y-auto">
                {commandResult}
              </pre>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
