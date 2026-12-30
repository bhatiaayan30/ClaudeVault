// Articulated by Ayan Bhatia

import { ApiError, conversationIdFromUrl, fetchConversation, fetchUsage, getJson, orgIdFromCookie, resolveOrgId } from '../api/client';
import { parseConversationList } from '../api/list';
import { conversationFromApi } from '../api/conversation';
import { parseConversation } from '../parsers/parse-conversation';
import type { PageEnv } from '../page/load-conversation';
import { shapeOf, type Shape } from './shape';
import { validateConversation, validateUsage } from './validate';

export type CheckStatus = 'pass' | 'warn' | 'fail' | 'skip';

export interface Check {
  id: string;
  label: string;
  status: CheckStatus;
  detail: string;
}

export interface SelfTestResult {
  checks: Check[];
  /** Structure only (no text): paste into a bug report. */
  shapes: Record<string, Shape>;
}

const msg = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/**
 * Probe the live claude.ai session and report, item by item, whether it matches what this tool relies on.
 * Nothing here changes anything; it reads the same endpoints an export does.
 */
export async function selfTestApi(env: PageEnv): Promise<SelfTestResult> {
  const checks: Check[] = [];
  const shapes: Record<string, Shape> = {};
  const add = (id: string, label: string, status: CheckStatus, detail: string): void => void checks.push({ id, label, status, detail });
  const deps = { fetch: env.fetch, cookie: env.document.cookie, origin: env.location.origin };
  const convId = conversationIdFromUrl(env.location.href);

  add('page', 'On a conversation page', convId ? 'pass' : 'warn', convId ? 'Found a conversation id in the address.' : 'Open a chat to test conversation export; the other checks still run.');

  try {
    const org = await resolveOrgId(deps);
    if (orgIdFromCookie(deps.cookie) === org) {
      add('org', 'Organization found', 'pass', 'From the lastActiveOrg cookie.');
    } else {
      const orgs = await getJson(deps, '/api/organizations').catch(() => []);
      const many = Array.isArray(orgs) && orgs.filter((o) => (o as { uuid?: unknown })?.uuid).length > 1;
      add('org', 'Organization found', many ? 'warn' : 'pass', many ? 'From /api/organizations. You belong to several organizations and the first chat-capable one was picked; if lists or exports look empty, make sure the right one is active in claude.ai.' : 'From /api/organizations (the cookie was not readable).');
    }
  } catch (e) {
    add('org', 'Organization found', 'fail', msg(e));
  }

  if (!convId) {
    add('conversation', 'Conversation data matches expectations', 'skip', 'No chat open.');
    add('render', 'Conversation renders to Markdown', 'skip', 'No chat open.');
  } else {
    try {
      const data = await fetchConversation(deps, convId);
      shapes.conversation = shapeOf(data);
      const { issues, stats } = validateConversation(data);
      const fail = issues.find((i) => i.level === 'fail');
      const info = `${stats.messages} messages${stats.onBranch !== null ? `, ${stats.onBranch} on the active branch` : ''}; block types: ${stats.blockTypes.join(', ') || 'none'}; tools: ${stats.tools.join(', ') || 'none'}.`;
      add('conversation', 'Conversation data matches expectations', fail ? 'fail' : issues.length ? 'warn' : 'pass', issues.length ? `${issues.map((i) => i.message).join(' ')} (${info})` : info);
      try {
        const { conversation, diagnostics } = conversationFromApi(data, { url: env.location.href });
        add('render', 'Conversation renders to Markdown', conversation.messages.length === 0 ? 'fail' : diagnostics.warnings.length ? 'warn' : 'pass',
          conversation.messages.length === 0 ? 'Rendering produced no messages.' : `${conversation.messages.length} messages rendered${diagnostics.warnings.length ? `; ${diagnostics.warnings.join(' ')}` : '.'}`);
      } catch (e) {
        add('render', 'Conversation renders to Markdown', 'fail', msg(e));
      }
    } catch (e) {
      add('conversation', 'Conversation data matches expectations', 'fail', e instanceof ApiError && e.status ? `${e.message} Claude may have changed or moved this endpoint.` : msg(e));
      add('render', 'Conversation renders to Markdown', 'skip', 'No conversation data.');
    }
  }

  try {
    const json = await fetchUsage(deps);
    shapes.usage = shapeOf(json);
    const u = validateUsage(json);
    add('usage', 'Usage endpoint readable', u.state === 'values' ? 'pass' : u.state === 'empty' ? 'skip' : 'warn',
      u.state === 'empty' ? `${u.detail} Local message counts are available when this browser observes sends.` : u.detail);
  } catch (e) {
    add('usage', 'Usage endpoint readable', 'warn', `${msg(e)} The gauge will rely on data seen while you chat.`);
  }

  try {
    const org = await resolveOrgId(deps);
    const base = `/api/organizations/${org}/chat_conversations`;
    let raw: unknown;
    try {
      raw = await getJson(deps, `${base}?limit=3&offset=0`);
    } catch {
      raw = await getJson(deps, base);
    }
    shapes.list = shapeOf(Array.isArray(raw) ? raw.slice(0, 3) : raw);
    const items = parseConversationList(raw);
    const noDate = items.filter((c) => !c.updatedAt).length;
    add('list', 'Conversation list readable (bulk export)', items.length === 0 ? 'warn' : noDate ? 'warn' : 'pass',
      items.length === 0 ? 'The list came back empty or in a shape this tool does not recognise.' : noDate ? `${noDate} of ${items.length} entries have no "updated_at", so "only changed" sync cannot tell what changed.` : `${items.length}${items.length >= 3 ? '+' : ''} conversations found with titles and dates.`);
  } catch (e) {
    add('list', 'Conversation list readable (bulk export)', 'fail', msg(e));
  }

  try {
    const dom = parseConversation(env.document, { url: env.location.href });
    add('dom', 'Page reader (fallback)', convId && dom.conversation.messages.length === 0 ? 'warn' : 'pass',
      `${dom.conversation.messages.length} messages found in the page${convId && !dom.conversation.messages.length ? '; only matters if the API route fails' : ''}.`);
  } catch (e) {
    add('dom', 'Page reader (fallback)', 'warn', msg(e));
  }
  return { checks, shapes };
}

export function summarizeChecks(checks: Check[]): Record<CheckStatus, number> {
  const out: Record<CheckStatus, number> = { pass: 0, warn: 0, fail: 0, skip: 0 };
  for (const c of checks) out[c.status]++;
  return out;
}
