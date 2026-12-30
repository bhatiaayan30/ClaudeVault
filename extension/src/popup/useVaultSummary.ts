// Articulated by Ayan Bhatia

import { useCallback, useEffect, useState } from 'react';
import type { Conversation } from '@claude-vault/shared';
import { openVault, type VaultMeta } from '@claude-vault/shared/vault';

/** Lightweight popup view into IndexedDB vault metadata with on-demand read/save helpers. */
export function useVaultSummary() {
  const [metas, setMetas] = useState<VaultMeta[]>([]);
  const [loaded, setLoaded] = useState(false);

  const refreshVault = useCallback(async () => {
    if (typeof indexedDB === 'undefined') {
      setLoaded(true);
      return;
    }
    try {
      const vault = await openVault(indexedDB);
      try {
        setMetas(await vault.list());
      } finally {
        vault.close();
      }
    } catch {
      setMetas([]);
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- refreshVault awaits IndexedDB before updating state.
    void refreshVault();
    const onFocus = () => void refreshVault();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void refreshVault();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [refreshVault]);

  const getFromVault = useCallback(async (id: string): Promise<Conversation | null> => {
    if (typeof indexedDB === 'undefined') return null;
    const vault = await openVault(indexedDB);
    try {
      return (await vault.get(id))?.conversation ?? null;
    } finally {
      vault.close();
    }
  }, []);

  const saveToVault = useCallback(async (conversation: Conversation, syncMarker?: string): Promise<VaultMeta> => {
    const vault = await openVault(indexedDB);
    let saved: VaultMeta;
    try {
      saved = await vault.put(conversation, new Date(), syncMarker);
    } finally {
      vault.close();
    }
    await refreshVault();
    return saved;
  }, [refreshVault]);

  return { metas, loaded, refreshVault, getFromVault, saveToVault };
}
