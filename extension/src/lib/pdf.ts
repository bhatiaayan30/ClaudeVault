import latin from '@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff?url';
import latinExt from '@fontsource/noto-sans/files/noto-sans-latin-ext-400-normal.woff?url';
import cyrillic from '@fontsource/noto-sans/files/noto-sans-cyrillic-400-normal.woff?url';
import greek from '@fontsource/noto-sans/files/noto-sans-greek-400-normal.woff?url';
import devanagari from '@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-400-normal.woff?url';
import type { Conversation } from '@claude-vault/shared';
import { createConversationPdf, type PdfProgress } from './pdf-document';

const FONT_URLS = [
  { key: 'latin', url: latin, test: () => true },
  { key: 'latinExt', url: latinExt, test: (s: string) => /[\u0100-\u024f\u1e00-\u1eff\u2000-\u206f\u2070-\u218f]/.test(s) },
  { key: 'cyrillic', url: cyrillic, test: (s: string) => /[\u0400-\u052f]/.test(s) },
  { key: 'greek', url: greek, test: (s: string) => /[\u0370-\u03ff]/.test(s) },
  { key: 'devanagari', url: devanagari, test: (s: string) => /[\u0900-\u097f]/.test(s) },
] as const;

const fontCache = new Map<string, Promise<Uint8Array>>();

function fetchFont(key: string, url: string): Promise<Uint8Array> {
  const cached = fontCache.get(key);
  if (cached) return cached;
  const p = fetch(url)
    .then(async (response) => {
      if (!response.ok) throw new Error(`Could not load bundled PDF font (${key}).`);
      return new Uint8Array(await response.arrayBuffer());
    })
    .catch((error: unknown) => {
      fontCache.delete(key);
      throw error;
    });
  fontCache.set(key, p);
  return p;
}

/** Fonts are bundled locally and only the script subsets actually used by the conversation are loaded/embedded. */
export async function renderPdf(c: Conversation, onProgress?: (p: PdfProgress) => void): Promise<Uint8Array> {
  const sample = `${c.title}\n${c.model ?? ''}\n${c.messages.map((m) => m.markdown).join('\n')}`;
  const needed = FONT_URLS.filter((f) => f.test(sample));
  const bytes = await Promise.all(needed.map((f) => fetchFont(f.key, f.url)));
  return createConversationPdf(c, bytes, { onProgress });
}
