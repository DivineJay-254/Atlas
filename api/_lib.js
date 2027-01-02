export function send(res, body, status = 200) {
  res.setHeader('Cache-Control', 'no-store');
  res.status(status).json(body);
}
export const hostedNote = 'CPU and RAM for your computer need Atlas running locally on that computer. This hosted copy on Vercel cannot see your Chromebook.';
export function hostedSystem() {
  return {
    status: 'success',
    mode: 'vercel',
    hosted: true,
    localComputer: false,
    specs: null,
    message: hostedNote,
  };
}
export function focusFrom(body = {}) {
  const action = String(body.action || 'start').toLowerCase();
  if (action === 'stop' || action === 'status') {
    return { active: false, task: 'Deep work', durationMinutes: 0, remainingSeconds: 0, endsAt: null };
  }
  const durationMinutes = Math.min(180, Math.max(1, Number(body.durationMinutes || body.minutes || 25) || 25));
  const endsAt = new Date(Date.now() + durationMinutes * 60_000);
  return {
    active: true,
    task: String(body.task || 'Deep work'),
    durationMinutes,
    remainingSeconds: durationMinutes * 60,
    startedAt: new Date().toISOString(),
    endsAt: endsAt.toISOString(),
  };
}
export function briefing() {
  const now = new Date();
  return `Morning briefing. It is ${now.toLocaleString('en-CA', { timeZone: 'America/Halifax' })} in Halifax. ${hostedNote} Email, calendar, and weather are not connected in this hosted copy. Focus timer and computer vision capture work in your browser.`;
}
