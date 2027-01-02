// Small Server Sent Events parser shared by streaming providers.
// Workers AI, OpenAI compatible providers, and Claude all send data
// lines, but the text delta lives in a different field in each one.

export function extractStreamDelta(payload) {
  if (!payload || typeof payload !== 'object') return '';
  if (typeof payload.response === 'string') return payload.response;
  if (typeof payload.result?.response === 'string') return payload.result.response;
  const choice = payload.choices?.[0];
  if (typeof choice?.delta?.content === 'string') return choice.delta.content;
  if (typeof choice?.text === 'string') return choice.text;
  if (typeof payload.delta?.text === 'string') return payload.delta.text;
  if (typeof payload.content_block?.text === 'string') return payload.content_block.text;
  return '';
}

async function* streamChunks(stream) {
  if (!stream) return;
  if (typeof stream === 'string') {
    yield stream;
    return;
  }
  if (typeof stream.getReader === 'function') {
    const reader = stream.getReader();
    const decoder = new TextDecoder();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        yield typeof value === 'string' ? value : decoder.decode(value, { stream: true });
      }
      const tail = decoder.decode();
      if (tail) yield tail;
    } finally {
      try { reader.releaseLock(); } catch { /* already released */ }
    }
    return;
  }
  if (Symbol.asyncIterator in Object(stream)) {
    const decoder = new TextDecoder();
    for await (const value of stream) {
      yield typeof value === 'string' ? value : decoder.decode(value, { stream: true });
    }
  }
}

export async function* parseSseDeltas(stream) {
  let buffer = '';
  for await (const chunk of streamChunks(stream)) {
    buffer += chunk;
    let boundary = buffer.indexOf('\n\n');
    while (boundary >= 0) {
      const block = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      for (const line of block.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const data = trimmed.slice(5).trim();
        if (!data || data === '[DONE]') continue;
        try {
          const delta = extractStreamDelta(JSON.parse(data));
          if (delta) yield delta;
        } catch {
          // A partial or provider keepalive line is not a reply.
        }
      }
      boundary = buffer.indexOf('\n\n');
    }
  }
  const tail = buffer.trim();
  if (tail.startsWith('data:')) {
    const data = tail.slice(5).trim();
    if (data && data !== '[DONE]') {
      try {
        const delta = extractStreamDelta(JSON.parse(data));
        if (delta) yield delta;
      } catch { /* ignore incomplete tail */ }
    }
  }
}
