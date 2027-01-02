import { briefing, hostedNote, send } from '../_lib.js';
export default function handler(req, res) {
  const message = briefing();
  send(res, { status: 'success', mode: 'vercel', hosted: true, localComputer: false, briefing: message, message, specs: null, note: hostedNote, focus: { active: false, remainingSeconds: 0 } });
}
