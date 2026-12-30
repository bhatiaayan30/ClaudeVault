// Articulated by Ayan Bhatia

import {
  DEFAULT_FILENAME_TEMPLATE, ExportError, loadConversation, renderContextPrompt, renderFilename, renderMarkdown, saveTextFile, showToast,
} from '@claude-vault/shared';

declare global {
  interface Window {
    /** 'markdown' (default) downloads a .md file; 'context' copies a paste-ready prompt. */
    CCE_MODE?: 'markdown' | 'context';
    __cceRunning?: boolean;
  }
}

const MD = 'text/markdown;charset=utf-8';

async function main(): Promise<void> {
  if (window.__cceRunning) return;
  window.__cceRunning = true;
  try {
    showToast(document, 'Fetching conversation…', { ms: 2500 });
    const { conversation, diagnostics } = await loadConversation({ document, location, fetch: (...a) => window.fetch(...a) });
    if (!conversation.messages.length) throw new ExportError('No messages found.');
    for (const w of diagnostics.warnings) console.warn('[claude-vault]', w);
    const n = conversation.messages.length;
    const statusNote = diagnostics.completeness === 'fallback' ? ' [page fallback]' : diagnostics.completeness === 'partial' ? ' [partial]' : '';
    const note = `${statusNote}${diagnostics.warnings.length ? ` (${diagnostics.warnings.length} warning${diagnostics.warnings.length > 1 ? 's' : ''}, see console)` : ''}`;

    if (window.CCE_MODE === 'context') {
      const text = renderContextPrompt(conversation);
      try {
        await navigator.clipboard.writeText(text);
        return showToast(document, `Copied ${n} messages. Paste them into ChatGPT, Gemini or another Claude chat.${note}`);
      } catch {
        // Clipboard needs page focus; fall back to a file so the export is never lost.
        const name = renderFilename(DEFAULT_FILENAME_TEMPLATE, conversation, 'md', 'context');
        saveTextFile(document, text, name, MD);
        return showToast(document, `Clipboard was blocked, so ${name} was downloaded instead.`);
      }
    }
    const name = renderFilename(DEFAULT_FILENAME_TEMPLATE, conversation, 'md');
    saveTextFile(document, renderMarkdown(conversation), name, MD);
    showToast(document, `Exported ${n} messages: ${name}${note}`);
  } catch (e) {
    showToast(document, e instanceof ExportError ? e.message : `Export failed: ${e instanceof Error ? e.message : String(e)}`, { kind: 'error', ms: 8000 });
  } finally {
    window.__cceRunning = false;
  }
}

void main();
