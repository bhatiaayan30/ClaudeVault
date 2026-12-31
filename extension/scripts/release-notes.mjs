import { readFileSync } from 'node:fs';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const plain = (text) => text.replaceAll('→', '->').replaceAll('≥', '>=').replaceAll('≤', '<=')
  .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\*\*|`/g, '').trim();

// Read only the requested Keep a Changelog entry. Never carry notes forward from a prior version.
export function releaseEntry(changelog, version) {
  const lines = changelog.split(/\r?\n/);
  const start = lines.findIndex((line) => line.match(/^## \[([^\]]+)\]/)?.[1] === version);
  if (start < 0) throw new Error('Missing CHANGELOG.md section for ' + version);
  const date = lines[start].match(/\d{4}-\d{2}-\d{2}/)?.[0];
  const sections = [];
  const context = [];
  let section;
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith('## ')) break;
    if (line.startsWith('### ')) {
      section = { category: plain(line.slice(4)), items: [] };
      sections.push(section);
    } else if (/^[-*] /.test(line)) {
      if (!section) {
        section = { category: 'Release notes', items: [] };
        sections.push(section);
      }
      const item = line.slice(2).trim();
      const label = item.match(/^\*\*([^*]+[.:])\*\*\s*(.+)$/);
      section.items.push(label
        ? { title: plain(label[1]).replace(/[.:]$/, ''), body: plain(label[2]) }
        : { title: section.category, body: plain(item) });
    } else if (line.trim() && section?.items.length) {
      section.items.at(-1).body += ' ' + plain(line);
    } else if (line.trim() && !section) {
      context.push(plain(line));
    }
  }
  return { version, date, context: context.join(' '), sections: sections.filter((s) => s.items.length) };
}

export function releaseNotes(changelog, version) {
  const { date, sections } = releaseEntry(changelog, version);
  const groups = [];
  for (const { category, items } of sections) {
    if (!items.length) continue;
    const title = ['Added', 'Changed'].includes(category) ? 'Improvements' : category === 'Fixed' ? 'Fixes' : category;
    if (groups.at(-1)?.title !== title) groups.push({ title, items: [] });
    groups.at(-1).items.push(...items);
  }
  if (!groups.length) throw new Error('Add release bullets to CHANGELOG.md for ' + version);
  return { version, date, groups };
}

export function wrap(text, font, size, width) {
  const lines = [];
  let line = '';
  const fits = (value) => font.widthOfTextAtSize(value, size) <= width;
  for (const word of text.split(/\s+/)) {
    if (line && fits(line + ' ' + word)) {
      line += ' ' + word;
      continue;
    }
    if (line) lines.push(line);
    line = '';
    for (const char of word) {
      if (!fits(line + char)) {
        lines.push(line);
        line = '';
      }
      line += char;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export async function renderNotes({ version, date, groups }) {
  const stationery = await PDFDocument.load(readFileSync(new URL('./templates/letterhead.pdf', import.meta.url)));
  const pdf = await PDFDocument.create();
  const timestamp = new Date((date ?? '2000-01-01') + 'T00:00:00Z');
  pdf.setCreationDate(timestamp);
  pdf.setModificationDate(timestamp);
  pdf.setTitle('Claude Vault v' + version + ' | Release notes');
  pdf.setAuthor('Claude Vault');
  pdf.setSubject('Improvements and fixes in Claude Vault v' + version);
  pdf.setLanguage('en');
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const { width, height } = stationery.getPage(0).getSize();
  const left = 47;
  const right = width - left;
  const column = left + 42;
  const ink = rgb(0.06, 0.2, 0.18);
  const green = rgb(0.05, 0.41, 0.34);
  const slate = rgb(0.18, 0.25, 0.27);
  const muted = rgb(0.30, 0.40, 0.40);
  const lineColor = rgb(0.81, 0.86, 0.84);
  const text = (page, value, x, top, size, font, color, alignRight = false) => {
    const offset = alignRight ? font.widthOfTextAtSize(value, size) : 0;
    page.drawText(value, { x: x - offset, y: height - top, size, font, color });
  };
  const first = 199;
  const bottom = height - 76;
  const leading = 15.2;
  const bodySize = 11.4;
  const titleSize = 13.3;
  const dateLabel = date ? timestamp.toLocaleDateString('en-GB', {
    year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC',
  }) : '';
  let index = 0;
  for (const group of groups) {
    let page;
    let y = first;
    const newPage = async () => {
      const [sheet] = await pdf.copyPages(stationery, [0]);
      page = pdf.addPage(sheet);
      text(page, 'v' + version, right, 54, 21, bold, rgb(1, 1, 1), true);
      text(page, group.title, left, 148, 30, bold, ink);
      text(page, dateLabel, right, 146, 11, regular, muted, true);
      y = first;
    };
    for (const { title, body } of group.items) {
      const headings = wrap(title, bold, titleSize, right - column);
      const lines = wrap(body, regular, bodySize, right - column);
      index++;
      let continuation = false;
      while (headings.length || lines.length) {
        const end = y + headings.length * 18 + (lines.length - 1) * leading;
        if (!page || y > bottom || (y > first && end > bottom)) await newPage();
        const rule = height - y + 23;
        page.drawLine({ start: { x: left, y: rule }, end: { x: right, y: rule }, thickness: 0.65, color: lineColor });
        text(page, continuation ? '...' : String(index).padStart(2, '0'), left, y, 11.2, bold, green);
        while (headings.length && y <= bottom) {
          text(page, headings.shift(), column, y, titleSize, bold, ink);
          y += 18;
        }
        while (lines.length && y <= bottom) {
          text(page, lines.shift(), column, y, bodySize, regular, slate);
          y += leading;
        }
        y += 30;
        continuation = true;
      }
    }
  }
  const pages = pdf.getPages();
  pages.forEach((page, i) => {
    text(page, 'Claude Vault   /   v' + version, left, height - 34, 9.5, bold, muted);
    text(page, (i + 1) + '   /   ' + pages.length, right, height - 34, 9.5, bold, muted, true);
  });
  return pdf.save();
}
