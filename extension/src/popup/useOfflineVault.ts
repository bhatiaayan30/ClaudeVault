// Articulated by Ayan Bhatia

import { useEffect, useState } from 'react';
import type { Conversation } from '@claude-vault/shared';
import type { VaultMeta } from '@claude-vault/shared/vault';

const errMsg = (e: unknown) => e instanceof Error ? e.message : String(e);

/** Tracks the selected saved Vault conversation when the popup is opened off claude.ai. */
export function useOfflineVault(
  enabled: boolean,
  vaultMetas: VaultMeta[],
  getFromVault: (id: string) => Promise<Conversation | null>,
) {
  const [chosenVaultId, setChosenVaultId] = useState<string | null>(null);
  const [vaultConvState, setVaultConvState] = useState<{ id: string; conv: Conversation | null; error: string } | null>(null);

  const selectedVaultMeta = enabled
    ? (vaultMetas.find((m) => m.id === chosenVaultId) ?? vaultMetas[0] ?? null)
    : null;
  const selectedVaultId = selectedVaultMeta?.id ?? null;

  useEffect(() => {
    if (!selectedVaultId) return;
    let cancelled = false;
    void getFromVault(selectedVaultId)
      .then((conv) => {
        if (!cancelled) {
          setVaultConvState({ id: selectedVaultId, conv, error: conv ? '' : 'Could not load this saved chat.' });
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) setVaultConvState({ id: selectedVaultId, conv: null, error: errMsg(error) });
      });
    return () => { cancelled = true; };
  }, [selectedVaultId, getFromVault]);

  return {
    selectedVaultMeta,
    selectedVaultId,
    setChosenVaultId,
    offlineConv: selectedVaultId && vaultConvState?.id === selectedVaultId ? vaultConvState.conv : null,
    offlineError: selectedVaultId && vaultConvState?.id === selectedVaultId ? vaultConvState.error : '',
  };
}
