import { send } from './_lib.js';
export default function handler(req, res) { send(res, { status: 'ok', mode: 'vercel', hosted: true, localComputer: false, timestamp: new Date().toISOString() }); }
