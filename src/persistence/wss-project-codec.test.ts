// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { IdbAssetStore, IdbDraftStore } from 'stagebus/session';
import { describe, expect, it } from 'vitest';
import { DEFAULT_COLORMAP_CONFIG } from '../domain/acoustics/colormap.js';
import { buildSpeakerFromSpec } from '../domain/speaker/spec-builder.js';
import { createClubCardioidPaScene } from '../presets/club-cardioid-pa.js';
import {
  createWssSessionIdbRepository,
  SessionStorageRepository,
  WSS_ASSETS_STORE,
  WSS_DRAFTS_STORE,
  WSS_IDB_NAME,
  WSS_IDB_VERSION,
  WSS_SPEAKERS_STORE,
} from './idb-repository.js';
import {
  wssProjectCodec,
  type WssDraftExtras,
  type WssSessionDocument,
} from './wss-project-codec.js';

describe('wss-project-codec', () => {
  it('round-trips .wss-project.json documents with custom speakers', async () => {
    const customSpeaker = buildSpeakerFromSpec({
      id: 'spk-codec-test-sub',
      name: 'Codec Test 21" Sub',
      category: 'subwoofer',
      low3dBHz: 28,
      high3dBHz: 95,
      maxContinuousSpl1mDb: 140,
    });
    const scene = createClubCardioidPaScene();
    const doc: WssSessionDocument = {
      scene,
      colormap: { ...DEFAULT_COLORMAP_CONFIG, palette: 'inferno' },
      customSpeakers: [customSpeaker],
    };

    const raw = await wssProjectCodec.serialize(doc);
    const restored = await wssProjectCodec.deserialize(raw);

    expect(restored.scene.id).toBe(scene.id);
    expect(restored.scene.name).toBe(scene.name);
    expect(restored.colormap.palette).toBe('inferno');
    expect(restored.customSpeakers).toHaveLength(1);
    expect(restored.customSpeakers[0].id).toBe('spk-codec-test-sub');
    expect(() => wssProjectCodec.validateDocument?.(restored)).not.toThrow();
  });

  it('extracts cabinet/sub metadata using shared mirror and sub clamp helpers', () => {
    const scene = createClubCardioidPaScene();
    // Club preset has:
    // - ps-main-l: mirrorLeftRight=true, y=4.5 -> 2 cabinets
    // - ps-fill-l: mirrorLeftRight=true, y=1.6 -> 2 cabinets
    // - sa-center-cardioid: boxCount=4 -> 4 subs
    const meta = wssProjectCodec.extractMetadata?.({
      scene: {
        ...scene,
        pointSources: [
          ...scene.pointSources,
          {
            ...scene.pointSources[0],
            id: 'ps-center',
            name: 'Center Fill',
            position: { x: 0, y: 0, z: 3 },
            mirrorLeftRight: true, // Centerline y=0 must count as 1, not 2
          },
        ],
        subArrays: [
          ...scene.subArrays,
          {
            ...scene.subArrays[0],
            id: 'sa-over',
            boxCount: 50, // Clamped to 32
          },
        ],
      },
      colormap: DEFAULT_COLORMAP_CONFIG,
      customSpeakers: [],
    });

    expect(meta).toEqual({
      cabinetCount: 5,
      subCount: 36,
      surfaceCount: scene.surfaces.length,
      micCount: scene.virtualMics.length,
    });
  });

  it('validates document structure, builds empty scenes, prepares copies, and omits asset GC hooks', () => {
    const empty = wssProjectCodec.createEmpty?.('Arena Tour');
    expect(empty).toBeDefined();
    expect(wssProjectCodec.getTitle(empty!)).toBe('Arena Tour');
    expect(empty!.scene.id).toMatch(/^proj-/);
    expect(() => wssProjectCodec.validateDocument?.(empty!)).not.toThrow();

    const copy = wssProjectCodec.prepareCopy?.(empty!, 'proj-copy-1');
    expect(copy?.scene.id).toBe('proj-copy-1');
    expect(copy?.scene.name).toBe('Arena Tour (Copy)');

    const secondCopy = wssProjectCodec.prepareCopy?.(copy!, 'proj-copy-2');
    expect(secondCopy?.scene.name).toBe('Arena Tour (Copy)');

    expect('extractAssetIds' in wssProjectCodec).toBe(false);
    expect('remapAssetIds' in wssProjectCodec).toBe(false);

    expect(() =>
      wssProjectCodec.validateDocument?.({
        ...empty!,
        scene: { ...empty!.scene, name: '   ' },
      }),
    ).toThrow(/scene\.name/);
  });

  it('shares a single wss-session-db v1 IdbRepository across drafts, assets, and speakers stores', async () => {
    expect(WSS_IDB_NAME).toBe('wss-session-db');
    expect(WSS_IDB_VERSION).toBe(1);
    expect([WSS_DRAFTS_STORE, WSS_ASSETS_STORE, WSS_SPEAKERS_STORE]).toEqual([
      'drafts',
      'assets',
      'speakers',
    ]);

    const sharedRepo = createWssSessionIdbRepository({ indexedDbFactory: null });
    const draftStore = new IdbDraftStore<WssSessionDocument, WssDraftExtras>(sharedRepo);
    const assetStore = new IdbAssetStore(sharedRepo);
    const speakerRepo = new SessionStorageRepository(sharedRepo);

    const doc = wssProjectCodec.createEmpty!('Shared Repo Venue');
    await draftStore.putDraft({
      docId: doc.scene.id,
      title: wssProjectCodec.getTitle(doc),
      document: doc,
      appState: { layoutMode: 'plan', chartDrawerExpanded: false },
      dirty: true,
      fileName: null,
      lastSavedDiskHash: null,
      updatedAt: '2026-12-25T10:00:00.000Z',
      source: 'local',
      scope: 'standalone',
    });

    await assetStore.putAsset(
      'catalog-asset:a1:deadbeef',
      new Uint8Array([1, 2, 3]),
      'application/octet-stream',
      'test.gll',
    );
    const customSpk = buildSpeakerFromSpec({
      id: 'spk-shared-repo',
      name: 'Shared Repo Top',
      category: 'point-source',
      low3dBHz: 55,
      high3dBHz: 20000,
      maxContinuousSpl1mDb: 132,
    });
    await speakerRepo.saveSpeaker(customSpk);

    expect((await draftStore.listDrafts()).map((d) => d.docId)).toEqual([doc.scene.id]);
    expect(await assetStore.getAsset('catalog-asset:a1:deadbeef')).toBeDefined();
    expect((await speakerRepo.listSpeakers()).map((s) => s.id)).toEqual(['spk-shared-repo']);
  });
});
