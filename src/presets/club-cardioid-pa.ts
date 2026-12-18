// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Live Club — 12" Mains + Cardioid Subs + Front Fills demo venue scene.
 */

import { DEFAULT_ATMOSPHERE } from 'stagebus/acoustics';
import { DEFAULT_SOURCE_DSP_CONFIG } from 'stagebus/dsp';
import { DEFAULT_GROUND_REFLECTOR } from '../domain/scene/ground-reflector.js';
import type { ProjectScene } from '../domain/scene/project-types.js';

/** Creates the Live Club — 12" Mains + Cardioid Subs + Front Fills demo scene. */
export function createClubCardioidPaScene(): ProjectScene {
  return {
    id: 'club-cardioid-pa',
    name: 'Live Club — 12" Mains + Cardioid Subs + Front Fills',
    driveOffsetDb: -6,
    atmosphere: { ...DEFAULT_ATMOSPHERE },
    reflectors: [{ ...DEFAULT_GROUND_REFLECTOR, reflectionFactor: 0.9, enabled: true }],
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
    surfaces: [
      {
        id: 'surf-floor',
        name: 'Main Standing Floor',
        role: 'audience',
        enabled: true,
        xStart: 1.5,
        xEnd: 18.5,
        yCenter: 0,
        widthStart: 12,
        widthEnd: 12,
        zStart: 0,
        zEnd: 0,
        earHeightM: 1.65,
      },
      {
        id: 'surf-stage',
        name: 'Stage Deck',
        role: 'stage',
        enabled: true,
        xStart: -4.2,
        xEnd: -0.8,
        yCenter: 0,
        widthStart: 9,
        widthEnd: 9,
        zStart: 0.9,
        zEnd: 0.9,
        earHeightM: 1.55,
      },
    ],
    dspGroups: [
      {
        id: 'grp-mains',
        name: 'Main L/R Tops',
        color: '#38bdf8',
        dsp: {
          ...DEFAULT_SOURCE_DSP_CONFIG,
          gainDb: 0,
          delayMs: 1.8,
          highPass: { topology: 'linkwitz-riley-24', frequencyHz: 90 },
        },
      },
      {
        id: 'grp-fills',
        name: 'Front Fills',
        color: '#10b981',
        dsp: {
          ...DEFAULT_SOURCE_DSP_CONFIG,
          gainDb: -6,
          delayMs: 3.4,
          highPass: { topology: 'linkwitz-riley-24', frequencyHz: 100 },
        },
      },
      {
        id: 'grp-subs',
        name: 'Cardioid Sub Array',
        color: '#f59e0b',
        dsp: {
          ...DEFAULT_SOURCE_DSP_CONFIG,
          gainDb: 3,
          delayMs: 0,
          highPass: { topology: 'butterworth-24', frequencyHz: 32 },
          lowPass: { topology: 'linkwitz-riley-24', frequencyHz: 90 },
        },
      },
    ],
    pointSources: [
      {
        id: 'ps-main-l',
        name: 'Main L',
        speakerId: 'builtin-top-12-90x60',
        dspGroupId: 'grp-mains',
        position: { x: 0.4, y: 4.5, z: 3.8 },
        orientation: { azimuthDeg: -12, tiltDeg: -11, rollDeg: 0 },
        mirrorLeftRight: true,
        trimGainDb: 0,
        trimDelayMs: 0,
        invertPolarity: false,
        muted: false,
      },
      {
        id: 'ps-fill-l',
        name: 'Front Fill L',
        speakerId: 'builtin-top-8-90x70',
        dspGroupId: 'grp-fills',
        position: { x: 0.1, y: 1.6, z: 1.05 },
        orientation: { azimuthDeg: 0, tiltDeg: 4, rollDeg: 90 },
        mirrorLeftRight: true,
        trimGainDb: 0,
        trimDelayMs: 0,
        invertPolarity: false,
        muted: false,
      },
    ],
    subArrays: [
      {
        id: 'sa-center-cardioid',
        name: 'Center Cardioid Subs',
        speakerId: 'builtin-sub-18-reflex',
        dspGroupId: 'grp-subs',
        mode: 'cardioid-csa',
        boxCount: 4,
        origin: { x: 0.5, y: 0, z: 0.35 },
        azimuthDeg: 0,
        spacingM: 1.4,
        cardioidDepthOffsetM: 0.85,
        tuningFrequencyHz: 63,
        arcAngleDeg: 60,
        muted: false,
      },
    ],
    virtualMics: [
      {
        id: 'mic-foh',
        name: 'FOH Mix Position',
        color: '#38bdf8',
        position: { x: 13.5, y: 0, z: 1.65 },
        enabled: true,
      },
      {
        id: 'mic-front',
        name: 'Front Row Center',
        color: '#10b981',
        position: { x: 2.5, y: 0, z: 1.65 },
        enabled: true,
      },
      {
        id: 'mic-stage-vox',
        name: 'Downstage Vocal Mic',
        color: '#ef4444',
        position: { x: -1.5, y: 0, z: 2.45 },
        enabled: true,
      },
    ],
  };
}
