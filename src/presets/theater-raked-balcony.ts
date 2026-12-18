// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Raked Auditorium & Balcony — Multi-Tier Point Sources demo venue scene.
 */

import { DEFAULT_ATMOSPHERE } from 'stagebus/acoustics';
import { DEFAULT_SOURCE_DSP_CONFIG } from 'stagebus/dsp';
import { DEFAULT_GROUND_REFLECTOR } from '../domain/scene/ground-reflector.js';
import type { ProjectScene } from '../domain/scene/project-types.js';

/** Creates the Raked Auditorium & Balcony — Multi-Tier Point Sources demo scene. */
export function createTheaterRakedBalconyScene(): ProjectScene {
  return {
    id: 'theater-raked-balcony',
    name: 'Raked Auditorium & Balcony — Multi-Tier Point Sources',
    driveOffsetDb: -8,
    atmosphere: { ...DEFAULT_ATMOSPHERE },
    reflectors: [{ ...DEFAULT_GROUND_REFLECTOR, reflectionFactor: 0.85, enabled: true }],
    bandSelection: {
      kind: 'band-average',
      label: 'Broadband Pink (A-Weighted)',
      minHz: 40,
      maxHz: 16000,
      weighting: 'A',
      spectrumShape: 'pink',
    },
    planBounds: { xMin: -5, xMax: 28, yMin: -10, yMax: 10 },
    sectionBounds: { xMin: -5, xMax: 28, zMin: 0, zMax: 10, sliceYM: 3.5 },
    defaultListenerHeightM: 1.2,
    surfaces: [
      {
        id: 'surf-orchestra',
        name: 'Raked Orchestra Seating',
        role: 'audience',
        enabled: true,
        xStart: 2.0,
        xEnd: 24.0,
        yCenter: 0,
        widthStart: 14,
        widthEnd: 18,
        zStart: 0.0,
        zEnd: 2.6,
        earHeightM: 1.2,
      },
      {
        id: 'surf-balcony',
        name: 'Upper Balcony Tier',
        role: 'audience',
        enabled: true,
        xStart: 15.0,
        xEnd: 26.0,
        yCenter: 0,
        widthStart: 17,
        widthEnd: 18,
        zStart: 4.8,
        zEnd: 7.0,
        earHeightM: 1.2,
      },
      {
        id: 'surf-stage',
        name: 'Theater Stage',
        role: 'stage',
        enabled: true,
        xStart: -4.5,
        xEnd: -0.8,
        yCenter: 0,
        widthStart: 12,
        widthEnd: 12,
        zStart: 0.8,
        zEnd: 0.8,
        earHeightM: 1.5,
      },
    ],
    dspGroups: [
      {
        id: 'grp-proscenium',
        name: 'Proscenium Mains',
        color: '#38bdf8',
        dsp: {
          ...DEFAULT_SOURCE_DSP_CONFIG,
          gainDb: 0,
          delayMs: 0,
          highPass: { topology: 'linkwitz-riley-24', frequencyHz: 85 },
        },
      },
      {
        id: 'grp-balcony-fills',
        name: 'Balcony Delay Fills',
        color: '#22c55e',
        dsp: {
          ...DEFAULT_SOURCE_DSP_CONFIG,
          gainDb: -5,
          delayMs: 41.0,
          highPass: { topology: 'butterworth-24', frequencyHz: 95 },
        },
      },
      {
        id: 'grp-arc-subs',
        name: 'Electronic Arc Subs',
        color: '#f59e0b',
        dsp: {
          ...DEFAULT_SOURCE_DSP_CONFIG,
          gainDb: 0,
          delayMs: 0,
          highPass: { topology: 'butterworth-24', frequencyHz: 35 },
          lowPass: { topology: 'linkwitz-riley-24', frequencyHz: 85 },
        },
      },
    ],
    pointSources: [
      {
        id: 'ps-pros-l',
        name: 'Proscenium L',
        speakerId: 'builtin-top-12-90x60',
        dspGroupId: 'grp-proscenium',
        position: { x: 0.2, y: 6.2, z: 5.4 },
        orientation: { azimuthDeg: -14, tiltDeg: -13, rollDeg: 0 },
        mirrorLeftRight: true,
        trimGainDb: 0,
        trimDelayMs: 0,
        invertPolarity: false,
        muted: false,
      },
      {
        id: 'ps-balc-l',
        name: 'Balcony Delay L',
        speakerId: 'builtin-top-10-90x60',
        dspGroupId: 'grp-balcony-fills',
        position: { x: 14.2, y: 5.0, z: 7.8 },
        orientation: { azimuthDeg: -8, tiltDeg: -12, rollDeg: 0 },
        mirrorLeftRight: true,
        trimGainDb: 0,
        trimDelayMs: 0,
        invertPolarity: false,
        muted: false,
      },
    ],
    subArrays: [
      {
        id: 'sa-arc',
        name: 'Under-Stage Delay Arc Subs',
        speakerId: 'builtin-sub-18-reflex',
        dspGroupId: 'grp-arc-subs',
        mode: 'delay-arc',
        boxCount: 6,
        origin: { x: 0.2, y: 0, z: 0.35 },
        azimuthDeg: 0,
        spacingM: 1.5,
        cardioidDepthOffsetM: 0.8,
        tuningFrequencyHz: 63,
        arcAngleDeg: 85,
        muted: false,
      },
    ],
    virtualMics: [
      {
        id: 'mic-orch-mid',
        name: 'Orchestra Center (12 m)',
        color: '#38bdf8',
        position: { x: 12, y: 0, z: 2.38 },
        enabled: true,
      },
      {
        id: 'mic-balcony',
        name: 'Balcony Row D (20 m)',
        color: '#22c55e',
        position: { x: 20, y: 3.5, z: 7.0 },
        enabled: true,
      },
    ],
  };
}
