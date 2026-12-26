// Articulated by Ayan Bhatia

import browser from 'webextension-polyfill';
import {
  DEFAULT_FILENAME_TEMPLATE, EXPORTERS, assertAllowed, freeLicenseProvider, renderFilename, type Conversation, type ExportFormat,
} from '@cce/shared';

export const PRINT_KEY = 'cce.print';

export interface Rendered {
  data: string | Uint8Array;
  name: string;
  mime: string;
  /** Text formats can be copied to the clipboard; DOCX and PDF cannot. */
  copyable: boolean;
}

/** Render one format. DOCX loads its (large) library only when you pick it. */
export async function renderExport(format: ExportFormat, c: Conversation, opts: { handoff: boolean }): Promise<Rendered> {
  const ex = EXPORTERS.find((e) => e.id === format);
  if (!ex?.implemented) throw new Error(`${format} is not available yet.`);
  assertAllowed(ex.feature, await freeLicenseProvider.getLicense());
  const name = renderFilename(DEFAULT_FILENAME_TEMPLATE, c, ex.extension, ex.suffix);
  if (format === 'docx') {
    const { renderDocx } = await import('@cce/shared/docx');
    return { data: await renderDocx(c), name, mime: ex.mime, copyable: false };
  }
  if (!ex.render) throw new Error(`${ex.label} cannot be rendered here.`);
  return { data: ex.render(c, opts), name, mime: ex.mime, copyable: ex.target !== 'print' };
}

/** PDF: hand the styled HTML to the print page (kept in memory only, never persisted) and let the browser save it as PDF. */
export async function openPrintView(html: string): Promise<void> {
  const area = (browser.storage as unknown as { session?: typeof browser.storage.local }).session ?? browser.storage.local;
  await area.set({ [PRINT_KEY]: html });
  await browser.tabs.create({ url: browser.runtime.getURL('print.html') });
}
