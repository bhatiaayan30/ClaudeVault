// Articulated by Ayan Bhatia

import { estimateTokens, extractCodeBlocks, extractLinks } from '../markdown-utils';
import { SCHEMA_VERSION, classifyCompleteness, type Conversation, type Diagnostics, type Message, type ParseResult } from '../types';
import { foldArtifacts } from './artifacts';
import { renderMessage, type RenderOptions } from './renderer';
import { getOrderedMessages } from './tree';
import type { ApiConversation } from './types';

export const API_PARSER_ID = 'api-v1';
export const API_PARSER_VERSION = '1.0.0';

export interface FromApiOptions extends RenderOptions {
  url: string;
  now?: Date;
}

/** Turn Claude's conversation JSON into our `Conversation` (active branch only). */
export function conversationFromApi(data: ApiConversation, opts: FromApiOptions): ParseResult {
  const ordered = getOrderedMessages(data);
  const fold = foldArtifacts(ordered);
  const warnings = [...fold.warnings];

  const messages: Message[] = [];
  ordered.forEach((msg, pos) => {
    const role = msg.sender === 'human' ? 'user' : msg.sender === 'assistant' ? 'assistant' : null;
    if (!role) {
      warnings.push(`Skipped a message from unknown sender "${msg.sender}".`);
      return;
    }
    let origin = 'https://claude.ai';
    try { origin = new URL(opts.url).origin; } catch { /* default */ }
    const { markdown, artifacts, attachments } = renderMessage(msg, pos, fold, { ...opts, origin });
    if (!markdown) return; // empty after filtering: no blank "## Claude" headers
    messages.push({
      index: messages.length,
      role,
      markdown,
      codeBlocks: extractCodeBlocks(markdown),
      artifacts,
      links: extractLinks(markdown),
      ...(attachments.length ? { attachments } : {}),
      tokenEstimate: estimateTokens(markdown),
      createdAt: msg.created_at,
    });
  });

  if (!messages.length) warnings.push('No messages found.');

  const conversation: Conversation = {
    schemaVersion: SCHEMA_VERSION,
    id: data.uuid,
    title: data.name?.trim() || 'Untitled conversation',
    url: opts.url,
    model: data.model || undefined,
    createdAt: data.created_at,
    updatedAt: data.updated_at,
    exportedAt: (opts.now ?? new Date()).toISOString(),
    messages,
    tokenEstimate: messages.reduce((n, m) => n + m.tokenEstimate, 0),
    source: { kind: 'api', parserId: API_PARSER_ID, parserVersion: API_PARSER_VERSION },
  };

  const baseDiag = {
    source: 'api' as const,
    parserId: API_PARSER_ID,
    parserVersion: API_PARSER_VERSION,
    pageUrl: opts.url.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '<id>').replace(/[?#].*$/, ''),
    messageCount: messages.length,
    userCount: messages.filter((m) => m.role === 'user').length,
    assistantCount: messages.filter((m) => m.role === 'assistant').length,
    emptyMessages: 0,
    tokenEstimate: conversation.tokenEstimate,
    tried: [],
    warnings,
  };
  const diagnostics: Diagnostics = { ...baseDiag, ...classifyCompleteness(baseDiag) };
  return { conversation, diagnostics };
}
