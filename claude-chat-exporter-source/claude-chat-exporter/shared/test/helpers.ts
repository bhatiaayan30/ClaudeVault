// Articulated by Ayan Bhatia

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Tests run with the package dir as cwd (vitest default), so resolve from there. */
export function fixturePath(name: string): string {
  return join(process.cwd(), 'test', 'fixtures', name);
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
