import { hostedProviderStatus, send } from './_lib.js';
export default function handler(req, res) { send(res, { status: 'success', mode: 'vercel', ...hostedProviderStatus() }); }
