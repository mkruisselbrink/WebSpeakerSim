// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { DEFAULT_SOURCE_DSP_CONFIG } from 'stagebus/dsp';
import { describe, expect, it } from 'vitest';
import type { ProjectScene } from '../../domain/scene/project-types.js';
import { getBuiltinSpeakerMap } from '../../domain/speaker/builtin-speakers.js';
import { evaluatePlanGrid, evaluateSectionGrid } from './summation-solver.js';

function createBasePointScene(): ProjectScene {
  return {
    id: 'base-sum',
    name: 'Base Sum',
    driveOffsetDb: 0,
    atmosphere: {
      temperatureCelsius: 20,
      relativeHumidityPercent: 50,
      pressureKpa: 101.325,
    },
    reflectors: [],
    bandSelection: { kind: 'single', frequencyHz: 250 },
    planBounds: { xMin: 0, xMax: 20, yMin: -5, yMax: 5 },
    sectionBounds: { xMin: 0, xMax: 20, zMin: 0, zMax: 5, sliceYM: 0 },
    defaultListenerHeightM: 1.5,
    surfaces: [
      {
        id: 'aud',
        name: 'Audience',
        role: 'audience',
        enabled: true,
        xStart: 2,
        xEnd: 18,
        yCenter: 0,
        widthStart: 8,
        widthEnd: 8,
        zStart: 0,
        zEnd: 0,
        earHeightM: 1.5,
      },
    ],
    dspGroups: [{ id: 'g1', name: 'Mains', color: '#38bdf8', dsp: DEFAULT_SOURCE_DSP_CONFIG }],
    pointSources: [
      {
        id: 's1',
        name: 'Main C',
        speakerId: 'builtin-top-12-90x60',
        dspGroupId: 'g1',
        position: { x: 0, y: 0, z: 1.5 },
        orientation: { azimuthDeg: 0, tiltDeg: 0, rollDeg: 0 },
        mirrorLeftRight: false,
        trimGainDb: 0,
        trimDelayMs: 0,
        invertPolarity: false,
        muted: false,
      },
    ],
    subArrays: [],
    virtualMics: [],
  };
}

describe('summation-solver', () => {
  const speakerMap = getBuiltinSpeakerMap();

  it('evaluates Plan grid with audience surface masking and coverage statistics', () => {
    const scene = createBasePointScene();
    const res = evaluatePlanGrid(scene, speakerMap, 1.0);
    expect(res.cols).toBe(21);
    expect(res.rows).toBe(11);
    expect(res.stats.audienceSampleCount).toBeGreaterThan(100);
    expect(res.stats.maxAudienceSplDb).toBeGreaterThan(res.stats.minAudienceSplDb);
  });

  it('evaluates Side Section vertical X-Z grid across slice plane', () => {
    const scene = createBasePointScene();
    const sec = evaluateSectionGrid(scene, speakerMap, 1.0);
    expect(sec.cols).toBe(21);
    expect(sec.rows).toBe(6);
    expect(sec.splDb.length).toBe(sec.cols * sec.rows);
    expect(sec.splDb.some((v) => Number.isFinite(v) && v > 0)).toBe(true);
  });
});
