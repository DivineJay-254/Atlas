import { send } from './_lib.js';
export default function handler(req, res) { send(res, { status: 'success', mode: 'vercel', preferences: { commanderTitle: 'Sir', watchThresholds: { cpu: 85, memory: 85, battery: 20 } }, learnedFacts: [], projectContext: [], directives: [], diagnostics: [], dailyReflections: [], learningStats: { streakDays: 0 } }); }
