// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { DEFAULT_SOURCE_DSP_CONFIG } from 'stagebus/dsp';
import { describe, expect, it } from 'vitest';
import type { ProjectScene } from '../../domain/scene/project-types.js';
import { getBuiltinSpeakerMap } from '../../domain/speaker/builtin-speakers.js';
import { computeGroupAlignmentPreview, planAlignmentPatch } from './group-alignment.js';

function createAlignmentScene(opts?: {
  refX?: number;
  targetX?: number;
  refDelayMs?: number;
  targetDelayMs?: number;
  refMuted?: boolean;
  sameGroup?: boolean;
}): ProjectScene {
  return {
    id: 'align-test',
    name: 'Align Test',
    driveOffsetDb: 0,
    atmosphere: { temperatureCelsius: 20, relativeHumidityPercent: 50, pressureKpa: 101.325 },
    reflectors: [],
    bandSelection: { kind: 'single', frequencyHz: 80 },
    planBounds: { xMin: -2, xMax: 20, yMin: -6, yMax: 6 },
    sectionBounds: { xMin: -2, xMax: 20, zMin: 0, zMax: 6, sliceYM: 0 },
    defaultListenerHeightM: 1.5,
    surfaces: [],
    dspGroups: [
      {
        id: 'mains',
        name: 'Mains',
        color: '#38bdf8',
        dsp: { ...DEFAULT_SOURCE_DSP_CONFIG, delayMs: opts?.refDelayMs ?? 0 },
      },
      {
        id: 'subs',
        name: 'Subs',
        color: '#10b981',
        dsp: { ...DEFAULT_SOURCE_DSP_CONFIG, delayMs: opts?.targetDelayMs ?? 0 },
      },
    ],
    pointSources: [
      {
        id: 'ps-ref',
        name: 'Main',
        speakerId: 'builtin-top-12-90x60',
        dspGroupId: 'mains',
        position: { x: opts?.refX ?? 0, y: 0, z: 1.5 },
        orientation: { azimuthDeg: 0, tiltDeg: 0, rollDeg: 0 },
        mirrorLeftRight: false,
        trimGainDb: 0,
        trimDelayMs: 0,
        invertPolarity: false,
        muted: opts?.refMuted ?? false,
      },
      {
        id: 'ps-tgt',
        name: 'Delay/Sub',
        speakerId: 'builtin-sub-18-reflex',
        dspGroupId: opts?.sameGroup ? 'mains' : 'subs',
        position: { x: opts?.targetX ?? 3.43, y: 0, z: 1.5 },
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

describe('group-alignment & planAlignmentPatch', () => {
  const speakerMap = getBuiltinSpeakerMap();
  const micPos = { x: 10, y: 0, z: 1.5 };

  it('computes and plans positive target delay and becomes idempotent after applying patch', () => {
    const scene = createAlignmentScene({ refX: 0, targetX: 3.43 });
    const preview1 = computeGroupAlignmentPreview(scene, speakerMap, 'mains', 'subs', micPos, 80);
    expect(preview1.status).toBe('ok');
    expect(preview1.recommendation).not.toBeNull();
    expect(preview1.recommendation!.recommendedDeltaDelayMs).toBeGreaterThan(5);

    const plan1 = planAlignmentPatch(preview1, 'FOH Mic');
    expect(plan1).not.toBeNull();
    expect(plan1!.alreadyAligned).toBe(false);
    expect(plan1!.refDelayPatchMs).toBeNull();
    expect(plan1!.targetDelayMs).toBeGreaterThan(5);
    expect(plan1!.summaryMessage).toContain('Aligned "Subs" to "Mains"');

    const alignedScene: ProjectScene = {
      ...scene,
      dspGroups: scene.dspGroups.map((g) =>
        g.id === plan1!.targetGroupId
          ? {
              ...g,
              dsp: {
                ...g.dsp,
                delayMs: plan1!.targetDelayMs,
                invertPolarity: plan1!.targetInvertPolarity,
              },
            }
          : g,
      ),
    };
    const preview2 = computeGroupAlignmentPreview(
      alignedScene,
      speakerMap,
      'mains',
      'subs',
      micPos,
      80,
    );
    const plan2 = planAlignmentPatch(preview2, 'FOH Mic');
    expect(plan2).not.toBeNull();
    expect(plan2!.alreadyAligned).toBe(true);
  });

  it('delays the reference group when target arrives later than reference and reports guard statuses', () => {
    const reverseScene = createAlignmentScene({ refX: 4, targetX: 0 });
    const revPreview = computeGroupAlignmentPreview(
      reverseScene,
      speakerMap,
      'mains',
      'subs',
      micPos,
      80,
    );
    expect(revPreview.status).toBe('ok');
    const revPlan = planAlignmentPatch(revPreview, 'FOH Mic');
    expect(revPlan).not.toBeNull();
    expect(revPlan!.refDelayPatchMs).not.toBeNull();
    expect(revPlan!.targetDelayMs).toBe(0);
    expect(revPlan!.summaryMessage).toContain('Delayed closer group "Mains"');

    const samePreview = computeGroupAlignmentPreview(
      reverseScene,
      speakerMap,
      'mains',
      'mains',
      micPos,
      80,
    );
    expect(samePreview.status).toBe('same-group');
    expect(planAlignmentPatch(samePreview, 'FOH Mic')).toBeNull();

    const mutedScene = createAlignmentScene({ refMuted: true });
    const mutedPreview = computeGroupAlignmentPreview(
      mutedScene,
      speakerMap,
      'mains',
      'subs',
      micPos,
      80,
    );
    expect(mutedPreview.status).toBe('ref-inactive');
    expect(planAlignmentPatch(mutedPreview, 'FOH Mic')).toBeNull();
  });

  it('remains idempotent after applying negative-delta reference delays across rounding boundaries', () => {
    for (const refX of [3.45, 4.0, 4.56, 5.12]) {
      const scene = createAlignmentScene({ refX, targetX: 0 });
      const preview1 = computeGroupAlignmentPreview(scene, speakerMap, 'mains', 'subs', micPos, 80);
      const plan1 = planAlignmentPatch(preview1, 'FOH Mic');
      expect(plan1).not.toBeNull();
      expect(plan1!.refDelayPatchMs).not.toBeNull();
      expect(plan1!.alreadyAligned).toBe(false);

      const alignedScene: ProjectScene = {
        ...scene,
        dspGroups: scene.dspGroups.map((g) => {
          if (g.id === plan1!.refGroupId && plan1!.refDelayPatchMs !== null) {
            return { ...g, dsp: { ...g.dsp, delayMs: plan1!.refDelayPatchMs } };
          }
          if (g.id === plan1!.targetGroupId) {
            return {
              ...g,
              dsp: {
                ...g.dsp,
                delayMs: plan1!.targetDelayMs,
                invertPolarity: plan1!.targetInvertPolarity,
              },
            };
          }
          return g;
        }),
      };

      const preview2 = computeGroupAlignmentPreview(
        alignedScene,
        speakerMap,
        'mains',
        'subs',
        micPos,
        80,
      );
      const plan2 = planAlignmentPatch(preview2, 'FOH Mic');
      expect(plan2).not.toBeNull();
      expect(plan2!.alreadyAligned).toBe(true);
      expect(plan2!.refDelayPatchMs).toBeNull();
    }
  });
});
