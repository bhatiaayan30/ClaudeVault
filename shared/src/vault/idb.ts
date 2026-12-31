// Articulated by Ayan Bhatia

import { TOKEN_ESTIMATE_VERSION } from '../markdown-utils';
import type { Conversation } from '../types';
import type { BulkJobRecord, SearchMetaRecord, Vault, VaultMeta, VaultRecord } from './types';
import { buildSearchMeta, refreshTokenEstimates, vaultId } from './utils';

export type { BulkJobFailure, BulkJobRecord, SearchMetaRecord, Vault, VaultMeta, VaultPutEntry, VaultRecord } from './types';
export { needsSync, sameInstant, tokenizeForIndex, vaultId } from './utils';

const DB_VERSION = 2;
const META = 'meta';
const CONVS = 'convs';
const SEARCH_META = 'searchMeta';
const SEARCH_INDEX = 'searchIndex';
const JOBS = 'jobs';

const done = <T,>(r: IDBRequest<T>): Promise<T> => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const finish = (t: IDBTransaction): Promise<void> => new Promise((res, rej) => { t.oncomplete = () => res(); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });

function addTokens(map: Map<string, Set<string>>, id: string, tokens: string[]): void {
  for (const tok of tokens) {
    let set = map.get(tok);
    if (!set) { set = new Set(); map.set(tok, set); }
    set.add(id);
  }
}

async function applyPostingDelta(indexStore: IDBObjectStore, removals: Map<string, Set<string>>, additions: Map<string, Set<string>>): Promise<void> {
  const touched = new Set<string>([...removals.keys(), ...additions.keys()]);
  if (!touched.size) return;
  await Promise.all([...touched].map(async (token) => {
    const existing = (await done(indexStore.get(token))) as { token: string; ids: string[] } | undefined;
    const idSet = new Set<string>(existing?.ids ?? []);
    const rem = removals.get(token);
    if (rem) for (const id of rem) idSet.delete(id);
    const add = additions.get(token);
    if (add) for (const id of add) idSet.add(id);
    if (idSet.size) indexStore.put({ token, ids: [...idSet] });
    else if (existing) indexStore.delete(token);
  }));
}

function ensureStores(db: IDBDatabase): void {
  if (!db.objectStoreNames.contains(META)) {
    db.createObjectStore(META, { keyPath: 'id' }).createIndex('updatedAt', 'updatedAt');
  }
  if (!db.objectStoreNames.contains(CONVS)) db.createObjectStore(CONVS, { keyPath: 'id' });
  if (!db.objectStoreNames.contains(SEARCH_META)) db.createObjectStore(SEARCH_META, { keyPath: 'id' });
  if (!db.objectStoreNames.contains(SEARCH_INDEX)) db.createObjectStore(SEARCH_INDEX, { keyPath: 'token' });
  if (!db.objectStoreNames.contains(JOBS)) db.createObjectStore(JOBS, { keyPath: 'id' });
}

export function openVault(factory: IDBFactory, name = 'cce-vault'): Promise<Vault> {
  return new Promise((resolve, reject) => {
    const open = factory.open(name, DB_VERSION);
    open.onupgradeneeded = () => ensureStores(open.result);
    open.onblocked = () => reject(new Error('Storage upgrade is blocked. Close other Vault tabs and reload.'));
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      db.onversionchange = () => db.close();

      const vault: Vault = {
        async put(c, now = new Date(), syncMarker) {
          const [meta] = await vault.putMany([{ conversation: c, savedAt: now.toISOString(), syncMarker }], now);
          return meta;
        },
        async putMany(entries, now = new Date(), checkpoint) {
          if (!entries.length) return [];
          const prepared = entries.map((e) => {
            const c = refreshTokenEstimates(e.conversation);
            const id = vaultId(c);
            const meta: VaultMeta = {
              id,
              syncMarker: e.syncMarker,
              title: c.title,
              model: c.model,
              createdAt: c.createdAt,
              updatedAt: c.updatedAt,
              savedAt: e.savedAt ?? now.toISOString(),
              messageCount: c.messages.length,
              tokenEstimate: c.tokenEstimate,
              tokenEstimateVersion: TOKEN_ESTIMATE_VERSION,
            };
            return { id, c, meta, sMeta: buildSearchMeta(id, c) };
          });

          const stores = [META, CONVS, SEARCH_META, SEARCH_INDEX];
          if (checkpoint) stores.push(JOBS);
          const t = db.transaction(stores, 'readwrite');
          const metaStore = t.objectStore(META);
          const convStore = t.objectStore(CONVS);
          const sMetaStore = t.objectStore(SEARCH_META);
          const idxStore = t.objectStore(SEARCH_INDEX);

          const committed = finish(t);
          try {
            const prevSearchMetas = await Promise.all(
              prepared.map((p) => done(sMetaStore.get(p.id)) as Promise<SearchMetaRecord | undefined>),
            );

            const removals = new Map<string, Set<string>>();
            const additions = new Map<string, Set<string>>();
            const metas: VaultMeta[] = [];

            prepared.forEach((p, i) => {
              const prev = prevSearchMetas[i];
              if (prev) addTokens(removals, p.id, prev.tokens);
              addTokens(additions, p.id, p.sMeta.tokens);
              metaStore.put(p.meta);
              convStore.put({ id: p.id, conversation: p.c });
              sMetaStore.put(p.sMeta);
              metas.push(p.meta);
            });

            if (checkpoint) t.objectStore(JOBS).put(checkpoint);
            await applyPostingDelta(idxStore, removals, additions);
            await committed;
            return metas;
          } catch (error) {
            // Synchronous put() errors do not automatically roll back earlier requests.
            try { t.abort(); } catch { /* already aborted */ }
            await committed.catch(() => undefined);
            throw error;
          }
        },
        async get(id) {
          const t = db.transaction([META, CONVS], 'readonly');
          const [meta, conv] = await Promise.all([
            done(t.objectStore(META).get(id)) as Promise<VaultMeta | undefined>,
            done(t.objectStore(CONVS).get(id)) as Promise<{ conversation: Conversation } | undefined>,
          ]);
          return meta && conv ? { ...meta, conversation: conv.conversation } : undefined;
        },
        async getMany(ids) {
          if (!ids.length) return [];
          const t = db.transaction([META, CONVS], 'readonly');
          const metaStore = t.objectStore(META);
          const convStore = t.objectStore(CONVS);
          const rows = await Promise.all(ids.map(async (id) => {
            const [meta, conv] = await Promise.all([
              done(metaStore.get(id)) as Promise<VaultMeta | undefined>,
              done(convStore.get(id)) as Promise<{ conversation: Conversation } | undefined>,
            ]);
            return meta && conv ? { ...meta, conversation: conv.conversation } : undefined;
          }));
          return rows.filter((r): r is VaultRecord => r !== undefined);
        },
        async delete(id) {
          await vault.deleteMany([id]);
        },
        async deleteMany(ids) {
          if (!ids.length) return;
          const t = db.transaction([META, CONVS, SEARCH_META, SEARCH_INDEX], 'readwrite');
          const metaStore = t.objectStore(META);
          const convStore = t.objectStore(CONVS);
          const sMetaStore = t.objectStore(SEARCH_META);
          const idxStore = t.objectStore(SEARCH_INDEX);

          const prevs = await Promise.all(ids.map((id) => done(sMetaStore.get(id)) as Promise<SearchMetaRecord | undefined>));
          const removals = new Map<string, Set<string>>();
          ids.forEach((id, i) => {
            const prev = prevs[i];
            if (prev) addTokens(removals, id, prev.tokens);
            metaStore.delete(id);
            convStore.delete(id);
            sMetaStore.delete(id);
          });
          await applyPostingDelta(idxStore, removals, new Map());
          await finish(t);
        },
        async clear() {
          const stores = [META, CONVS, SEARCH_META, SEARCH_INDEX, JOBS];
          const t = db.transaction(stores, 'readwrite');
          for (const store of stores) t.objectStore(store).clear();
          await finish(t);
        },
        async list() {
          const metas = (await done(db.transaction(META, 'readonly').objectStore(META).getAll())) as VaultMeta[];
          return metas.sort((a, b) => Date.parse(b.updatedAt ?? b.savedAt) - Date.parse(a.updatedAt ?? a.savedAt) || a.title.localeCompare(b.title));
        },
        async listSearchMeta() {
          return (await done(db.transaction(SEARCH_META, 'readonly').objectStore(SEARCH_META).getAll())) as SearchMetaRecord[];
        },
        async getPostingIds(tokens) {
          const out = new Map<string, string[]>();
          if (!tokens.length) return out;
          const idxStore = db.transaction(SEARCH_INDEX, 'readonly').objectStore(SEARCH_INDEX);
          await Promise.all(tokens.map(async (tok) => {
            const row = (await done(idxStore.get(tok))) as { token: string; ids: string[] } | undefined;
            out.set(tok, row?.ids ?? []);
          }));
          return out;
        },
        async ensureIndex() {
          const [metas, sMetas] = await Promise.all([vault.list(), vault.listSearchMeta()]);
          const indexed = new Set(sMetas.map((m) => m.id));
          const missing = metas.filter((m) => !indexed.has(m.id) || (m.tokenEstimateVersion ?? 0) < TOKEN_ESTIMATE_VERSION);
          if (!missing.length) return;
          for (let i = 0; i < missing.length; i += 25) {
            const chunk = missing.slice(i, i + 25);
            const records = await vault.getMany(chunk.map((m) => m.id));
            await vault.putMany(records.map((r) => ({ conversation: r.conversation, savedAt: r.savedAt, syncMarker: r.syncMarker })));
          }
        },
        async saveJob(job) {
          const t = db.transaction(JOBS, 'readwrite');
          t.objectStore(JOBS).put(job);
          await finish(t);
        },
        async listJobs() {
          const jobs = (await done(db.transaction(JOBS, 'readonly').objectStore(JOBS).getAll())) as BulkJobRecord[];
          return jobs.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
        },
        async deleteJob(id) {
          const t = db.transaction(JOBS, 'readwrite');
          t.objectStore(JOBS).delete(id);
          await finish(t);
        },
        async all() {
          const t = db.transaction([META, CONVS], 'readonly');
          const [metas, convs] = await Promise.all([
            done(t.objectStore(META).getAll()) as Promise<VaultMeta[]>,
            done(t.objectStore(CONVS).getAll()) as Promise<Array<{ id: string; conversation: Conversation }>>,
          ]);
          const byId = new Map(convs.map((c) => [c.id, c.conversation]));
          return metas.flatMap((m) => (byId.has(m.id) ? [{ ...m, conversation: byId.get(m.id)! }] : [])).sort((a, b) => Date.parse(b.updatedAt ?? b.savedAt) - Date.parse(a.updatedAt ?? a.savedAt));
        },
        close: () => db.close(),
      };
      resolve(vault);
    };
  });
}
