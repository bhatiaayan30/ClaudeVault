// @vitest-environment node
// Articulated by Ayan Bhatia

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const readJson = (p: string) => JSON.parse(readFileSync(p, 'utf8')) as Record<string, unknown>;
const extRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const base = readJson(join(extRoot, 'manifest/base.json'));
const webkit = readJson(join(extRoot, 'manifest/webkit.json'));
const chromium = readJson(join(extRoot, 'manifest/chromium.json'));
const firefox = readJson(join(extRoot, 'manifest/firefox.json'));
const safari = readJson(join(extRoot, 'manifest/safari.json'));
const orion = readJson(join(extRoot, 'manifest/orion.json'));

function mergeManifest(target: 'chromium' | 'firefox' | 'safari' | 'orion'): Record<string, unknown> {
  const shared = target === 'safari' || target === 'orion' ? webkit : {};
  const patch = { chromium, firefox, safari, orion }[target];
  const merged: Record<string, unknown> = { ...base, ...shared, ...patch };
  const basePerms = (base.permissions as string[] | undefined) ?? [];
  const sharedPerms = (shared.permissions as string[] | undefined) ?? [];
  const patchPerms = (patch.permissions as string[] | undefined) ?? [];
  merged.permissions = [...new Set([...basePerms, ...sharedPerms, ...patchPerms])];
  return merged;
}

describe('cross-browser manifests (chromium, firefox, safari, orion)', () => {
  it('keeps the base description within the store limit and describes the main features', () => {
    const desc = String(base.description ?? '');
    expect(desc.length).toBeGreaterThan(20);
    expect(desc.length).toBeLessThanOrEqual(132);
    expect(desc).toContain('usage');
    expect(desc).toContain('tokens');
    expect(desc).toContain('vault');
  });

  it('locks exact least-privilege permissions and host_permissions for every target', () => {
    expect(mergeManifest('chromium').permissions).toEqual(['scripting', 'storage', 'sidePanel']);
    expect(mergeManifest('firefox').permissions).toEqual(['scripting', 'storage']);
    expect(mergeManifest('safari').permissions).toEqual(['scripting', 'storage']);
    expect(mergeManifest('orion').permissions).toEqual(['scripting', 'storage']);
    for (const target of ['chromium', 'firefox', 'safari', 'orion'] as const) {
      expect(mergeManifest(target).host_permissions).toEqual(['https://claude.ai/*']);
    }
  });

  it('provides a shared Chromium side panel for Chrome and Edge', () => {
    const merged = mergeManifest('chromium');
    expect(merged.minimum_chrome_version).toBe('114');
    expect(merged.minimum_edge_version).toBeUndefined();
    expect(merged.side_panel).toEqual({ default_path: 'popup.html?mode=panel' });
  });

  it('gives Firefox a valid non-placeholder Gecko ID, sidebar_action, theme_icons, and data_collection_permissions', () => {
    const merged = mergeManifest('firefox');
    const gecko = (merged.browser_specific_settings as { gecko: { id: string; strict_min_version: string; data_collection_permissions: { required: string[] } } }).gecko;
    expect(gecko.id).not.toContain('example.invalid');
    expect(gecko.id).toMatch(/^(\{[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\}|[^@\s]+@[^@\s]+\.[^@\s]+)$/i);
    // One Gecko floor covers both lint compatibility tables without opting into Android distribution.
    expect(gecko.strict_min_version).toBe('142.0');
    expect(merged.browser_specific_settings).not.toHaveProperty('gecko_android');
    expect(gecko.data_collection_permissions.required).toEqual(['none']);

    const sidebar = merged.sidebar_action as { default_panel: string; default_icon: Record<string, string> };
    expect(sidebar.default_panel).toBe('popup.html?mode=panel');

    const action = merged.action as { theme_icons: Array<{ light: string; dark: string; size: number }> };
    expect(action.theme_icons).toHaveLength(2);
    for (const ti of action.theme_icons) {
      expect(existsSync(join(extRoot, 'public', ti.light))).toBe(true);
      expect(existsSync(join(extRoot, 'public', ti.dark))).toBe(true);
    }
    for (const iconPath of Object.values(base.icons as Record<string, string>)) {
      expect(existsSync(join(extRoot, 'public', iconPath))).toBe(true);
    }
  });

  it('gives Safari and Orion clean merged MV3 manifests from shared webkit.json without world MAIN or panel keys', () => {
    for (const target of ['safari', 'orion'] as const) {
      const merged = mergeManifest(target);
      expect(merged.minimum_chrome_version).toBeUndefined();
      expect(merged.side_panel).toBeUndefined();
      expect(merged.sidebar_action).toBeUndefined();
      expect(merged.browser_specific_settings).toBeUndefined();
      const scripts = merged.content_scripts as Array<{ js: string[]; run_at: string; world?: string; matches: string[] }>;
      expect(scripts).toHaveLength(2);
      expect(scripts[0]).toEqual({ matches: ['https://claude.ai/*'], js: ['injector.js'], run_at: 'document_start' });
      expect(scripts[1]).toEqual({ matches: ['https://claude.ai/*'], js: ['content.js'], run_at: 'document_idle' });
      for (const s of scripts) expect(s.world).toBeUndefined();
      expect(merged.web_accessible_resources).toEqual([
        { resources: ['interceptor.js'], matches: ['https://claude.ai/*'] },
      ]);
    }
  });
});
