// @vitest-environment jsdom
// Articulated by Ayan Bhatia

import { afterEach, describe, expect, it, vi } from 'vitest';
import { saveTextFile, showToast } from '../src';

afterEach(() => {
  document.body.innerHTML = '';
  document.getElementById('cce-toast-host')?.remove();
  vi.useRealTimers();
});

describe('showToast', () => {
  it('renders in an isolated shadow root with the right ARIA role, and replaces the previous toast', () => {
    showToast(document, 'Exported 7 messages');
    const root = document.getElementById('cce-toast-host')!.shadowRoot!;
    expect(root.querySelector('.t')?.getAttribute('role')).toBe('status');
    expect(root.textContent).toContain('Exported 7 messages');
    showToast(document, 'Nope', { kind: 'error' });
    expect(document.querySelectorAll('#cce-toast-host')).toHaveLength(1);
    expect(root.querySelector('.t')?.getAttribute('role')).toBe('alert');
    expect(root.textContent).not.toContain('Exported');
  });
  it('treats message text as text, never HTML', () => {
    showToast(document, '<img src=x onerror=alert(1)>');
    expect(document.getElementById('cce-toast-host')!.shadowRoot!.querySelector('img')).toBeNull();
  });
  it('disappears after its time', () => {
    vi.useFakeTimers();
    showToast(document, 'bye', { ms: 1000 });
    vi.advanceTimersByTime(1100);
    expect(document.getElementById('cce-toast-host')!.shadowRoot!.childElementCount).toBe(0);
  });
});

describe('saveTextFile', () => {
  it('clicks a temporary download link with the right name and cleans up', () => {
    vi.useFakeTimers();
    const created: Blob[] = [];
    const revoked: string[] = [];
    URL.createObjectURL = (b: Blob | MediaSource) => (created.push(b as Blob), 'blob:test-1');
    URL.revokeObjectURL = (u: string) => void revoked.push(u);
    const clicked: Array<{ download: string; href: string }> = [];
    const orig = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) { clicked.push({ download: this.download, href: this.href }); };
    saveTextFile(document, 'hello', 'a.md', 'text/markdown;charset=utf-8');
    saveTextFile(document, new Uint8Array([1, 2, 3]), 'b.docx', 'application/zip');
    HTMLAnchorElement.prototype.click = orig;
    expect(clicked.map((c) => c.download)).toEqual(['a.md', 'b.docx']);
    expect(created[0].type).toBe('text/markdown;charset=utf-8');
    expect(created[1].size).toBe(3);
    expect(document.querySelector('a')).toBeNull();
    vi.advanceTimersByTime(10_100);
    expect(revoked).toEqual(['blob:test-1', 'blob:test-1']);
  });
});
