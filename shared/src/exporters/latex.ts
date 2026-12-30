// Articulated by Ayan Bhatia

import { parseMarkdown, type Block, type Inline } from '../md/parse';
import type { Conversation } from '../types';
import { formatStamp } from './markdown';

function texEscape(text: string): string {
  return text.replace(/[\\{}$&%#_^~]/g, (ch) => {
    switch (ch) {
      case '\\': return '\\textbackslash{}';
      case '{': return '\\{';
      case '}': return '\\}';
      case '$': return '\\$';
      case '&': return '\\&';
      case '%': return '\\%';
      case '#': return '\\#';
      case '_': return '\\_';
      case '^': return '\\textasciicircum{}';
      case '~': return '\\textasciitilde{}';
      default: return ch;
    }
  });
}

function texUrl(url: string): string {
  return url.replace(/[%#\\{}]/g, (ch) => `\\${ch}`);
}

function renderInlines(nodes: Inline[]): string {
  let out = '';
  for (const n of nodes) {
    switch (n.t) {
      case 'text': out += texEscape(n.v); break;
      case 'br': out += ' \\\\\n'; break;
      case 'code': out += `\\texttt{${texEscape(n.v)}}`; break;
      case 'math': out += n.display ? `\\[${n.v}\\]` : `$${n.v}$`; break;
      case 'strong': out += `\\textbf{${renderInlines(n.c)}}`; break;
      case 'em': out += `\\emph{${renderInlines(n.c)}}`; break;
      case 'del': out += `\\sout{${renderInlines(n.c)}}`; break;
      case 'link': out += `\\href{${texUrl(n.href)}}{${renderInlines(n.c)}}`; break;
    }
  }
  return out;
}

/** Pick a verbatim-safe code block environment (avoiding premature environment termination). */
function renderCode(code: string, lang: string): string {
  const safe = code.replace(/\r\n?/g, '\n');
  const header = lang ? `% language: ${lang.replace(/[\r\n]/g, ' ')}\n` : '';
  if (!safe.includes('\\end{verbatim}')) {
    return `${header}\\begin{verbatim}\n${safe}\n\\end{verbatim}`;
  }
  if (!safe.includes('\\end{lstlisting}')) {
    return `${header}\\begin{lstlisting}[basicstyle=\\ttfamily\\small,breaklines=true]\n${safe}\n\\end{lstlisting}`;
  }
  // Both verbatim and lstlisting terminators appear inside the snippet: render safely with escaped text.
  const lines = safe.split('\n').map((l) => (l ? texEscape(l) : '~')).join(' \\\\\n');
  return `${header}\\begin{quote}\n{\\ttfamily\\small\\raggedright\n${lines}\n}\n\\end{quote}`;
}

function renderBlocks(blocks: Block[]): string {
  const out: string[] = [];
  for (const b of blocks) {
    switch (b.t) {
      case 'heading': {
        const cmd = b.level <= 2 ? 'subsection*' : b.level === 3 ? 'subsubsection*' : 'paragraph*';
        out.push(`\\${cmd}{${renderInlines(b.c)}}`);
        break;
      }
      case 'para':
        out.push(renderInlines(b.c));
        break;
      case 'code':
        out.push(renderCode(b.v, b.lang));
        break;
      case 'math':
        out.push(`\\[\n${b.v}\n\\]`);
        break;
      case 'quote':
        out.push(`\\begin{quote}\n${renderBlocks(b.c)}\n\\end{quote}`);
        break;
      case 'hr':
        out.push('\\noindent\\rule{\\linewidth}{0.4pt}');
        break;
      case 'list': {
        const env = b.ordered ? 'enumerate' : 'itemize';
        const opt = b.ordered && b.start !== 1 ? `[start=${b.start}]` : '';
        const items = b.items.map((item) => `  \\item ${renderBlocks(item).replace(/\n/g, '\n  ')}`);
        out.push(`\\begin{${env}}${opt}\n${items.join('\n')}\n\\end{${env}}`);
        break;
      }
      case 'table': {
        const cols = Math.max(b.head.length, ...b.rows.map((r) => r.length), 1);
        const spec = cols <= 2 ? 'l'.repeat(cols) : 'X'.repeat(cols);
        const fmtRow = (r: Inline[][]) =>
          Array.from({ length: cols }, (_, i) => (r[i] ? renderInlines(r[i]) : '')).join(' & ') + ' \\\\';
        const begin = cols <= 2 ? `\\begin{tabular}{${spec}}` : `\\begin{tabularx}{\\linewidth}{${spec}}`;
        const end = cols <= 2 ? '\\end{tabular}' : '\\end{tabularx}';
        out.push([
          '\\begin{center}',
          begin,
          '\\toprule',
          fmtRow(b.head),
          '\\midrule',
          ...b.rows.map(fmtRow),
          '\\bottomrule',
          end,
          '\\end{center}',
        ].join('\n'));
        break;
      }
    }
  }
  return out.join('\n\n');
}

/**
 * LaTeX (.tex) — compilable article for Overleaf, TeX Live, and MiKTeX.
 * Preserves equations ($...$ / $$...$$), code blocks, lists, quotes, tables, and safe hyperlinks.
 */
export function renderLatex(c: Conversation): string {
  const metaParts: string[] = [];
  if (c.model) metaParts.push(`Model: ${c.model}`);
  if (c.createdAt) metaParts.push(`Created: ${formatStamp(c.createdAt)}`);
  metaParts.push(`Exported: ${formatStamp(c.exportedAt)}`);
  metaParts.push(`${c.messages.length} messages`);

  const preamble = [
    '% Exported by Claude Vault',
    '% Tip: compile with XeLaTeX or LuaLaTeX for full Unicode/emoji coverage.',
    '\\documentclass[11pt]{article}',
    '\\ifdefined\\XeTeXversion',
    '  \\usepackage{fontspec}',
    '\\else\\ifdefined\\directlua',
    '  \\usepackage{fontspec}',
    '\\else',
    '  \\usepackage[utf8]{inputenc}',
    '  \\usepackage[T1]{fontenc}',
    '\\fi\\fi',
    '\\usepackage[margin=1in]{geometry}',
    '\\usepackage{amsmath,amssymb}',
    '\\usepackage{booktabs}',
    '\\usepackage{tabularx}',
    '\\usepackage{enumitem}',
    '\\usepackage{listings}',
    '\\usepackage[normalem]{ulem}',
    '\\usepackage{parskip}',
    '\\usepackage{xcolor}',
    '\\usepackage[colorlinks=true,urlcolor=teal,linkcolor=teal]{hyperref}',
    '\\definecolor{accent}{HTML}{0B5847}',
    `\\title{${texEscape(c.title)}}`,
    `\\author{${texEscape(c.model ?? 'Claude conversation')}}`,
    `\\date{${texEscape(formatStamp(c.createdAt ?? c.exportedAt) ?? '')}}`,
    '\\begin{document}',
    '\\maketitle',
    `\\noindent\\textit{${texEscape(metaParts.join(' --- '))}}`,
    '',
    '\\medskip\\noindent\\rule{\\linewidth}{0.5pt}',
  ];

  const turns = c.messages.map((m) => {
    const stamp = formatStamp(m.createdAt);
    const speaker = m.role === 'user' ? 'Human' : 'Claude';
    const heading = `${speaker}${stamp ? ` --- ${stamp}` : ''}`;
    return `\\section*{\\textcolor{accent}{${texEscape(heading)}}}\n\n${renderBlocks(parseMarkdown(m.markdown))}`;
  });

  return `${preamble.join('\n')}\n\n${turns.join('\n\n\\medskip\\noindent\\rule{\\linewidth}{0.3pt}\n\n')}\n\n\\end{document}\n`;
}
