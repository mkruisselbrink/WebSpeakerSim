// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Outdoor Field — 15" Mains + End-Fire Subs + Delay Ring demo venue scene.
 */

import { DEFAULT_SOURCE_DSP_CONFIG } from 'stagebus/dsp';
import { DEFAULT_GROUND_REFLECTOR } from '../domain/scene/ground-reflector.js';
import type { ProjectScene } from '../domain/scene/project-types.js';

/** Creates the Outdoor Field — 15" Mains + End-Fire Subs + Delay Ring demo scene. */
export function createFestivalEndfireDelaysScene(): ProjectScene {
  return {
    id: 'festival-endfire-delays',
    name: 'Outdoor Field — 15" Mains + End-Fire Subs + Delay Ring',
    driveOffsetDb: -3,
    atmosphere: {
      temperatureCelsius: 26,
      relativeHumidityPercent: 45,
      pressureKpa: 101.325,
    },
    reflectors: [{ ...DEFAULT_GROUND_REFLECTOR, reflectionFactor: 0.75, enabled: true }],
    bandSelection: {
      kind: 'band-average',
      label: 'Broadband Music (A-Weighted)',
      minHz: 31.5,
      maxHz: 16000,
      weighting: 'A',
      spectrumShape: 'music',
    },
    planBounds: { xMin: -8, xMax: 56, yMin: -18, yMax: 18 },
    sectionBounds: { xMin: -8, xMax: 56, zMin: 0, zMax: 10, sliceYM: 0 },
    defaultListenerHeightM: 1.65,
    surfaces: [
      {
        id: 'surf-field',
        name: 'Festival Audience Field',
        role: 'audience',
        enabled: true,
        xStart: 3,
        xEnd: 52,
        yCenter: 0,
        widthStart: 24,
        widthEnd: 32,
        zStart: 0,
        zEnd: 0,
        earHeightM: 1.65,
      },
      {
        id: 'surf-stage',
        name: 'Festival Stage',
        role: 'stage',
        enabled: true,
        xStart: -7,
        xEnd: -1.0,
        yCenter: 0,
        widthStart: 14,
        widthEnd: 14,
        zStart: 1.4,
        zEnd: 1.4,
        earHeightM: 1.6,
      },
    ],
    dspGroups: [
      {
        id: 'grp-mains',
        name: 'Main 15" L/R',
        color: '#38bdf8',
        dsp: {
          ...DEFAULT_SOURCE_DSP_CONFIG,
          gainDb: 0,
          delayMs: 9.2,
          highPass: { topology: 'linkwitz-riley-24', frequencyHz: 80 },
        },
      },
      {
        id: 'grp-delays',
        name: '26 m Delay Towers',
        color: '#a855f7',
        dsp: {
          ...DEFAULT_SOURCE_DSP_CONFIG,
          gainDb: -3,
          delayMs: 84.5,
          highPass: { topology: 'butterworth-24', frequencyHz: 85 },
        },
      },
      {
        id: 'grp-subs',
        name: 'End-Fire Dual-18" Subs',
        color: '#f59e0b',
        dsp: {
          ...DEFAULT_SOURCE_DSP_CONFIG,
          gainDb: 2,
          delayMs: 0,
          highPass: { topology: 'butterworth-24', frequencyHz: 30 },
          lowPass: { topology: 'linkwitz-riley-24', frequencyHz: 80 },
        },
      },
    ],
    pointSources: [
      {
        id: 'ps-main-l',
        name: 'Main Hang L',
        speakerId: 'builtin-top-15-60x40',
        dspGroupId: 'grp-mains',
        position: { x: 0.5, y: 8.0, z: 6.2 },
        orientation: { azimuthDeg: -10, tiltDeg: -9, rollDeg: 0 },
        mirrorLeftRight: true,
        trimGainDb: 0,
        trimDelayMs: 0,
        invertPolarity: false,
        muted: false,
      },
      {
        id: 'ps-delay-l',
        name: 'Delay Tower L',
        speakerId: 'builtin-top-12-90x60',
        dspGroupId: 'grp-delays',
        position: { x: 26, y: 11, z: 5.2 },
        orientation: { azimuthDeg: -12, tiltDeg: -10, rollDeg: 0 },
        mirrorLeftRight: true,
        trimGainDb: 0,
        trimDelayMs: 0,
        invertPolarity: false,
        muted: false,
      },
    ],
    subArrays: [
      {
        id: 'sa-endfire-c',
        name: 'Center 4-Deep End-Fire Subs',
        speakerId: 'builtin-sub-218-reflex',
        dspGroupId: 'grp-subs',
        mode: 'end-fire',
        boxCount: 4,
        origin: { x: 0.4, y: 0, z: 0.3 },
        azimuthDeg: 0,
        spacingM: 1.25,
        cardioidDepthOffsetM: 0.85,
        tuningFrequencyHz: 68,
        arcAngleDeg: 70,
        muted: false,
      },
    ],
    virtualMics: [
      {
        id: 'mic-foh',
        name: 'FOH Tent (24 m)',
        color: '#38bdf8',
        position: { x: 24, y: 0, z: 1.65 },
        enabled: true,
      },
      {
        id: 'mic-rear',
        name: 'Rear Field (42 m)',
        color: '#a855f7',
        position: { x: 42, y: 3, z: 1.65 },
        enabled: true,
      },
    ],
  };
}
