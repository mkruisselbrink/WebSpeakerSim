// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Tier-3 `IndexedDB` persistence (`web-speaker-sim-db` v2) backed by `stagebus/state`.
 */

import {
  IdbRepository,
  type IdbFactoryLike,
  type StoragePersistenceError,
} from 'stagebus/state';
import type { ColormapConfig } from '../domain/acoustics/colormap.js';
import type { ProjectScene } from '../domain/scene/project-types.js';
import {
  deserializeSpeakerFromJson,
  serializeSpeakerToJson,
} from '../domain/speaker/speaker-json-codec.js';
import type { SpeakerDefinition } from '../domain/speaker/speaker-schema.js';

/** IndexedDB database name used by WebSpeakerSim. */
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

/** IndexedDB repository managing saved projects, custom speaker definitions, and the active file handle. */
export class SessionStorageRepository {
  private readonly repo: IdbRepository;

  constructor(options: SessionStorageRepositoryOptions = {}) {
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
