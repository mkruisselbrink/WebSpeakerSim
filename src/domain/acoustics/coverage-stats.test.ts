// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import {
  CELL_MASK_AUDIENCE,
  CELL_MASK_BACKGROUND,
  CELL_MASK_STAGE,
  SILENCE_FLOOR_THRESHOLD_DB,
  computeCoverageStatistics,
} from './coverage-stats.js';

describe('coverage-stats silence floor threshold (-110 dB)', () => {
  it('excludes cells at or below -110 dB (including -112 dB and -120 dB) from audience and stage statistics', () => {
    expect(SILENCE_FLOOR_THRESHOLD_DB).toBe(-110);

    const splDb = new Float32Array([96, 98, -110, -112, -120, 82, -112]);
    const surfaceMask = new Uint8Array([
      CELL_MASK_AUDIENCE,
      CELL_MASK_AUDIENCE,
      CELL_MASK_AUDIENCE,
      CELL_MASK_AUDIENCE,
      CELL_MASK_BACKGROUND,
      CELL_MASK_STAGE,
      CELL_MASK_STAGE,
    ]);

    const stats = computeCoverageStatistics(splDb, surfaceMask);
    expect(stats.audienceSampleCount).toBe(2);
    expect(stats.meanAudienceSplDb).toBeCloseTo(97, 5);
    expect(stats.minAudienceSplDb).toBeCloseTo(96, 5);
    expect(stats.maxAudienceSplDb).toBeCloseTo(98, 5);
    expect(stats.stageSampleCount).toBe(1);
    expect(stats.meanStageSplDb).toBeCloseTo(82, 5);
    expect(stats.audienceToStageRejectionDb).toBeCloseTo(15, 5);
  });
});
