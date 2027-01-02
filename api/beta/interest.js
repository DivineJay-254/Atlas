import { send } from '../_lib.js';
export default function handler(req, res) {
  if (req.method !== 'POST') return send(res, { error: 'POST required' }, 405);
  const email = String(req.body?.email || '').trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return send(res, { status: 'error', message: 'That email address does not look valid.' }, 400);
  send(res, { status: 'success', hosted: true, message: 'Beta interest received in this hosted copy. Run Atlas locally to keep your beta record and feedback lessons on your computer.' });
}
