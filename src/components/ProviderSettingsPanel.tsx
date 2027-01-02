import React, { useEffect, useState } from 'react';
import { CheckCircle2, KeyRound, Loader2, Trash2, Volume2, XCircle } from 'lucide-react';
import {
  PROVIDER_OPTIONS,
  clearProviderSettings,
  saveProviderSettings,
  type ProviderChoice,
  type ProviderSettings,
} from '../services/providerSettings';
import { describeVoice, loadVoices, pickNaturalVoice, preferredVoiceName, rankVoices, savePreferredVoice } from '../services/naturalSpeech';
import { ATLAS_BUILD_VERSION, clearAppCachesAndReload, fetchServerVersion, isNewerVersion } from '../services/appUpdate';

interface Props {
  settings: ProviderSettings;
  authToken?: string;
  signedIn?: boolean;
  onChange: (settings: ProviderSettings) => void;
  onTestVoice: () => void;
}

export const ProviderSettingsPanel: React.FC<Props> = ({ settings, authToken, signedIn, onChange, onTestVoice }) => {
  const [draft, setDraft] = useState<ProviderSettings>(settings);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceName, setVoiceName] = useState(preferredVoiceName());
  const [serverVersion, setServerVersion] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void loadVoices().then((loaded) => { if (alive) setVoices(rankVoices(loaded)); });
    void fetchServerVersion().then((version) => { if (alive) setServerVersion(version); });
    return () => { alive = false; };
  }, []);

  const activeVoice = voices.find((v) => v.name === voiceName) || pickNaturalVoice(voices);

  const option = PROVIDER_OPTIONS.find((p) => p.id === draft.provider) || PROVIDER_OPTIONS[0];
  const saved = JSON.stringify(draft) === JSON.stringify(settings);

  const update = (patch: Partial<ProviderSettings>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
    setResult(null);
  };

  const save = () => {
    const clean: ProviderSettings = {
      provider: draft.provider,
      apiKey: draft.apiKey.trim(),
      model: draft.model.trim(),
      baseUrl: draft.provider === 'ollama' ? draft.baseUrl.trim() : '',
      cloudUrl: draft.cloudUrl.trim(),
      accessCode: draft.accessCode.trim(),
    };
    saveProviderSettings(clean);
    setDraft(clean);
    onChange(clean);
    setResult({
      ok: true,
      text: clean.provider === 'local'
        ? 'Saved. Atlas is in local mode. Voice and every local skill work now, with no key.'
        : `Saved on this device only. Atlas will use ${option.label} for your requests.`,
    });
  };

  const remove = () => {
    const clean: ProviderSettings = { provider: 'local', apiKey: '', model: '', baseUrl: '', cloudUrl: draft.cloudUrl.trim(), accessCode: '' };
    clearProviderSettings();
    setDraft(clean);
    onChange(clean);
    setResult({ ok: true, text: 'Key removed from this browser. Atlas is back in local mode and still works.' });
  };

  const testKey = async () => {
    setTesting(true);
    setResult(null);
    try {
      const res = await fetch('/api/providers/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: draft.provider,
          apiKey: draft.apiKey.trim(),
          model: draft.model.trim(),
          baseUrl: draft.provider === 'ollama' ? draft.baseUrl.trim() : '',
          cloudUrl: draft.cloudUrl.trim(),
          accessCode: draft.accessCode.trim(),
          authToken: authToken || '',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        setResult({ ok: true, text: data.message || `${option.label} key works. Save to use it.` });
      } else {
        setResult({ ok: false, text: data.message || data.error || 'That key did not work. Check the key and model, then try again. Atlas still works in local mode.' });
      }
    } catch {
      setResult({ ok: false, text: 'Could not reach the Atlas server to test the key. Atlas still works in local mode.' });
    } finally {
      setTesting(false);
    }
  };

  const inputClass = 'w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-[11px] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/60';

  return (
    <div className="bg-slate-900/70 border border-cyan-500/20 rounded-xl p-2.5 space-y-2">
      <div className="flex items-center justify-between">
        <div className="text-slate-200 flex items-center space-x-1.5">
          <KeyRound className="w-3.5 h-3.5 text-cyan-400" />
          <span>AI Provider and Your Key</span>
        </div>
        <span className="text-[10px] text-emerald-300">No key needed to start</span>
      </div>
      <p className="text-[10px] leading-relaxed text-slate-400">
        Atlas works instantly with no key, and voice uses your browser speech. Most people should
        choose Atlas Cloud and just sign in, or Ollama on this computer. Bringing your own key is
        advanced only. A pasted key is stored only in this browser on this device. It is never
        committed, never synced, and Atlas does not store or log it.
      </p>

      <label className="block space-y-1">
        <span className="text-[11px] text-slate-300">Provider</span>
        <select
          value={draft.provider}
          onChange={(e) => update({ provider: e.target.value as ProviderChoice })}
          className={inputClass}
        >
          {PROVIDER_OPTIONS.map((p) => (
            <option key={p.id} value={p.id}>{p.label}</option>
          ))}
        </select>
      </label>

      {option.needsKey && (
        <label className="block space-y-1">
          <span className="text-[11px] text-slate-300">Your API key</span>
          <div className="flex gap-1.5">
            <input
              type={showKey ? 'text' : 'password'}
              value={draft.apiKey}
              onChange={(e) => update({ apiKey: e.target.value })}
              placeholder={option.keyHint}
              autoComplete="off"
              spellCheck={false}
              className={inputClass}
            />
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              className="shrink-0 px-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-300 text-[10px] cursor-pointer"
            >
              {showKey ? 'Hide' : 'Show'}
            </button>
          </div>
        </label>
      )}

      {draft.provider === 'cloud' && (
        <>
          <p className="text-[10px] leading-relaxed text-slate-400">
            {signedIn
              ? 'You are signed in. Atlas Cloud handles the AI for you. No key to paste.'
              : 'Sign in to Atlas to use Atlas Cloud. No key to paste. Local mode keeps working until you do.'}
          </p>
          <label className="block space-y-1">
            <span className="text-[11px] text-slate-300">Atlas Cloud address</span>
            <input
              type="text"
              value={draft.cloudUrl}
              onChange={(e) => update({ cloudUrl: e.target.value })}
              placeholder="https://your-atlas-cloud.example.com"
              autoComplete="off"
              spellCheck={false}
              className={inputClass}
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] text-slate-300">Access code, only if your Atlas Cloud asks for one</span>
            <input
              type="password"
              value={draft.accessCode}
              onChange={(e) => update({ accessCode: e.target.value })}
              placeholder="Usually empty when you sign in"
              autoComplete="off"
              spellCheck={false}
              className={inputClass}
            />
          </label>
        </>
      )}

      {draft.provider !== 'local' && draft.provider !== 'cloud' && (
        <label className="block space-y-1">
          <span className="text-[11px] text-slate-300">Model, optional</span>
          <input
            type="text"
            value={draft.model}
            onChange={(e) => update({ model: e.target.value })}
            placeholder={option.defaultModel ? `Default: ${option.defaultModel}` : 'Default model'}
            autoComplete="off"
            spellCheck={false}
            className={inputClass}
          />
        </label>
      )}

      {draft.provider === 'ollama' && (
        <label className="block space-y-1">
          <span className="text-[11px] text-slate-300">Ollama address, optional</span>
          <input
            type="text"
            value={draft.baseUrl}
            onChange={(e) => update({ baseUrl: e.target.value })}
            placeholder="http://localhost:11434/v1"
            autoComplete="off"
            spellCheck={false}
            className={inputClass}
          />
        </label>
      )}

      <p className="text-[10px] text-slate-400">{option.voiceNote}</p>

      <label className="block space-y-1">
        <span className="text-[11px] text-slate-300">Atlas voice</span>
        <select
          value={voiceName}
          onChange={(e) => { setVoiceName(e.target.value); savePreferredVoice(e.target.value); setResult({ ok: true, text: e.target.value ? `Voice saved. Atlas will use ${e.target.value}. Tap Test voice to hear it.` : 'Voice saved. Atlas will pick the most natural voice it can find.' }); }}
          className={inputClass}
        >
          <option value="">Best natural voice, automatic</option>
          {voices.slice(0, 24).map((voice) => (
            <option key={`${voice.name}-${voice.lang}`} value={voice.name}>{voice.name} ({voice.lang})</option>
          ))}
        </select>
        <span className="block text-[10px] text-slate-500">Now using {describeVoice(activeVoice)} If Atlas still sounds robotic, choose a Natural, Neural, Siri, Samantha, Aria, Jenny, or Google voice here.</span>
      </label>

      <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-2 space-y-1.5">
        <p className="text-[10px] text-slate-400">Atlas version {ATLAS_BUILD_VERSION}{serverVersion ? `, server ${serverVersion}` : ''}.</p>
        {isNewerVersion(serverVersion) ? (
          <p className="text-[10px] text-amber-200">A newer Atlas is ready. Update now so the latest voice and fixes load.</p>
        ) : (
          <p className="text-[10px] text-slate-500">If Atlas looks or sounds like an old version, refresh the app files here.</p>
        )}
        <button type="button" onClick={() => void clearAppCachesAndReload()} className="w-full py-1.5 px-2 rounded-lg bg-slate-900 border border-cyan-500/30 text-cyan-200 text-[10px] cursor-pointer">
          Update Atlas and reload
        </button>
      </div>

      <div className="flex gap-1.5">
        <button
          type="button"
          onClick={save}
          className="flex-1 py-1.5 px-2 rounded-lg bg-cyan-950/60 hover:bg-cyan-900/60 border border-cyan-500/30 text-cyan-200 text-[10px] cursor-pointer"
        >
          {saved ? 'Saved locally' : 'Save locally'}
        </button>
        <button
          type="button"
          onClick={testKey}
          disabled={testing}
          className="flex-1 py-1.5 px-2 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 text-[10px] cursor-pointer disabled:opacity-40 flex items-center justify-center gap-1"
        >
          {testing ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle2 className="w-3 h-3" />}
          <span>{testing ? 'Testing...' : draft.provider === 'cloud' ? 'Test cloud' : draft.provider === 'local' ? 'Test local' : 'Test key'}</span>
        </button>
        <button
          type="button"
          onClick={onTestVoice}
          className="flex-1 py-1.5 px-2 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 text-[10px] cursor-pointer flex items-center justify-center gap-1"
        >
          <Volume2 className="w-3 h-3" />
          <span>Test voice</span>
        </button>
      </div>

      {(settings.apiKey || draft.apiKey) && (
        <button
          type="button"
          onClick={remove}
          className="w-full py-1.5 px-2 rounded-lg bg-slate-950 hover:bg-red-950/50 border border-slate-700 text-red-200 text-[10px] cursor-pointer flex items-center justify-center gap-1"
        >
          <Trash2 className="w-3 h-3" />
          <span>Remove key from this browser</span>
        </button>
      )}

      {result && (
        <div className={`flex items-start gap-1.5 text-[10px] leading-relaxed ${result.ok ? 'text-emerald-300' : 'text-red-300'}`}>
          {result.ok ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-px" /> : <XCircle className="w-3.5 h-3.5 shrink-0 mt-px" />}
          <span>{result.text}</span>
        </div>
      )}
    </div>
  );
};
