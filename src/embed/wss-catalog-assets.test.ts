// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import type {
  EmbedRequestAssetResult,
  HostAssetDescriptor,
  HostCatalogContext,
} from 'stagebus/embed/contracts';
import { IdbAssetStore } from 'stagebus/session';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_COLORMAP_CONFIG } from '../domain/acoustics/colormap.js';
import { createEmptyProjectScene } from '../domain/scene/default-scene.js';
import { getBuiltinSpeakerById } from '../domain/speaker/builtin-speakers.js';
import { serializeSpeakerToJson } from '../domain/speaker/speaker-json-codec.js';
import { buildSpeakerFromSpec } from '../domain/speaker/spec-builder.js';
import { createWssSessionIdbRepository } from '../persistence/idb-repository.js';
import type { WssSessionDocument } from '../persistence/wss-project-codec.js';
import { SpeakerCatalog } from '../state/speaker-catalog.js';
import {
  WssCatalogAssetCache,
  buildCatalogAssetCacheKey,
  hydrateSceneCatalogSpeakers,
  isCatalogItemSpeakerModel,
  selectPrimarySpeakerAttachment,
} from './wss-catalog-assets.js';
import { buildWssEventDemandSummary } from './wss-embed-summary.js';

function createMemoryAssetStore(): IdbAssetStore {
  const repo = createWssSessionIdbRepository({ fallbackMode: 'memory', indexedDbFactory: null });
  return new IdbAssetStore(repo);
}

function buildMinimalGllBytes(modelLabel: string): Uint8Array {
  const header = new TextEncoder().encode(`\x00\x04\x00\x00${modelLabel}\x00TestAudio\x00`);
  const out = new Uint8Array(4 + header.byteLength + 16);
  out.set([0x45, 0x47, 0x4c, 0x4c], 0); // "EGLL"
  out.set(header, 4);
  return out;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

describe('wss-catalog-assets', () => {
  it('builds deterministic cache keys and filters/prioritizes speaker models & attachments', () => {
    expect(buildCatalogAssetCacheKey('ast-1', 'abc123')).toBe('catalog-asset:ast-1:abc123');
    expect(buildCatalogAssetCacheKey('ast-1')).toBe('catalog-asset:ast-1:nohash');

    expect(isCatalogItemSpeakerModel({ wssBuiltinSpeakerId: 'builtin-top-12-90x60' })).toBe(true);
    expect(
      isCatalogItemSpeakerModel({
        attachments: [
          {
            assetId: 'a1',
            kind: 'gll_data',
            filename: 'k12.gll',
            mimeType: 'application/octet-stream',
            byteLength: 100,
          },
        ],
      }),
    ).toBe(true);
    expect(
      isCatalogItemSpeakerModel({
        attachments: [
          {
            assetId: 'a2',
            kind: 'manual_pdf',
            filename: 'manual.pdf',
            mimeType: 'application/pdf',
            byteLength: 100,
          },
        ],
      }),
    ).toBe(false);

    const primary = selectPrimarySpeakerAttachment([
      {
        assetId: 'wss-1',
        kind: 'wss_speaker',
        filename: 'spk.wss-speaker.json',
        mimeType: 'application/json',
        byteLength: 50,
      },
      {
        assetId: 'gll-1',
        kind: 'gll_data',
        filename: 'spk.gll',
        mimeType: 'application/octet-stream',
        byteLength: 100,
      },
    ]);
    expect(primary?.assetId).toBe('gll-1');
  });

  it('caches streamed .wss-speaker.json and .gll assets by (assetId, sha256) and refetches on hash change', async () => {
    const assetStore = createMemoryAssetStore();
    const cache = new WssCatalogAssetCache(assetStore);

    const spkV1 = buildSpeakerFromSpec({
      id: 'cat-spk-1',
      name: 'StageTop 12 V1',
      manufacturer: 'SoundTools',
      category: 'point-source',
      horizontalDispersionDeg: 90,
      verticalDispersionDeg: 60,
      low3dBHz: 55,
      high3dBHz: 20000,
      maxContinuousSpl1mDb: 132,
    });
    const spkV2 = buildSpeakerFromSpec({
      id: 'cat-spk-1',
      name: 'StageTop 12 V2',
      manufacturer: 'SoundTools',
      category: 'point-source',
      horizontalDispersionDeg: 80,
      verticalDispersionDeg: 50,
      low3dBHz: 50,
      high3dBHz: 20000,
      maxContinuousSpl1mDb: 134,
    });

    const requestAsset = vi.fn(async (assetId: string): Promise<EmbedRequestAssetResult> => {
      if (assetId === 'ast-json') {
        const text = serializeSpeakerToJson(requestAsset.mock.calls.length <= 1 ? spkV1 : spkV2);
        const bytes = new TextEncoder().encode(text);
        return {
          assetId,
          filename: 'stagetop.wss-speaker.json',
          mimeType: 'application/json',
          bytes: toArrayBuffer(bytes),
          sha256: requestAsset.mock.calls.length <= 1 ? 'sha-v1' : 'sha-v2',
        };
      }
      const gllBytes = buildMinimalGllBytes('LineArray 120x15 136 dB');
      return {
        assetId,
        filename: 'linearray.gll',
        mimeType: 'application/octet-stream',
        bytes: toArrayBuffer(gllBytes),
        sha256: 'sha-gll-1',
      };
    });

    const jsonDescV1: HostAssetDescriptor = {
      assetId: 'ast-json',
      kind: 'wss_speaker',
      filename: 'stagetop.wss-speaker.json',
      mimeType: 'application/json',
      byteLength: 500,
      sha256: 'sha-v1',
    };

    const first = await cache.loadSpeakerFromAsset(jsonDescV1, requestAsset);
    expect(first.speakers[0]?.name).toBe('StageTop 12 V1');
    expect(requestAsset).toHaveBeenCalledTimes(1);

    // Cache hit for identical (assetId, sha256)
    const second = await cache.loadSpeakerFromAsset(jsonDescV1, requestAsset);
    expect(second.speakers[0]?.name).toBe('StageTop 12 V1');
    expect(requestAsset).toHaveBeenCalledTimes(1);

    // Hash change triggers refetch and updates IDB cache under new key
    const jsonDescV2: HostAssetDescriptor = { ...jsonDescV1, sha256: 'sha-v2' };
    const third = await cache.loadSpeakerFromAsset(jsonDescV2, requestAsset);
    expect(third.speakers[0]?.name).toBe('StageTop 12 V2');
    expect(requestAsset).toHaveBeenCalledTimes(2);

    // Lazy .gll parsing & caching
    const gllDesc: HostAssetDescriptor = {
      assetId: 'ast-gll',
      kind: 'gll_data',
      filename: 'linearray.gll',
      mimeType: 'application/octet-stream',
      byteLength: 64,
      sha256: 'sha-gll-1',
    };
    const gllLoaded = await cache.loadSpeakerFromAsset(gllDesc, requestAsset);
    expect(gllLoaded.speakers[0]?.origin).toBe('gll');
    expect(gllLoaded.speakers[0]?.name).toContain('LineArray');
    expect(requestAsset).toHaveBeenCalledTimes(3);

    // Second .gll call uses cached bytes
    await cache.loadSpeakerFromAsset(gllDesc, requestAsset);
    expect(requestAsset).toHaveBeenCalledTimes(3);
  });

  it('retains non-catalog customSpeakers and refuses to mask deleted assets with stale IDB cache', async () => {
    const assetStore = createMemoryAssetStore();
    const cache = new WssCatalogAssetCache(assetStore);
    const catalog = new SpeakerCatalog(() => {});

    // Pre-populate stale IDB cache entry for the deleted catalog asset
    const deletedSpk = buildSpeakerFromSpec({
      id: 'deleted-spk',
      name: 'Stale Cached Box',
      manufacturer: 'OldMfr',
      category: 'point-source',
      horizontalDispersionDeg: 90,
      verticalDispersionDeg: 60,
      low3dBHz: 50,
      high3dBHz: 20000,
      maxContinuousSpl1mDb: 130,
    });
    await assetStore.putAsset(
      buildCatalogAssetCacheKey('ast-deleted', 'sha-old'),
      new TextEncoder().encode(serializeSpeakerToJson(deletedSpk)),
      'application/json',
      'deleted.wss-speaker.json',
    );

    const nonCatalogCustom = buildSpeakerFromSpec({
      id: 'user-frd-custom',
      name: 'My Custom FRD Top',
      manufacturer: 'Custom',
      category: 'point-source',
      horizontalDispersionDeg: 80,
      verticalDispersionDeg: 50,
      low3dBHz: 60,
      high3dBHz: 19000,
      maxContinuousSpl1mDb: 129,
    });

    const baseScene = createEmptyProjectScene();
    const doc: WssSessionDocument = {
      scene: {
        ...baseScene,
        pointSources: [
          {
            id: 'ps-custom',
            name: 'Unlinked Custom Top',
            speakerId: nonCatalogCustom.id,
            dspGroupId: baseScene.dspGroups[0]!.id,
            position: { x: 0, y: 3, z: 3 },
            orientation: { azimuthDeg: 0, tiltDeg: -10, rollDeg: 0 },
            mirrorLeftRight: false,
            trimGainDb: 0,
            trimDelayMs: 0,
            invertPolarity: false,
            muted: false,
          },
          {
            id: 'ps-deleted',
            name: 'Main Left',
            speakerId: 'cat-speaker-deleted',
            dspGroupId: baseScene.dspGroups[0]!.id,
            position: { x: 0, y: 4, z: 3.5 },
            orientation: { azimuthDeg: 0, tiltDeg: -10, rollDeg: 0 },
            mirrorLeftRight: true,
            trimGainDb: 0,
            trimDelayMs: 0,
            invertPolarity: false,
            muted: false,
            catalogRef: {
              modelId: 'mod-deleted',
              modelName: 'Meyer X40',
              assetId: 'ast-deleted',
              assetSha256: 'sha-old',
            },
          },
        ],
      },
      colormap: { ...DEFAULT_COLORMAP_CONFIG },
      customSpeakers: [nonCatalogCustom],
    };

    const requestAsset = vi.fn(async (assetId: string) => {
      throw new Error(`NOT_FOUND: ${assetId}`);
    });

    // Descriptor is missing from catalogContext (deleted on StageManifest)
    const emptyCatalog: HostCatalogContext = { packedItems: [], catalogModels: [] };
    const result = await hydrateSceneCatalogSpeakers({
      doc,
      catalogContext: emptyCatalog,
      assetCache: cache,
      requestAsset,
      speakers: catalog,
    });

    // Must NOT mask deletion with stale IDB cache; must query requestAsset directly
    expect(requestAsset).toHaveBeenCalledWith('ast-deleted');
    expect(catalog.getById(nonCatalogCustom.id)?.name).toBe('My Custom FRD Top');

    const placeholder = catalog.getById('cat-speaker-deleted');
    expect(placeholder?.name).toBe('Meyer X40 (Missing Asset)');
    expect(result.missingAssets).toEqual([
      {
        entityId: 'ps-deleted',
        entityName: 'Main Left',
        modelId: 'mod-deleted',
        modelName: 'Meyer X40',
        assetId: 'ast-deleted',
      },
    ]);

    // Flows cleanly into missing_catalog_speaker_asset preflight warning
    const summary = buildWssEventDemandSummary({
      scene: doc.scene,
      speakerMap: catalog.getMap(),
      missingAssets: result.missingAssets,
    });
    expect(
      summary.preflight.highlights.some((h) => h.code === 'missing_catalog_speaker_asset'),
    ).toBe(true);
    expect(getBuiltinSpeakerById('builtin-top-12-90x60')).toBeDefined();
  });
});
