// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { IdbAssetStore, IdbDraftStore } from 'stagebus/session';
import { describe, expect, it } from 'vitest';
import { buildSpeakerFromSpec } from '../domain/speaker/spec-builder.js';
import {
  WSS_ASSETS_STORE,
  WSS_DRAFTS_STORE,
  WSS_IDB_NAME,
  WSS_IDB_VERSION,
  WSS_SPEAKERS_STORE,
  SessionStorageRepository,
  createWssSessionIdbRepository,
} from './idb-repository.js';

describe('idb-repository (wss-session-db v1)', () => {
  it('configures fresh v1 wss-session-db stores (drafts, assets, speakers) and persists custom speakers', async () => {
    expect(WSS_IDB_NAME).toBe('wss-session-db');
    expect(WSS_IDB_VERSION).toBe(1);
    expect([WSS_DRAFTS_STORE, WSS_ASSETS_STORE, WSS_SPEAKERS_STORE]).toEqual([
      'drafts',
      'assets',
      'speakers',
    ]);

    const sharedRepo = createWssSessionIdbRepository({ indexedDbFactory: null });
    const draftStore = new IdbDraftStore(sharedRepo);
    const assetStore = new IdbAssetStore(sharedRepo);
    const speakerRepo = new SessionStorageRepository(sharedRepo);

    const customSub = buildSpeakerFromSpec({
      id: 'spk-custom-21-sub',
      name: '21" Touring Infra Sub',
      category: 'subwoofer',
      low3dBHz: 28,
      high3dBHz: 100,
      maxContinuousSpl1mDb: 139,
    });

    await speakerRepo.saveSpeaker(customSub);
    const speakers = await speakerRepo.listSpeakers();
    expect(speakers).toHaveLength(1);
    expect(speakers[0]?.id).toBe('spk-custom-21-sub');

    await sharedRepo.put(WSS_SPEAKERS_STORE, { id: 'corrupted-row', json: '{bad-json' });
    expect(await speakerRepo.listSpeakers()).toHaveLength(1);

    await assetStore.putAsset('asset-1', new Uint8Array([1, 2, 3]), 'application/octet-stream');
    expect((await assetStore.getAsset('asset-1'))?.assetId).toBe('asset-1');

    await draftStore.putDraft({
      docId: 'doc-1',
      title: 'Test Venue',
      document: { id: 'doc-1' },
      dirty: false,
      fileName: null,
      fileHandle: null,
      lastSavedDiskHash: null,
      updatedAt: '2026-12-25T12:00:00.000Z',
      source: 'local',
      scope: 'standalone',
    });
    expect((await draftStore.getDraft('doc-1'))?.title).toBe('Test Venue');

    await speakerRepo.deleteSpeaker(customSub.id);
    await sharedRepo.delete(WSS_SPEAKERS_STORE, 'corrupted-row');
    expect(await speakerRepo.listSpeakers()).toHaveLength(0);
  });
});
