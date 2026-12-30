// Articulated by Ayan Bhatia

import { ApiError, getJson, resolveOrgId, type ApiDeps } from './client';

export interface ConversationSummary {
  id: string;
  title: string;
  model?: string;
  createdAt?: string;
  updatedAt?: string;
  starred?: boolean;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const s = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);

/**
 * API CONTRACT: `GET /api/organizations/{org}/chat_conversations` returns an array of
 * `{ uuid, name, model, created_at, updated_at, is_starred }` (a wrapper object holding the array is tolerated).
 */
export function parseConversationList(json: unknown): ConversationSummary[] {
  const arr = Array.isArray(json)
    ? json
    : isObj(json)
      ? (['data', 'conversations', 'chat_conversations', 'items', 'results'].map((k) => json[k]).find(Array.isArray) as unknown[] | undefined) ?? []
      : [];
  return arr.flatMap((x): ConversationSummary[] =>
    isObj(x) && typeof x.uuid === 'string'
      ? [{ id: x.uuid, title: s(x.name)?.trim() || 'Untitled conversation', model: s(x.model), createdAt: s(x.created_at), updatedAt: s(x.updated_at), starred: x.is_starred === true }]
      : [],
  );
}

const ts = (iso?: string): number => {
  const t = Date.parse(iso ?? '');
  return Number.isFinite(t) ? t : -Infinity;
};

/** All conversations, newest first. Pages with limit/offset when the endpoint honours them, and stops when it does not. */
export async function fetchConversationList(deps: ApiDeps, opts: { pageSize?: number; maxPages?: number } = {}): Promise<ConversationSummary[]> {
  const org = await resolveOrgId(deps);
  const size = opts.pageSize ?? 200;
  const base = `/api/organizations/${org}/chat_conversations`;
  const seen = new Map<string, ConversationSummary>();
  for (let page = 0; page < (opts.maxPages ?? 100); page++) {
    let json: unknown;
    try {
      json = await getJson(deps, `${base}?limit=${size}&offset=${page * size}`);
    } catch (e) {
      if (page > 0 || !(e instanceof ApiError) || !e.status || e.status < 400 || e.status >= 500) throw e;
      json = await getJson(deps, base); // some deployments reject paging parameters
      parseConversationList(json).forEach((c) => seen.set(c.id, c));
      break;
    }
    const items = parseConversationList(json);
    let added = 0;
    for (const c of items) if (!seen.has(c.id)) { seen.set(c.id, c); added++; }
    if (items.length < size || added === 0) break;
  }
  return [...seen.values()].sort((a, b) => (ts(b.updatedAt) - ts(a.updatedAt)) || a.title.localeCompare(b.title));
}
