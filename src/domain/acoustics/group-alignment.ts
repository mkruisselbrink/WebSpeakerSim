// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure inter-group time & phase alignment solver at a Virtual Microphone position.
 */

import { computeSpeedOfSoundMpS } from 'stagebus/acoustics';
import { compileDspChain, evaluateCompiledDspAtFrequency } from 'stagebus/dsp';
import type { SpeakerDefinition } from '../speaker/speaker-schema.js';
import type { DspGroup, ProjectScene } from '../scene/project-types.js';
import { expandSceneRadiators } from './radiator-expander.js';
import {
  computeTimeAlignmentAtPoint,
  type TimeAlignmentRecommendation,
} from './sub-array-designer.js';
import type { Vec3 } from './transform3d.js';

/** Status explaining whether inter-group alignment can be computed. */
export type GroupAlignmentStatus = 'ok' | 'same-group' | 'ref-inactive' | 'target-inactive';

/** Resolved reference/target DSP groups and computed arrival/phase alignment recommendation. */
export interface GroupAlignmentPreview {
  readonly refGroup: DspGroup | undefined;
  readonly targetGroup: DspGroup | undefined;
  readonly refGroupId: string;
  readonly targetGroupId: string;
  readonly status: GroupAlignmentStatus;
  readonly recommendation: TimeAlignmentRecommendation | null;
}

/** Concrete DSP delay/polarity patch derived from a `GroupAlignmentPreview`. */
export interface AlignmentPatchPlan {
  readonly alreadyAligned: boolean;
  readonly recommendedTargetDelayMs: number;
  readonly delayAdjustmentMs: number;
  readonly refGroupId: string;
  readonly refDelayPatchMs: number | null;
  readonly targetGroupId: string;
  readonly targetDelayMs: number;
  readonly targetInvertPolarity: boolean;
  readonly summaryMessage: string;
}

/** Computes an idempotent delay/polarity patch plan and summary message from an alignment preview. */
export function planAlignmentPatch(
  preview: GroupAlignmentPreview,
  micName: string,
): AlignmentPatchPlan | null {
  const { refGroup, targetGroup, recommendation: rec } = preview;
  if (!rec || !refGroup || !targetGroup) return null;

  const isTargetOrWithinTolerance = rec.recommendedDeltaDelayMs > -0.05;
  const recommendedTargetDelayMs =
    rec.recommendedDeltaDelayMs >= 0 ? Math.round(rec.recommendedDeltaDelayMs * 100) / 100 : 0;
  const delayAdjustmentMs = recommendedTargetDelayMs - targetGroup.dsp.delayMs;
  const alreadyAligned =
    isTargetOrWithinTolerance &&
    Math.abs(delayAdjustmentMs) < 0.05 &&
    targetGroup.dsp.invertPolarity === rec.recommendedInvertPolarity;

  if (isTargetOrWithinTolerance) {
    return {
      alreadyAligned,
      recommendedTargetDelayMs,
      delayAdjustmentMs,
      refGroupId: refGroup.id,
      refDelayPatchMs: null,
      targetGroupId: targetGroup.id,
      targetDelayMs: recommendedTargetDelayMs,
      targetInvertPolarity: rec.recommendedInvertPolarity,
      summaryMessage: `Aligned "${targetGroup.name}" to "${refGroup.name}" at ${micName}: ${recommendedTargetDelayMs.toFixed(2)} ms${
        rec.recommendedInvertPolarity ? ' (Ø Inv)' : ''
      }`,
    };
  }

  const extraRefDelay =
    Math.round((refGroup.dsp.delayMs + Math.abs(rec.recommendedDeltaDelayMs)) * 100) / 100;
  return {
    alreadyAligned: false,
    recommendedTargetDelayMs,
    delayAdjustmentMs,
    refGroupId: refGroup.id,
    refDelayPatchMs: extraRefDelay,
    targetGroupId: targetGroup.id,
    targetDelayMs: 0,
    targetInvertPolarity: rec.recommendedInvertPolarity,
    summaryMessage: `Delayed closer group "${refGroup.name}" to ${extraRefDelay.toFixed(2)} ms to match "${targetGroup.name}" at ${micName}`,
  };
}

/** Computes a time and polarity alignment preview between two DSP groups at `micPosition` and `alignFreqHz`. */
export function computeGroupAlignmentPreview(
  scene: ProjectScene,
  speakerMap: ReadonlyMap<string, SpeakerDefinition>,
  requestedRefGroupId: string,
  requestedTargetGroupId: string,
  micPosition: Vec3,
  alignFreqHz: number,
): GroupAlignmentPreview {
  const groups = scene.dspGroups;
  const refGroupId = groups.find((g) => g.id === requestedRefGroupId)?.id ?? groups[0]?.id ?? '';
  const explicitTarget = groups.find((g) => g.id === requestedTargetGroupId)?.id;
  const targetGroupId = explicitTarget ?? groups.find((g) => g.id !== refGroupId)?.id ?? refGroupId;

  const radiators = expandSceneRadiators(scene, speakerMap);
  const c = computeSpeedOfSoundMpS(scene.atmosphere);
  const refGroup = groups.find((g) => g.id === refGroupId);
  const targetGroup = groups.find((g) => g.id === targetGroupId);

  const refSources = radiators
    .filter((r) => r.dspGroupId === refGroupId)
    .map((r) => ({
      position: r.position,
      electronicDelayMs: r.dspChain.delaySeconds * 1000,
    }));

  const tgtBaseDelayMs = targetGroup?.dsp.delayMs ?? 0;
  const tgtSources = radiators
    .filter((r) => r.dspGroupId === targetGroupId)
    .map((r) => ({
      position: r.position,
      electronicDelayMs: Math.max(0, r.dspChain.delaySeconds * 1000 - tgtBaseDelayMs),
    }));

  let phaseDiffRad = 0;
  if (refGroup && targetGroup) {
    const refChain = compileDspChain({ ...refGroup.dsp, delayMs: 0, invertPolarity: false });
    const tgtChain = compileDspChain({ ...targetGroup.dsp, delayMs: 0, invertPolarity: false });
    const hRef = evaluateCompiledDspAtFrequency(refChain, alignFreqHz);
    const hTgt = evaluateCompiledDspAtFrequency(tgtChain, alignFreqHz);
    phaseDiffRad = Math.atan2(hRef.im, hRef.re) - Math.atan2(hTgt.im, hTgt.re);
  }

  let status: GroupAlignmentStatus = 'ok';
  if (refGroupId === targetGroupId) {
    status = 'same-group';
  } else if (refSources.length === 0) {
    status = 'ref-inactive';
  } else if (tgtSources.length === 0) {
    status = 'target-inactive';
  }

  const recommendation =
    status === 'ok'
      ? computeTimeAlignmentAtPoint(refSources, tgtSources, micPosition, c, phaseDiffRad)
      : null;

  return {
    refGroup,
    targetGroup,
    refGroupId,
    targetGroupId,
    status,
    recommendation,
  };
}
