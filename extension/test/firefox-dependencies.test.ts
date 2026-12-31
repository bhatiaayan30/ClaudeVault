// @vitest-environment node
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { firefoxDependencies } from '../scripts/firefox-dependencies.mjs';

const require = createRequire(import.meta.url);
const react = join(dirname(require.resolve('react-dom/package.json')), 'cjs/react-dom-client.production.js');
const runtime = require.resolve('regenerator-runtime/runtime.js');
const fontkit = join(dirname(require.resolve('@pdf-lib/fontkit/package.json')), 'dist/fontkit.es.js');

describe('Firefox production dependencies', () => {
  it('disables raw HTML and uses native browser primitives with the installed packages', () => {
    const plugin = firefoxDependencies();
    const transform = (file: string) => plugin.transform(readFileSync(file, 'utf8'), file)?.code;
    const client = transform(react);
    expect(client?.match(/Raw HTML is disabled in Claude Vault/g)).toHaveLength(2);
    expect(client).not.toMatch(/domElement\.innerHTML\s*=/);
    const generator = transform(runtime);
    expect(generator).toContain('globalThis.regeneratorRuntime = runtime');
    expect(generator).not.toMatch(/\bFunction\(/);
    const fonts = transform(fontkit);
    expect(fonts).toContain('var functionBind = Function.prototype.bind;');
    expect(fonts).not.toMatch(/Function\(['"]binder|%eval%/);
    expect(() => plugin.buildEnd()).not.toThrow();
  });

  it('leaves application code alone and requires review if dependency sources change', () => {
    const plugin = firefoxDependencies();
    expect(plugin.transform('example', '/src/runtime.js')).toBeUndefined();
    expect(() => plugin.transform('unexpected version', fontkit)).toThrow(/Review Firefox dependency/);
    expect(() => plugin.buildEnd()).toThrow(/Missing Firefox dependency/);
  });
});
