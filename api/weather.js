import { send } from './_lib.js';
export default function handler(req, res) { send(res, { error: 'Weather is not connected in hosted copy.' }); }
