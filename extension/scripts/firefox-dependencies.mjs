// Firefox extension pages use ordinary React children and sandboxed document previews.
// Apply these changes only to the three locked dependency entry points, before bundling.
// Fail on upstream changes so a version bump gets a fresh review.
function replaceChecked(code, pattern, replacement, expected, label) {
  const matches = Array.from(code.matchAll(pattern));
  if (matches.length !== expected) {
    throw new Error('Review Firefox dependency transform for ' + label + ': expected ' + expected + ' matches, found ' + matches.length);
  }
  return code.replace(pattern, () => replacement);
}

export function firefoxDependencies() {
  const transforms = new Map([
    ['/react-dom/cjs/react-dom-client.production.js', (code) => replaceChecked(
      code,
      /case "dangerouslySetInnerHTML":\s*if \(null != value\) \{[^{}]*if \(null != key\) \{[^{}]*\(domElement\.innerHTML = key\);\s*\}\s*\}\s*break;/g,
      'case "dangerouslySetInnerHTML":\n      if (value != null) throw new Error("Raw HTML is disabled in Claude Vault");\n      break;',
      2, 'React DOM HTML properties',
    )],
    ['/regenerator-runtime/runtime.js', (code) => replaceChecked(
      code,
      /try \{\s*regeneratorRuntime = runtime;\s*\} catch \(accidentalStrictMode\) \{[\s\S]*?\n\}\s*$/g,
      'globalThis.regeneratorRuntime = runtime;\n',
      1, 'regenerator global registration',
    )],
    ['/@pdf-lib/fontkit/dist/fontkit.es.js', (code) => {
      // Native bind is available on all supported versions. Fontkit has no use for
      // the legacy binding shim or the dynamic evaluator in its intrinsic table.
      const native = replaceChecked(code,
        /var implementation\$1 = function bind\(that\) \{[\s\S]*?\n\};\s*var functionBind = Function\.prototype\.bind \|\| implementation\$1;/g,
        'var functionBind = Function.prototype.bind;', 1, 'fontkit bind');
      return replaceChecked(native, /^  '%eval%': eval,\r?\n/gm, '', 1, 'fontkit intrinsics');
    }],
  ]);
  const seen = new Set();
  return {
    name: 'claude-vault-firefox-dependencies',
    enforce: 'pre',
    transform(code, id) {
      const path = id.replaceAll('\\', '/');
      for (const [suffix, transform] of transforms) {
        if (!path.endsWith('/node_modules' + suffix)) continue;
        seen.add(suffix);
        return { code: transform(code), map: null };
      }
    },
    buildEnd(error) {
      if (error) return;
      for (const suffix of transforms.keys()) {
        if (!seen.has(suffix)) throw new Error('Missing Firefox dependency entry point: ' + suffix);
      }
    },
  };
}
