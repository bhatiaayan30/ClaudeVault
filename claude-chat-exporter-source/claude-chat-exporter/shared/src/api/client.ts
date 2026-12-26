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
  constructor(message: string, public readonly status?: number) {
    super(message);
    this.name = 'ApiError';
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
  if (!res.ok) throw new ApiError(`Could not fetch conversation data (HTTP ${res.status}).`, res.status);
  try {
    return await res.json();
  } catch {
    throw new ApiError('Claude returned something that is not JSON.', res.status);
  }
}

/** `lastActiveOrg` cookie first; otherwise ask the organizations endpoint and prefer a chat-capable org. */
export async function resolveOrgId(deps: ApiDeps): Promise<string> {
  const fromCookie = orgIdFromCookie(deps.cookie);
  if (fromCookie) return fromCookie;
  const orgs = await getJson(deps, '/api/organizations');
  if (!Array.isArray(orgs) || !orgs.length) throw new ApiError('No Claude organization found for this session.');
  const list = orgs as Array<{ uuid?: string; capabilities?: string[] }>;
  const pick = list.find((o) => o.uuid && o.capabilities?.includes('chat')) ?? list.find((o) => o.uuid);
  if (!pick?.uuid) throw new ApiError('No Claude organization found for this session.');
  return pick.uuid;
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

/** The JSON behind claude.ai's usage settings page. Undocumented; see docs/api-contract.md. */
export async function fetchUsage(deps: ApiDeps): Promise<unknown> {
  const org = await resolveOrgId(deps);
  return getJson(deps, `/api/organizations/${org}/usage`);
}
