// Articulated by Ayan Bhatia

/**
 * Declarative parser specs. Each spec describes how to find messages and metadata in one
 * generation of the Claude.ai DOM. Add a new spec (and bump `version`) when the UI changes
 * instead of editing an old one; see docs/reference/parsers.md.
 *
 * NOTE: selectors are best-effort from known Claude.ai markup and must be validated against
 * the live site. The diagnostics + page-structure dump exist to make that fast.
 */
export interface SelectorSpec {
  id: string;
  version: string;
  description: string;
  userMessage: string;
  assistantMessage: string;
  /** Candidate selectors for the conversation title, first non-empty wins. */
  title: string[];
  /** Candidate selectors for the displayed model name. */
  model: string[];
  /** Matches an assistant message that is still being generated. */
  streaming: string;
}

export const DOM_V1: SelectorSpec = {
  id: 'dom-v1',
  version: '1.0.0',
  description: 'data-testid user messages + font-claude-* assistant messages',
  userMessage: '[data-testid="user-message"]',
  assistantMessage: '.font-claude-response, .font-claude-message',
  title: ['[data-testid="chat-title-button"]'],
  model: ['[data-testid="model-selector-dropdown"]'],
  streaming: '[data-is-streaming="true"]',
};

/** Loose substring selectors. Used only when the strict spec matches nothing. */
export const DOM_HEURISTIC: SelectorSpec = {
  id: 'dom-heuristic',
  version: '1.0.0',
  description: 'substring match on font-user / font-claude classes and *message testids',
  userMessage: '[data-testid*="user-message"], [class*="font-user"]',
  assistantMessage: '[class*="font-claude"], [data-testid*="assistant-message"]',
  title: ['[data-testid*="chat-title"]', 'header h1'],
  model: ['[data-testid*="model-selector"]'],
  streaming: '[data-is-streaming="true"]',
};

/** Priority order: first spec that finds messages wins. */
export const PARSERS: SelectorSpec[] = [DOM_V1, DOM_HEURISTIC];
