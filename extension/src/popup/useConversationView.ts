import { useCallback, useEffect, useRef, useState } from 'react';
import type { ParseResult } from '@claude-vault/shared';
import browser from 'webextension-polyfill';
import { loadSettings } from '../lib/storage';
import { isClaudeUrl, requestFromTab, targetTab } from '../lib/messaging';

export type ConversationView =
  | { kind: 'loading' | 'wrong-site' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; tabId: number; result: ParseResult };

const errorMessage = (error: unknown) => error instanceof Error ? error.message : String(error);

export function useConversationView(notify: (message: string) => void) {
  const [view, setView] = useState<ConversationView>({ kind: 'loading' });
  const [tabId, setTabId] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const loadVersion = useRef(0);
  const usageVersion = useRef(0);

  const refreshUsage = useCallback(async (tab: number, quiet = false) => {
    const version = ++usageVersion.current;
    setRefreshing(true);
    try {
      if (!(await loadSettings()).limitTracking || version !== usageVersion.current) return;
      const result = await requestFromTab<{ updated: boolean }>(tab, { type: 'CCE_FETCH_USAGE' });
      if (version === usageVersion.current && !quiet && !result.updated) {
        notify('Claude did not report account percentages.');
      }
    } catch (error) {
      if (version === usageVersion.current && !quiet) notify('Could not refresh usage: ' + errorMessage(error));
    } finally {
      if (version === usageVersion.current) setRefreshing(false);
    }
  }, [notify]);

  const load = useCallback(async () => {
    const version = ++loadVersion.current;
    try {
      const tab = await targetTab();
      if (version !== loadVersion.current) return;
      if (!tab?.id || !isClaudeUrl(tab.url)) {
        ++usageVersion.current;
        setRefreshing(false);
        setTabId(null);
        setView({ kind: 'wrong-site' });
        return;
      }
      setTabId(tab.id);
      void refreshUsage(tab.id, true);
      const result = await requestFromTab<ParseResult>(tab.id, { type: 'CCE_LOAD' });
      if (version === loadVersion.current) setView({ kind: 'ready', tabId: tab.id, result });
    } catch (error) {
      if (version === loadVersion.current) setView({ kind: 'error', message: errorMessage(error) });
    }
  }, [refreshUsage]);

  const reload = useCallback(() => {
    setView({ kind: 'loading' });
    void load();
  }, [load]);

  const invalidate = useCallback(() => {
    ++loadVersion.current;
    ++usageVersion.current;
  }, []);

  useEffect(() => {
    // Ignore responses from an earlier tab after a newer load has started.
    // oxlint-disable-next-line react/set-state-in-effect -- load awaits the browser tab query before updating state.
    void load();
    const params = new URLSearchParams(location.search);
    let debounce: number | undefined;
    const schedule = () => {
      window.clearTimeout(debounce);
      debounce = window.setTimeout(reload, 180);
    };
    const onActivated = () => schedule();
    const onUpdated = (_id: number, info: { status?: string; url?: string }, tab?: { active?: boolean }) => {
      if (tab?.active && (info.url || info.status === 'complete')) schedule();
    };
    const panel = params.get('mode') === 'panel' && params.get('tab') !== 'claude';
    if (panel) {
      browser.tabs.onActivated.addListener(onActivated);
      browser.tabs.onUpdated.addListener(onUpdated);
    }
    return () => {
      invalidate();
      window.clearTimeout(debounce);
      if (panel) {
        browser.tabs.onActivated.removeListener(onActivated);
        browser.tabs.onUpdated.removeListener(onUpdated);
      }
    };
  }, [invalidate, load, reload]);

  return { view, tabId, refreshing, refreshUsage, reload };
}
