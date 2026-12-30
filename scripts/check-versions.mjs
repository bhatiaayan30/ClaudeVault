// Articulated by Ayan Bhatia

// Verify all workspace package.json files share the same version (and optionally match a Git tag).
// Usage: node scripts/check-versions.mjs [--tag v0.2.0]
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const manifests = [
  'package.json',
  'shared/package.json',
  'extension/package.json',
  'standalone/package.json',
];

const tagIdx = process.argv.indexOf('--tag');
const tagArg = tagIdx >= 0 ? process.argv[tagIdx + 1] : undefined;
if (tagIdx >= 0 && !tagArg) {
  console.error('Missing value for --tag (expected e.g. --tag v0.2.0).');
  process.exit(1);
}

const versions = manifests.map((rel) => {
  const pkg = JSON.parse(readFileSync(join(repoRoot, rel), 'utf8'));
  return { file: rel, version: pkg.version };
});

const expected = versions[0].version;
const mismatches = versions.filter((v) => !v.version || v.version !== expected);

if (mismatches.length) {
  console.error(`Version mismatch across workspace manifests (root is ${expected}):`);
  for (const m of mismatches) console.error(`  - ${m.file}: ${m.version ?? '<missing>'}`);
  process.exit(1);
}

if (tagArg) {
  const normalized = tagArg.replace(/^v/, '');
  if (normalized !== expected) {
    console.error(`Tag ${tagArg} does not match workspace version ${expected}.`);
    process.exit(1);
  }
}

console.log(`All ${versions.length} workspace manifests match version ${expected}${tagArg ? ` (tag ${tagArg})` : ''}.`);
