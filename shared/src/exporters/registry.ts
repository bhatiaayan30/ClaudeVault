// Articulated by Ayan Bhatia

import type { FeatureId } from '../entitlements';
import type { Conversation } from '../types';
import { renderContextPrompt } from './context';
import { renderCsv } from './csv';
import { renderHtml } from './html';
import { renderJson } from './json';
import { renderLatex } from './latex';
import { renderMarkdown } from './markdown';
import { renderObsidianNote } from './obsidian';
import { renderRagJsonl } from './rag';
import { renderRtf } from './rtf';
import { topicsFor } from './topics';
import { renderText } from './text';

export type ExportFormat = 'md' | 'pdf' | 'docx' | 'html' | 'txt' | 'rtf' | 'json' | 'csv' | 'context' | 'obsidian' | 'rag' | 'tex';
/** Single-conversation formats plus package-only bundles such as Notion's Markdown + CSV archive. */
export type PackageFormat = ExportFormat | 'notion';
export type ExportOptionKey = 'handoff' | 'maxTokens' | 'template' | 'includeThinking' | 'rag';
export type RenderStrategy = 'sync' | 'async-binary' | 'package';

export interface RenderExportOptions {
  handoff?: boolean;
  maxTokens?: number;
  assets?: Map<string, { mimeType: string; base64: string }>;
}

export interface FormatDef<Id extends PackageFormat = PackageFormat> {
  id: Id;
  label: string;
  description: string;
  bulkHint: string;
  extension: string;
  mime: string;
  /** Feature key checked against the user's license before exporting. */
  feature: FeatureId;
  implemented: boolean;
  scope: 'single-and-bulk' | 'bulk-only';
  copyable: boolean;
  strategy: RenderStrategy;
  supportedOptions: ExportOptionKey[];
  /** Appended to the filename, e.g. "context". */
  suffix?: string;
  /** Synchronous text renderers. PDF, DOCX, and package-only formats are generated separately. */
  render?: (c: Conversation, opts?: RenderExportOptions) => string;
}

export interface ExporterDef extends FormatDef<ExportFormat> {
  scope: 'single-and-bulk';
}

/** Single source of truth for every export format across popup, viewer, bulk export, and Vault. */
export const ALL_FORMATS: FormatDef[] = [
  {
    id: 'md', label: 'Markdown', description: 'Most popular: readable Markdown with headings and code blocks.',
    bulkHint: 'One .md per conversation', extension: 'md', mime: 'text/markdown;charset=utf-8',
    feature: 'export.markdown', implemented: true, scope: 'single-and-bulk', copyable: true, strategy: 'sync',
    supportedOptions: ['template', 'includeThinking'], render: (c) => renderMarkdown(c),
  },
  {
    id: 'pdf', label: 'PDF', description: 'A paginated PDF with selectable text.',
    bulkHint: 'Paginated PDF documents', extension: 'pdf', mime: 'application/pdf',
    feature: 'export.pdf', implemented: true, scope: 'single-and-bulk', copyable: false, strategy: 'async-binary',
    supportedOptions: ['template', 'includeThinking'],
  },
  {
    id: 'docx', label: 'DOCX', description: 'An editable Microsoft Word document.',
    bulkHint: 'Word documents', extension: 'docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    feature: 'export.docx', implemented: true, scope: 'single-and-bulk', copyable: false, strategy: 'async-binary',
    supportedOptions: ['template', 'includeThinking'],
  },
  {
    id: 'html', label: 'HTML', description: 'A standalone web page you can open in a browser.',
    bulkHint: 'Standalone, styled pages', extension: 'html', mime: 'text/html;charset=utf-8',
    feature: 'export.html', implemented: true, scope: 'single-and-bulk', copyable: true, strategy: 'sync',
    supportedOptions: ['template', 'includeThinking'], render: (c, o) => renderHtml(c, { assets: o?.assets }),
  },
  {
    id: 'txt', label: 'TXT', description: 'A plain text transcript.',
    bulkHint: 'Plain text', extension: 'txt', mime: 'text/plain;charset=utf-8',
    feature: 'export.txt', implemented: true, scope: 'single-and-bulk', copyable: true, strategy: 'sync',
    supportedOptions: ['template', 'includeThinking'], render: (c) => renderText(c),
  },
  {
    id: 'rtf', label: 'RTF', description: 'Rich Text Format for Word, Pages, TextEdit, and LibreOffice.',
    bulkHint: 'Rich Text Format for Word, Pages and LibreOffice', extension: 'rtf', mime: 'application/rtf',
    feature: 'export.rtf', implemented: true, scope: 'single-and-bulk', copyable: true, strategy: 'sync',
    supportedOptions: ['template', 'includeThinking'], render: (c) => renderRtf(c),
  },
  {
    id: 'json', label: 'JSON', description: 'Structured conversation data for apps and scripts.',
    bulkHint: 'Full structured data', extension: 'json', mime: 'application/json',
    feature: 'export.json', implemented: true, scope: 'single-and-bulk', copyable: true, strategy: 'sync',
    supportedOptions: ['template', 'includeThinking'], render: (c) => renderJson(c),
  },
  {
    id: 'csv', label: 'CSV', description: 'A spreadsheet with one row per message.',
    bulkHint: 'One row per message', extension: 'csv', mime: 'text/csv;charset=utf-8',
    feature: 'export.csv', implemented: true, scope: 'single-and-bulk', copyable: true, strategy: 'sync',
    supportedOptions: ['template', 'includeThinking'], render: (c) => renderCsv(c),
  },
  {
    id: 'context', label: 'Context', description: 'A prompt for continuing this conversation in another AI chat.',
    bulkHint: 'Paste-ready prompts for other AIs', extension: 'md', mime: 'text/markdown;charset=utf-8',
    feature: 'export.context', implemented: true, scope: 'single-and-bulk', copyable: true, strategy: 'sync',
    supportedOptions: ['handoff', 'maxTokens', 'template', 'includeThinking'], suffix: 'context',
    render: (c, o) => renderContextPrompt(c, { handoff: o?.handoff, maxTokens: o?.maxTokens }),
  },
  {
    id: 'obsidian', label: 'Obsidian', description: 'A note with properties and tags for your Obsidian vault.',
    bulkHint: 'Notes with properties, tags, related-note links and an index', extension: 'md', mime: 'text/markdown;charset=utf-8',
    feature: 'integrations.obsidian', implemented: true, scope: 'single-and-bulk', copyable: true, strategy: 'sync',
    supportedOptions: ['template', 'includeThinking'], suffix: 'obsidian',
    render: (c) => renderObsidianNote(c, { topics: topicsFor([c], 6)[0] }),
  },
  {
    id: 'notion', label: 'Notion import', description: 'Markdown pages plus a CSV database for Notion.',
    bulkHint: 'Markdown pages plus a CSV database (Import > Markdown & CSV)', extension: 'zip', mime: 'application/zip',
    feature: 'integrations.notion', implemented: true, scope: 'bulk-only', copyable: false, strategy: 'package',
    supportedOptions: ['includeThinking'],
  },
  {
    id: 'rag', label: 'RAG', description: 'JSONL chunks for retrieval and indexing.',
    bulkHint: 'Embedding-ready chunks of every message', extension: 'jsonl', mime: 'application/x-ndjson',
    feature: 'integrations.rag', implemented: true, scope: 'single-and-bulk', copyable: true, strategy: 'sync',
    supportedOptions: ['template', 'includeThinking', 'rag'], suffix: 'rag',
    render: (c) => renderRagJsonl([c]),
  },
  {
    id: 'tex', label: 'LaTeX', description: 'A compilable LaTeX article preserving math and code.',
    bulkHint: 'Compilable .tex article with math and code', extension: 'tex', mime: 'application/x-tex;charset=utf-8',
    feature: 'export.latex', implemented: true, scope: 'single-and-bulk', copyable: true, strategy: 'sync',
    supportedOptions: ['template', 'includeThinking'], render: (c) => renderLatex(c),
  },
];

/** Single-conversation exporters in popup display order (Markdown is first and default). */
export const EXPORTERS: ExporterDef[] = ALL_FORMATS.filter((f): f is ExporterDef => f.scope === 'single-and-bulk');

/** Bulk ZIP package formats ordered for Vault export UX. */
const PACKAGE_ORDER: PackageFormat[] = ['md', 'obsidian', 'notion', 'rag', 'context', 'json', 'html', 'pdf', 'docx', 'txt', 'rtf', 'csv', 'tex'];
export const PACKAGE_FORMATS: Array<{ id: PackageFormat; label: string; hint: string }> = PACKAGE_ORDER.map((id) => {
  const def = ALL_FORMATS.find((f) => f.id === id)!;
  const label = id === 'obsidian' ? 'Obsidian vault' : id === 'rag' ? 'RAG chunks (JSONL)' : id === 'context' ? 'Context prompts' : def.label;
  return { id: def.id, label, hint: def.bulkHint };
});
