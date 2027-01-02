import { focusFrom, send } from './_lib.js';
export default function handler(req, res) {
  const focus = req.method === 'POST' ? focusFrom(req.body || {}) : focusFrom({ action: 'status' });
  send(res, { status: 'success', mode: 'vercel', focus, message: focus.active ? `Focus timer started for ${focus.durationMinutes} minutes.` : 'Focus timer stopped.' });
}
