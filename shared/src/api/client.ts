// Articulated by Ayan Bhatia

import type { ApiConversation } from './types';

/** Everything the client needs from the environment, so it can be tested and reused in a CLI. */
export interface ApiDeps {
  fetch: typeof fetch;
  /** Value of `document.cookie` (may be empty if the cookie is HttpOnly). */
  cookie: string;
  origin: string;
}

export class ApiError extends Error {
  constructor(message: string, public readonly status?: number, public readonly retryAfterMs?: number) {
    super(message);
    this.name = 'ApiError';
  }
}

/** Parse a Retry-After header (seconds or HTTP date) into milliseconds from `now`. */
export function parseRetryAfterMs(header: string | null, now = Date.now()): number | undefined {
  if (!header) return undefined;
  const trimmed = header.trim();
  if (!trimmed) return undefined;
  const secs = Number(trimmed);
  if (Number.isFinite(secs) && secs >= 0) return secs * 1000;
  const at = Date.parse(trimmed);
  if (Number.isFinite(at) && at > now) return at - now;
  return undefined;
}

const orgCache = new WeakMap<typeof fetch, Map<string, string>>();
const orgInFlight = new WeakMap<typeof fetch, Map<string, Promise<string>>>();

function bucketFor<T>(wm: WeakMap<typeof fetch, Map<string, T>>, fn: typeof fetch): Map<string, T> {
  let m = wm.get(fn);
  if (!m) { m = new Map(); wm.set(fn, m); }
  return m;
}

/** Clear cached organization IDs for a given fetch implementation. */
export function clearOrgCache(fn?: typeof fetch, origin?: string): void {
  if (!fn) return;
  if (origin) {
    orgCache.get(fn)?.delete(origin);
    orgInFlight.get(fn)?.delete(origin);
  } else {
    orgCache.delete(fn);
    orgInFlight.delete(fn);
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function conversationIdFromUrl(url: string): string | null {
  return /\/chat\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:[/?#]|$)/i.exec(url)?.[1] ?? null;
}

export function orgIdFromCookie(cookie: string): string | null {
  const raw = /(?:^|;\s*)lastActiveOrg=([^;]+)/.exec(cookie)?.[1];
  if (!raw) return null;
  try {
    const v = decodeURIComponent(raw);
    return UUID.test(v) ? v : null;
  } catch {
    return null;
  }
}

export async function getJson(deps: ApiDeps, path: string): Promise<unknown> {
  let res: Response;
  try {
    res = await deps.fetch(`${deps.origin}${path}`, {
      method: 'GET',
      credentials: 'include',
      headers: { Accept: 'application/json' },
    });
  } catch (e) {
    throw new ApiError(`Network error: ${e instanceof Error ? e.message : String(e)}`);
  }
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) orgCache.get(deps.fetch)?.delete(deps.origin);
    throw new ApiError(
      `Could not fetch conversation data (HTTP ${res.status}).`,
      res.status,
      parseRetryAfterMs(res.headers?.get?.('retry-after') ?? null),
    );
  }
  try {
    return await res.json();
  } catch {
    throw new ApiError('Claude returned something that is not JSON.', res.status);
  }
}

/** `lastActiveOrg` cookie first; otherwise ask `/api/organizations` once per origin per fetch client. */
export async function resolveOrgId(deps: ApiDeps): Promise<string> {
  const cache = bucketFor(orgCache, deps.fetch);
  const inflight = bucketFor(orgInFlight, deps.fetch);
  const fromCookie = orgIdFromCookie(deps.cookie);
  if (fromCookie) {
    cache.set(deps.origin, fromCookie);
    return fromCookie;
  }
  const cached = cache.get(deps.origin);
  if (cached) return cached;
  const pending = inflight.get(deps.origin);
  if (pending) return pending;
  const lookup = (async () => {
    try {
      const orgs = await getJson(deps, '/api/organizations');
      if (!Array.isArray(orgs) || !orgs.length) throw new ApiError('No Claude organization found for this session.');
      const list = orgs as Array<{ uuid?: string; capabilities?: string[] }>;
      const pick = list.find((o) => o.uuid && o.capabilities?.includes('chat')) ?? list.find((o) => o.uuid);
      if (!pick?.uuid) throw new ApiError('No Claude organization found for this session.');
      cache.set(deps.origin, pick.uuid);
      return pick.uuid;
    } finally {
      inflight.delete(deps.origin);
    }
  })();
  inflight.set(deps.origin, lookup);
  return lookup;
}

export async function fetchConversation(deps: ApiDeps, conversationId: string): Promise<ApiConversation> {
  const org = await resolveOrgId(deps);
  const data = await getJson(
    deps,
    `/api/organizations/${org}/chat_conversations/${conversationId}?tree=true&rendering_mode=messages&render_all_tools=true`,
  );
  const conv = data as ApiConversation | null;
  if (!conv || typeof conv !== 'object' || !Array.isArray(conv.chat_messages)) {
    throw new ApiError('Unexpected conversation format (no chat_messages).');
  }
  return conv;
}

/** The JSON behind claude.ai's usage settings page. Undocumented; see docs/reference/api-contract.md. */
export async function fetchUsage(deps: ApiDeps): Promise<unknown> {
  const org = await resolveOrgId(deps);
  return getJson(deps, `/api/organizations/${org}/usage`);
}
