// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure, stateless `ProjectScene` transition functions and entity factory helpers
 * consumed by `SceneVenueMutator` and `SceneEntityMutator` (`src/state/scene-store-mutators.ts`).
 */

import { DEFAULT_SOURCE_DSP_CONFIG, type SourceDspConfigPatch } from 'stagebus/dsp';
import { DEFAULT_GROUND_REFLECTOR, findGroundReflector } from '../domain/scene/ground-reflector.js';
import type {
  AudienceSurface,
  DspGroup,
  PointSourceInstance,
  ProjectScene,
  SubArrayInstance,
  VirtualMicInstance,
} from '../domain/scene/project-types.js';

/** Default color cycle assigned to new DSP groups and virtual microphones. */
export const GROUP_PALETTE = [
  '#38bdf8',
  '#10b981',
  '#f59e0b',
  '#a855f7',
  '#ec4899',
  '#eab308',
] as const;

/** Patch shape accepted when updating an existing DSP group. */
export type DspGroupPatch = Partial<Omit<DspGroup, 'id' | 'dsp'>> & {
  dsp?: SourceDspConfigPatch;
};

/** Patch shape accepted when adjusting venue plan/section bounds. */
export interface VenueBoundsPatch {
  readonly xMin?: number;
  readonly xMax?: number;
  readonly yMin?: number;
  readonly yMax?: number;
  readonly zMax?: number;
}

/** Updates or creates the default ground reflector entry on a scene. */
export function mutateGroundReflection(
  scene: ProjectScene,
  enabled: boolean,
  reflectionFactor?: number,
): ProjectScene {
  const existing = findGroundReflector(scene);
  const updated = existing
    ? scene.reflectors.map((r) =>
        r.id === DEFAULT_GROUND_REFLECTOR.id
          ? {
              ...r,
              enabled,
              reflectionFactor: reflectionFactor ?? r.reflectionFactor,
            }
          : r,
      )
    : [
        ...scene.reflectors,
        {
          ...DEFAULT_GROUND_REFLECTOR,
          enabled,
          reflectionFactor: reflectionFactor ?? DEFAULT_GROUND_REFLECTOR.reflectionFactor,
        },
      ];
  return { ...scene, reflectors: updated };
}

/** Clamps and applies a venue bounds patch across plan and section bounds. */
export function mutateVenueBounds(scene: ProjectScene, patch: VenueBoundsPatch): ProjectScene {
  const rawXMin = patch.xMin ?? scene.planBounds.xMin;
  const rawXMax = patch.xMax ?? scene.planBounds.xMax;
  const xMin = Math.min(rawXMin, rawXMax - 4);
  const xMax = Math.max(rawXMax, xMin + 4);

  const rawYMin = patch.yMin ?? scene.planBounds.yMin;
  const rawYMax = patch.yMax ?? scene.planBounds.yMax;
  const yMin = Math.min(rawYMin, rawYMax - 4);
  const yMax = Math.max(rawYMax, yMin + 4);

  const zMax = Math.max(2, patch.zMax ?? scene.sectionBounds.zMax);
  const clampedSliceY = Math.max(yMin, Math.min(yMax, scene.sectionBounds.sliceYM));

  return {
    ...scene,
    planBounds: { xMin, xMax, yMin, yMax },
    sectionBounds: {
      ...scene.sectionBounds,
      xMin,
      xMax,
      zMax,
      sliceYM: clampedSliceY,
    },
  };
}

/** Constructs a new `DspGroup` initialized with sensible defaults. */
export function createDspGroup(
  scene: ProjectScene,
  id: string,
  partial?: Partial<DspGroup>,
): DspGroup {
  const idx = scene.dspGroups.length;
  return {
    id: partial?.id ?? id,
    name: partial?.name ?? `DSP Group ${idx + 1}`,
    color: partial?.color ?? GROUP_PALETTE[idx % GROUP_PALETTE.length],
    dsp: partial?.dsp ?? { ...DEFAULT_SOURCE_DSP_CONFIG },
  };
}

/** Applies a patch (including nested high/low-pass DSP filter patches) to a target group. */
export function mutateDspGroup(
  scene: ProjectScene,
  groupId: string,
  patch: DspGroupPatch,
): ProjectScene {
  return {
    ...scene,
    dspGroups: scene.dspGroups.map((g) =>
      g.id === groupId
        ? {
            ...g,
            ...patch,
            dsp: patch.dsp
              ? {
                  ...g.dsp,
                  ...patch.dsp,
                  highPass: patch.dsp.highPass
                    ? { ...g.dsp.highPass, ...patch.dsp.highPass }
                    : g.dsp.highPass,
                  lowPass: patch.dsp.lowPass
                    ? { ...g.dsp.lowPass, ...patch.dsp.lowPass }
                    : g.dsp.lowPass,
                }
              : g.dsp,
          }
        : g,
    ),
  };
}

/** Removes a DSP group and reassigns dependent point sources and sub arrays to `fallbackGroupId`. */
export function mutateRemoveDspGroup(
  scene: ProjectScene,
  groupId: string,
  fallbackGroupId: string,
): ProjectScene {
  return {
    ...scene,
    dspGroups: scene.dspGroups.filter((g) => g.id !== groupId),
    pointSources: scene.pointSources.map((ps) =>
      ps.dspGroupId === groupId ? { ...ps, dspGroupId: fallbackGroupId } : ps,
    ),
    subArrays: scene.subArrays.map((sa) =>
      sa.dspGroupId === groupId ? { ...sa, dspGroupId: fallbackGroupId } : sa,
    ),
  };
}

/** Constructs a new `PointSourceInstance` with default speaker and aiming parameters. */
export function createPointSource(
  scene: ProjectScene,
  id: string,
  defaultGroupId: string,
  partial?: Partial<PointSourceInstance>,
): PointSourceInstance {
  const idx = scene.pointSources.length + 1;
  return {
    id: partial?.id ?? id,
    name: partial?.name ?? `Point Source ${idx}`,
    speakerId: partial?.speakerId ?? 'builtin-top-12-90x60',
    dspGroupId: partial?.dspGroupId ?? defaultGroupId,
    position: partial?.position ?? { x: 0.5, y: 4.0, z: 3.5 },
    orientation: partial?.orientation ?? { azimuthDeg: -10, tiltDeg: -10, rollDeg: 0 },
    mirrorLeftRight: partial?.mirrorLeftRight ?? true,
    trimGainDb: partial?.trimGainDb ?? 0,
    trimDelayMs: partial?.trimDelayMs ?? 0,
    invertPolarity: partial?.invertPolarity ?? false,
    muted: partial?.muted ?? false,
  };
}

/** Constructs a new `SubArrayInstance` with default subwoofer array geometry. */
export function createSubArray(
  scene: ProjectScene,
  id: string,
  defaultGroupId: string,
  partial?: Partial<SubArrayInstance>,
): SubArrayInstance {
  const idx = scene.subArrays.length + 1;
  return {
    id: partial?.id ?? id,
    name: partial?.name ?? `Sub Array ${idx}`,
    speakerId: partial?.speakerId ?? 'builtin-sub-18-reflex',
    dspGroupId: partial?.dspGroupId ?? defaultGroupId,
    mode: partial?.mode ?? 'cardioid-csa',
    boxCount: partial?.boxCount ?? 4,
    origin: partial?.origin ?? { x: 0.4, y: 0, z: 0.35 },
    azimuthDeg: partial?.azimuthDeg ?? 0,
    spacingM: partial?.spacingM ?? 1.4,
    cardioidDepthOffsetM: partial?.cardioidDepthOffsetM ?? 0.85,
    tuningFrequencyHz: partial?.tuningFrequencyHz ?? 63,
    arcAngleDeg: partial?.arcAngleDeg ?? 75,
    muted: partial?.muted ?? false,
  };
}

/** Constructs a new `AudienceSurface` zone with default dimensions. */
export function createAudienceSurface(
  scene: ProjectScene,
  id: string,
  partial?: Partial<AudienceSurface>,
): AudienceSurface {
  const idx = scene.surfaces.length + 1;
  return {
    id: partial?.id ?? id,
    name: partial?.name ?? `Audience Zone ${idx}`,
    role: partial?.role ?? 'audience',
    enabled: partial?.enabled ?? true,
    xStart: partial?.xStart ?? 4,
    xEnd: partial?.xEnd ?? 18,
    yCenter: partial?.yCenter ?? 0,
    widthStart: partial?.widthStart ?? 12,
    widthEnd: partial?.widthEnd ?? 12,
    zStart: partial?.zStart ?? 0,
    zEnd: partial?.zEnd ?? 0,
    earHeightM: partial?.earHeightM ?? 1.65,
  };
}

/** Constructs a new `VirtualMicInstance` using the group color palette. */
export function createVirtualMic(
  scene: ProjectScene,
  id: string,
  partial?: Partial<VirtualMicInstance>,
): VirtualMicInstance {
  const idx = scene.virtualMics.length + 1;
  return {
    id: partial?.id ?? id,
    name: partial?.name ?? `Virtual Mic ${idx}`,
    color: partial?.color ?? GROUP_PALETTE[(idx - 1) % GROUP_PALETTE.length],
    position: partial?.position ?? { x: 10, y: 0, z: 1.65 },
    enabled: partial?.enabled ?? true,
  };
}
