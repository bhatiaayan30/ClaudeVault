// Articulated by Ayan Bhatia

export const SCHEMA_VERSION = 1 as const;

export type Role = 'user' | 'assistant';

export interface CodeBlock {
  language: string;
  code: string;
}

/** An artifact, created file or widget rendered in a message. DOM parsing only knows the title. */
export interface ArtifactRef {
  title: string;
  kind?: 'artifact' | 'file' | 'widget';
  language?: string;
  content?: string;
}

export interface MessageAttachment {
  id?: string;
  name: string;
  kind: 'image' | 'file' | 'attachment';
  mimeType?: string;
  sizeBytes?: number;
  /** Validated same-origin `https://claude.ai/...` asset URL when exposed by the API. */
  sourceUrl?: string;
  extractedText?: string;
  status: 'inline' | 'bundled' | 'unavailable';
  bundlePath?: string;
  reason?: string;
}

export interface Message {
  index: number;
  role: Role;
  /** Canonical content as Markdown (LaTeX kept as $..$ / $$..$$, code as fenced blocks). */
  markdown: string;
  codeBlocks: CodeBlock[];
  artifacts: ArtifactRef[];
  links: string[];
  /** Structured attachment metadata for optional binary bundling and HTML image embedding. */
  attachments?: MessageAttachment[];
  tokenEstimate: number;
  /** Only available from the API source. */
  createdAt?: string;
}

export interface Conversation {
  schemaVersion: typeof SCHEMA_VERSION;
  id?: string;
  title: string;
  url: string;
  model?: string;
  /** Only available from the API source. */
  createdAt?: string;
  updatedAt?: string;
  exportedAt: string;
  messages: Message[];
  tokenEstimate: number;
  source: { kind: 'dom' | 'api' | 'dom+api'; parserId: string; parserVersion: string };
}

export interface ParserAttempt {
  id: string;
  version: string;
  turns: number;
}

export type Completeness = 'complete' | 'partial' | 'fallback';

export interface Diagnostics {
  /** Where the conversation came from. `dom-fallback` means the API failed and the page was read instead. */
  source: 'api' | 'dom' | 'dom-fallback';
  /** Why the API path was abandoned, when `source` is `dom-fallback`. */
  apiError?: string;
  parserId: string | null;
  parserVersion: string | null;
  /** URL with conversation id masked, safe to paste into a bug report. */
  pageUrl: string;
  messageCount: number;
  userCount: number;
  assistantCount: number;
  emptyMessages: number;
  tokenEstimate: number;
  tried: ParserAttempt[];
  warnings: string[];
  /** Explicit export reliability status derived from source and warnings. */
  completeness: Completeness;
  /** Short, user-facing reasons explaining why completeness is not `complete`. */
  completenessReasons: string[];
}

const PARTIAL_PATTERNS: Array<{ re: RegExp; reason: string }> = [
  { re: /No messages found/i, reason: 'No messages were captured.' },
  { re: /still responding/i, reason: 'Claude was still responding; the last reply may be cut off.' },
  { re: /could not be applied|creation is not on the exported branch/i, reason: 'An artifact update could not be reconstructed cleanly.' },
  { re: /Skipped a message from unknown sender/i, reason: 'One or more messages had an unrecognized sender and were skipped.' },
  { re: /New content block types/i, reason: 'Claude returned new content block types that are currently skipped.' },
  { re: /current_leaf_message_uuid/i, reason: 'Active branch marker was missing; edited branches may be mixed or out of order.' },
  { re: /Another parser found more messages/i, reason: 'Another page parser detected more messages than the selected one.' },
  { re: /came out empty/i, reason: 'One or more messages extracted as empty.' },
  { re: /same role appears twice/i, reason: 'Consecutive messages shared a role; turns may be merged or missed.' },
];

/** Classify whether an export looks complete, partial, or degraded to a DOM fallback. */
export function classifyCompleteness(d: Pick<Diagnostics, 'source' | 'warnings' | 'emptyMessages' | 'messageCount'>): {
  completeness: Completeness;
  completenessReasons: string[];
} {
  if (d.source === 'dom-fallback') {
    return {
      completeness: 'fallback',
      completenessReasons: ['Claude API failed; read the visible page instead (older lazy-loaded turns, timestamps, and artifact contents may be missing).'],
    };
  }
  const reasons: string[] = [];
  const add = (r: string) => { if (!reasons.includes(r)) reasons.push(r); };
  if (d.source === 'dom') add('Read from the rendered page rather than the API (timestamps, artifact contents, and hidden branches are unavailable).');
  if (d.messageCount === 0) add('No messages were captured.');
  if (d.emptyMessages > 0) add(`${d.emptyMessages} message(s) extracted as empty.`);
  for (const w of d.warnings) {
    for (const p of PARTIAL_PATTERNS) {
      if (p.re.test(w)) add(p.reason);
    }
  }
  return { completeness: reasons.length ? 'partial' : 'complete', completenessReasons: reasons };
}

export interface ParseResult {
  conversation: Conversation;
  diagnostics: Diagnostics;
}
