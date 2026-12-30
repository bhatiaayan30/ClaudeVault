// Articulated by Ayan Bhatia

import { saveTextFile, type Conversation, type PackageFormat } from '@claude-vault/shared';
import type { PackageProgress } from '@claude-vault/shared/bulk';
import { requestFromTab } from '../lib/messaging';
import { loadSettings } from '../lib/storage';

/** `vault.html?splitKb=6` forces tiny parts so the splitting path can be tested end to end. */
const DEV_SPLIT_KB = Number(new URLSearchParams(location.search).get('splitKb')) || 0;
const errMsg = (e: unknown): string => (e instanceof Error ? e.message : String(e));

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Builds one ZIP, or several when the export is large, so a single ZIP never sits in memory. Returns part count. */
export async function downloadPackageParts(
  convs: Conversation[],
  fmt: PackageFormat,
  opts: {
    tabId: number | null;
    splitMb: number;
    signal?: AbortSignal;
    onProgress: (p: PackageProgress | null) => void;
  },
): Promise<number> {
  const { buildPackage, planParts, zipPackage } = await import('@claude-vault/shared/bulk');
  const s = await loadSettings();
  const parts = planParts(convs, fmt, DEV_SPLIT_KB ? DEV_SPLIT_KB * 1024 : opts.splitMb * 1024 * 1024);
  const fetchAsset = s.includeAttachments && opts.tabId !== null
    ? async (url: string) => {
        try {
          const got = await requestFromTab<{ base64: string; mimeType: string }>(opts.tabId!, { type: 'CCE_FETCH_ASSET', url });
          return { ok: true as const, data: base64ToBytes(got.base64), mimeType: got.mimeType };
        } catch (e) {
          return { ok: false as const, reason: errMsg(e) };
        }
      }
    : undefined;

  for (let i = 0; i < parts.length; i++) {
    const pkg = await buildPackage(parts[i], fmt, {
      now: new Date(),
      handoff: s.handoff,
      template: s.filenameTemplate,
      part: { index: i + 1, total: parts.length },
      signal: opts.signal,
      onProgress: opts.onProgress,
      fetchAsset,
      renderPdf: fmt === 'pdf' ? async (c) => (await import('../lib/pdf')).renderPdf(c) : undefined,
    });
    saveTextFile(document, zipPackage(pkg), `${pkg.folder}.zip`, 'application/zip');
    if (i < parts.length - 1) await new Promise((r) => setTimeout(r, 400));
  }
  opts.onProgress(null);
  return parts.length;
}
