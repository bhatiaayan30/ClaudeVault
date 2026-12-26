// Articulated by Ayan Bhatia

import { estimateTokens, fence } from '../markdown-utils';
import { slugify } from '../filename';
import type { Conversation } from '../types';

export interface RagOptions {
  /** Aim for chunks of about this many tokens (default 350). */
  targetTokens?: number;
  /** Never exceed this (default 500); oversized code and text are split. */
  maxTokens?: number;
  /** Carry the tail of a text chunk into the next one (default 40). */
  overlapTokens?: number;
  /** Add "Conversation / Speaker" context to `embed_text` (default true). */
  contextPrefix?: boolean;
}

export interface RagChunk {
  id: string;
  conversation_id: string;
  title: string;
  role: 'user' | 'assistant';
  message_index: number;
  chunk_index: number;
  chunk_count: number;
  created_at?: string;
  model?: string;
  source?: string;
  tokens: number;
  has_code: boolean;
  /** Raw chunk text (Markdown). */
  text: string;
  /** What to embed: the text, optionally prefixed with conversation and speaker. */
  embed_text: string;
}

interface Block {
  text: string;
  code: boolean;
  lang: string;
}

const FENCE = /^ {0,3}(`{3,}|~{3,})\s*([^`\s]*)/;

function toBlocks(md: string): Block[] {
  const lines = md.replace(/\r\n?/g, '\n').split('\n');
  const blocks: Block[] = [];
  let para: string[] = [];
  const flush = (): void => {
    const t = para.join('\n').trim();
    if (t) blocks.push({ text: t, code: false, lang: '' });
    para = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const f = FENCE.exec(lines[i]);
    if (f) {
      flush();
      const buf = [lines[i]];
      for (i++; i < lines.length; i++) {
        buf.push(lines[i]);
        const close = /^ {0,3}(`{3,}|~{3,})\s*$/.exec(lines[i]);
        if (close && close[1][0] === f[1][0] && close[1].length >= f[1].length) break;
      }
      blocks.push({ text: buf.join('\n'), code: true, lang: f[2] });
    } else if (!lines[i].trim()) flush();
    else para.push(lines[i]);
  }
  flush();
  return blocks;
}

function splitOversize(b: Block, max: number): Block[] {
  if (estimateTokens(b.text) <= max) return [b];
  const out: Block[] = [];
  if (b.code) {
    const inner = b.text.split('\n').slice(1, -1);
    let cur: string[] = [];
    const push = (): void => {
      if (cur.length) out.push({ text: fence(cur.join('\n'), b.lang), code: true, lang: b.lang });
      cur = [];
    };
    for (const line of inner) {
      if (cur.length && estimateTokens(cur.join('\n') + '\n' + line) > max - 8) push();
      cur.push(line);
    }
    push();
    return out;
  }
  let cur = '';
  for (const piece of b.text.split(/(?<=[.!?])\s+|\n/)) {
    for (let p = piece; p; p = p.slice(max * 4)) {
      const part = p.slice(0, max * 4);
      if (cur && estimateTokens(`${cur} ${part}`) > max) { out.push({ text: cur, code: false, lang: '' }); cur = ''; }
      cur = cur ? `${cur} ${part}` : part;
    }
  }
  if (cur) out.push({ text: cur, code: false, lang: '' });
  return out;
}

/** Markdown to chunks: paragraphs are packed up to the target; fenced code is kept whole unless it must be split. */
export function chunkMarkdown(md: string, opts: RagOptions = {}): Array<{ text: string; hasCode: boolean }> {
  const { targetTokens = 350, maxTokens = 500, overlapTokens = 40 } = opts;
  const blocks = toBlocks(md).flatMap((b) => splitOversize(b, maxTokens));
  const chunks: Array<{ text: string; hasCode: boolean }> = [];
  const join = (bs: Block[]): string => bs.map((b) => b.text).join('\n\n');
  let cur: Block[] = [];
  let carried = 0; // leading blocks of `cur` that are only overlap copied from the previous chunk
  const emit = (): void => void chunks.push({ text: join(cur), hasCode: cur.some((b) => b.code) });

  for (const b of blocks) {
    if (cur.length > carried && estimateTokens(join([...cur, b])) > targetTokens) {
      emit();
      const tail = cur[cur.length - 1];
      cur = !tail.code && overlapTokens > 0 && estimateTokens(tail.text) <= overlapTokens ? [tail] : [];
      carried = cur.length;
    }
    if (cur.length && estimateTokens(join([...cur, b])) > maxTokens) {
      cur = []; // the overlap would push this chunk past the maximum: drop it
      carried = 0;
    }
    cur.push(b);
  }
  if (cur.length > carried) emit();
  return chunks;
}

export function chunkConversation(c: Conversation, opts: RagOptions = {}): RagChunk[] {
  const { contextPrefix = true } = opts;
  const convId = c.id ?? (slugify(c.title) || 'conversation');
  const out: RagChunk[] = [];
  for (const m of c.messages) {
    const parts = chunkMarkdown(m.markdown, opts);
    parts.forEach((p, i) => {
      const speaker = m.role === 'user' ? 'Human' : 'Claude';
      out.push({
        id: `${convId}:${m.index}:${i}`, conversation_id: convId, title: c.title, role: m.role, message_index: m.index,
        chunk_index: i, chunk_count: parts.length, created_at: m.createdAt ?? c.createdAt, model: c.model, source: c.url || undefined,
        tokens: estimateTokens(p.text), has_code: p.hasCode, text: p.text,
        embed_text: contextPrefix ? `Conversation: ${c.title}\nSpeaker: ${speaker}\n\n${p.text}` : p.text,
      });
    });
  }
  return out;
}

/** One JSON object per line, ready for any embedding pipeline. Deterministic. */
export function renderRagJsonl(convs: Conversation[], opts: RagOptions = {}): string {
  return convs.flatMap((c) => chunkConversation(c, opts)).map((x) => JSON.stringify(x)).join('\n') + '\n';
}
