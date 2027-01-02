import React, { useCallback, useEffect, useState } from 'react';
import { CalendarDays, CheckCircle2, Loader2, Mail, RefreshCw, Unplug, XCircle } from 'lucide-react';
import type { AuthSession } from '../types';

interface ProviderStatus {
  id: string;
  label: string;
  configured: boolean;
  connected: boolean;
  state: string;
  email?: string;
  setupNote?: string;
  redirectUri?: string;
  note?: string;
  durable?: boolean;
}

interface Props {
  authSession: AuthSession;
  onSpeak?: (text: string) => void;
}

export const ConnectionsPanel: React.FC<Props> = ({ authSession, onSpeak }) => {
  const [providers, setProviders] = useState<ProviderStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [mail, setMail] = useState<Array<{ id: string; from: string; subject: string; snippet: string; unread: boolean }>>([]);
  const [events, setEvents] = useState<Array<{ id: string; summary: string; start: string; location: string }>>([]);
  const signedIn = authSession.user.provider === 'google' && Boolean(authSession.accessToken);
  const google = providers.find((p) => p.id === 'google');
  const microsoft = providers.find((p) => p.id === 'microsoft');

  const headers = useCallback(() => ({
    'Content-Type': 'application/json',
    ...(authSession.accessToken ? { Authorization: `Bearer ${authSession.accessToken}` } : {}),
  }), [authSession.accessToken]);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/connections?t=${Date.now()}`, { headers: headers(), cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      setProviders(Array.isArray(data.providers) ? data.providers : []);
    } catch {
      setResult({ ok: false, text: 'Could not check connections. Please try again.' });
    } finally {
      setLoading(false);
    }
  }, [headers]);

  useEffect(() => { void refresh(); }, [refresh]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const state = params.get('connection');
    if (state === 'google_connected') {
      setResult({ ok: true, text: 'Google connected. Atlas can now read your Gmail and Calendar and create drafts for your review.' });
      onSpeak?.('Google is connected. I can read your email and calendar now, and draft replies for your review.');
      void refresh();
    } else if (state === 'google_error') {
      setResult({ ok: false, text: params.get('message') || 'Google connection did not finish. Please try again.' });
    } else if (state === 'microsoft_connected') {
      setResult({ ok: true, text: 'Microsoft connected. Atlas can now read your Outlook mail and Calendar and create drafts for your review.' });
      void refresh();
    } else if (state === 'microsoft_error') {
      setResult({ ok: false, text: params.get('message') || 'Microsoft connection did not finish. Please try again.' });
    }
    if (state) {
      params.delete('connection');
      params.delete('message');
      const next = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
      window.history.replaceState({}, '', next);
    }
    // Run once on mount for the OAuth return.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const connect = async () => {
    if (!signedIn) {
      setResult({ ok: false, text: 'Sign in to Atlas with Google first, then connect Gmail and Calendar here.' });
      return;
    }
    setBusy('connect');
    setResult(null);
    try {
      const res = await fetch('/api/connections/google/start', { method: 'POST', headers: headers(), body: '{}' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.authUrl) throw new Error(data.message || 'Google connection could not start.');
      window.location.assign(data.authUrl);
    } catch (err: any) {
      setResult({ ok: false, text: String(err?.message || err) });
      setBusy('');
    }
  };

  const disconnect = async () => {
    if (!window.confirm('Disconnect Google? Atlas will delete its stored tokens and ask Google to revoke access.')) return;
    setBusy('disconnect');
    try {
      const res = await fetch('/api/connections/google/disconnect', { method: 'POST', headers: headers(), body: '{}' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Disconnect failed.');
      setMail([]);
      setEvents([]);
      setResult({ ok: true, text: data.message || 'Google disconnected.' });
      await refresh();
    } catch (err: any) {
      setResult({ ok: false, text: String(err?.message || err) });
    } finally {
      setBusy('');
    }
  };

  const loadMail = async () => {
    setBusy('mail');
    try {
      const res = await fetch('/api/connections/google/gmail?maxResults=5', { headers: headers(), cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Could not read Gmail.');
      setMail(data.messages || []);
      setResult({ ok: true, text: `Here are your latest ${data.messages?.length || 0} emails. Atlas only read them. Nothing was sent or changed.` });
    } catch (err: any) {
      setResult({ ok: false, text: String(err?.message || err) });
    } finally {
      setBusy('');
    }
  };

  const loadCalendar = async () => {
    setBusy('calendar');
    try {
      const res = await fetch('/api/connections/google/calendar?maxResults=5', { headers: headers(), cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Could not read Calendar.');
      setEvents(data.events || []);
      setResult({ ok: true, text: `Here are your next ${data.events?.length || 0} calendar events.` });
    } catch (err: any) {
      setResult({ ok: false, text: String(err?.message || err) });
    } finally {
      setBusy('');
    }
  };

  const connectMicrosoft = async () => {
    if (!signedIn) {
      setResult({ ok: false, text: 'Sign in to Atlas first, then connect Microsoft here.' });
      return;
    }
    setBusy('connect-microsoft');
    setResult(null);
    try {
      const res = await fetch('/api/connections/microsoft/start', { method: 'POST', headers: headers(), body: '{}' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.authUrl) throw new Error(data.message || 'Microsoft connection could not start.');
      window.location.assign(data.authUrl);
    } catch (err: any) {
      setResult({ ok: false, text: String(err?.message || err) });
      setBusy('');
    }
  };

  const disconnectMicrosoft = async () => {
    if (!window.confirm('Disconnect Microsoft? Atlas will delete its stored tokens.')) return;
    setBusy('disconnect-microsoft');
    try {
      const res = await fetch('/api/connections/microsoft/disconnect', { method: 'POST', headers: headers(), body: '{}' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Disconnect failed.');
      setResult({ ok: true, text: data.message || 'Microsoft disconnected.' });
      await refresh();
    } catch (err: any) {
      setResult({ ok: false, text: String(err?.message || err) });
    } finally {
      setBusy('');
    }
  };

  const loadMicrosoftMail = async () => {
    setBusy('microsoft-mail');
    try {
      const res = await fetch('/api/connections/microsoft/mail?maxResults=5', { headers: headers(), cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Could not read Outlook mail.');
      setMail(data.messages || []);
      setResult({ ok: true, text: `Here are your latest ${data.messages?.length || 0} Outlook emails. Atlas only read them. Nothing was sent or changed.` });
    } catch (err: any) {
      setResult({ ok: false, text: String(err?.message || err) });
    } finally {
      setBusy('');
    }
  };

  const loadMicrosoftCalendar = async () => {
    setBusy('microsoft-calendar');
    try {
      const res = await fetch('/api/connections/microsoft/calendar?maxResults=5', { headers: headers(), cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Could not read Microsoft Calendar.');
      setEvents(data.events || []);
      setResult({ ok: true, text: `Here are your next ${data.events?.length || 0} Microsoft calendar events.` });
    } catch (err: any) {
      setResult({ ok: false, text: String(err?.message || err) });
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-slate-100 font-semibold">Email and calendar</p>
          <p className="text-[10px] text-slate-400 leading-relaxed">
            Connect Google or Microsoft so Atlas can read mail and calendar and create drafts. Atlas cannot send mail or change events.
          </p>
        </div>
        <button type="button" onClick={() => void refresh()} className="p-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-300 cursor-pointer" title="Refresh connection status">
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
        </button>
      </div>

      {google?.connected ? (
        <div className="space-y-2">
          <p className="text-[11px] text-emerald-300 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" /> Connected{google.email ? ` as ${google.email}` : ''}
          </p>
          <div className="flex gap-1.5">
            <button type="button" onClick={() => void loadMail()} disabled={Boolean(busy)} className="flex-1 py-1.5 px-2 rounded-lg bg-cyan-950/60 border border-cyan-500/30 text-cyan-200 text-[10px] cursor-pointer disabled:opacity-40 flex items-center justify-center gap-1">
              <Mail className="w-3 h-3" /> {busy === 'mail' ? 'Reading...' : 'Latest email'}
            </button>
            <button type="button" onClick={() => void loadCalendar()} disabled={Boolean(busy)} className="flex-1 py-1.5 px-2 rounded-lg bg-cyan-950/60 border border-cyan-500/30 text-cyan-200 text-[10px] cursor-pointer disabled:opacity-40 flex items-center justify-center gap-1">
              <CalendarDays className="w-3 h-3" /> {busy === 'calendar' ? 'Reading...' : 'Next events'}
            </button>
            <button type="button" onClick={() => void disconnect()} disabled={Boolean(busy)} className="py-1.5 px-2 rounded-lg bg-slate-950 border border-slate-700 text-red-200 text-[10px] cursor-pointer disabled:opacity-40 flex items-center justify-center gap-1">
              <Unplug className="w-3 h-3" /> Disconnect
            </button>
          </div>
          {mail.map((item) => (
            <div key={item.id} className="rounded-lg bg-slate-950/70 border border-slate-800 p-2">
              <p className="text-[11px] text-slate-100">{item.unread ? 'New. ' : ''}{item.subject}</p>
              <p className="text-[10px] text-slate-400">{item.from}</p>
              <p className="text-[10px] text-slate-500 line-clamp-2">{item.snippet}</p>
            </div>
          ))}
          {events.map((event) => (
            <div key={event.id} className="rounded-lg bg-slate-950/70 border border-slate-800 p-2">
              <p className="text-[11px] text-slate-100">{event.summary}</p>
              <p className="text-[10px] text-slate-400">{event.start}{event.location ? `, ${event.location}` : ''}</p>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-[11px] text-slate-300">
            {loading ? 'Checking Google connection...' : google?.configured
              ? signedIn ? 'Google is ready to connect.' : 'Sign in to Atlas with Google first, then connect here.'
              : 'Google setup is needed on the server before anyone can connect.'}
          </p>
          {!google?.configured && google?.setupNote && (
            <p className="text-[10px] text-amber-200/90 leading-relaxed">{google.setupNote}</p>
          )}
          <button type="button" onClick={() => void connect()} disabled={Boolean(busy) || loading || !google?.configured} className="w-full py-2 px-2 rounded-lg bg-cyan-950/60 border border-cyan-500/30 text-cyan-200 text-[11px] cursor-pointer disabled:opacity-40">
            {busy === 'connect' ? 'Opening Google...' : 'Connect Google'}
          </button>
        </div>
      )}

      {microsoft?.connected ? (
        <div className="space-y-2 border-t border-slate-800 pt-2">
          <p className="text-[11px] text-emerald-300 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" /> Microsoft connected{microsoft.email ? ` as ${microsoft.email}` : ''}
          </p>
          <div className="flex gap-1.5">
            <button type="button" onClick={() => void loadMicrosoftMail()} disabled={Boolean(busy)} className="flex-1 py-1.5 px-2 rounded-lg bg-cyan-950/60 border border-cyan-500/30 text-cyan-200 text-[10px] cursor-pointer disabled:opacity-40 flex items-center justify-center gap-1">
              <Mail className="w-3 h-3" /> {busy === 'microsoft-mail' ? 'Reading...' : 'Outlook email'}
            </button>
            <button type="button" onClick={() => void loadMicrosoftCalendar()} disabled={Boolean(busy)} className="flex-1 py-1.5 px-2 rounded-lg bg-cyan-950/60 border border-cyan-500/30 text-cyan-200 text-[10px] cursor-pointer disabled:opacity-40 flex items-center justify-center gap-1">
              <CalendarDays className="w-3 h-3" /> {busy === 'microsoft-calendar' ? 'Reading...' : 'Next events'}
            </button>
            <button type="button" onClick={() => void disconnectMicrosoft()} disabled={Boolean(busy)} className="py-1.5 px-2 rounded-lg bg-slate-950 border border-slate-700 text-red-200 text-[10px] cursor-pointer disabled:opacity-40 flex items-center justify-center gap-1">
              <Unplug className="w-3 h-3" /> Disconnect
            </button>
          </div>
        </div>
      ) : microsoft ? (
        <div className="space-y-2 border-t border-slate-800 pt-2">
          <p className="text-[11px] text-slate-300">
            {loading ? 'Checking Microsoft connection...' : microsoft.configured
              ? signedIn ? 'Microsoft is ready to connect.' : 'Sign in to Atlas first, then connect Microsoft here.'
              : 'Microsoft Outlook and Calendar are coming soon.'}
          </p>
          {!microsoft.configured && microsoft.setupNote && (
            <p className="text-[10px] text-slate-500 leading-relaxed">{microsoft.setupNote}</p>
          )}
          <button type="button" onClick={() => void connectMicrosoft()} disabled={Boolean(busy) || loading || !microsoft.configured} className="w-full py-2 px-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 text-[11px] cursor-pointer disabled:opacity-40">
            {busy === 'connect-microsoft' ? 'Opening Microsoft...' : 'Connect Microsoft'}
          </button>
        </div>
      ) : null}
      {google?.note && <p className="text-[10px] text-slate-500">{google.note}</p>}

      {result && (
        <div className={`flex items-start gap-1.5 text-[10px] leading-relaxed ${result.ok ? 'text-emerald-300' : 'text-red-300'}`}>
          {result.ok ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-px" /> : <XCircle className="w-3.5 h-3.5 shrink-0 mt-px" />}
          <span>{result.text}</span>
        </div>
      )}
    </div>
  );
};
