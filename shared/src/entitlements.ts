// Articulated by Ayan Bhatia

/**
 * Free/Pro seam. Every exporter and feature checks `isAllowed()` through a LicenseProvider, so
 * adding paid tiers later means writing one new provider, not touching feature code.
 *
 * All export formats, bulk export, the vault, the integrations and the usage gauge are free. The Pro entries below are PLACEHOLDERS for future features. Decide the real split before shipping a paid tier.
 * Gating is client-side and the code is open source, so treat it as a licensing nudge, not DRM.
 */
export type Tier = 'free' | 'pro';

export type FeatureId =
  | 'export.markdown' | 'export.context' | 'limits.tracker' | 'export.json' | 'export.txt' | 'export.html'
  | 'export.pdf' | 'export.docx' | 'export.csv' | 'export.rtf' | 'export.latex'
  | 'bulk.export' | 'templates' | 'redaction' | 'encryption' | 'backup.schedule'
  | 'ai.summaries' | 'ai.semantic-search' | 'integrations.obsidian' | 'integrations.notion' | 'integrations.rag' | 'vault' | 'graph.view';

export const FEATURE_TIERS: Record<FeatureId, Tier> = {
  'export.markdown': 'free',
  'export.context': 'free',
  'limits.tracker': 'free',
  'export.json': 'free',
  'export.txt': 'free',
  'export.html': 'free',
  'export.pdf': 'free',
  'export.docx': 'free',
  'export.csv': 'free',
  'export.rtf': 'free',
  'export.latex': 'free',
  'bulk.export': 'free',
  vault: 'free',
  'integrations.notion': 'free',
  'integrations.rag': 'free',
  templates: 'pro',
  redaction: 'pro',
  encryption: 'pro',
  'backup.schedule': 'pro',
  'ai.summaries': 'pro',
  'ai.semantic-search': 'pro',
  'integrations.obsidian': 'free',
  'graph.view': 'pro',
};

export interface License {
  tier: Tier;
  key?: string;
  /** ISO timestamp; absent means perpetual. */
  expiresAt?: string;
  source: 'default' | 'offline-signed' | 'server';
}

export interface LicenseProvider {
  getLicense(): Promise<License>;
}

/**
 * Default provider: everyone is on the free tier. A future provider can verify an offline
 * signed key with WebCrypto (keeps the extension local-first) or call a licensing server.
 */
export const freeLicenseProvider: LicenseProvider = {
  async getLicense() {
    return { tier: 'free', source: 'default' };
  },
};

export function isAllowed(feature: FeatureId, license: License, now: Date = new Date()): boolean {
  if (FEATURE_TIERS[feature] === 'free') return true;
  if (license.tier !== 'pro') return false;
  return !license.expiresAt || new Date(license.expiresAt) > now;
}

export class FeatureLockedError extends Error {
  constructor(public readonly feature: FeatureId) {
    super(`"${feature}" requires a Pro license.`);
    this.name = 'FeatureLockedError';
  }
}

export function assertAllowed(feature: FeatureId, license: License, now?: Date): void {
  if (!isAllowed(feature, license, now)) throw new FeatureLockedError(feature);
}
