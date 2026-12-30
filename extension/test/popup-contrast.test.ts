// @vitest-environment node
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

type Color = [number, number, number, number];
const extRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const css = readFileSync(join(extRoot, 'src/popup/theme.css'), 'utf8');

function extractVars(block: string): Map<string, string> {
  const vars = new Map<string, string>();
  for (const m of block.matchAll(/--([\w-]+):\s*([^;]+);/g)) vars.set(m[1], m[2].trim());
  return vars;
}
function blockFor(source: string, selector: string): string {
  const start = source.indexOf(selector);
  if (start < 0) throw new Error(`Missing CSS block: ${selector}`);
  const open = source.indexOf('{', start);
  const close = source.indexOf('}', open);
  return source.slice(open + 1, close);
}
function color(value: string): Color {
  if (value.startsWith('#')) {
    const hex = value.slice(1);
    const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
    return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)).concat(1) as Color;
  }
  const match = /^rgba\(([^)]+)\)$/.exec(value);
  if (!match) throw new Error(`Unsupported color: ${value}`);
  return match[1].split(',').map(Number) as Color;
}
function luminance(c: Color): number {
  const [r, g, b] = c.slice(0, 3).map((v) => {
    const x = v / 255;
    return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4;
  });
  return .2126 * r + .7152 * g + .0722 * b;
}
function contrast(a: Color, b: Color): number {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
}

describe('popup appearance', () => {
  const light = extractVars(blockFor(css, ':root {'));
  const dark = extractVars(blockFor(css, ':root[data-theme="dark"] {'));

  it('avoids light-dark() so Chrome 111–122 remain supported', () => {
    expect(css).not.toContain('light-dark(');
  });

  for (const [theme, palette] of [['light', light], ['dark', dark]] as const) {
    it(`maintains WCAG AA text contrast in ${theme} mode`, () => {
      const get = (name: string, seen = new Set<string>()): Color => {
        if (seen.has(name)) throw new Error(`Circular CSS var: ${name}`);
        const raw = palette.get(name);
        if (!raw) throw new Error(`Missing CSS var: --${name}`);
        const ref = /^var\(--([\w-]+)\)$/.exec(raw);
        if (ref) {
          seen.add(name);
          return get(ref[1], seen);
        }
        return color(raw);
      };
      const bases = ['bg-a', 'bg-b', 'bg-c'].map((name) => get(name));
      const surfaces = [
        ...bases, get('solid'), get('tint'), get('hover-tint'), get('chip-bg'), get('surface-subtle'),
      ];
      for (const foreground of ['ink', 'muted', 'accent']) {
        for (const surface of surfaces) {
          expect(contrast(get(foreground), surface), `${theme} ${foreground}`).toBeGreaterThanOrEqual(4.5);
        }
      }
      expect(contrast(get('err'), get('solid'))).toBeGreaterThanOrEqual(4.5);
      expect(contrast(get('spark'), get('solid'))).toBeGreaterThanOrEqual(4.5);
      expect(contrast(get('warn-ink'), get('warn-bg'))).toBeGreaterThanOrEqual(4.5);
      expect(contrast(get('accent-ink'), get('accent'))).toBeGreaterThanOrEqual(4.5);
      expect(contrast(get('accent-ink'), get('accent-hover'))).toBeGreaterThanOrEqual(4.5);
    });
  }

  it('sets an opaque background-color on primary gradient buttons to prevent hover flashes', () => {
    for (const file of ['popup.css', 'vault.css', 'viewer.css']) {
      const sheet = readFileSync(join(extRoot, 'src/popup', file), 'utf8');
      expect(sheet, file).toContain('background-color: var(--accent);');
      expect(sheet, file).toContain('background-image: var(--btn-primary-bg);');
      expect(sheet, file).toContain('background-color: var(--accent-hover);');
    }
  });

  it('ships PNG toolbar icons at every manifest and store size', () => {
    for (const size of [16, 32, 48, 64, 96, 128]) {
      const png = readFileSync(join(extRoot, 'public/icons', `icon-${size}.png`));
      expect(png.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
      expect(png.readUInt32BE(16)).toBe(size);
      expect(png.readUInt32BE(20)).toBe(size);
    }
    for (const variant of ['light', 'dark']) {
      for (const size of [16, 32]) {
        const png = readFileSync(join(extRoot, 'public/icons', `icon-${variant}-${size}.png`));
        expect(png.readUInt32BE(16)).toBe(size);
        expect(png.readUInt32BE(20)).toBe(size);
      }
    }
    for (const size of [300, 512]) {
      const png = readFileSync(join(extRoot, 'store-assets', `icon-${size}.png`));
      expect(png.readUInt32BE(16)).toBe(size);
      expect(png.readUInt32BE(20)).toBe(size);
    }
  });
});
