// Articulated by Ayan Bhatia

import { ApiError, conversationIdFromUrl, fetchConversation } from '../api/client';
import { conversationFromApi } from '../api/conversation';
import { validateConversation } from '../contract/validate';
import { parseConversation } from '../parsers/parse-conversation';
import { classifyCompleteness, type ParseResult } from '../types';

/** What the loader needs from the page. Pass `window` pieces explicitly so this stays testable. */
export interface PageEnv {
  document: Document;
  location: { href: string; origin: string };
  fetch: typeof fetch;
}

/** An error whose message is safe to show to the user as-is. */
export class ExportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ExportError';
  }
}

export interface LoadOptions {
  includeThinking?: boolean;
  now?: Date;
}

/**
 * Read the open conversation. Primary path: Claude's JSON API (full history, active branch, artifacts).
 * If that fails or comes back empty, fall back to parsing the page, and say so in the diagnostics.
 */
export async function loadConversation(env: PageEnv, opts: LoadOptions = {}): Promise<ParseResult> {
  const url = env.location.href;
  const id = conversationIdFromUrl(url);
  if (!id) throw new ExportError('Open a Claude conversation before exporting.');

  let apiError: string;
  try {
    const data = await fetchConversation(
      { fetch: env.fetch, cookie: env.document.cookie, origin: env.location.origin },
      id,
    );
    const result = conversationFromApi(data, { url, now: opts.now, includeThinking: opts.includeThinking });
    if (result.conversation.messages.length) {
      // Contract Guard: say so when Claude's data stops looking the way this tool expects.
      for (const i of validateConversation(data).issues) result.diagnostics.warnings.push(`Claude's data format may have changed: ${i.message}`);
      Object.assign(result.diagnostics, classifyCompleteness(result.diagnostics));
      return result;
    }
    apiError = 'the API returned no messages';
  } catch (e) {
    apiError = e instanceof ApiError || e instanceof Error ? e.message : String(e);
  }

  const dom = parseConversation(env.document, { url, now: opts.now });
  dom.diagnostics.source = 'dom-fallback';
  dom.diagnostics.apiError = apiError;
  dom.diagnostics.warnings.unshift(
    `Could not read the conversation from Claude's API (${apiError}). Used the page instead: only messages loaded in the page are included, and there are no timestamps or artifact contents.`,
  );
  Object.assign(dom.diagnostics, classifyCompleteness(dom.diagnostics));
  return dom;
}
