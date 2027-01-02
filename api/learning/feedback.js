import { send } from '../_lib.js';
// Hosted copy has no durable local disk. Feedback is accepted for the
// session response and the person is told to use local Atlas for a
// persistent learning loop, rather than pretending it was stored.
export default function handler(req, res) {
  if (req.method === 'GET') return send(res, { status: 'success', feedback: [], hosted: true, note: 'Persistent feedback lessons live in local Atlas.' });
  if (req.method !== 'POST') return send(res, { error: 'POST required' }, 405);
  const text = String(req.body?.text || '').trim().slice(0, 1000);
  if (!text) return send(res, { status: 'error', message: 'Tell Atlas what worked, what failed, or what to remember.' }, 400);
  send(res, { status: 'success', hosted: true, entry: { kind: String(req.body?.kind || 'idea'), text, createdAt: new Date().toISOString() }, message: 'Feedback received. Run Atlas locally for persistent lessons that improve future answers.' });
}
