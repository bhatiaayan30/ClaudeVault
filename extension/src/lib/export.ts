// Articulated by Ayan Bhatia

import {
  DEFAULT_FILENAME_TEMPLATE, EXPORTERS, assertAllowed, freeLicenseProvider, renderFilename, type Conversation, type ExportFormat,
} from '@claude-vault/shared';

export interface Rendered {
  data: string | Uint8Array;
  name: string;
  mime: string;
  /** Text formats can be copied to the clipboard; DOCX and PDF cannot. */
  copyable: boolean;
}

const ASYNC_BINARY_RENDERERS: Partial<Record<ExportFormat, (c: Conversation) => Promise<Uint8Array>>> = {
  pdf: async (c) => (await import('./pdf')).renderPdf(c),
  docx: async (c) => (await import('@claude-vault/shared/docx')).renderDocx(c),
};

/** Load binary format libraries only when needed. */
export async function renderExport(
  format: ExportFormat,
  c: Conversation,
  opts: {
    handoff: boolean;
    maxTokens?: number | null;
    filenameTemplate?: string;
    assets?: Map<string, { mimeType: string; base64: string }>;
  },
): Promise<Rendered> {
  const ex = EXPORTERS.find((e) => e.id === format);
  if (!ex?.implemented) throw new Error(`${format} is not available yet.`);
  assertAllowed(ex.feature, await freeLicenseProvider.getLicense());
  const template = opts.filenameTemplate?.trim() || DEFAULT_FILENAME_TEMPLATE;
  const name = renderFilename(template, c, ex.extension, ex.suffix);
  if (ex.strategy === 'async-binary') {
    const renderBinary = ASYNC_BINARY_RENDERERS[format];
    if (!renderBinary) throw new Error(`Missing binary renderer for ${ex.label}.`);
    return { data: await renderBinary(c), name, mime: ex.mime, copyable: false };
  }
  if (!ex.render) throw new Error(`${ex.label} cannot be rendered here.`);
  return {
    data: ex.render(c, { handoff: opts.handoff, maxTokens: opts.maxTokens ?? undefined, assets: opts.assets }),
    name,
    mime: ex.mime,
    copyable: ex.copyable,
  };
}
