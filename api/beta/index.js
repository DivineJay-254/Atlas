import { betaInfo, send } from '../_lib.js';
export default function handler(req, res) { send(res, betaInfo()); }
