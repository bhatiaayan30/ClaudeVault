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

export interface Message {
  index: number;
  role: Role;
  /** Canonical content as Markdown (LaTeX kept as $..$ / $$..$$, code as fenced blocks). */
  markdown: string;
  codeBlocks: CodeBlock[];
  artifacts: ArtifactRef[];
  links: string[];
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
}

export interface ParseResult {
  conversation: Conversation;
  diagnostics: Diagnostics;
}
