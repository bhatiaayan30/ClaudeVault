// Articulated by Ayan Bhatia

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const testDir = dirname(fileURLToPath(import.meta.url));

/** Resolve fixtures relative to this file so tests pass from any working directory. */
export function fixturePath(name: string): string {
  return join(testDir, 'fixtures', name);
}

/** Read a fixture with line endings normalised, so a Windows (CRLF) checkout behaves like Linux/macOS. */
export function fixture(name: string): string {
  return readText(fixturePath(name));
}

export function readText(path: string): string {
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
}

export function parseHtml(html: string): Document {
  return new DOMParser().parseFromString(html, 'text/html');
}

export function mdOf(html: string, convert: (el: Element) => string): string {
  const root = document.createElement('div');
  root.innerHTML = html;
  return convert(root);
}
