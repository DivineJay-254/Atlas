// Streaming chat client for Atlas.
//
// The server sends Server Sent Events: delta events while the model
// is still writing, then one done event with the full payload. This
// lets Atlas show text immediately and speak the first complete
// sentence while the rest is still arriving. A plain JSON response
// still works, which keeps local Atlas and older deployments honest.

export interface StreamChatCallbacks {
  onDelta?: (delta: string, replySoFar: string) => void;
}

export interface StreamChatResult {
  data: any;
  reply: string;
  streamed: boolean;
}

const ABBREVIATIONS = /\b(?:mr|mrs|ms|dr|prof|sr|jr|st|vs|etc|e\.g|i\.e)$/i;

// Pull complete sentences out of a growing reply buffer. The last
// partial sentence stays in the buffer until more text arrives or
// flush is true at the end of the stream.
export function extractCompleteSentences(
  buffer: string,
  flush = false,
): { sentences: string[]; rest: string } {
  const sentences: string[] = [];
  let rest = String(buffer || '');
  for (;;) {
    let found: { end: number; sentence: string } | null = null;
    const punctuation = /[.!?]+["')\]]?(?=\s|$)/g;
    let match: RegExpExecArray | null;
    while ((match = punctuation.exec(rest)) !== null) {
      const end = match.index + match[0].length;
      const candidate = rest.slice(0, end).trim();
      const beforePunctuation = candidate.replace(/[.!?]+["')\]]?$/, '');
      if (/\d\.\d$/.test(candidate) || ABBREVIATIONS.test(beforePunctuation)) continue;
      if (candidate.length < 2) continue;
      found = { end, sentence: candidate };
      break;
    }
    if (!found) break;
    sentences.push(found.sentence);
    rest = rest.slice(found.end).trimStart();
    if (!rest) break;
  }
  if (flush && rest.trim()) {
    sentences.push(rest.trim());
    rest = '';
  }
  return { sentences, rest };
}

export function parseSseBlock(block: string): { event: string; data: any } | null {
  let event = 'message';
  const dataLines: string[] = [];
  for (const line of String(block || '').split(/\r?\n/)) {
    if (line.startsWith('event:')) event = line.slice(6).trim() || 'message';
    if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
  }
  if (!dataLines.length) return null;
  const raw = dataLines.join('\n');
  if (raw === '[DONE]') return { event: 'done', data: {} };
  try {
    return { event, data: JSON.parse(raw) };
  } catch {
    return null;
  }
}

export async function streamChat(
  body: Record<string, unknown>,
  callbacks: StreamChatCallbacks = {},
  options: { signal?: AbortSignal; timeoutMs?: number } = {},
): Promise<StreamChatResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs || 45000);
  const onAbort = () => controller.abort();
  options.signal?.addEventListener('abort', onAbort, { once: true });
  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
      body: JSON.stringify({ ...body, stream: true }),
      signal: controller.signal,
    });
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('text/event-stream')) {
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) throw new Error(data?.message || data?.error || `Atlas chat failed (${res.status}).`);
      const reply = String(data.reply || '');
      if (reply) callbacks.onDelta?.(reply, reply);
      return { data, reply, streamed: false };
    }
    if (!res.ok || !res.body) throw new Error(`Atlas chat failed (${res.status}).`);

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let reply = '';
    let doneData: any = null;
    const handleBlock = (block: string) => {
      const parsed = parseSseBlock(block);
      if (!parsed) return;
      if (parsed.event === 'delta') {
        const delta = String(parsed.data?.delta || '');
        if (delta) {
          reply += delta;
          callbacks.onDelta?.(delta, reply);
        }
      } else if (parsed.event === 'done') {
        doneData = parsed.data;
        if (typeof parsed.data?.reply === 'string' && parsed.data.reply.length > reply.length) {
          const delta = parsed.data.reply.slice(reply.length);
          reply = parsed.data.reply;
          if (delta) callbacks.onDelta?.(delta, reply);
        }
      }
    };
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let boundary = buffer.indexOf('\n\n');
      while (boundary >= 0) {
        handleBlock(buffer.slice(0, boundary));
        buffer = buffer.slice(boundary + 2);
        boundary = buffer.indexOf('\n\n');
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) handleBlock(buffer);
    if (!doneData) {
      if (!reply) throw new Error('Atlas chat stream ended without a reply.');
      doneData = { reply, toolCalls: [], modelUsed: 'atlas-cloud', streamed: true };
    }
    return { data: doneData, reply: String(doneData.reply || reply), streamed: true };
  } finally {
    clearTimeout(timeout);
    options.signal?.removeEventListener('abort', onAbort);
  }
}
