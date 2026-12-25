// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { EMBED_DOMAIN_GROUPS, validateEventDemandSummary } from 'stagebus/embed/contracts';
import { describe, expect, it } from 'vitest';
import { getBuiltinSpeakerMap } from '../domain/speaker/builtin-speakers.js';
import { buildSpeakerFromSpec } from '../domain/speaker/spec-builder.js';
import { createClubCardioidPaScene } from '../presets/club-cardioid-pa.js';
import {
  WSS_DEMAND_SUMMARY_GENERATOR_VERSION,
  buildWssEventDemandSummary,
} from './wss-embed-summary.js';

describe('wss-embed-summary', () => {
  it('computes pa_speakers and subwoofers demands including muted sources and validates against contract', () => {
    const baseScene = createClubCardioidPaScene();
    const speakerMap = new Map(getBuiltinSpeakerMap());
    const catalogSubPoint = buildSpeakerFromSpec({
      id: 'spk-point-sub',
      name: 'Point Sub',
      category: 'subwoofer',
      low3dBHz: 32,
      high3dBHz: 110,
      maxContinuousSpl1mDb: 135,
    });
    speakerMap.set(catalogSubPoint.id, catalogSubPoint);

    const scene = {
      ...baseScene,
      pointSources: [
        // Mirrored off-centerline + muted -> still counts as 2 cabinets!
        {
          ...baseScene.pointSources[0],
          muted: true,
          catalogRef: { modelId: 'mod-top-12', modelName: 'Main 12" Top' },
        },
        // Centerline mirror -> counts as 1 cabinet
        {
          ...baseScene.pointSources[1],
          position: { x: 0.1, y: 0, z: 1.05 },
          mirrorLeftRight: true,
          catalogRef: { modelId: 'mod-top-12', modelName: 'Main 12" Top' },
        },
        // Subwoofer speaker placed as a PointSourceInstance -> routes to subwoofers domainGroup
        {
          ...baseScene.pointSources[1],
          id: 'ps-sub-point',
          name: 'Center Sub Point',
          speakerId: catalogSubPoint.id,
          position: { x: 0.1, y: 0, z: 0.4 },
          mirrorLeftRight: false,
          catalogRef: { modelId: 'mod-sub-point', modelName: 'Point Sub' },
        },
        // Unlinked point source -> advisory
        {
          ...baseScene.pointSources[1],
          id: 'ps-unlinked-fill',
          name: 'House Fill',
        },
      ],
      subArrays: [
        // Muted + boxCount > 32 -> clamped to 32 and still counted!
        {
          ...baseScene.subArrays[0],
          muted: true,
          boxCount: 40,
          catalogRef: { modelId: 'mod-sub-18', modelName: 'Touring 18" Sub' },
        },
      ],
    };

    const summary = buildWssEventDemandSummary({
      scene,
      speakerMap,
      coverageStats: {
        audienceSampleCount: 100,
        meanAudienceSplDb: 98,
        minAudienceSplDb: 86,
        maxAudienceSplDb: 105,
        stdDevAudienceDb: 4.5,
        homogeneityPlusMinus3DbPercent: 42,
        stageSampleCount: 20,
        meanStageSplDb: 100,
        audienceToStageRejectionDb: -2,
      },
      missingAssets: [
        {
          entityId: 'ps-1',
          entityName: 'Main L',
          modelId: 'mod-top-12',
          modelName: 'Main 12" Top',
          assetId: 'asset-404',
        },
      ],
    });

    const validation = validateEventDemandSummary(summary);
    expect(validation.valid).toBe(true);
    expect(summary.generatorVersion).toBe(WSS_DEMAND_SUMMARY_GENERATOR_VERSION);
    expect(summary.linkedModelDemands).toEqual([
      {
        modelId: 'mod-sub-18',
        modelName: 'Touring 18" Sub',
        quantity: 32,
        domainGroup: EMBED_DOMAIN_GROUPS.SUBWOOFERS,
      },
      {
        modelId: 'mod-sub-point',
        modelName: 'Point Sub',
        quantity: 1,
        domainGroup: EMBED_DOMAIN_GROUPS.SUBWOOFERS,
      },
      {
        modelId: 'mod-top-12',
        modelName: 'Main 12" Top',
        quantity: 3,
        domainGroup: EMBED_DOMAIN_GROUPS.PA_SPEAKERS,
      },
    ]);
    expect(summary.unlinkedAdvisories).toEqual([
      {
        label: 'House Fill',
        entityKind: 'item',
        reason: 'Not linked to a StageManifest catalog model',
      },
    ]);
    expect(summary.preflight.warningCount).toBe(3);
    expect(summary.preflight.highlights.map((h) => h.code)).toEqual([
      'missing_catalog_speaker_asset',
      'low_coverage_homogeneity',
      'negative_stage_rejection',
    ]);
  });

  it('emits info and warning preflight highlights for empty scenes without audience surfaces', () => {
    const baseScene = createClubCardioidPaScene();
    const summary = buildWssEventDemandSummary({
      scene: {
        ...baseScene,
        surfaces: [],
        pointSources: [],
        subArrays: [],
      },
      speakerMap: getBuiltinSpeakerMap(),
    });

    expect(validateEventDemandSummary(summary).valid).toBe(true);
    expect(summary.preflight.infoCount).toBe(1);
    expect(summary.preflight.warningCount).toBe(1);
    expect(summary.preflight.highlights.map((h) => h.code)).toEqual([
      'no_speakers_placed',
      'no_audience_surface',
    ]);
  });
});
