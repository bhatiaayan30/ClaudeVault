// Articulated by Ayan Bhatia

import { fence } from '../markdown-utils';
import type { ArtifactRef, MessageAttachment } from '../types';
import type { ArtifactFold } from './artifacts';
import type { ApiAttachment, ApiContentBlock, ApiFile, ApiMessage } from './types';

export interface RenderOptions {
  includeThinking?: boolean;
  /** Used to validate same-origin attachment URLs (defaults to https://claude.ai). */
  origin?: string;
}

export interface RenderedMessage {
  markdown: string;
  artifacts: ArtifactRef[];
  attachments: MessageAttachment[];
}

const MIME_LANG: Record<string, string> = {
  'text/markdown': 'markdown',
  'text/html': 'html',
  'application/vnd.ant.mermaid': 'mermaid',
  'application/vnd.ant.react': 'jsx',
  'image/svg+xml': 'svg',
};

const EXT_LANG: Record<string, string> = {
  py: 'python', js: 'javascript', mjs: 'javascript', cjs: 'javascript', jsx: 'jsx', ts: 'typescript',
  tsx: 'tsx', json: 'json', css: 'css', scss: 'scss', html: 'html', htm: 'html', md: 'markdown',
  sql: 'sql', sh: 'bash', bash: 'bash', zsh: 'bash', yml: 'yaml', yaml: 'yaml', xml: 'xml',
  java: 'java', c: 'c', h: 'c', cpp: 'cpp', cs: 'csharp', go: 'go', rs: 'rust', rb: 'ruby',
  php: 'php', swift: 'swift', kt: 'kotlin', toml: 'toml', svg: 'svg', csv: 'csv', ini: 'ini',
};

/** Fence language for an artifact `type` (MIME-like) and optional `language`. */
export function languageForArtifact(type?: string, language?: string): string {
  if (type === 'application/vnd.ant.code') return language ?? '';
  return (type && MIME_LANG[type]) || language || '';
}

export function languageForPath(path: string): string {
  const ext = /\.([A-Za-z0-9]+)$/.exec(path)?.[1]?.toLowerCase();
  return (ext && EXT_LANG[ext]) || '';
}

const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);
const body = (s: string): string => s.replace(/\r\n?/g, '\n').replace(/\n+$/, '');

/**
 * API CONTRACT: how a message was cut short. Only an explicit flag counts; `stop_sequence` is the
 * normal end of a reply and must NOT be treated as an interruption.
 */
export function isInterrupted(msg: ApiMessage): boolean {
  return msg.interrupted === true || msg.stop_reason === 'user_canceled' || msg.stop_reason === 'interrupted';
}

function labeled(label: string, code: string, lang: string): string {
  return `**${label}**\n\n${fence(body(code), lang)}`;
}

/**
 * API CONTRACT: which tool calls become visible content.
 *  - `artifacts`               -> "Artifact: <title>" (rendered once, at its final edit)
 *  - `create_file`             -> "File: <path>"
 *  - `visualize:show_widget`   -> "Widget: <title>"
 * Everything else (web_search, bash, str_replace, view, ...) is skipped.
 */
export function renderToolUse(
  block: ApiContentBlock,
  pos: { msg: number; block: number },
  fold: ArtifactFold,
  refs: ArtifactRef[],
): string | null {
  const input = block.input ?? {};
  switch (block.name) {
    case 'artifacts': {
      const id = str(input.id);
      const art = id ? fold.artifacts.get(id) : undefined;
      if (!art || art.lastEdit.msg !== pos.msg || art.lastEdit.block !== pos.block) return null;
      const language = languageForArtifact(art.type, art.language);
      refs.push({ title: art.title, kind: 'artifact', language, content: art.content });
      return labeled(`Artifact: ${art.title}`, art.content, language);
    }
    case 'create_file': {
      const path = str(input.path) ?? 'file';
      const text = str(input.file_text);
      if (text === undefined) return null;
      const language = languageForPath(path);
      refs.push({ title: path, kind: 'file', language, content: text });
      return labeled(`File: ${path}`, text, language);
    }
    case 'visualize:show_widget': {
      const code = str(input.widget_code);
      if (code === undefined) return null;
      const title = str(input.title) ?? 'widget';
      const language = /^\s*<svg[\s>]/i.test(code) ? 'svg' : 'html';
      refs.push({ title, kind: 'widget', language, content: code });
      return labeled(`Widget: ${title}`, code, language);
    }
    default:
      return null;
  }
}

function fmtSize(n?: number): string | undefined {
  if (typeof n !== 'number' || n < 0) return undefined;
  return n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;
}

const meta = (...parts: Array<string | undefined>): string => parts.filter(Boolean).join(' · ');

/** Allow only same-origin HTTPS asset URLs (prevents SSRF and unsafe schemes). */
export function safeSameOriginAssetUrl(raw: unknown, origin = 'https://claude.ai'): string | undefined {
  if (typeof raw !== 'string' || !raw.trim()) return undefined;
  try {
    const base = new URL(origin);
    const u = new URL(raw, base);
    if (u.protocol !== 'https:' || u.origin !== base.origin) return undefined;
    return u.href;
  } catch {
    return undefined;
  }
}

function renderAttachments(attachments: ApiAttachment[] = [], files: ApiFile[] = [], origin?: string): { lines: string[]; refs: MessageAttachment[] } {
  const lines: string[] = [];
  const refs: MessageAttachment[] = [];
  for (const a of attachments) {
    const name = a.file_name ?? 'attachment';
    const label = meta(`Attachment: ${name}`, a.file_type, fmtSize(a.file_size));
    const sourceUrl = safeSameOriginAssetUrl(a.url ?? a.preview_url, origin);
    if (a.extracted_content) {
      lines.push(labeled(label, a.extracted_content, languageForPath(name)));
      refs.push({ id: a.file_uuid, name, kind: 'attachment', mimeType: a.file_type, sizeBytes: a.file_size, sourceUrl, extractedText: a.extracted_content, status: 'inline' });
    } else {
      lines.push(`*[${label}]*`);
      refs.push({ id: a.file_uuid, name, kind: 'attachment', mimeType: a.file_type, sizeBytes: a.file_size, sourceUrl, status: 'unavailable', reason: sourceUrl ? undefined : 'No downloadable asset URL exposed by API.' });
    }
  }
  for (const f of files) {
    const name = f.file_name ?? 'file';
    const mime = f.mime_type ?? f.file_type;
    const isImage = f.file_kind === 'image' || /^image\//.test(mime ?? '');
    const sourceUrl = safeSameOriginAssetUrl(f.url ?? f.preview_url ?? f.thumbnail_url, origin);
    lines.push(`*[${meta(`${isImage ? 'Image' : 'File'}: ${name}`, !isImage ? mime : undefined)}]*`);
    refs.push({ id: f.file_uuid, name, kind: isImage ? 'image' : 'file', mimeType: mime, sizeBytes: f.file_size, sourceUrl, status: 'unavailable', reason: sourceUrl ? undefined : 'No downloadable asset URL exposed by API.' });
  }
  return { lines, refs };
}

/** Render one API message. Returns an empty markdown string when nothing visible is left. */
export function renderMessage(
  msg: ApiMessage,
  pos: number,
  fold: ArtifactFold,
  opts: RenderOptions = {},
): RenderedMessage {
  const artifacts: ArtifactRef[] = [];
  const files = msg.files_v2?.length ? msg.files_v2 : msg.files;
  const att = renderAttachments(msg.attachments, files, opts.origin);
  const parts: string[] = [...att.lines];

  const blocks: ApiContentBlock[] = msg.content?.length ? msg.content : msg.text ? [{ type: 'text', text: msg.text }] : [];
  blocks.forEach((block, bi) => {
    if (block.type === 'text') {
      // Keep Claude's Markdown exactly; only drop leading blank lines and trailing whitespace.
      const t = (block.text ?? '').replace(/^\s*\n/, '').trimEnd();
      if (t) parts.push(t);
    } else if (block.type === 'tool_use') {
      const r = renderToolUse(block, { msg: pos, block: bi }, fold, artifacts);
      if (r) parts.push(r);
    } else if (block.type === 'thinking' && opts.includeThinking && block.thinking) {
      parts.push(`> **Thinking**\n>\n${block.thinking.trim().split('\n').map((l) => (l ? `> ${l}` : '>')).join('\n')}`);
    }
    // tool_result and (by default) thinking are skipped.
  });

  if (!parts.length) return { markdown: '', artifacts: [], attachments: [] };
  if (isInterrupted(msg)) parts.push('*[Response interrupted]*');
  else if (msg.truncated === true) parts.push('*[Response truncated]*');
  return { markdown: parts.join('\n\n'), artifacts, attachments: att.refs };
}
