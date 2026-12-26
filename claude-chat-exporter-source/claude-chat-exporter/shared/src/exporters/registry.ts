// Articulated by Ayan Bhatia

import type { FeatureId } from '../entitlements';
import type { Conversation } from '../types';
import { renderContextPrompt } from './context';
import { renderCsv } from './csv';
import { renderHtml } from './html';
import { renderJson } from './json';
import { renderMarkdown } from './markdown';
import { renderObsidianNote } from './obsidian';
import { renderRagJsonl } from './rag';
import { topicsFor } from './topics';
import { renderText } from './text';

export type ExportFormat = 'md' | 'context' | 'obsidian' | 'rag' | 'json' | 'html' | 'pdf' | 'docx' | 'txt' | 'csv';

export interface ExporterDef {
  id: ExportFormat;
  label: string;
  extension: string;
  mime: string;
  /** Feature key checked against the user's license before exporting. */
  feature: FeatureId;
  implemented: boolean;
  /** `print` = open the styled HTML and use the browser's "Save as PDF". */
  target?: 'file' | 'print';
  /** Appended to the filename, e.g. "context". */
  suffix?: string;
  /** Synchronous text renderers. Binary formats (DOCX) are produced by `@cce/shared/docx` instead. */
  render?: (c: Conversation, opts?: { handoff?: boolean }) => string;
}

/** Single source of truth for the format chips in the UI. Add new exporters here. */
export const EXPORTERS: ExporterDef[] = [
  { id: 'md', label: 'Markdown', extension: 'md', mime: 'text/markdown;charset=utf-8', feature: 'export.markdown', implemented: true, render: (c) => renderMarkdown(c) },
  { id: 'context', label: 'Context', extension: 'md', mime: 'text/markdown;charset=utf-8', feature: 'export.context', implemented: true, suffix: 'context', render: (c, o) => renderContextPrompt(c, { handoff: o?.handoff }) },
  { id: 'obsidian', label: 'Obsidian', extension: 'md', mime: 'text/markdown;charset=utf-8', feature: 'integrations.obsidian', implemented: true, suffix: 'obsidian', render: (c) => renderObsidianNote(c, { topics: topicsFor([c], 6)[0] }) },
  { id: 'rag', label: 'RAG', extension: 'jsonl', mime: 'application/x-ndjson', feature: 'integrations.rag', implemented: true, suffix: 'rag', render: (c) => renderRagJsonl([c]) },
  { id: 'json', label: 'JSON', extension: 'json', mime: 'application/json', feature: 'export.json', implemented: true, render: (c) => renderJson(c) },
  { id: 'html', label: 'HTML', extension: 'html', mime: 'text/html;charset=utf-8', feature: 'export.html', implemented: true, render: (c) => renderHtml(c) },
  { id: 'pdf', label: 'PDF', extension: 'pdf', mime: 'application/pdf', feature: 'export.pdf', implemented: true, target: 'print', render: (c) => renderHtml(c) },
  { id: 'docx', label: 'DOCX', extension: 'docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', feature: 'export.docx', implemented: true },
  { id: 'txt', label: 'TXT', extension: 'txt', mime: 'text/plain;charset=utf-8', feature: 'export.txt', implemented: true, render: (c) => renderText(c) },
  { id: 'csv', label: 'CSV', extension: 'csv', mime: 'text/csv;charset=utf-8', feature: 'export.csv', implemented: true, render: (c) => renderCsv(c) },
];
