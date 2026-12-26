// Articulated by Ayan Bhatia

/** Save text or bytes as a file through a local blob URL. Needs no extension permission and sends nothing anywhere. */
export function saveTextFile(doc: Document, data: string | Uint8Array, filename: string, mime: string): void {
  const url = URL.createObjectURL(new Blob([data as BlobPart], { type: mime }));
  const a = doc.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  doc.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
