// Offline message queue. When the connection drops, Atlas keeps the
// message on this device and sends it when the browser is back
// online. Nothing is queued on a server.

export interface QueuedMessage {
  id: string;
  text: string;
  queuedAt: string;
}

const KEY = 'atlas.offlineQueue.v1';
const MAX = 20;

export function loadQueue(): QueuedMessage[] {
  try {
    const saved = JSON.parse(window.localStorage.getItem(KEY) || '[]');
    return Array.isArray(saved) ? saved.filter((m) => m && typeof m.text === 'string').slice(-MAX) : [];
  } catch {
    return [];
  }
}

function saveQueue(queue: QueuedMessage[]): void {
  try { window.localStorage.setItem(KEY, JSON.stringify(queue.slice(-MAX))); } catch { /* private window */ }
}

export function queueMessage(text: string): QueuedMessage[] {
  const queue = [...loadQueue(), { id: `q-${Date.now()}`, text, queuedAt: new Date().toISOString() }];
  saveQueue(queue);
  return queue;
}

export function clearQueue(): void {
  saveQueue([]);
}
