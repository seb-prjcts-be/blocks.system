export type StorageDocuments = Record<string, unknown>;

export interface StorageAsset {
  path: string;
  file: Blob;
}

export interface StorageSnapshot {
  documents: StorageDocuments;
  revision: string | null;
}

export interface StorageChange {
  documents: StorageDocuments;
  assets?: StorageAsset[];
  revision?: string | null;
}

export interface BlocksStorage {
  readonly kind: string;
  load(keys?: string[]): Promise<StorageSnapshot>;
  commit(change: StorageChange): Promise<{ revision: string | null }>;
}

export interface BlocksStorageAdapter {
  kind?: string;
  load(keys?: string[]): Promise<StorageSnapshot>;
  commit(change: StorageChange & { assets: StorageAsset[]; revision: string | null }): Promise<{ revision: string | null }>;
}

/** Every error this module raises itself carries one of these on error.code. Errors from the file system, fetch or JSON.parse pass through unchanged. */
export type BlocksStorageErrorCode =
  | "BLOCKS_STORAGE_INVALID_ARGUMENT"
  | "BLOCKS_STORAGE_UNKNOWN_DOCUMENT"
  | "BLOCKS_STORAGE_MISSING_DOCUMENT"
  | "BLOCKS_STORAGE_ASSET_EXISTS"
  | "BLOCKS_STORAGE_CONFLICT"
  | "BLOCKS_STORAGE_HTTP";

export interface BlocksStorageError extends Error {
  code: BlocksStorageErrorCode;
  /** Only with BLOCKS_STORAGE_HTTP: the HTTP status of the response. */
  status?: number;
}

export class BlocksStorageConflictError extends Error {
  readonly code: "BLOCKS_STORAGE_CONFLICT";
}

export function createBlocksStorage(adapter: BlocksStorageAdapter): BlocksStorage;

export function createJsonStorage(options: {
  directory: FileSystemDirectoryHandle;
  documents: Record<string, string>;
  /** What load() does with a configured document whose file does not exist yet. "throw" (default) throws BLOCKS_STORAGE_MISSING_DOCUMENT; "null" returns null for it, and the first commit() creates the file. */
  missing?: "throw" | "null";
}): BlocksStorage;

export function createHttpStorage(options: {
  endpoint: string | URL;
  fetch?: typeof fetch;
}): BlocksStorage;
