// Articulated by Ayan Bhatia

import type { Conversation } from '../types';

const STOP = new Set(('a about above after again against all also am an and any are aren\'t as at be because been before being below between both but by can can\'t cannot could couldn\'t did didn\'t do does doesn\'t doing don\'t down during each few for from further get gets got had hadn\'t has hasn\'t have haven\'t having he her here hers herself him himself his how i if in into is isn\'t it it\'s its itself just let\'s like make me more most my myself no nor not now of off on once only or other ought our ours ourselves out over own same shan\'t she should shouldn\'t so some such than that that\'s the their theirs them themselves then there these they this those through to too under until up us use used using very want was wasn\'t we were weren\'t what when where which while who whom why will with won\'t would wouldn\'t you your yours yourself yourselves yes please thanks thank sure okay ok well need needs one two new here\'s there\'s let know see way think file code claude human assistant').split(/\s+/));

const strip = (md: string): string =>
  md.replace(/(^|\n) {0,3}(`{3,}|~{3,})[\s\S]*?(\n {0,3}\2[`~]*(?=\n|$)|$)/g, ' ').replace(/`[^`\n]*`/g, ' ').replace(/https?:\/\/\S+/g, ' ');

function termCounts(c: Conversation): Map<string, number> {
  const counts = new Map<string, number>();
  const add = (text: string, weight: number): void => {
    for (const m of text.toLowerCase().matchAll(/[\p{L}][\p{L}\p{N}'-]*/gu)) {
      const w = m[0].replace(/^['-]+|['-]+$/g, '');
      if (w.length >= 3 && w.length <= 30 && !STOP.has(w)) counts.set(w, (counts.get(w) ?? 0) + weight);
    }
  };
  add(c.title, 4);
  for (const m of c.messages) add(strip(m.markdown), 1);
  return counts;
}

/** A tag Obsidian and Notion both accept: lowercase, no spaces. */
export const toTag = (word: string): string => word.toLowerCase().replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '');

/**
 * Deterministic keyword topics per conversation (no AI): term frequency, with title words weighted up, scaled by how
 * rare the word is across the batch so that generic words do not become topics.
 */
export function topicsFor(convs: Conversation[], perConv = 6): string[][] {
  const counts = convs.map(termCounts);
  const df = new Map<string, number>();
  for (const m of counts) for (const w of m.keys()) df.set(w, (df.get(w) ?? 0) + 1);
  const n = convs.length;
  return counts.map((m) =>
    [...m.entries()]
      .map(([w, tf]) => ({ w, score: (1 + Math.log(tf)) * Math.log(1 + n / (df.get(w) ?? 1)) }))
      .sort((a, b) => b.score - a.score || a.w.localeCompare(b.w))
      .slice(0, perConv)
      .map((x) => x.w),
  );
}
