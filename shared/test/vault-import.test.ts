// Articulated by Ayan Bhatia

import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { parseImportFile, planImport, type VaultMeta } from '../src/vault';
import type { Conversation } from '../src';

const NOW = new Date('2026-12-26T10:00:00Z');
const conv = (id: string, title: string, updatedAt: string): Conversation => ({
  schemaVersion: 1,
  id,
  title,
  url: `https://claude.ai/chat/${id}`,
  model: 'claude-sonnet-4-5',
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt,
  exportedAt: NOW.toISOString(),
  messages: [{ index: 0, role: 'user', markdown: 'Hello', codeBlocks: [], artifacts: [], links: [], tokenEstimate: 2 }],
  tokenEstimate: 2,
  source: { kind: 'api', parserId: 'api-v1', parserVersion: '1.0.0' },
});

describe('vault import & restore', () => {
  it('parses native Conversation JSON and plans conflict modes', () => {
    const newer = conv('id-1', 'Updated', '2026-12-10T00:00:00Z');
    const bytes = strToU8(JSON.stringify(newer));
    const parsed = parseImportFile('chat.json', bytes, NOW);
    expect(parsed.sourceKind).toBe('cce-json');
    expect(parsed.valid).toHaveLength(1);
    expect(parsed.invalid).toHaveLength(0);

    const existing: VaultMeta[] = [{ id: 'id-1', title: 'Old', updatedAt: '2026-12-05T00:00:00Z', savedAt: NOW.toISOString(), messageCount: 1, tokenEstimate: 2 }];
    expect(planImport(parsed, existing, 'skip').toWrite).toHaveLength(0);
    expect(planImport(parsed, existing, 'newer').toWrite).toHaveLength(1);
    expect(planImport(parsed, existing, 'overwrite').toWrite).toHaveLength(1);
  });

  it('parses native JSON ZIP exports and ignores manifest.json', () => {
    const zip = zipSync({
      'export/chat-1.json': strToU8(JSON.stringify(conv('c1', 'One', '2026-12-01T00:00:00Z'))),
      'export/manifest.json': strToU8(JSON.stringify({ tool: 'claude-chat-exporter' })),
      'export/bad.json': strToU8('{not json'),
    });
    const parsed = parseImportFile('archive.zip', zip, NOW);
    expect(parsed.sourceKind).toBe('cce-zip');
    expect(parsed.valid.map((v) => v.id)).toEqual(['c1']);
    expect(parsed.invalid).toHaveLength(1);
  });

  it('parses Anthropic official conversations.json arrays', () => {
    const dump = [
      { uuid: 'a1', name: 'Official Export', updated_at: '2026-12-02T00:00:00Z', chat_messages: [{ uuid: 'm1', sender: 'human', text: 'Hi Claude' }] },
      { uuid: 'a2', name: 'Empty', chat_messages: [] },
    ];
    const parsed = parseImportFile('conversations.json', strToU8(JSON.stringify(dump)), NOW);
    expect(parsed.sourceKind).toBe('anthropic-export');
    expect(parsed.valid).toHaveLength(1);
    expect(parsed.valid[0].conversation.title).toBe('Official Export');
    expect(parsed.invalid).toHaveLength(1);
  });

  it('selects the newest copy per ID in either order, in arrays and ZIPs', () => {
    const newer = conv('same', 'New', '2026-12-20');
    const older = conv('same', 'Old', '2026-12-10');
    for (const pair of [[newer, older], [older, newer]]) {
      const json = parseImportFile('dump.json', strToU8(JSON.stringify(pair)));
      const zip = parseImportFile('dump.zip', zipSync({
        'a.json': strToU8(JSON.stringify(pair[0])), 'b.json': strToU8(JSON.stringify(pair[1])),
      }));
      for (const parsed of [json, zip]) {
        expect(parsed.duplicates).toBe(1);
        for (const mode of ['skip', 'newer', 'overwrite'] as const) {
          const plan = planImport(parsed, [], mode);
          expect(plan.counts.new).toBe(1);
          expect(plan.toWrite.map((x) => x.conversation.title)).toEqual(['New']);
        }
      }
    }
  });
  it('rejects incomplete message records during preview and normalizes deterministic exports', () => {
    const base = conv('id', 'chat', '2026-12-10');
    const parsed = parseImportFile('chat.json', strToU8(JSON.stringify([
      { ...base, messages: [{ role: 'user', markdown: 'missing required arrays' }] },
      { ...base, messages: [] }, { ...base, source: 'api' },
      { ...base, exportedAt: undefined, tokenEstimate: -1 },
    ])), NOW);
    expect(parsed.invalid).toHaveLength(3);
    expect(parsed.valid).toHaveLength(1);
    expect(parsed.valid[0].conversation.exportedAt).toBe(NOW.toISOString());
    expect(parsed.valid[0].conversation.tokenEstimate).toBeGreaterThan(0);
  });

  it('rejects unsafe zip paths', () => {
    const evilZip = zipSync({ '../escape.json': strToU8(JSON.stringify(conv('e1', 'Bad', '2026-12-01T00:00:00Z'))) });
    const parsed = parseImportFile('evil.zip', evilZip, NOW);
    expect(parsed.valid).toHaveLength(0);
    expect(parsed.invalid[0].reason).toMatch(/unsafe archive path/i);
  });
});
