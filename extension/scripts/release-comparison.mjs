import { readFileSync } from 'node:fs';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { wrap } from './release-notes.mjs';
import { targets } from './release-files.mjs';

export const comparisonName = (from, to) => 'claude-vault-' + from + '-to-' + to + '.pdf';
export const browserLabels = ['Chromium', 'Firefox', 'Safari', 'Orion'];
const bytes = (n) => n.toLocaleString('en-US');

// Earlier changelogs predate the bold summary titles used from v4 onward.
// Keep these short descriptions separate from the preserved original notes.
const historical = {
  '2.0.0': {
    Added: [
      'Save or update a chat from the popup, then switch between recent chats and export them offline.',
      'Start a Notion ZIP from the format picker. RTF and LaTeX join the single-chat export formats.',
      'Preview JSON and ZIP imports. Undo a deleted chat within ten seconds.',
    ],
    Changed: [
      'Claude Chat Exporter became Claude Vault. Usage limits moved above the conversation controls.',
      'PDF exports now download directly with selectable text. Previously they required the print dialog.',
      'Chromium gained a side panel. Firefox gained a sidebar and theme-specific toolbar icons.',
    ],
  },
  '3.0.0': {
    Added: [
      'Version and permission checks, release attestations and a shared Safari and Orion manifest.',
      'ZIP imports check the decompressed size. The project also gained reporting templates and a security policy.',
    ],
    Changed: [
      'The toolbar icon, card styling and theme controls were updated. Quick actions gained larger targets.',
      'The project adopted the @claude-vault package scope and split export, storage and popup code into smaller modules.',
    ],
    Fixed: [
      'Save and copy confirmations became visible. Primary buttons stopped flashing on hover.',
      'Tests now use the current Preview control and supply the cache timer defaults.',
    ],
  },
};

export async function renderComparison(from, to) {
  const template = await PDFDocument.load(readFileSync(new URL('./templates/letterhead.pdf', import.meta.url)));
  const pdf = await PDFDocument.create();
  const stamp = new Date((to.date ?? '2000-01-01') + 'T00:00:00Z');
  const pair = 'v' + from.version + ' to v' + to.version;
  pdf.setCreationDate(stamp);
  pdf.setModificationDate(stamp);
  pdf.setTitle('Claude Vault | ' + pair);
  pdf.setSubject('Release comparison for ' + pair);
  pdf.setAuthor('Claude Vault');
  pdf.setLanguage('en');
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const { width, height } = template.getPage(0).getSize();
  const ink = rgb(.06, .20, .18);
  const slate = rgb(.17, .25, .28);
  const green = rgb(.04, .39, .32);
  const muted = rgb(.29, .39, .40);
  const line = rgb(.81, .86, .84);
  const left = 47, right = width - left, bottom = height - 82;
  let page;
  const text = (value, x, top, size, font = regular, color = slate, end = false) =>
    page.drawText(value, { x: end ? x - font.widthOfTextAtSize(value, size) : x, y: height - top, size, font, color });
  const rule = (y) => page.drawLine({ start: { x: left, y: height - y }, end: { x: right, y: height - y }, thickness: .6, color: line });
  async function newPage() {
    const [sheet] = await pdf.copyPages(template, [0]);
    page = pdf.addPage(sheet);
    text('COMPARISON', right, 52, 12, bold, rgb(1, 1, 1), true);
    const size = Math.min(28, 485 / bold.widthOfTextAtSize(pair, 1));
    text(pair, left, 144, size, bold, ink);
  }
  await newPage();
  const intro = to.version === '3.0.0'
    ? 'The local ZIPs contain identical code and assets. Only the manifest version differs. The changes below describe the work recorded in source commit 7f532e2.'
    : 'Changes in v' + to.version + (to.date ? ' (' + to.date + ')' : '') + '. Archive sizes and differences are in bytes.';
  let y = 169;
  for (const row of wrap(intro, regular, 11.5, right - left)) {
    text(row, left, y, 11.5);
    y += 15;
  }
  y += 20;
  page.drawRectangle({ x: left, y: height - y - 9, width: right - left, height: 26, color: rgb(.90, .95, .93) });
  const positions = [left + 10, 285, 415, right - 10];
  ['Browser ZIP', 'v' + from.version, 'v' + to.version, 'Change (B)'].forEach((v, i) =>
    text(v, positions[i], y, 10, bold, ink, i > 0));
  targets.forEach((_, i) => {
    y += 24;
    const a = from.archives[i].size, b = to.archives[i].size;
    text(browserLabels[i], positions[0], y, 11, bold);
    text(bytes(a), positions[1], y, 11, regular, slate, true);
    text(bytes(b), positions[2], y, 11, regular, slate, true);
    text((b > a ? '+' : '') + bytes(b - a), positions[3], y, 11, bold, green, true);
    rule(y + 8);
  });

  y += 46;
  text('What changed', left, y, 18, bold, ink);
  const entries = to.sections.reduce((n, s) => n + s.items.length, 0);
  text(entries + (entries === 1 ? ' changelog entry' : ' changelog entries'), right, y - 1, 10.5, regular, muted, true);
  y += 21;
  for (const { category, items } of to.sections) {
    const points = historical[to.version]?.[category] ?? items.map((item) =>
      item.title === category ? item.body : item.title);
    let heading = true;
    for (const point of points) {
      const lines = wrap(point, regular, 11.3, right - 167);
      if (y + (heading ? 22 : 0) + lines.length * 15 > bottom) {
        await newPage();
        y = 173;
        heading = true;
      }
      if (heading) {
        rule(y);
        y += 22;
        text(category, left, y, Math.min(12.5, 95 / bold.widthOfTextAtSize(category, 1)), bold, green);
        heading = false;
      }
      page.drawCircle({ x: 155, y: height - y + 3.5, size: 1.9, color: green });
      for (const row of lines) {
        if (y > bottom) {
          await newPage();
          y = 178;
          text(category, left, y, 11.5, bold, green);
        }
        text(row, 167, y, 11.3);
        y += 15;
      }
      y += 5;
    }
    y += 6;
  }
  const pages = pdf.getPages();
  pages.forEach((sheet, i) => {
    page = sheet;
    text('Claude Vault   /   ' + pair, left, height - 34, 9.5, bold, muted);
    text((i + 1) + '   /   ' + pages.length, right, height - 34, 9.5, bold, muted, true);
  });
  return pdf.save();
}
