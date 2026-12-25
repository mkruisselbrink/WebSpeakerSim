// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Tier-3 `IndexedDB` persistence (`wss-session-db` v1) backed by `stagebus/session`
 * (`drafts`, `assets`, and custom `speakers` stores).
 */

import {
  createSessionIdbRepository,
  DEFAULT_ASSETS_STORE,
  DEFAULT_DRAFTS_STORE,
  type SessionIdbRepositoryOptions,
} from 'stagebus/session';
import {
  type IdbFactoryLike,
  type SnapshotRepository,
  type StoragePersistenceError,
} from 'stagebus/state';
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
): ReturnType<typeof createSessionIdbRepository> {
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

/** IndexedDB repository managing custom speaker definitions in the `'speakers'` store. */
export class SessionStorageRepository {
  private readonly repo: SnapshotRepository;

  constructor(repoOrOptions?: SnapshotRepository | SessionStorageRepositoryOptions) {
    if (isSnapshotRepository(repoOrOptions)) {
      this.repo = repoOrOptions;
      return;
    }
    const options = repoOrOptions ?? {};
    this.repo = createWssSessionIdbRepository({
      onError: options.onError,
      ...(Object.prototype.hasOwnProperty.call(options, 'indexedDbFactory')
        ? { indexedDbFactory: options.indexedDbFactory }
        : {}),
    });
  }

  /** Persists a custom speaker definition into the `'speakers'` store. */
  public async saveSpeaker(speaker: SpeakerDefinition): Promise<void> {
    const json = serializeSpeakerToJson(speaker);
    await this.repo.put(WSS_SPEAKERS_STORE, { id: speaker.id, json });
  }

  /** Deletes a custom speaker definition from the `'speakers'` store. */
  public async deleteSpeaker(speakerId: string): Promise<void> {
    await this.repo.delete(WSS_SPEAKERS_STORE, speakerId);
  }

  /** Lists all valid custom speaker definitions in the `'speakers'` store. */
  public async listSpeakers(): Promise<SpeakerDefinition[]> {
    const rows = await this.repo.getAll<{ id: string; json: string }>(WSS_SPEAKERS_STORE);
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
}
