// Articulated by Ayan Bhatia

// Verify all workspace package.json files share the same version (and optionally match a Git tag).
import { manifests, repoRoot, workspaceVersion } from './versions.mjs';

const args = process.argv.slice(2).filter((arg) => arg !== '--');
if (args.length && (args.length !== 2 || args[0] !== '--tag')) {
  throw new Error('Usage: pnpm version:check [-- --tag vX.Y.Z]');
}
const version = workspaceVersion(repoRoot, args[1]);
console.log('All ' + manifests.length + ' workspace manifests match ' + version + (args[1] ? ' and tag ' + args[1] : '') + '.');
