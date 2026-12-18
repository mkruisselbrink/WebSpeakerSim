// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure simulation result data contracts shared between solvers, controllers,
 * charts, and viewports without coupling to solver implementations.
 */

import type { SectionBounds2D, ViewportBounds2D } from '../model/project-types.js';
import type { CoverageStatistics } from './coverage-stats.js';

/** Evaluated horizontal Plan view SPL grid, surface mask, and coverage statistics. */
export interface PlanGridResult {
  readonly cols: number;
  readonly rows: number;
  readonly bounds: ViewportBounds2D;
  readonly stepM: number;
  /** Row-major `[row * cols + col]` SPL in dB (`row = 0` at `yMin`, `col = 0` at `xMin`). */
  readonly splDb: Float32Array;
  /** Row-major cell classification (`0` background, `1` audience, `2` stage). */
  readonly surfaceMask: Uint8Array;
  readonly stats: CoverageStatistics;
}

/** Evaluated vertical Side Section SPL grid at `bounds.sliceYM`. */
export interface SectionGridResult {
  readonly cols: number;
  readonly rows: number;
  readonly bounds: SectionBounds2D;
  readonly stepM: number;
  /** Row-major `[row * cols + col]` SPL in dB (`row = 0` at `zMin`, `col = 0` at `xMin`). */
  readonly splDb: Float32Array;
}

/** Single direct or reflected ray arrival impulse recorded at a virtual microphone. */
export interface DiscreteArrivalImpulse {
  readonly radiatorId: string;
  readonly label: string;
  readonly dspGroupId: string;
  readonly isReflection: boolean;
  readonly arrivalTimeMs: number;
  readonly distanceM: number;
  /** Broadband 1 kHz / passband arrival level in dB SPL. */
  readonly levelDbSpl: number;
  readonly polaritySign: 1 | -1;
}

/** Full complex transfer response, arrival impulses, and weighted broadband SPLs for a virtual mic. */
export interface VirtualMicResponse {
  readonly micId: string;
  readonly micName: string;
  readonly frequenciesHz: Float32Array;
  /** Predicted SPL per bin in dB. */
  readonly magnitudeDbSpl: Float32Array;
  /** Phase in [-180, 180] degrees compensated for `referenceDelayMs` (first arrival time) so curves are readable without steep flight-time wrap! */
  readonly phaseDeg: Float32Array;
  /** Group delay in ms relative to `referenceDelayMs`. */
  readonly groupDelayMs: Float32Array;
  /** Time-of-flight + electronic delay of the earliest arriving wave in ms (used as phase reference t = 0). */
  readonly referenceDelayMs: number;
  readonly broadbandSplZDb: number;
  readonly broadbandSplADb: number;
  readonly broadbandSplCDb: number;
  readonly arrivals: readonly DiscreteArrivalImpulse[];
}

/** Default number of log-spaced frequency bins evaluated for virtual microphone plots. */
export const DEFAULT_VIRTUAL_MIC_BIN_COUNT = 241;
