// Articulated by Ayan Bhatia

import type { PackageFormat } from '../exporters/registry';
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
  /** Version of the local text estimate, absent on older saved chats. */
  tokenEstimateVersion?: number;
}

export interface SearchMetaRecord {
  id: string;
  title: string;
  titleLower: string;
  model?: string;
  createdAt?: string;
  updatedAt?: string;
  messageCount: number;
  tokenEstimate: number;
  hasCode: boolean;
  hasArtifact: boolean;
  /** Tokens indexed in `searchIndex` for this conversation (kept to remove stale postings on update/delete). */
  tokens: string[];
}

export interface VaultRecord extends VaultMeta {
  conversation: Conversation;
}

export interface VaultPutEntry {
  conversation: Conversation;
  savedAt?: string;
  syncMarker?: string;
}

export interface BulkJobFailure {
  id: string;
  title: string;
  error: string;
}

export interface BulkJobRecord {
  id: string;
  format: PackageFormat;
  /** Original action mode so Resume / Retry preserves Save-only vs ZIP export across reloads. */
  mode?: 'zip' | 'save';
  total: number;
  /** Maps id -> title so resume/retry can run without reloading the remote list. */
  titles: Record<string, string>;
  syncMarkers?: Record<string, string | undefined>;
  completedIds: string[];
  pendingIds: string[];
  failed: BulkJobFailure[];
  alsoSave: boolean;
  delayMs: number;
  splitMb: number;
  createdAt: string;
  updatedAt: string;
}

export interface Vault {
  put(c: Conversation, now?: Date, syncMarker?: string): Promise<VaultMeta>;
  /** When provided, persist the checkpoint in the same transaction as the saved chat. */
  putMany(entries: VaultPutEntry[], now?: Date, checkpoint?: BulkJobRecord): Promise<VaultMeta[]>;
  get(id: string): Promise<VaultRecord | undefined>;
  getMany(ids: string[]): Promise<VaultRecord[]>;
  delete(id: string): Promise<void>;
  deleteMany(ids: string[]): Promise<void>;
  clear(): Promise<void>;
  /** Light metadata only: cheap even for thousands of conversations. */
  list(): Promise<VaultMeta[]>;
  /** Lightweight search headers (no message bodies). */
  listSearchMeta(): Promise<SearchMetaRecord[]>;
  /** Candidate conversation IDs from the persistent inverted index for each token. */
  getPostingIds(tokens: string[]): Promise<Map<string, string[]>>;
  /** Ensure v1 records have searchMeta/searchIndex entries after an upgrade. */
  ensureIndex(): Promise<void>;
  saveJob(job: BulkJobRecord): Promise<void>;
  listJobs(): Promise<BulkJobRecord[]>;
  deleteJob(id: string): Promise<void>;
  all(): Promise<VaultRecord[]>;
  close(): void;
}
