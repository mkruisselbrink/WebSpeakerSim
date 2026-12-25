// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Tier-3 `IndexedDB` persistence (`web-speaker-sim-db` v2) backed by `stagebus/state`.
 */

import {
  createSessionIdbRepository,
  DEFAULT_ASSETS_STORE,
  DEFAULT_DRAFTS_STORE,
  type SessionIdbRepositoryOptions,
} from 'stagebus/session';
import {
  IdbRepository,
  type IdbFactoryLike,
  type SnapshotRepository,
  type StoragePersistenceError,
} from 'stagebus/state';
import type { ColormapConfig } from '../domain/acoustics/colormap.js';
import type { ProjectScene } from '../domain/scene/project-types.js';
import {
  deserializeSpeakerFromJson,
  serializeSpeakerToJson,
} from '../domain/speaker/speaker-json-codec.js';
import type { SpeakerDefinition } from '../domain/speaker/speaker-schema.js';

/** IndexedDB database name for the fresh v1 session store (`wss-session-db`). */
export const WSS_IDB_NAME = 'wss-session-db' as const;
/** IndexedDB schema version for `wss-session-db`. */
export const WSS_IDB_VERSION = 1 as const;
/** Object store name for session document drafts (`keyPath: 'docId'`). */
export const WSS_DRAFTS_STORE = DEFAULT_DRAFTS_STORE;
/** Object store name for cached binary catalog assets (`keyPath: 'assetId'`). */
export const WSS_ASSETS_STORE = DEFAULT_ASSETS_STORE;
/** Object store name for persisted custom speaker definitions (`keyPath: 'id'`). */
export const WSS_SPEAKERS_STORE = 'speakers' as const;

/** IndexedDB database name used by legacy WebSpeakerSim storage (retired in M4). */
export const IDB_DATABASE_NAME = 'web-speaker-sim-db';
/** IndexedDB schema version for `web-speaker-sim-db`. */
export const IDB_DATABASE_VERSION = 2;
/** Object store name for saved project snapshots. */
export const IDB_STORE_PROJECTS = 'projects';
/** Object store name for imported custom speaker definitions. */
export const IDB_STORE_SPEAKERS = 'speakers';
/** Object store name for persisted `FileSystemFileHandle` references. */
export const IDB_STORE_FILE_HANDLES = 'file-handles';

const ACTIVE_FILE_HANDLE_RECORD_ID = 'active-project-handle';

/** Minimal writable file stream interface returned by `ProjectFileHandleLike.createWritable`. */
export interface ProjectFileWritableLike {
  write(data: string): Promise<void>;
  close(): Promise<void>;
}

/** Minimal `FileSystemFileHandle` interface used for opening and saving project files in place. */
export interface ProjectFileHandleLike {
  readonly name: string;
  getFile(): Promise<File>;
  createWritable(): Promise<ProjectFileWritableLike>;
  queryPermission?: (descriptor: { mode: 'read' | 'readwrite' }) => Promise<string>;
  requestPermission?: (descriptor: { mode: 'read' | 'readwrite' }) => Promise<string>;
}

/** Persisted project snapshot record stored in the `projects` IndexedDB object store. */
export interface SavedProjectRecord {
  readonly id: string;
  readonly name: string;
  readonly updatedAtIso: string;
  readonly scene: ProjectScene;
  readonly colormap: ColormapConfig;
}

/** Optional configuration for {@link SessionStorageRepository}. */
export interface SessionStorageRepositoryOptions {
  /** Optional callback invoked when IndexedDB open/read/write/abort errors occur. */
  readonly onError?: (error: StoragePersistenceError) => void;
  /** Optional `IDBFactory` override for deterministic unit tests. */
  readonly indexedDbFactory?: IDBFactory | IdbFactoryLike | null;
}

/**
 * Creates a configured `IdbRepository` for `wss-session-db` v1 with `'drafts'`,
 * `'assets'`, and `'speakers'` object stores.
 */
export function createWssSessionIdbRepository(
  options: Partial<Omit<SessionIdbRepositoryOptions, 'dbName' | 'dbVersion' | 'extraStores'>> = {},
): IdbRepository {
  return createSessionIdbRepository({
    dbName: WSS_IDB_NAME,
    dbVersion: WSS_IDB_VERSION,
    extraStores: [{ name: WSS_SPEAKERS_STORE, keyPath: 'id' }],
    ...options,
  });
}

function isSnapshotRepository(
  value: SnapshotRepository | SessionStorageRepositoryOptions | undefined,
): value is SnapshotRepository {
  return Boolean(
    value &&
    typeof value === 'object' &&
    typeof (value as SnapshotRepository).get === 'function' &&
    typeof (value as SnapshotRepository).put === 'function' &&
    typeof (value as SnapshotRepository).getAll === 'function',
  );
}

/** IndexedDB repository managing saved projects, custom speaker definitions, and the active file handle. */
export class SessionStorageRepository {
  private readonly repo: SnapshotRepository;

  constructor(repoOrOptions?: SnapshotRepository | SessionStorageRepositoryOptions) {
    if (isSnapshotRepository(repoOrOptions)) {
      this.repo = repoOrOptions;
      return;
    }
    const options = repoOrOptions ?? {};
    this.repo = new IdbRepository({
      dbName: IDB_DATABASE_NAME,
      dbVersion: IDB_DATABASE_VERSION,
      storeNames: [IDB_STORE_PROJECTS, IDB_STORE_SPEAKERS, IDB_STORE_FILE_HANDLES],
      fallbackMode: 'memory',
      onError: options.onError,
      ...(Object.prototype.hasOwnProperty.call(options, 'indexedDbFactory')
        ? { indexedDbFactory: options.indexedDbFactory }
        : {}),
    });
  }

  public async saveSpeaker(speaker: SpeakerDefinition): Promise<void> {
    const json = serializeSpeakerToJson(speaker);
    await this.repo.put(IDB_STORE_SPEAKERS, { id: speaker.id, json });
  }

  public async deleteSpeaker(speakerId: string): Promise<void> {
    await this.repo.delete(IDB_STORE_SPEAKERS, speakerId);
  }

  public async listSpeakers(): Promise<SpeakerDefinition[]> {
    const rows = await this.repo.getAll<{ id: string; json: string }>(IDB_STORE_SPEAKERS);
    const out: SpeakerDefinition[] = [];
    for (const row of rows) {
      try {
        out.push(deserializeSpeakerFromJson(row.json, true));
      } catch {
        // Ignore corrupted entries
      }
    }
    return out;
  }

  public async saveProject(record: SavedProjectRecord): Promise<void> {
    await this.repo.put(IDB_STORE_PROJECTS, record);
  }

  public async deleteProject(projectId: string): Promise<void> {
    await this.repo.delete(IDB_STORE_PROJECTS, projectId);
  }

  public async listProjects(): Promise<SavedProjectRecord[]> {
    const rows = await this.repo.getAll<SavedProjectRecord>(IDB_STORE_PROJECTS);
    return rows.sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso));
  }

  public async saveActiveFileHandle(handle: ProjectFileHandleLike): Promise<void> {
    await this.repo.put(IDB_STORE_FILE_HANDLES, {
      id: ACTIVE_FILE_HANDLE_RECORD_ID,
      handle,
    });
  }

  public async loadActiveFileHandle(): Promise<ProjectFileHandleLike | null> {
    const found = await this.repo.get<{ id: string; handle?: ProjectFileHandleLike }>(
      IDB_STORE_FILE_HANDLES,
      ACTIVE_FILE_HANDLE_RECORD_ID,
    );
    return found?.handle && typeof found.handle.createWritable === 'function' ? found.handle : null;
  }

  public async clearActiveFileHandle(): Promise<void> {
    await this.repo.delete(IDB_STORE_FILE_HANDLES, ACTIVE_FILE_HANDLE_RECORD_ID);
  }
}
