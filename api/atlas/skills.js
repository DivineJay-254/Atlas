import { hostedSkills, send } from '../_lib.js';
export default function handler(req, res) {
  send(res, { status: 'success', mode: 'vercel', skills: hostedSkills.map((name) => ({ name })), note: 'Skills marked local Atlas need Atlas running on your computer. This hosted copy cannot control your desktop.' });
}
