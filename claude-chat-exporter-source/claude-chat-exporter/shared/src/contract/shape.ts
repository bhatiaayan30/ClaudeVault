// Articulated by Ayan Bhatia

/**
 * Privacy-safe "shape fingerprint" of a JSON value: keys and types only. String values are never included, except
 * a short whitelist of enum-like fields (sender, block type, tool name, stop reason...) that carry no user content.
 * Safe to paste into a bug report: it contains no conversation text, titles, ids or file names.
 */
export type Shape = string | { [key: string]: Shape } | { $array: number; $items: Shape[] };

const ENUM_KEYS = new Set(['sender', 'stop_reason', 'type', 'command', 'file_kind', 'status', 'model', 'role', 'rendering_mode']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const MAX_KEYS = 60;
const MAX_VARIANTS = 6;
const MAX_DEPTH = 8;

function keepString(key: string | undefined, parent: Record<string, unknown> | undefined): boolean {
  if (!key) return false;
  if (key === 'name') return parent?.type === 'tool_use'; // a tool's name, not the conversation title
  return ENUM_KEYS.has(key);
}

export function shapeOf(v: unknown, key?: string, parent?: Record<string, unknown>, depth = 0): Shape {
  if (v === null) return 'null';
  if (v === undefined) return 'undefined';
  if (typeof v === 'number') return Number.isInteger(v) ? 'integer' : 'number';
  if (typeof v === 'boolean') return 'boolean';
  if (typeof v === 'string') {
    if (keepString(key, parent)) return `=${v.slice(0, 40)}`;
    return UUID.test(v) ? 'string:uuid' : ISO.test(v) ? 'string:iso-date' : v === '' ? 'string:empty' : 'string';
  }
  if (depth >= MAX_DEPTH) return '…';
  if (Array.isArray(v)) {
    const variants = new Map<string, Shape>();
    for (const item of v.slice(0, 60)) {
      const s = shapeOf(item, undefined, undefined, depth + 1);
      variants.set(JSON.stringify(s), s);
      if (variants.size >= MAX_VARIANTS) break;
    }
    return { $array: v.length, $items: [...variants.values()] };
  }
  if (typeof v === 'object') {
    const obj = v as Record<string, unknown>;
    const out: Record<string, Shape> = {};
    for (const k of Object.keys(obj).sort().slice(0, MAX_KEYS)) {
      out[UUID.test(k) ? '<uuid>' : k] = shapeOf(obj[k], k, obj, depth + 1);
    }
    return out;
  }
  return typeof v;
}
