// Hosted beta interest and feedback storage.
// With ATLAS_KV_REST_URL and ATLAS_KV_REST_TOKEN set, submissions are
// stored durably in KV, capped, and deduplicated by email hash.
// Without KV nothing is stored and the reply says so plainly, instead
// of pretending a serverless instance kept the record.
import { createHash } from 'node:crypto';
import { kvCommand, kvStoreInfo } from './_kv.js';

const envOf = (name) => String(process.env[name] || '').trim();
const MAX_RECORDS = 500;

export function betaStoreInfo() { const info = kvStoreInfo(); return { store: info.durable ? info.store : 'none', durable: info.durable, note: info.durable ? `Beta submissions are ${info.note.charAt(0).toLowerCase()}${info.note.slice(1)}` : 'Beta submissions are not stored on this hosted copy. Add a Cloudflare KV binding named ATLAS_KV for durable beta records.' }; }


async function appendRecord(key, record, dedupeHash = '') {
  const raw = await kvCommand(['GET', key]).catch(() => undefined);
  if (raw === undefined) return { stored: false };
  let list = [];
  if (typeof raw === 'string' && raw) {
    try { const parsed = JSON.parse(raw); if (Array.isArray(parsed)) list = parsed; } catch { list = []; }
  }
  if (dedupeHash) list = list.filter((item) => item?.emailHash !== dedupeHash);
  list.push(record);
  list = list.slice(-MAX_RECORDS);
  const result = await kvCommand(['SET', key, JSON.stringify(list)]).catch(() => undefined);
  return { stored: result !== undefined, total: list.length };
}

export async function saveBetaInterest({ name, email, platform, useCase }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const emailHash = cleanEmail
    ? createHash('sha256').update(`atlas-beta:${cleanEmail}`).digest('hex').slice(0, 32)
    : '';
  const record = {
    name: String(name || '').trim().slice(0, 120),
    email: cleanEmail.slice(0, 254),
    emailHash,
    platform: String(platform || '').trim().slice(0, 80),
    useCase: String(useCase || '').trim().slice(0, 1000),
    createdAt: new Date().toISOString(),
  };
  const out = await appendRecord('atlas:beta:interest:v1', record, emailHash);
  return { ...out, record: { createdAt: record.createdAt } };
}

export async function saveBetaFeedback({ kind, text, context, version }) {
  const record = {
    kind: String(kind || 'idea').slice(0, 20),
    text: String(text || '').trim().slice(0, 1000),
    context: String(context || '').trim().slice(0, 120),
    version: String(version || '').slice(0, 40),
    createdAt: new Date().toISOString(),
  };
  const out = await appendRecord('atlas:beta:feedback:v1', record);
  return { ...out, record: { kind: record.kind, createdAt: record.createdAt } };
}
