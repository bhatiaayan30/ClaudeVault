// Articulated by Ayan Bhatia

import type { Conversation } from '../types';

/** A local, on-device archive of conversations (IndexedDB). Nothing here ever leaves the browser. */
export interface VaultMeta {
  id: string;
  title: string;
  model?: string;
  createdAt?: string;
  updatedAt?: string;
  /** When it was saved to the vault. */
  savedAt: string;
  /**
   * The `updated_at` the conversation LIST showed when it was saved. Used to decide "has it changed?" because the list and
   * the conversation itself may format their timestamps differently.
   */
  syncMarker?: string;
  messageCount: number;
  tokenEstimate: number;
}

export interface VaultRecord extends VaultMeta {
  conversation: Conversation;
}

export interface Vault {
  put(c: Conversation, now?: Date, syncMarker?: string): Promise<VaultMeta>;
  get(id: string): Promise<VaultRecord | undefined>;
  delete(id: string): Promise<void>;
  clear(): Promise<void>;
  /** Light metadata only: cheap even for thousands of conversations. */
  list(): Promise<VaultMeta[]>;
  all(): Promise<VaultRecord[]>;
  close(): void;
}

const META = 'meta';
const CONVS = 'convs';

const done = <T,>(r: IDBRequest<T>): Promise<T> => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const finish = (t: IDBTransaction): Promise<void> => new Promise((res, rej) => { t.oncomplete = () => res(); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });

/** The vault key: the conversation id, or (page-read conversations have none) a stable id from the address or title. */
/** True when two ISO timestamps are the same instant (to the second), however they are formatted. */
export function sameInstant(a?: string, b?: string): boolean {
  const x = Date.parse(a ?? '');
  const y = Date.parse(b ?? '');
  return !Number.isNaN(x) && !Number.isNaN(y) && Math.abs(x - y) < 1000;
}

/** Is this conversation (as the list shows it) missing from the vault, or changed since it was saved? */
export function needsSync(listUpdatedAt: string | undefined, saved: VaultMeta | undefined): boolean {
  if (!saved) return true;
  return !sameInstant(listUpdatedAt, saved.syncMarker ?? saved.updatedAt);
}

export function vaultId(c: Conversation): string {
  if (c.id) return c.id;
  const fromUrl = /\/chat\/([^/?#]+)/.exec(c.url)?.[1];
  return fromUrl ?? `local-${c.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 60)}`;
}

export function openVault(factory: IDBFactory, name = 'cce-vault'): Promise<Vault> {
  return new Promise((resolve, reject) => {
    const open = factory.open(name, 1);
    open.onupgradeneeded = () => {
      const db = open.result;
      db.createObjectStore(META, { keyPath: 'id' }).createIndex('updatedAt', 'updatedAt');
      db.createObjectStore(CONVS, { keyPath: 'id' });
    };
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const vault: Vault = {
        async put(c, now = new Date(), syncMarker) {
          const meta: VaultMeta = { id: vaultId(c), syncMarker, title: c.title, model: c.model, createdAt: c.createdAt, updatedAt: c.updatedAt, savedAt: now.toISOString(), messageCount: c.messages.length, tokenEstimate: c.tokenEstimate };
          const t = db.transaction([META, CONVS], 'readwrite');
          t.objectStore(META).put(meta);
          t.objectStore(CONVS).put({ id: meta.id, conversation: c });
          await finish(t);
          return meta;
        },
        async get(id) {
          const t = db.transaction([META, CONVS], 'readonly');
          const [meta, conv] = await Promise.all([done(t.objectStore(META).get(id)) as Promise<VaultMeta | undefined>, done(t.objectStore(CONVS).get(id)) as Promise<{ conversation: Conversation } | undefined>]);
          return meta && conv ? { ...meta, conversation: conv.conversation } : undefined;
        },
        async delete(id) {
          const t = db.transaction([META, CONVS], 'readwrite');
          t.objectStore(META).delete(id);
          t.objectStore(CONVS).delete(id);
          await finish(t);
        },
        async clear() {
          const t = db.transaction([META, CONVS], 'readwrite');
          t.objectStore(META).clear();
          t.objectStore(CONVS).clear();
          await finish(t);
        },
        async list() {
          const metas = (await done(db.transaction(META, 'readonly').objectStore(META).getAll())) as VaultMeta[];
          return metas.sort((a, b) => Date.parse(b.updatedAt ?? b.savedAt) - Date.parse(a.updatedAt ?? a.savedAt) || a.title.localeCompare(b.title));
        },
        async all() {
          const t = db.transaction([META, CONVS], 'readonly');
          const [metas, convs] = await Promise.all([done(t.objectStore(META).getAll()) as Promise<VaultMeta[]>, done(t.objectStore(CONVS).getAll()) as Promise<Array<{ id: string; conversation: Conversation }>>]);
          const byId = new Map(convs.map((c) => [c.id, c.conversation]));
          return metas.flatMap((m) => (byId.has(m.id) ? [{ ...m, conversation: byId.get(m.id)! }] : [])).sort((a, b) => Date.parse(b.updatedAt ?? b.savedAt) - Date.parse(a.updatedAt ?? a.savedAt));
        },
        close: () => db.close(),
      };
      resolve(vault);
    };
  });
}
