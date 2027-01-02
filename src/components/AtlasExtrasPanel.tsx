import React, { useState } from 'react';
import { BarChart3, Languages, LayoutTemplate, Puzzle, ShieldCheck } from 'lucide-react';
import { t, type AtlasLanguage } from '../services/i18n';
import type { AtlasPreferences } from '../services/preferences';
import { TEMPLATES } from '../services/templates';
import { CareerModesPanel } from './CareerModesPanel';
import {
  importPlugin,
  listPlugins,
  pluginPrompt,
  setPluginEnabled,
  type PluginSkill,
} from '../services/pluginRegistry';
import { clearCrashLog, loadCrashLog } from '../services/crashReporting';
import { fetchAdminStats, type AdminStats } from '../services/accounts';
import { loadReminders, loadTeachSession, reminderListReply, teachProgress } from '../services/atlasPerfect';
import type { AuthSession } from '../types';

interface Props {
  language: AtlasLanguage;
  onLanguageChange: (language: AtlasLanguage) => void;
  preferences: AtlasPreferences;
  onPreferencesChange: (prefs: AtlasPreferences) => void;
  onUsePrompt: (prompt: string) => void;
  onRestartTour: () => void;
  authSession: AuthSession;
  guestDemo: boolean;
  offlineQueueCount: number;
}

const Toggle: React.FC<{ label: string; value: boolean; onChange: (v: boolean) => void }> = ({ label, value, onChange }) => (
  <div className="flex items-center justify-between gap-3 py-1">
    <span className="text-slate-200">{label}</span>
    <button
      type="button"
      role="switch"
      aria-checked={value}
      aria-label={label}
      onClick={() => onChange(!value)}
      className={`px-2.5 py-1 rounded-lg border text-[11px] cursor-pointer ${value ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300' : 'bg-slate-950 border-slate-700 text-slate-400'}`}
    >
      {value ? 'On' : 'Off'}
    </button>
  </div>
);

export const AtlasExtrasPanel: React.FC<Props> = ({
  language,
  onLanguageChange,
  preferences,
  onPreferencesChange,
  onUsePrompt,
  onRestartTour,
  authSession,
  guestDemo,
  offlineQueueCount,
}) => {
  const [plugins, setPlugins] = useState<PluginSkill[]>(() => listPlugins());
  const [pluginJson, setPluginJson] = useState('');
  const [pluginError, setPluginError] = useState('');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [statsError, setStatsError] = useState('');
  const [adminToken, setAdminToken] = useState('');
  const crashCount = loadCrashLog().length;
  const [undoResult, setUndoResult] = useState('');
  const teachSession = loadTeachSession();
  const reminders = loadReminders();

  const setPref = (patch: Partial<AtlasPreferences>) => onPreferencesChange({ ...preferences, ...patch });

  return (
    <div className="space-y-3 text-xs font-mono">
      <section className="bg-slate-900/70 border border-slate-800 rounded-xl p-3 space-y-2" aria-label={t(language, 'language')}>
        <h3 className="text-slate-100 flex items-center gap-1.5"><Languages className="w-3.5 h-3.5 text-cyan-400" />{t(language, 'language')}</h3>
        <div className="flex gap-2">
          {(['en', 'sw'] as AtlasLanguage[]).map((lang) => (
            <button
              key={lang}
              type="button"
              aria-pressed={language === lang}
              onClick={() => onLanguageChange(lang)}
              className={`flex-1 py-1.5 rounded-lg border cursor-pointer ${language === lang ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200' : 'bg-slate-950 border-slate-700 text-slate-400'}`}
            >
              {lang === 'en' ? 'English' : 'Kiswahili'}
            </button>
          ))}
        </div>
        <button type="button" onClick={onRestartTour} className="w-full py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 cursor-pointer">
          {t(language, 'tourRestart')}
        </button>
        {offlineQueueCount > 0 && (
          <p className="text-amber-300">{offlineQueueCount} {t(language, 'offlineQueued')}</p>
        )}
      </section>

      <section className="bg-slate-900/70 border border-slate-800 rounded-xl p-3 space-y-2" aria-label="Teach reminders undo offline">
        <h3 className="text-slate-100">Teach, reminders, undo, offline</h3>
        <p className="text-[11px] text-slate-400 leading-relaxed">{teachProgress(teachSession)}</p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => onUsePrompt('Teach me software engineering')} className="py-1.5 rounded-lg bg-cyan-950/60 border border-cyan-500/30 text-cyan-200 cursor-pointer">Teach me</button>
          <button type="button" onClick={() => onUsePrompt('Quiz me')} className="py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 cursor-pointer">Quiz me</button>
          <button type="button" onClick={() => onUsePrompt('Remind me in 20 minutes to take a break')} className="py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 cursor-pointer">Set reminder</button>
          <button type="button" onClick={() => onUsePrompt('How does the offline brain work?')} className="py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 cursor-pointer">Offline brain</button>
        </div>
        <p className="text-[11px] text-slate-400 leading-relaxed">{reminderListReply(reminders)}</p>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            className="py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 cursor-pointer"
            onClick={async () => {
              try {
                if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
                  const permission = await Notification.requestPermission();
                  setUndoResult(permission === 'granted' ? 'Reminder notifications on for this device.' : 'Notifications stay off. Atlas will still speak reminders while open.');
                } else {
                  setUndoResult(typeof Notification !== 'undefined' && Notification.permission === 'granted'
                    ? 'Reminder notifications are already on.'
                    : 'Notifications are blocked in the browser. Atlas will still speak reminders while open.');
                }
              } catch { setUndoResult('Atlas will speak reminders while open.'); }
            }}
          >
            Reminder alerts
          </button>
          <button
            type="button"
            className="py-1.5 rounded-lg bg-amber-950/60 border border-amber-500/30 text-amber-200 cursor-pointer"
            onClick={async () => {
              try {
                const res = await fetch('/api/undo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
                const data = await res.json().catch(() => ({}));
                setUndoResult(data.message || data.undo?.message || 'Nothing to undo on this copy.');
              } catch {
                setUndoResult('Undo needs local Atlas, where file and data actions are recorded.');
              }
            }}
          >
            Undo last action
          </button>
        </div>
        {undoResult && <p className="text-[11px] text-slate-300 leading-relaxed" role="status">{undoResult}</p>}
      </section>

      <CareerModesPanel onUsePrompt={onUsePrompt} />

      <section className="bg-slate-900/70 border border-slate-800 rounded-xl p-3 space-y-2" aria-label={t(language, 'templates')}>
        <h3 className="text-slate-100 flex items-center gap-1.5"><LayoutTemplate className="w-3.5 h-3.5 text-cyan-400" />{t(language, 'templates')}</h3>
        {TEMPLATES.map((template) => (
          <div key={template.id} className="flex items-center justify-between gap-2">
            <span className="text-slate-300">{template.title[language]} <span className="text-slate-500">({template.category})</span></span>
            <button
              type="button"
              onClick={() => onUsePrompt(template.prompt[language])}
              className="px-2 py-1 rounded-lg bg-cyan-950/60 border border-cyan-500/30 text-cyan-200 cursor-pointer shrink-0"
            >
              {t(language, 'useTemplate')}
            </button>
          </div>
        ))}
      </section>

      <section className="bg-slate-900/70 border border-slate-800 rounded-xl p-3 space-y-2" aria-label={t(language, 'accessibility')}>
        <h3 className="text-slate-100">{t(language, 'accessibility')}</h3>
        <Toggle label={t(language, 'largeText')} value={preferences.largeText} onChange={(v) => setPref({ largeText: v })} />
        <Toggle label={t(language, 'highContrast')} value={preferences.highContrast} onChange={(v) => setPref({ highContrast: v })} />
        <Toggle label={t(language, 'reduceMotion')} value={preferences.reduceMotion} onChange={(v) => setPref({ reduceMotion: v })} />
        <Toggle label={t(language, 'crashConsent')} value={preferences.crashReportingConsent} onChange={(v) => setPref({ crashReportingConsent: v })} />
        <p className="text-[11px] text-slate-400 leading-relaxed">{t(language, 'crashNote')}</p>
        {crashCount > 0 && (
          <button type="button" onClick={() => clearCrashLog()} className="text-slate-400 underline cursor-pointer">
            Clear local crash log ({crashCount})
          </button>
        )}
      </section>

      <section className="bg-slate-900/70 border border-slate-800 rounded-xl p-3 space-y-2" aria-label={t(language, 'plugins')}>
        <h3 className="text-slate-100 flex items-center gap-1.5"><Puzzle className="w-3.5 h-3.5 text-cyan-400" />{t(language, 'plugins')}</h3>
        {plugins.map((plugin) => (
          <div key={plugin.id} className="space-y-1 border-b border-slate-800/70 pb-2 last:border-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-cyan-200">{plugin.name} <span className="text-slate-500">v{plugin.version}</span></span>
              <span className="flex gap-1 shrink-0">
                <button
                  type="button"
                  disabled={!plugin.enabled}
                  onClick={() => onUsePrompt(pluginPrompt(plugin, ''))}
                  className="px-2 py-1 rounded-lg bg-cyan-950/60 border border-cyan-500/30 text-cyan-200 disabled:opacity-40 cursor-pointer"
                >
                  Use
                </button>
                <button
                  type="button"
                  onClick={() => setPlugins(setPluginEnabled(plugin.id, !plugin.enabled))}
                  className="px-2 py-1 rounded-lg bg-slate-950 border border-slate-700 text-slate-300 cursor-pointer"
                >
                  {plugin.enabled ? t(language, 'disable') : t(language, 'enable')}
                </button>
              </span>
            </div>
            <p className="text-[11px] text-slate-400">{plugin.description}</p>
          </div>
        ))}
        <label className="block text-slate-400" htmlFor="plugin-json">{t(language, 'importPlugin')}</label>
        <textarea
          id="plugin-json"
          value={pluginJson}
          onChange={(e) => setPluginJson(e.target.value)}
          rows={3}
          placeholder='{"id":"my.skill","name":"My skill","promptTemplate":"Help me with {input}"}'
          className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-slate-200"
        />
        {pluginError && <p className="text-red-300" role="alert">{pluginError}</p>}
        <button
          type="button"
          onClick={() => {
            try {
              importPlugin(pluginJson);
              setPlugins(listPlugins());
              setPluginJson('');
              setPluginError('');
            } catch (err: any) {
              setPluginError(String(err?.message || err));
            }
          }}
          className="w-full py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 cursor-pointer"
        >
          {t(language, 'importPlugin')}
        </button>
      </section>

      <section className="bg-slate-900/70 border border-slate-800 rounded-xl p-3 space-y-2" aria-label={t(language, 'account')}>
        <h3 className="text-slate-100 flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5 text-cyan-400" />{t(language, 'account')}</h3>
        <p className="text-slate-400">
          {guestDemo ? t(language, 'guestBanner') : `${authSession.user.displayName} (${authSession.user.email})`}
        </p>
        <h4 className="text-slate-200 flex items-center gap-1.5 pt-1"><BarChart3 className="w-3.5 h-3.5 text-cyan-400" />{t(language, 'adminStats')}</h4>
        <input
          type="password"
          value={adminToken}
          onChange={(e) => setAdminToken(e.target.value)}
          placeholder="Admin token, if you use one"
          aria-label="Admin token"
          className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-slate-200"
        />
        <button
          type="button"
          onClick={async () => {
            setStatsError('');
            try { setStats(await fetchAdminStats(authSession, adminToken)); }
            catch (err: any) { setStatsError(String(err?.message || err)); }
          }}
          className="w-full py-1.5 rounded-lg bg-cyan-950/60 border border-cyan-500/30 text-cyan-200 cursor-pointer"
        >
          {t(language, 'adminStats')}
        </button>
        {statsError && <p className="text-red-300" role="alert">{statsError}</p>}
        {stats && (
          <dl className="grid grid-cols-2 gap-2 text-center">
            <div><dt className="text-slate-500">{t(language, 'totalUsers')}</dt><dd className="text-lg text-white">{stats.totalUsers}</dd></div>
            <div><dt className="text-slate-500">{t(language, 'totalLogins')}</dt><dd className="text-lg text-white">{stats.totalLogins}</dd></div>
            <div><dt className="text-slate-500">{t(language, 'activeNow')}</dt><dd className="text-lg text-white">{stats.activeNow}</dd></div>
            <div><dt className="text-slate-500">{t(language, 'active30')}</dt><dd className="text-lg text-white">{stats.active30Days}</dd></div>
          </dl>
        )}
        {stats?.note && <p className="text-[11px] text-slate-500">{stats.note}</p>}
      </section>
    </div>
  );
};
