// Articulated by Ayan Bhatia

import { elementToMarkdown, elementToPlainText } from '../dom-to-markdown';
import { estimateTokens, extractCodeBlocks, extractLinks } from '../markdown-utils';
import {
  SCHEMA_VERSION,
  classifyCompleteness,
  type ArtifactRef,
  type Conversation,
  type Diagnostics,
  type Message,
  type ParseResult,
  type ParserAttempt,
  type Role,
} from '../types';
import { PARSERS, type SelectorSpec } from './specs';

export interface ParseOptions {
  url?: string;
  now?: Date;
  parsers?: SelectorSpec[];
}

interface Turn {
  el: Element;
  role: Role;
}

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

export function collectTurns(doc: Document, spec: SelectorSpec): Turn[] {
  const all = Array.from(doc.querySelectorAll(`${spec.userMessage}, ${spec.assistantMessage}`));
  // Keep only outermost matches so nested wrappers don't produce duplicate messages.
  const outer = all.filter((el) => !all.some((o) => o !== el && o.contains(el)));
  return outer.map((el) => ({ el, role: el.matches(spec.userMessage) ? 'user' : 'assistant' }));
}

function firstText(doc: Document, selectors: string[]): string | undefined {
  for (const sel of selectors) {
    const text = doc.querySelector(sel)?.textContent?.replace(/\s+/g, ' ').trim();
    if (text) return text;
  }
  return undefined;
}

function titleFromDocument(doc: Document): string | undefined {
  const t = doc.title.replace(/\s*[-–|]\s*Claude\s*$/i, '').trim();
  return t && !/^claude$/i.test(t) ? t : undefined;
}

export function parseConversation(doc: Document, opts: ParseOptions = {}): ParseResult {
  const url = opts.url ?? doc.location?.href ?? '';
  const now = opts.now ?? new Date();
  const specs = opts.parsers ?? PARSERS;

  const tried: ParserAttempt[] = [];
  let chosen: SelectorSpec | undefined;
  let turns: Turn[] = [];
  for (const spec of specs) {
    const t = collectTurns(doc, spec);
    tried.push({ id: spec.id, version: spec.version, turns: t.length });
    if (t.length && !chosen) {
      chosen = spec;
      turns = t;
    }
  }
  const spec = chosen ?? specs[0];

  let origin: string | undefined;
  try {
    origin = new URL(url).origin;
  } catch {
    origin = undefined;
  }

  const messages: Message[] = turns.map(({ el, role }, index) => {
    let markdown: string;
    let artifacts: ArtifactRef[] = [];
    if (role === 'user') {
      markdown = elementToPlainText(el);
    } else {
      const r = elementToMarkdown(el, { baseUrl: origin });
      markdown = r.markdown;
      artifacts = r.artifacts;
    }
    return {
      index,
      role,
      markdown,
      codeBlocks: extractCodeBlocks(markdown),
      artifacts,
      links: extractLinks(markdown),
      tokenEstimate: estimateTokens(markdown),
    };
  });

  const docTitle = titleFromDocument(doc);
  const pageTitle = spec ? firstText(doc, spec.title) : undefined;
  const title = pageTitle ?? docTitle ?? 'Untitled conversation';
  const model = spec ? firstText(doc, spec.model) : undefined;

  const conversation: Conversation = {
    schemaVersion: SCHEMA_VERSION,
    id: url.match(/\/chat\/([0-9a-f-]{36})/i)?.[1],
    title,
    url,
    model,
    exportedAt: now.toISOString(),
    messages,
    tokenEstimate: messages.reduce((n, m) => n + m.tokenEstimate, 0),
    source: { kind: 'dom', parserId: chosen?.id ?? 'none', parserVersion: chosen?.version ?? '0' },
  };

  const warnings = buildWarnings({ doc, url, chosen, specs, tried, messages, turns, pageTitle, model });
  const baseDiag = {
    source: 'dom' as const,
    parserId: chosen?.id ?? null,
    parserVersion: chosen?.version ?? null,
    pageUrl: url.replace(UUID, '<id>').replace(/[?#].*$/, ''),
    messageCount: messages.length,
    userCount: messages.filter((m) => m.role === 'user').length,
    assistantCount: messages.filter((m) => m.role === 'assistant').length,
    emptyMessages: messages.filter((m) => !m.markdown.trim()).length,
    tokenEstimate: conversation.tokenEstimate,
    tried,
    warnings,
  };
  const diagnostics: Diagnostics = { ...baseDiag, ...classifyCompleteness(baseDiag) };
  return { conversation, diagnostics };
}

function buildWarnings(a: {
  doc: Document;
  url: string;
  chosen?: SelectorSpec;
  specs: SelectorSpec[];
  tried: ParserAttempt[];
  messages: Message[];
  turns: Turn[];
  pageTitle?: string;
  model?: string;
}): string[] {
  const w: string[] = [];
  if (!/\/chat\/[0-9a-f-]{36}/i.test(a.url)) {
    w.push('This does not look like a conversation page (expected /chat/<id>).');
  }
  if (!a.messages.length) {
    w.push('No messages found. Wait for the chat to finish loading; if it persists the Claude UI may have changed.');
    return w;
  }
  if (a.chosen && a.chosen !== a.specs[0]) {
    w.push(`Primary parser matched nothing; used fallback "${a.chosen.id}". The Claude UI may have changed.`);
  }
  const best = Math.max(...a.tried.map((t) => t.turns));
  if (a.chosen && best > a.messages.length) {
    w.push(`Another parser found more messages (${best} vs ${a.messages.length}). Some messages may be missing.`);
  }
  if (a.chosen && a.doc.querySelector(a.chosen.streaming)) {
    w.push('Claude is still responding; the last message may be incomplete.');
  }
  if (a.messages[0].role !== 'user') w.push('First message is not from the user.');
  const repeats = a.messages.filter((m, i) => i > 0 && m.role === a.messages[i - 1].role).length;
  if (repeats) w.push(`${repeats} place(s) where the same role appears twice in a row; turns may be merged or missed.`);
  const empty = a.messages.filter((m) => !m.markdown.trim()).length;
  if (empty) w.push(`${empty} message(s) came out empty.`);
  if (!a.pageTitle) w.push('Title not found on the page; used the browser tab title.');
  if (!a.model) w.push('Model name not found on the page.');
  return w;
}
