// Durable key value storage for hosted Atlas.
// Preferred: native Cloudflare KV binding named ATLAS_KV (or KV).
// Fallback: Upstash compatible REST with ATLAS_KV_REST_URL and
// ATLAS_KV_REST_TOKEN. Without either, callers stay honest and use
// memory or store nothing, depending on the feature.
let nativeBinding = null;
const envOf = (name) => String(process.env[name] || '').trim();
export function setCloudflareKvBinding(binding) {
  nativeBinding = binding && typeof binding.get === 'function' && typeof binding.put === 'function' ? binding : null;
}
export function hasNativeKvBinding() { return Boolean(nativeBinding); }
export function kvStoreInfo() {
  if (nativeBinding) return { store: 'cloudflare-kv', durable: true, note: 'Stored durably in the Cloudflare KV binding named ATLAS_KV.' };
  const rest = Boolean(envOf('ATLAS_KV_REST_URL') && envOf('ATLAS_KV_REST_TOKEN'));
  return rest
    ? { store: 'kv', durable: true, note: 'Stored durably in the configured KV REST store.' }
    : { store: 'none', durable: false, note: 'No durable KV store yet. Add a Cloudflare KV binding named ATLAS_KV, or set ATLAS_KV_REST_URL and ATLAS_KV_REST_TOKEN.' };
}
export async function kvCommand(command) {
  const [op, key, value, ex, ttl] = command || [];
  if (nativeBinding) {
    if (op === 'GET') return nativeBinding.get(key);
    if (op === 'SET') { await nativeBinding.put(key, String(value), ex === 'EX' ? { expirationTtl: Number(ttl) } : undefined); return 'OK'; }
    if (op === 'DEL') { await nativeBinding.delete(key); return 1; }
    throw new Error(`Unsupported KV command ${op}.`);
  }
  const url = envOf('ATLAS_KV_REST_URL').replace(/\/$/, '');
  const token = envOf('ATLAS_KV_REST_TOKEN');
  if (!url || !token) return undefined;
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(command) });
  if (!res.ok) throw new Error(`KV store request failed (${res.status}).`);
  const data = await res.json().catch(() => ({}));
  return data.result;
}
