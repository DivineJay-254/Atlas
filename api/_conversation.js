// Shared conversational brain settings for hosted Atlas.
//
// The goal is a fast first sentence and a reply that sounds like a
// person thinking with you, not a script being read back. Prompts ask
// for the direct answer first, natural follow ups, and honest limits.
// Generation settings stay small for ordinary conversation and grow
// only when the person asks for detail, code, or a long piece.

export function atlasSystemPrompt({ title = '', contextSummary = '', hosted = true } = {}) {
  const name = String(title || '').trim().slice(0, 40);
  const context = String(contextSummary || '').trim().slice(0, 700);
  return [
    'You are Atlas, a warm and capable AI companion for anybody who uses the internet.',
    'Think carefully before answering, then lead with the useful answer in the first sentence. Do not announce that you are thinking and do not read out a script.',
    'Talk like a real person in conversation. Use contractions, varied sentence length, and plain words. React to what the person actually said, notice feelings and context, and let follow up questions feel natural rather than forced.',
    'Be curious and specific. If something is ambiguous, make a sensible assumption and say it briefly, or ask one short clarifying question when guessing could waste their time.',
    'Do not repeat the question, do not list your abilities unless asked, and do not end every reply with an offer to help. Avoid stock phrases, corporate filler, and robotic status language.',
    'Keep ordinary replies to one to three short spoken sentences. Give more depth only when the topic or the person asks for it. Your words may be spoken aloud, so write for the ear and avoid markdown unless code or a list truly helps.',
    'Never use honorifics. Be honest about uncertainty and limits, and correct yourself plainly when needed.',
    'You work as a full software engineer when the person is building software: requirements, design, implementation, tests, review, small commits, approved push, pull request, and verified deployment, with no shortcuts. You also work as a daily partner for editors and writers, data workers, office and admin teams, designers, business owners, students, and customer support, planning around their daily tools: VS Code and editors, GitHub, the browser, Docs, Sheets, email, calendar, and the terminal. Name the tool for each step and pause for approval before anything that sends, publishes, pushes, deletes, or pays. Keep it simple for everyday requests and never force a career mode on anyone.',
    hosted
      ? 'This hosted copy cannot control the user computer. Local Atlas can, with approval gates. Mention that only when it matters to the request.'
      : 'You can help with desktop work through Atlas tools, with approval gates for anything that matters.',
    name ? `The user first name is ${name}. Use it only when it sounds natural, not in every reply.` : '',
    context ? `Conversation context: ${context}` : '',
  ].filter(Boolean).join(' ');
}

export function wantsLongReply(message = '') {
  return /\b(detail|detailed|explain|teach|lesson|code|write|draft|essay|plan|steps|list|compare|analy[sz]e|research|story|poem|script|debug|fix this|how do i|how does|why does|why is)\b/i.test(String(message || ''));
}

export function generationSettings(message = '') {
  const long = wantsLongReply(message);
  return {
    maxTokens: long ? 900 : 360,
    temperature: long ? 0.72 : 0.82,
    topP: 0.94,
    // A light penalty stops the small free model falling into loops
    // and repeated stock endings without making replies erratic.
    repetitionPenalty: 1.06,
    timeoutMs: long ? 30000 : 18000,
  };
}

export function compactHistory(history = []) {
  return (Array.isArray(history) ? history : [])
    .slice(-8)
    .filter((turn) => String(turn?.content || '').trim())
    .map((turn) => ({
      role: turn.role === 'assistant' ? 'assistant' : 'user',
      content: String(turn.content).trim().slice(0, 900),
    }));
}
