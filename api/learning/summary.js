import { send } from '../_lib.js';
export default function handler(req, res) {
  send(res, { status: 'success', hosted: true, totalFeedback: 0, counts: {}, averageRating: null, lessons: [], ideas: [], recent: [], note: 'Persistent feedback lessons live in local Atlas on your computer.' });
}
