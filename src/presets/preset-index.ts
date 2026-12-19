// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Metadata-only registry and lazy dynamic loader for built-in Demo Venue Presets.
 */

import { loadOnce } from 'stagebus/ui/lazy-load';
import type { ProjectScene } from '../domain/scene/project-types.js';
import { createClubCardioidPaScene } from './club-cardioid-pa.js';

/** Identifier of a built-in demo venue preset. */
export type VenuePresetId =
  'club-cardioid-pa' | 'festival-endfire-delays' | 'theater-raked-balcony';

/** Default built-in preset ID booted synchronously on first visit. */
export const DEFAULT_PRESET_ID: VenuePresetId = 'club-cardioid-pa';

/** Stable entity IDs used across the built-in demo venue presets. */
export const PRESET_ENTITY_IDS = {
  pointSources: ['ps-main-l', 'ps-fill-l', 'ps-delay-l', 'ps-pros-l', 'ps-balc-l'],
  subArrays: ['sa-center-cardioid', 'sa-endfire-c', 'sa-arc'],
  dspGroups: [
    'grp-mains',
    'grp-fills',
    'grp-subs',
    'grp-delays',
    'grp-proscenium',
    'grp-balcony-fills',
    'grp-arc-subs',
  ],
  surfaces: ['surf-floor', 'surf-stage', 'surf-field', 'surf-orchestra', 'surf-balcony'],
  virtualMics: ['mic-foh', 'mic-front', 'mic-stage-vox', 'mic-rear', 'mic-orch-mid', 'mic-balcony'],
} as const;

/** Point-source ID literal union for built-in demo presets. */
export type PresetPointSourceId = (typeof PRESET_ENTITY_IDS.pointSources)[number];
/** Subwoofer-array ID literal union for built-in demo presets. */
export type PresetSubArrayId = (typeof PRESET_ENTITY_IDS.subArrays)[number];
/** DSP-group ID literal union for built-in demo presets. */
export type PresetDspGroupId = (typeof PRESET_ENTITY_IDS.dspGroups)[number];
/** Audience/stage surface ID literal union for built-in demo presets. */
export type PresetSurfaceId = (typeof PRESET_ENTITY_IDS.surfaces)[number];
/** Virtual microphone ID literal union for built-in demo presets. */
export type PresetVirtualMicId = (typeof PRESET_ENTITY_IDS.virtualMics)[number];

/** Lightweight metadata descriptor for a built-in demo venue preset. */
export interface DemoVenuePresetMeta {
  readonly id: VenuePresetId;
  readonly name: string;
  readonly summary: string;
}

/** Ordered metadata catalog of built-in demo venue presets. */
export const DEMO_VENUE_PRESETS: readonly DemoVenuePresetMeta[] = [
  {
    id: 'club-cardioid-pa',
    name: 'Live Club — 12" Mains + Cardioid Subs + Front Fills',
    summary:
      '18 m × 12 m standing music club with flown 12" L/R tops, center 2-pair cardioid 18" subwoofer array, 8" stage-lip front fills, and stage vocal rejection zone.',
  },
  {
    id: 'festival-endfire-delays',
    name: 'Outdoor Field — 15" Mains + End-Fire Subs + Delay Ring',
    summary:
      '55 m × 30 m outdoor festival field with long-throw 15" mains, 4-deep end-fire dual-18" subs, and time-aligned 12" delay towers at 26 m.',
  },
  {
    id: 'theater-raked-balcony',
    name: 'Raked Auditorium & Balcony — Multi-Tier Point Sources',
    summary:
      '26 m raked theater with sloped orchestra seating, elevated balcony tier, upper balcony delay fills, and broadside electronic-arc subwoofers.',
  },
];

/** Synchronously constructs the default `'club-cardioid-pa'` venue scene to avoid double-fit flashes on boot. */
export function createDefaultPresetScene(): ProjectScene {
  return createClubCardioidPaScene();
}

/** Dynamically imports and constructs the `ProjectScene` for `presetId` (defaulting to club synchronously). */
export async function loadDemoPresetScene(presetId: string): Promise<ProjectScene> {
  switch (presetId) {
    case 'festival-endfire-delays': {
      const { createFestivalEndfireDelaysScene } = await loadOnce(
        `preset:${presetId}`,
        () => import('./festival-endfire-delays.js'),
      );
      return createFestivalEndfireDelaysScene();
    }
    case 'theater-raked-balcony': {
      const { createTheaterRakedBalconyScene } = await loadOnce(
        `preset:${presetId}`,
        () => import('./theater-raked-balcony.js'),
      );
      return createTheaterRakedBalconyScene();
    }
    case 'club-cardioid-pa':
    default: {
      return createClubCardioidPaScene();
    }
  }
}
