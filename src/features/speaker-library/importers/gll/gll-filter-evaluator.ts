// Copyright (C) 2026 WebSpeakerSim Contributors
// Ported from gll-tools (https://github.com/cwBudde/gll-tools), Copyright (c) Christian-W. Budde (MIT)
// SPDX-License-Identifier: MIT

/**
 * Evaluates GLL `LogSpectrum` transfer functions and `IIR` crossover/EQ filter groups
 * into complex frequency-domain phasors using `stagebus/dsp`.
 */

import {
  DSP_REFERENCE_SAMPLE_RATE_HZ,
  type BiquadCoefficients,
  type ComplexSample,
  designBiquad,
  designCrossoverSections,
  evaluateBiquadCascade,
} from 'stagebus/dsp';
import type { GllFilterGroup, GllIirFilterParams } from './gll-container-types.js';
import type { GllTransferFunction } from './gll-spectrum-parser.js';

/** Log-frequency complex interpolation of a `GllTransferFunction` at `freqHz`. */
export function interpolateTfComplexAtHz(tf: GllTransferFunction, freqHz: number): ComplexSample {
  const n = tf.levelDb.length;
  if (n === 0 || tf.definition.bandsPerOctave <= 0 || tf.definition.startFreqHz <= 0) {
    return { re: 1, im: 0 };
  }
  const idxFloat =
    tf.definition.bandsPerOctave * Math.log2(Math.max(1e-3, freqHz) / tf.definition.startFreqHz);
  const i0 = Math.max(0, Math.min(n - 1, Math.floor(idxFloat)));
  const i1 = Math.max(0, Math.min(n - 1, Math.ceil(idxFloat)));
  const frac = Math.max(0, Math.min(1, idxFloat - i0));

  const mag0 = Math.pow(10, tf.levelDb[i0] / 20);
  const mag1 = Math.pow(10, tf.levelDb[i1] / 20);
  const ph0 = (i0 < tf.phaseRad.length ? tf.phaseRad[i0] : 0) - 2 * Math.PI * freqHz * tf.delaySec;
  const ph1 = (i1 < tf.phaseRad.length ? tf.phaseRad[i1] : 0) - 2 * Math.PI * freqHz * tf.delaySec;

  const re = (1 - frac) * mag0 * Math.cos(ph0) + frac * mag1 * Math.cos(ph1);
  const im = (1 - frac) * mag0 * Math.sin(ph0) + frac * mag1 * Math.sin(ph1);
  return { re, im };
}

function compileIirSections(params: GllIirFilterParams): BiquadCoefficients[] {
  const sr = DSP_REFERENCE_SAMPLE_RATE_HZ;
  const fc = Math.max(10, Math.min(sr * 0.45, params.freqCritHz));
  const order = Math.max(1, Math.min(8, params.order));

  if (params.filterType === 0 || params.filterType === 1) {
    const mode = params.filterType === 0 ? 'lowpass' : 'highpass';
    const isLr = params.filterShape === 1;
    const topology = isLr
      ? order >= 6
        ? 'linkwitz-riley-48'
        : order >= 3
          ? 'linkwitz-riley-24'
          : 'linkwitz-riley-12'
      : order >= 6
        ? 'butterworth-48'
        : order === 4 || order === 5
          ? 'butterworth-24'
          : order === 3
            ? 'butterworth-18'
            : 'butterworth-12';
    return designCrossoverSections(mode, { topology, frequencyHz: fc }, sr);
  }

  const q = params.qFactor > 0 ? params.qFactor : Math.SQRT1_2;
  const gain = params.parametricGainDb;
  switch (params.filterType) {
    case 2:
      return [designBiquad('allpass', fc, sr, q, 0)];
    case 3:
    case 4:
      return [designBiquad('peaking', fc, sr, q, gain)];
    case 5:
      return [designBiquad('lowshelf', fc, sr, q, gain)];
    case 6:
      return [designBiquad('highshelf', fc, sr, q, gain)];
    default:
      return [];
  }
}

/** Evaluates the combined complex transfer function of `group` at `freqHz`. */
export function evaluateFilterGroupAtHz(
  group: GllFilterGroup | undefined,
  freqHz: number,
): ComplexSample {
  if (!group) return { re: 1, im: 0 };
  let re = 1;
  let im = 0;

  for (const def of group.filters) {
    const bank = def.bank;
    if (!bank || bank.bypass) continue;
    if (bank.muteInput) return { re: 0, im: 0 };

    const bankGain = (bank.invertPolarity ? -1 : 1) * Math.pow(10, bank.gainDb / 20);
    const bankPhase = -2 * Math.PI * freqHz * bank.delaySec;
    const bRe = bankGain * Math.cos(bankPhase);
    const bIm = bankGain * Math.sin(bankPhase);
    const nextRe = re * bRe - im * bIm;
    const nextIm = re * bIm + im * bRe;
    re = nextRe;
    im = nextIm;

    for (const f of bank.filters) {
      if (f.bypass) continue;
      const fGain = (f.invertPolarity ? -1 : 1) * Math.pow(10, f.gainDb / 20);
      const fPhase = -2 * Math.PI * freqHz * f.delaySec;
      let cRe = fGain * Math.cos(fPhase);
      let cIm = fGain * Math.sin(fPhase);

      if (f.kind === 0 && f.logSpectrum) {
        const s = interpolateTfComplexAtHz(f.logSpectrum, freqHz);
        const tRe = cRe * s.re - cIm * s.im;
        const tIm = cRe * s.im + cIm * s.re;
        cRe = tRe;
        cIm = tIm;
      } else if (f.kind === 1 && f.iirParams) {
        const sections = compileIirSections(f.iirParams);
        const s = evaluateBiquadCascade(sections, freqHz, DSP_REFERENCE_SAMPLE_RATE_HZ);
        const tRe = cRe * s.re - cIm * s.im;
        const tIm = cRe * s.im + cIm * s.re;
        cRe = tRe;
        cIm = tIm;
      }

      const outRe = re * cRe - im * cIm;
      const outIm = re * cIm + im * cRe;
      re = outRe;
      im = outIm;
    }
  }

  return { re, im };
}
