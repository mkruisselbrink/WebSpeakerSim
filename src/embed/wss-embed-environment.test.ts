// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { DEFAULT_EMBED_PRODUCTION_ORIGINS, type EmbedInitPayload } from 'stagebus/embed/contracts';
import { feetToMeters } from 'stagebus/utils';
import { describe, expect, it } from 'vitest';
import { DEFAULT_COLORMAP_CONFIG } from '../domain/acoustics/colormap.js';
import { getBuiltinSpeakerMap } from '../domain/speaker/builtin-speakers.js';
import { buildSpeakerFromSpec } from '../domain/speaker/spec-builder.js';
import { createClubCardioidPaScene } from '../presets/club-cardioid-pa.js';
import {
  buildEmbeddedRecoveryKey,
  computeSummarySha256,
  extractStageDimensionsFromCompanion,
  getInitialEmbedModeParam,
  isEmbeddedMode,
  isSpeakerCardView,
  parseEmbeddedInitDocument,
  resolveEmbedAllowedOrigins,
  serializeEmbeddedDocument,
} from './wss-embed-environment.js';
import { buildWssEventDemandSummary } from './wss-embed-summary.js';

function makeInitPayload(overrides: Partial<EmbedInitPayload> = {}): EmbedInitPayload {
  return {
    documentId: 'doc-embed-1',
    revision: 0,
    mode: 'edit',
    theme: 'dark',
    documentJson: '{}',
    storedSummaryMeta: null,
    eventContext: {
      id: 'evt-42',
      name: 'Summer Fest',
      documentLabel: 'Main PA Sim',
    },
    catalogContext: {
      packedItems: [],
      catalogModels: [],
    },
    eventAssets: [],
    ...overrides,
  };
}

describe('wss-embed-environment', () => {
  it('parses embed query parameters, origin allowlists, and recovery keys', () => {
    expect(isEmbeddedMode('?embed=1')).toBe(true);
    expect(isEmbeddedMode('?preset=club-cardioid-pa')).toBe(false);
    expect(isSpeakerCardView('?embed=1&view=speaker-card')).toBe(true);
    expect(isSpeakerCardView('?embed=1')).toBe(false);
    expect(getInitialEmbedModeParam('?embed=1&mode=view')).toBe('view');
    expect(getInitialEmbedModeParam('?embed=1')).toBe('edit');

    expect(resolveEmbedAllowedOrigins('')).toEqual(DEFAULT_EMBED_PRODUCTION_ORIGINS);
    expect(resolveEmbedAllowedOrigins('https://a.example, https://b.example')).toEqual([
      'https://a.example',
      'https://b.example',
    ]);

    expect(buildEmbeddedRecoveryKey('https://manifest.example', 'evt-1', 'doc-9')).toBe(
      'wss-embed:https://manifest.example:evt-1:doc-9',
    );
  });

  it('extracts stage dimensions from companion stageplot documents and seeds blank init', () => {
    const dims = extractStageDimensionsFromCompanion([
      {
        appKind: 'stageplot',
        documentId: 'sp-1',
        label: 'Main Stage Plot',
        documentJson: JSON.stringify({
          stage: { widthFt: 40, depthFt: 24 },
        }),
      },
    ]);
    expect(dims).not.toBeNull();
    expect(dims!.widthM).toBeCloseTo(feetToMeters(40), 5);
    expect(dims!.depthM).toBeCloseTo(feetToMeters(24), 5);
    expect(dims!.label).toBe('Main Stage Plot');

    const blankRes = parseEmbeddedInitDocument(
      makeInitPayload({
        documentJson: '{}',
        companionDocuments: [
          {
            appKind: 'stageplot',
            documentId: 'sp-1',
            label: 'Festival Stage',
            documentJson: JSON.stringify({ stage: { widthFt: 40, depthFt: 24 } }),
          },
        ],
      }),
    );
    expect(blankRes.ok).toBe(true);
    if (blankRes.ok) {
      expect(blankRes.isBlankInit).toBe(true);
      expect(blankRes.doc.scene.name).toBe('Main PA Sim');
      const stageSurf = blankRes.doc.scene.surfaces.find((s) => s.role === 'stage');
      expect(stageSurf).toBeDefined();
      expect(stageSurf!.widthStart).toBeCloseTo(feetToMeters(40), 5);
      expect(stageSurf!.xStart).toBeCloseTo(-feetToMeters(24), 5);
      expect(blankRes.doc.scene.surfaces.some((s) => s.role === 'audience')).toBe(true);
    }
  });

  it('omits catalog-backed speaker balloons on embedded save while preserving non-catalog custom speakers', () => {
    const baseScene = createClubCardioidPaScene();
    const catalogGllSpeaker = buildSpeakerFromSpec({
      id: 'spk-gll-catalog',
      name: 'Catalog Line Array',
      category: 'point-source',
      origin: 'gll',
      low3dBHz: 55,
      high3dBHz: 20000,
      maxContinuousSpl1mDb: 136,
    });
    const customLocalSpeaker = buildSpeakerFromSpec({
      id: 'spk-local-custom',
      name: 'User Custom CLF Top',
      category: 'point-source',
      origin: 'clf',
      low3dBHz: 60,
      high3dBHz: 18000,
      maxContinuousSpl1mDb: 131,
    });

    const speakerMap = new Map(getBuiltinSpeakerMap());
    speakerMap.set(catalogGllSpeaker.id, catalogGllSpeaker);
    speakerMap.set(customLocalSpeaker.id, customLocalSpeaker);

    const scene = {
      ...baseScene,
      pointSources: [
        {
          ...baseScene.pointSources[0],
          id: 'ps-catalog',
          speakerId: catalogGllSpeaker.id,
          catalogRef: {
            modelId: 'mod-1',
            modelName: 'Catalog Line Array',
            assetId: 'asset-gll-1',
            assetSha256: 'abc123',
            boxTypeIndex: 0,
          },
        },
        {
          ...baseScene.pointSources[1],
          id: 'ps-custom',
          speakerId: customLocalSpeaker.id,
        },
      ],
    };

    const serialized = serializeEmbeddedDocument(scene, DEFAULT_COLORMAP_CONFIG, speakerMap);
    const parsedJson = JSON.parse(serialized) as {
      customSpeakers?: Array<{ id: string }>;
    };

    expect(parsedJson.customSpeakers).toHaveLength(1);
    expect(parsedJson.customSpeakers![0].id).toBe('spk-local-custom');

    const rehydrated = parseEmbeddedInitDocument(makeInitPayload({ documentJson: serialized }));
    expect(rehydrated.ok).toBe(true);
    if (rehydrated.ok) {
      expect(rehydrated.isBlankInit).toBe(false);
      expect(rehydrated.doc.customSpeakers.map((s) => s.id)).toEqual(['spk-local-custom']);
      expect(rehydrated.doc.scene.pointSources[0].catalogRef?.modelId).toBe('mod-1');
    }
  });

  it('computes raw lowercase hex SHA-256 summary digest without sha256: prefix', async () => {
    const scene = createClubCardioidPaScene();
    const summary = buildWssEventDemandSummary({
      scene,
      speakerMap: getBuiltinSpeakerMap(),
    });
    const digest = await computeSummarySha256(summary);
    expect(digest).toMatch(/^[0-9a-f]{64}$/);
    expect(digest.startsWith('sha256:')).toBe(false);
  });
});
