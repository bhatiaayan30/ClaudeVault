// Articulated by Ayan Bhatia

import type { Conversation } from '../types';

export interface ContextOptions {
  /** Prepend instructions telling the receiving AI to absorb the context and continue (default true). */
  handoff?: boolean;
  /** Keep only the most recent turns that fit roughly this many tokens (estimate). */
  maxTokens?: number;
  userLabel?: string;
  assistantLabel?: string;
}

export const HANDOFF_INSTRUCTIONS = [
  'You are taking over a conversation that started in a different AI chat. The full transcript follows below.',
  '',
  '1. Read all of it and absorb the context.',
  '2. Work out the current state: what has been built or decided, the constraints, and anything still open.',
  '3. Do not redo or re-explain steps that were already solved.',
  '4. Reply with a short summary of that state and what you understand should happen next, then continue from the last turn when I send my next message.',
].join('\n');

/**
 * One self-contained Markdown prompt for pasting into another AI (ChatGPT, Gemini, a second Claude
 * account) so the thread can continue without losing context. Turns use `### User:` / `### Assistant:`.
 */
export function renderContextPrompt(c: Conversation, opts: ContextOptions = {}): string {
  const { handoff = true, maxTokens, userLabel = 'User', assistantLabel = 'Assistant' } = opts;

  const turns = c.messages.map((m) => ({
    tokens: m.tokenEstimate + 4,
    text: `### ${m.role === 'user' ? userLabel : assistantLabel}:\n${m.markdown}`,
  }));

  let kept = turns;
  if (maxTokens !== undefined) {
    let budget = maxTokens;
    let from = turns.length;
    while (from > 0 && (budget - turns[from - 1].tokens >= 0 || from === turns.length)) {
      budget -= turns[from - 1].tokens;
      from--;
    }
    kept = turns.slice(from);
  }
  const omitted = turns.length - kept.length;

  const date = c.exportedAt.slice(0, 10);
  const parts: string[] = [];
  if (handoff) parts.push(HANDOFF_INSTRUCTIONS, '---');
  parts.push(`# Conversation transcript: ${c.title.replace(/\s+/g, ' ')}`);
  parts.push(`*Exported from Claude on ${date}, ${c.messages.length} messages.*`);
  if (omitted) parts.push(`*[${omitted} earlier message${omitted === 1 ? '' : 's'} omitted to fit the requested size.]*`);
  parts.push(...kept.map((t) => t.text));
  if (handoff) parts.push('---', '*[End of transcript. Continue from here.]*');
  return parts.join('\n\n') + '\n';
}
