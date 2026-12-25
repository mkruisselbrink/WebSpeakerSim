// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { DEFAULT_ATMOSPHERE } from 'stagebus/acoustics';
import { DEFAULT_SOURCE_DSP_CONFIG } from 'stagebus/dsp';
import { describe, expect, it } from 'vitest';
import type { PointSourceInstance, ProjectScene } from '../scene/project-types.js';
import { getBuiltinSpeakerMap } from '../speaker/builtin-speakers.js';
import {
  expandSceneRadiators,
  isPointSourceMirrored,
  pointSourceCabinetCount,
} from './radiator-expander.js';

function makePointSource(overrides: Partial<PointSourceInstance> = {}): PointSourceInstance {
  return {
    id: 'ps-1',
    name: 'Main L',
    speakerId: 'builtin-top-12-90x60',
    dspGroupId: 'grp-mains',
    position: { x: 0, y: 4, z: 3 },
    orientation: { azimuthDeg: 0, tiltDeg: -10, rollDeg: 0 },
    mirrorLeftRight: true,
    trimGainDb: 0,
    trimDelayMs: 0,
    invertPolarity: false,
    muted: false,
    ...overrides,
  };
}

function makeScene(pointSources: readonly PointSourceInstance[]): ProjectScene {
  return {
    id: 'test-scene',
    name: 'Radiator Test',
    driveOffsetDb: -6,
    atmosphere: DEFAULT_ATMOSPHERE,
    reflectors: [],
    bandSelection: { kind: 'single', frequencyHz: 1000 },
    planBounds: { xMin: -5, xMax: 20, yMin: -10, yMax: 10 },
    sectionBounds: { xMin: -5, xMax: 20, zMin: 0, zMax: 8, sliceYM: 0 },
    defaultListenerHeightM: 1.65,
    surfaces: [],
    dspGroups: [
      { id: 'grp-mains', name: 'Mains', color: '#38bdf8', dsp: DEFAULT_SOURCE_DSP_CONFIG },
    ],
    pointSources,
    subArrays: [],
    virtualMics: [],
  };
}

describe('radiator-expander', () => {
  const speakerMap = getBuiltinSpeakerMap();

  it('guards centerline mirror sources at |y| <= 1e-3 and counts cabinets consistently', () => {
    const offCenter = makePointSource({ position: { x: 0, y: 3.5, z: 3 }, mirrorLeftRight: true });
    expect(isPointSourceMirrored(offCenter)).toBe(true);
    expect(pointSourceCabinetCount(offCenter)).toBe(2);

    const centerlineZero = makePointSource({
      position: { x: 0, y: 0, z: 3 },
      mirrorLeftRight: true,
    });
    expect(isPointSourceMirrored(centerlineZero)).toBe(false);
    expect(pointSourceCabinetCount(centerlineZero)).toBe(1);

    const centerlineEpsilon = makePointSource({
      position: { x: 0, y: 1e-3, z: 3 },
      mirrorLeftRight: true,
    });
    expect(isPointSourceMirrored(centerlineEpsilon)).toBe(false);
    expect(pointSourceCabinetCount(centerlineEpsilon)).toBe(1);

    const unmirrored = makePointSource({
      position: { x: 0, y: 3.5, z: 3 },
      mirrorLeftRight: false,
    });
    expect(isPointSourceMirrored(unmirrored)).toBe(false);
    expect(pointSourceCabinetCount(unmirrored)).toBe(1);

    const mutedMirrored = makePointSource({
      position: { x: 0, y: 3.5, z: 3 },
      mirrorLeftRight: true,
      muted: true,
    });
    expect(pointSourceCabinetCount(mutedMirrored)).toBe(2);
  });

  it('expands the exact same cabinet count as pointSourceCabinetCount for unmuted sources', () => {
    const offCenter = makePointSource({
      id: 'ps-off',
      position: { x: 0, y: 4.5, z: 3 },
      mirrorLeftRight: true,
    });
    const centerline = makePointSource({
      id: 'ps-center',
      name: 'Center Fill',
      position: { x: 0, y: 0.0005, z: 3 },
      mirrorLeftRight: true,
    });

    const radiators = expandSceneRadiators(makeScene([offCenter, centerline]), speakerMap);
    expect(radiators).toHaveLength(
      pointSourceCabinetCount(offCenter) + pointSourceCabinetCount(centerline),
    );
    expect(radiators.map((r) => r.id)).toEqual(['ps-off', 'ps-off:mirror', 'ps-center']);
  });
});
