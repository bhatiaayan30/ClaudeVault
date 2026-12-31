import { changelogVersions, guide, manifests, read } from '../../scripts/versions.mjs';
import { archiveRecord, checksums, folder, hash } from './release-files.mjs';
import { releaseNotes } from './release-notes.mjs';

// Only these locations describe the active version. Parser versions, historical
// entries, feature descriptions and third-party dependencies are independent.
const locations = {
  'docs/badges/version.svg': /v(\d+\.\d+\.\d+)/g,
  'README.md': /(?:releases\/v|^## What's new in v|!\[Version v)(\d+\.\d+\.\d+)/gm,
  'docs/distribution/store-listing.md': /Current version: `(\d+\.\d+\.\d+)`/g,
  'docs/handbook/installation.md': /(?:releases\/v|claude-vault-|— v)(\d+\.\d+\.\d+)/g,
  'docs/handbook/project-guide.md': /(?:releases\/v|claude-vault-|package\.json` version `)(\d+\.\d+\.\d+)/g,
  'docs/handbook/setup.md': /(?:releases\\v|claude-vault-)(\d+\.\d+\.\d+)/g,
  '.github/ISSUE_TEMPLATE/bug_report.yml': /placeholder: "(\d+\.\d+\.\d+)"/g,
  '.github/workflows/release.yml': /Push a tag like v(\d+\.\d+\.\d+)/g,
};

function replaceRefs(text, pattern, current, next, file) {
  let count = 0;
  const result = text.replace(pattern, (match, v) => {
    if (v !== current) throw new Error(file + ' has stale version in ' + match + ', expected ' + current);
    count++;
    return match.replace(current, next);
  });
  if (!count) throw new Error('Missing version reference in ' + file);
  return result;
}

export function activeDocs(root, current, next = current) {
  const docs = new Map();
  for (const [file, pattern] of Object.entries(locations)) {
    docs.set(file, replaceRefs(read(root, file), pattern, current, next, file));
  }
  // Leave room for multi-digit components in the right half of the badge.
  const badge = 'docs/badges/version.svg';
  const extra = (next.length - '0.0.0'.length) * 8;
  docs.set(badge, docs.get(badge)
    .replace(/width="\d+"/g, 'width="' + (119 + extra) + '"')
    .replace(/x="\d+"(?= y="15">v\d)/, 'x="' + (90 + extra / 2) + '"'));
  if (!docs.get('README.md').includes("## What's new in v" + next + '\n')) throw new Error('Missing current README heading');
  if (!docs.get('README.md').includes('![Version v' + next + '](docs/badges/version.svg)')) throw new Error('Missing version badge');
  const policy = '.github/SECURITY.md';
  const support = read(root, policy);
  const series = (v) => '| `' + v.split('.').slice(0, 2).join('.') + '.x` | Yes |';
  if (!support.includes(series(current))) throw new Error('Missing current support series in ' + policy);
  docs.set(policy, support.includes(series(next)) ? support :
    support.replace(series(current), series(next) + '\n' + series(current)));
  const text = read(root, guide);
  const boundary = text.indexOf('### New in ');
  if (boundary < 0) throw new Error('Missing current feature section in ' + guide);
  const intro = replaceRefs(text.slice(0, boundary), /(?:\bv|claude-vault-)(\d+\.\d+\.\d+)/g, current, next, guide);
  if (!text.slice(boundary).startsWith('### New in v' + current + '\n')) throw new Error('Stale feature heading in ' + guide);
  docs.set(guide, intro + text.slice(boundary));
  return docs;
}

export function promote(changes, current, version, date) {
  changelogVersions(changes, current);
  const start = changes.search(/^## \[Unreleased\]/m) + '## [Unreleased]'.length;
  const end = changes.search(/^## \[\d/m);
  const pending = changes.slice(start, end).trim();
  if (!/^[-*] \S/m.test(pending)) throw new Error('Add release bullets under [Unreleased] before bumping');
  const updated = changes.slice(0, start) + '\n\n## [' + version + '] - ' + date +
    '\n\n' + pending + '\n\n' + changes.slice(end);
  changelogVersions(updated, version);
  return updated;
}

export function planVersion(root, current, version, date = new Date().toISOString().slice(0, 10)) {
  const changes = activeDocs(root, current, version);
  const changelog = promote(read(root, 'CHANGELOG.md'), current, version, date);
  changes.set('CHANGELOG.md', changelog);
  for (const file of manifests) {
    const pkg = JSON.parse(read(root, file));
    if (pkg.version !== current) throw new Error('Version changed in ' + file);
    pkg.version = version;
    changes.set(file, JSON.stringify(pkg, null, 2) + '\n');
  }
  const notes = releaseNotes(changelog, version);
  const highlights = notes.groups.flatMap((g) => g.items).slice(0, 4)
    .map(({ title, body }) => '- **' + title + '.** ' + body).join('\n');
  const intro = changes.get('README.md');
  if (!intro.includes('\n## Highlights')) throw new Error('Missing README highlights');
  changes.set('README.md', intro.replace(/^(## What's new in v[^\n]+)\n[\s\S]*?(?=^## Highlights)/m,
    (_, heading) => heading + '\n\n' + highlights + '\n\n'));
  changes.set(guide, changes.get(guide).replace('### New in v' + current, () =>
    '### New in v' + version + '\n\n' + highlights + '\n\n### Carried forward from v' + current));
  return changes;
}

export function updateRecords(root, changes, current, version, files) {
  const count = files.get('structure.md').toString().match(/\*\*(\d+) project files/)[1];
  const record = archiveRecord(version, files);
  const text = changes.get(guide) ?? read(root, guide);
  const row = text.split('\n').find((line) => line.startsWith('| `' + current + '` |'));
  const columns = row?.split(' | ');
  if (columns?.length !== 4 || !columns[2].includes('Current local build')) throw new Error('Missing current release record in ' + guide);
  const bump = current !== version;
  const nextRow = bump
    ? '| `' + version + '` | `' + folder(version) + '/` | Current local build | ' + record + ' |\n' +
      row.replace('Current local build', 'Archived build').replace(', untagged)', ')')
    : columns.slice(0, 3).join(' | ') + ' | ' + record + ' |';
  let updatedGuide = text.replace(row, () => nextRow);
  const summary = '| v' + version + ' | Full build inventory (' + count + ' files) | `' + hash(checksums(files)) + '` |';
  const existing = text.split('\n').find((line) => line.startsWith('| v' + version + ' |'));
  if (existing) {
    if (bump) throw new Error('Already recorded checksums for v' + version);
    updatedGuide = updatedGuide.replace(existing, summary);
  } else {
    const header = '| Version | Basis for `structure.md` | SHA-256 of the local `SHA256SUMS.txt` |\n| --- | --- | --- |';
    if (!text.includes(header)) throw new Error('Missing historical checksum table in ' + guide);
    updatedGuide = updatedGuide.replace(header, header + '\n' + summary);
  }
  changes.set(guide, updatedGuide);
}
