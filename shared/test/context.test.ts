// Articulated by Ayan Bhatia

import { describe, expect, it } from 'vitest';
import { EXPORTERS, HANDOFF_INSTRUCTIONS, renderContextPrompt, renderFilename, type Conversation } from '../src';

const msg = (i: number, role: 'user' | 'assistant', markdown: string) => ({
  index: i, role, markdown, codeBlocks: [], artifacts: [], links: [], tokenEstimate: Math.ceil(markdown.length / 4),
});
const conv: Conversation = {
  schemaVersion: 1, title: 'Plan\nthe trip', url: '', exportedAt: '2026-12-07T10:00:00.000Z', tokenEstimate: 0,
  source: { kind: 'api', parserId: 'api-v1', parserVersion: '1' },
  messages: [msg(0, 'user', 'Where should we go?'), msg(1, 'assistant', 'Lisbon.\n\n```py\nprint(1)\n```'), msg(2, 'user', 'And food?'), msg(3, 'assistant', 'Pastéis de nata.')],
};

describe('renderContextPrompt', () => {
  it('uses ### User: / ### Assistant: turns with handoff instructions by default', () => {
    const out = renderContextPrompt(conv);
    expect(out.startsWith(HANDOFF_INSTRUCTIONS)).toBe(true);
    expect(out).toContain('# Conversation transcript: Plan the trip');
    expect(out).toContain('### User:\nWhere should we go?\n\n### Assistant:\nLisbon.');
    expect(out).toContain('```py\nprint(1)\n```');
    expect(out.trimEnd().endsWith('*[End of transcript. Continue from here.]*')).toBe(true);
  });
  it('can omit the handoff wrapper', () => {
    const out = renderContextPrompt(conv, { handoff: false });
    expect(out.startsWith('# Conversation transcript')).toBe(true);
    expect(out).not.toContain('End of transcript');
  });
  it('keeps only the most recent turns that fit, and says so', () => {
    const out = renderContextPrompt(conv, { handoff: false, maxTokens: 12 });
    expect(out).toContain('earlier messages omitted');
    expect(out).toContain('Pastéis de nata.');
    expect(out).not.toContain('Where should we go?');
    expect(renderContextPrompt(conv, { handoff: false, maxTokens: 1 })).toContain('Pastéis de nata.'); // always keeps the last turn
  });
  it('is registered as an export format with its own filename suffix', () => {
    const ex = EXPORTERS.find((e) => e.id === 'context')!;
    expect(ex.implemented).toBe(true);
    expect(renderFilename('{date}_{title}', conv, ex.extension, ex.suffix)).toBe('2026-12-07_plan-the-trip_context.md');
  });
});
