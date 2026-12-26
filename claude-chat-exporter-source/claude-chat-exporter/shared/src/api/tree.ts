// Articulated by Ayan Bhatia

import type { ApiConversation, ApiMessage } from './types';

/**
 * API CONTRACT: conversations are a tree. Each message has `uuid` + `parent_message_uuid`, and the
 * conversation names the active leaf in `current_leaf_message_uuid`. Walking leaf -> root yields the
 * branch the user currently sees; abandoned regenerations/edits are dropped.
 * Fallback (no usable leaf): every message sorted by `index`, then `created_at`.
 */
export function getOrderedMessages(data: ApiConversation): ApiMessage[] {
  const all = data.chat_messages ?? [];
  const byUuid = new Map(all.map((m) => [m.uuid, m]));

  const leaf = data.current_leaf_message_uuid;
  if (leaf && byUuid.has(leaf)) {
    const chain: ApiMessage[] = [];
    const visited = new Set<string>();
    let cur: ApiMessage | undefined = byUuid.get(leaf);
    while (cur && !visited.has(cur.uuid)) {
      visited.add(cur.uuid);
      chain.push(cur);
      cur = cur.parent_message_uuid ? byUuid.get(cur.parent_message_uuid) : undefined;
    }
    if (chain.length) return chain.reverse();
  }

  return [...all].sort(
    (a, b) =>
      (a.index ?? 0) - (b.index ?? 0) ||
      Date.parse(a.created_at ?? '') - Date.parse(b.created_at ?? '') || 0,
  );
}
