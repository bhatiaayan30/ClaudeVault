// Articulated by Ayan Bhatia

/**
 * Text-free outline of a page: tags, ids/testids and class names only, never content.
 * Safe to paste into a bug report so selectors can be fixed without seeing the conversation.
 */
export function dumpSkeleton(root: Element, opts: { maxNodes?: number; maxDepth?: number } = {}): string {
  const maxNodes = opts.maxNodes ?? 600;
  const maxDepth = opts.maxDepth ?? 16;
  const lines: string[] = [];
  let count = 0;

  const walk = (el: Element, depth: number): void => {
    if (count >= maxNodes) return;
    count++;
    const attrs: string[] = [];
    for (const name of ['data-testid', 'data-is-streaming', 'role']) {
      const v = el.getAttribute(name);
      if (v !== null) attrs.push(`${name}="${v}"`);
    }
    const cls = (el.getAttribute('class') ?? '').split(/\s+/).filter(Boolean).slice(0, 12).join('.');
    const head = `${el.localName}${cls ? '.' + cls : ''}${attrs.length ? ` [${attrs.join(' ')}]` : ''}`;
    lines.push(`${'  '.repeat(depth)}${head}`);
    if (depth >= maxDepth || ['pre', 'table', 'svg', 'math'].includes(el.localName)) return;
    for (const child of Array.from(el.children)) walk(child, depth + 1);
  };

  walk(root, 0);
  if (count >= maxNodes) lines.push(`… truncated at ${maxNodes} nodes`);
  return lines.join('\n');
}
