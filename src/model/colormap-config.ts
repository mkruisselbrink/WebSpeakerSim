// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * SPL colormap configuration, contour settings, and adaptive audience-anchored range resolver.
 */

import type { WssColormapConfig } from 'stagebus/contracts/wss';

/** SPL heatmap color palette identifier. */
export type ColormapPaletteId = WssColormapConfig['palette'];

/** SPL color range scaling strategy, either audience-anchored auto span or manual min/max bounds. */
export type ColormapRangeMode = WssColormapConfig['rangeMode'];

/** SPL isoline contour spacing in dB (`0` disables contour lines). */
export type IsolineStepDb = WssColormapConfig['isolineStepDb'];

/** Configuration controlling SPL heatmap palette, range window, isolines, and surface masking. */
export type ColormapConfig = WssColormapConfig;

/** Piecewise-linear RGB color stop at normalized position `t` in `[0, 1]`. */
export interface SplColorStop {
  readonly t: number;
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

/** Palette color stops indexed by `ColormapPaletteId`. */
export const PALETTE_STOPS: Readonly<Record<ColormapPaletteId, readonly SplColorStop[]>> = {
  // High-discrimination multi-hue spectrum (ideal for spotting 1-2 dB differences)
  turbo: [
    { t: 0.0, r: 24, g: 28, b: 84 }, // Deep indigo
    { t: 0.16, r: 30, g: 96, b: 214 }, // Cobalt blue
    { t: 0.34, r: 12, g: 188, b: 216 }, // Bright cyan
    { t: 0.52, r: 42, g: 208, b: 112 }, // Emerald green
    { t: 0.68, r: 218, g: 218, b: 36 }, // Chartreuse / yellow
    { t: 0.84, r: 250, g: 126, b: 24 }, // Vivid orange
    { t: 0.95, r: 226, g: 38, b: 42 }, // Crimson red
    { t: 1.0, r: 158, g: 14, b: 66 }, // Deep ruby peak
  ],
  // Perceptually uniform monotonic luminance (louder is strictly brighter)
  inferno: [
    { t: 0.0, r: 12, g: 8, b: 38 }, // Near-black violet
    { t: 0.2, r: 66, g: 14, b: 104 }, // Deep plum
    { t: 0.4, r: 138, g: 34, b: 106 }, // Magenta-crimson
    { t: 0.6, r: 204, g: 68, b: 58 }, // Fiery red-orange
    { t: 0.8, r: 246, g: 142, b: 24 }, // Amber-gold
    { t: 0.94, r: 252, g: 218, b: 86 }, // Bright yellow
    { t: 1.0, r: 252, g: 252, b: 186 }, // White-hot peak
  ],
  // Colorblind-safe scientific perceptual scale
  viridis: [
    { t: 0.0, r: 44, g: 12, b: 78 }, // Deep purple
    { t: 0.22, r: 59, g: 82, b: 139 }, // Slate blue
    { t: 0.45, r: 33, g: 145, b: 140 }, // Teal
    { t: 0.68, r: 68, g: 191, b: 112 }, // Leaf green
    { t: 0.86, r: 168, g: 219, b: 56 }, // Lime
    { t: 1.0, r: 253, g: 231, b: 37 }, // Sunlit yellow
  ],
};

/** Evaluates RGB `[0..255]` for normalized SPL `t` in `[0, 1]` on the chosen palette. */
export function evaluateSplLutRgb(
  t: number,
  palette: ColormapPaletteId = 'turbo',
): [number, number, number] {
  const stops = PALETTE_STOPS[palette] ?? PALETTE_STOPS.turbo;
  if (stops.length === 0) return [56, 189, 248];
  const clamped = Math.max(0, Math.min(1, t));
  if (clamped <= stops[0].t) {
    return [stops[0].r, stops[0].g, stops[0].b];
  }
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (clamped <= b.t) {
      const frac = (clamped - a.t) / Math.max(1e-6, b.t - a.t);
      return [
        Math.round(a.r + (b.r - a.r) * frac),
        Math.round(a.g + (b.g - a.g) * frac),
        Math.round(a.b + (b.b - a.b) * frac),
      ];
    }
  }
  const last = stops[stops.length - 1];
  return [last.r, last.g, last.b];
}

/** Default SPL colormap configuration (`turbo`, `auto-21` range, 3 dB isolines). */
export const DEFAULT_COLORMAP_CONFIG: ColormapConfig = {
  palette: 'turbo',
  rangeMode: 'auto-21',
  stepped: false,
  minSplDb: 84,
  maxSplDb: 114,
  isolineStepDb: 3,
  showOutsideSurfaces: true,
};

/**
 * Resolves the effective `[minSplDb, maxSplDb]` display window from `ColormapConfig`
 * and the latest audience coverage statistics.
 */
export function resolveEffectiveSplRange(
  colormap: ColormapConfig,
  stats?: {
    readonly audienceSampleCount: number;
    readonly meanAudienceSplDb: number;
    readonly maxAudienceSplDb: number;
  } | null,
): { readonly minSplDb: number; readonly maxSplDb: number } {
  if (
    colormap.rangeMode === 'manual' ||
    !stats ||
    stats.audienceSampleCount <= 0 ||
    !Number.isFinite(stats.meanAudienceSplDb)
  ) {
    const lo = colormap.minSplDb;
    const hi = Math.max(lo + 2, colormap.maxSplDb);
    return { minSplDb: lo, maxSplDb: hi };
  }

  const mean = Math.round(stats.meanAudienceSplDb * 2) / 2;
  const peak = Math.round(stats.maxAudienceSplDb * 2) / 2;

  switch (colormap.rangeMode) {
    case 'auto-6':
      return { minSplDb: mean - 3, maxSplDb: mean + 3 };
    case 'auto-12':
      return { minSplDb: mean - 6, maxSplDb: mean + 6 };
    case 'auto-21': {
      const top = Math.max(mean + 3, peak + 1.5);
      return { minSplDb: top - 21, maxSplDb: top };
    }
    case 'auto-36': {
      const top = Math.max(mean + 3, peak + 1.5);
      return { minSplDb: top - 36, maxSplDb: top };
    }
  }
}
