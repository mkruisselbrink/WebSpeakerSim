// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Minimal empty fallback `ProjectScene` used by `ProjectStore` before a demo preset
 * or saved workspace is loaded asynchronously.
 */

import { DEFAULT_ATMOSPHERE } from 'stagebus/acoustics';
import { DEFAULT_SOURCE_DSP_CONFIG } from 'stagebus/dsp';
import { DEFAULT_GROUND_REFLECTOR } from './ground-reflector.js';
import type { ProjectScene } from './project-types.js';

/** Creates a lightweight empty `ProjectScene` with a single default DSP group. */
export function createEmptyProjectScene(): ProjectScene {
  return {
    id: 'empty-scene',
    name: 'Untitled Venue',
    driveOffsetDb: -6,
    atmosphere: { ...DEFAULT_ATMOSPHERE },
    reflectors: [{ ...DEFAULT_GROUND_REFLECTOR, enabled: true }],
    bandSelection: {
      kind: 'band-average',
      label: 'Broadband Pink (A-Weighted)',
      minHz: 31.5,
      maxHz: 16000,
      weighting: 'A',
      spectrumShape: 'pink',
    },
    planBounds: { xMin: -5, xMax: 20, yMin: -7, yMax: 7 },
    sectionBounds: { xMin: -5, xMax: 20, zMin: 0, zMax: 6, sliceYM: 0 },
    defaultListenerHeightM: 1.65,
    surfaces: [],
    dspGroups: [
      {
        id: 'grp-mains',
        name: 'Mains',
        color: '#38bdf8',
        dsp: { ...DEFAULT_SOURCE_DSP_CONFIG },
      },
    ],
    pointSources: [],
    subArrays: [],
    virtualMics: [],
  };
}
