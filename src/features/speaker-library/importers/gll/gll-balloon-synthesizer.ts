// Copyright (C) 2026 WebSpeakerSim Contributors
// Ported from gll-tools (https://github.com/cwBudde/gll-tools), Copyright (c) Christian-W. Budde (MIT)
// SPDX-License-Identifier: MIT

/**
 * Coherent multi-driver GLL balloon summation and -6 dB beamwidth measurement.
 */

import { ISO_THIRD_OCTAVE_BANDS_HZ } from 'stagebus/acoustics';
import {
  synthesizeParametricBalloon,
  type BalloonSymmetry,
  type DirectivityBalloon,
} from '../../../../domain/acoustics/directivity-balloon.js';
import { DEG_TO_RAD } from '../../../../domain/acoustics/transform3d.js';
import type { SpeakerCategory } from '../../../../domain/speaker/speaker-schema.js';
import type { GllFilterGroup, GllSourceDefinitionItem } from './gll-container-types.js';
import { evaluateFilterGroupAtHz, interpolateTfComplexAtHz } from './gll-filter-evaluator.js';
import {
  GllSymmetryType,
  buildSpectrumFrequenciesHz,
  sampleGllBalloonComplexAtWssAngles,
} from './gll-spectrum-parser.js';

const SPEED_OF_SOUND_M_S = 343.0;

/** Placed GLL acoustic source entry with local WSS offset and optional filter group. */
export interface PlacedSourceEntry {
  readonly def: GllSourceDefinitionItem;
  readonly offsetM: { readonly x: number; readonly y: number; readonly z: number };
  readonly filterGroup?: GllFilterGroup;
}

/** Measures the nominal `-6 dB` full beamwidth around 2 kHz in the horizontal or vertical plane. */
export function measureBeamwidthDeg(
  balloon: DirectivityBalloon,
  plane: 'horizontal' | 'vertical',
): number {
  let bandIdx = Math.floor(balloon.frequenciesHz.length / 2);
  let bestDist = Number.POSITIVE_INFINITY;
  for (let k = 0; k < balloon.frequenciesHz.length; k++) {
    const dist = Math.abs(Math.log2(balloon.frequenciesHz[k] / 2000));
    if (dist < bestDist) {
      bestDist = dist;
      bandIdx = k;
    }
  }

  const M = balloon.meridianAnglesDeg.length;
  const P = balloon.polarAnglesDeg.length;
  const targetMer = plane === 'horizontal' ? 0 : 90;
  let mIdx = 0;
  let bestMerDiff = Number.POSITIVE_INFINITY;
  for (let m = 0; m < M; m++) {
    const diff = Math.abs(balloon.meridianAnglesDeg[m] - targetMer);
    if (diff < bestMerDiff) {
      bestMerDiff = diff;
      mIdx = m;
    }
  }

  let halfAngle = 180;
  for (let p = 1; p < P; p++) {
    const att = balloon.attenuationDb[(bandIdx * M + mIdx) * P + p];
    if (att <= -6.0) {
      const prevAtt = balloon.attenuationDb[(bandIdx * M + mIdx) * P + (p - 1)];
      const p0 = balloon.polarAnglesDeg[p - 1];
      const p1 = balloon.polarAnglesDeg[p];
      const frac = prevAtt > att ? (prevAtt - -6.0) / (prevAtt - att) : 0;
      halfAngle = p0 + Math.max(0, Math.min(1, frac)) * (p1 - p0);
      break;
    }
  }

  return Math.min(360, Math.max(20, Math.round(halfAngle * 2)));
}

function mapWssSymmetry(
  sources: readonly GllSourceDefinitionItem[],
  multiDriver: boolean,
): BalloonSymmetry {
  if (multiDriver) {
    // Vertically offset LF + HF drivers break vertical symmetry -> full 360 meridian grid preserves exact lobing
    return 'none';
  }
  const sym = sources[0]?.balloonData?.angularResolution.symmetry;
  if (sym === GllSymmetryType.Axial) return 'axial';
  if (sym === GllSymmetryType.Quarter) return 'quadrant';
  return 'none';
}

/** Coherently sums placed GLL driver balloons and filter groups into a unified `DirectivityBalloon`. */
export function synthesizeCombinedBalloon(
  entries: readonly PlacedSourceEntry[],
  category: SpeakerCategory,
): {
  readonly balloon: DirectivityBalloon;
  readonly sensitivityDbSpl: number;
  readonly low3dBHz: number;
  readonly high3dBHz: number;
} {
  const active = entries.filter((e) => e.def.balloonData && e.def.balloonData.responses.length > 0);
  if (active.length === 0) {
    const lowHz = entries[0]?.def.nominalBandwidthFromHz || (category === 'subwoofer' ? 35 : 55);
    const highHz = entries[0]?.def.nominalBandwidthToHz || (category === 'subwoofer' ? 120 : 20000);
    return {
      balloon: synthesizeParametricBalloon({
        category,
        horizontalDispersionDeg: category === 'subwoofer' ? 360 : 90,
        verticalDispersionDeg: category === 'subwoofer' ? 360 : 60,
        cabinetWidthM: category === 'subwoofer' ? 0.58 : 0.36,
        cabinetHeightM: category === 'subwoofer' ? 0.62 : 0.6,
        lowCutHz: lowHz,
        highCutHz: highHz,
      }),
      sensitivityDbSpl: entries[0]?.def.onAxisLevelDb > 40 ? entries[0].def.onAxisLevelDb : 98,
      low3dBHz: lowHz,
      high3dBHz: highHz,
    };
  }

  const primaryResp = active[0].def.balloonData!.responses[0];
  const nativeFreqs = buildSpectrumFrequenciesHz(primaryResp.definition);
  const useNative =
    active.length === 1 &&
    nativeFreqs.length >= 8 &&
    nativeFreqs.length <= 72 &&
    nativeFreqs[0] >= 10;
  const frequenciesHz = useNative
    ? Float32Array.from(nativeFreqs)
    : Float32Array.from(ISO_THIRD_OCTAVE_BANDS_HZ);
  const F = frequenciesHz.length;

  const symmetry = mapWssSymmetry(
    active.map((a) => a.def),
    active.length > 1,
  );
  const merStep = 10;
  const polStep = 5;
  const M = symmetry === 'axial' ? 1 : symmetry === 'quadrant' ? 10 : 36;
  const P = Math.round(180 / polStep) + 1;

  const meridianAnglesDeg = new Float32Array(M);
  for (let m = 0; m < M; m++) meridianAnglesDeg[m] = m * merStep;
  const polarAnglesDeg = new Float32Array(P);
  for (let p = 0; p < P; p++) polarAnglesDeg[p] = p * polStep;

  const sourceScratch = active.map((entry) => {
    const bDef = entry.def.balloonData!.responses[0].definition;
    const nBands = bDef.pointCount;
    const onAxisMatch =
      entry.def.onAxisSpectrum &&
      entry.def.onAxisSpectrum.levelDb.length === nBands &&
      entry.def.onAxisSpectrum.definition.bandsPerOctave === bDef.bandsPerOctave &&
      Math.abs(entry.def.onAxisSpectrum.definition.startFreqHz - bDef.startFreqHz) < 1e-3;
    return {
      entry,
      bDef,
      nBands,
      onAxisMatch: Boolean(onAxisMatch),
      re: new Float64Array(nBands),
      im: new Float64Array(nBands),
    };
  });

  const gridMagDb = new Float32Array(F * M * P);
  const gridPhaseRad = new Float32Array(F * M * P);

  for (let m = 0; m < M; m++) {
    const merDeg = meridianAnglesDeg[m];
    const merRad = merDeg * DEG_TO_RAD;
    for (let p = 0; p < P; p++) {
      const polDeg = polarAnglesDeg[p];
      const polRad = polDeg * DEG_TO_RAD;

      const ux = Math.cos(polRad);
      const uy = Math.sin(polRad) * Math.cos(merRad);
      const uz = Math.sin(polRad) * Math.sin(merRad);

      for (const s of sourceScratch) {
        sampleGllBalloonComplexAtWssAngles(s.entry.def.balloonData!, merDeg, polDeg, s.re, s.im);
      }

      for (let k = 0; k < F; k++) {
        const freq = frequenciesHz[k];
        let sumRe = 0;
        let sumIm = 0;

        for (const s of sourceScratch) {
          const idxFloat =
            s.bDef.bandsPerOctave * Math.log2(Math.max(1e-3, freq) / s.bDef.startFreqHz);
          const b0 = Math.max(0, Math.min(s.nBands - 1, Math.floor(idxFloat)));
          const b1 = Math.max(0, Math.min(s.nBands - 1, Math.ceil(idxFloat)));
          const frac = Math.max(0, Math.min(1, idxFloat - b0));

          let cRe = (1 - frac) * s.re[b0] + frac * s.re[b1];
          let cIm = (1 - frac) * s.im[b0] + frac * s.im[b1];

          if (s.entry.def.onAxisSpectrum) {
            const oa = interpolateTfComplexAtHz(s.entry.def.onAxisSpectrum, freq);
            const balloonOnAxisDb = s.entry.def.balloonData!.responses[0]?.levelDb[b0] ?? 0;
            if (balloonOnAxisDb < 40) {
              const tRe = cRe * oa.re - cIm * oa.im;
              const tIm = cRe * oa.im + cIm * oa.re;
              cRe = tRe;
              cIm = tIm;
            }
          }

          if (s.entry.filterGroup) {
            const fg = evaluateFilterGroupAtHz(s.entry.filterGroup, freq);
            const tRe = cRe * fg.re - cIm * fg.im;
            const tIm = cRe * fg.im + cIm * fg.re;
            cRe = tRe;
            cIm = tIm;
          }

          const pathDeltaM =
            s.entry.offsetM.x * ux + s.entry.offsetM.y * uy + s.entry.offsetM.z * uz;
          if (Math.abs(pathDeltaM) > 1e-6) {
            const geomPhase = (2 * Math.PI * freq * pathDeltaM) / SPEED_OF_SOUND_M_S;
            const cosP = Math.cos(geomPhase);
            const sinP = Math.sin(geomPhase);
            const tRe = cRe * cosP - cIm * sinP;
            const tIm = cRe * sinP + cIm * cosP;
            cRe = tRe;
            cIm = tIm;
          }

          sumRe += cRe;
          sumIm += cIm;
        }

        const mag = Math.hypot(sumRe, sumIm);
        const flatIdx = (k * M + m) * P + p;
        gridMagDb[flatIdx] = mag > 1e-10 ? 20 * Math.log10(mag) : -120;
        gridPhaseRad[flatIdx] = mag > 1e-10 ? Math.atan2(sumIm, sumRe) : 0;
      }
    }
  }

  const onAxisMagDb = new Float32Array(F);
  const onAxisPhaseRad = new Float32Array(F);
  const attenuationDb = new Float32Array(F * M * P);
  const offAxisPhaseRad = new Float32Array(F * M * P);

  let peakOnAxisDb = Number.NEGATIVE_INFINITY;
  for (let k = 0; k < F; k++) {
    const v = gridMagDb[(k * M + 0) * P + 0];
    onAxisMagDb[k] = v;
    onAxisPhaseRad[k] = gridPhaseRad[(k * M + 0) * P + 0];
    if (v > peakOnAxisDb) peakOnAxisDb = v;
  }

  for (let k = 0; k < F; k++) {
    const rawOn = onAxisMagDb[k];
    const rawPh = onAxisPhaseRad[k];
    for (let m = 0; m < M; m++) {
      for (let p = 0; p < P; p++) {
        const idx = (k * M + m) * P + p;
        attenuationDb[idx] = m === 0 && p === 0 ? 0 : Math.min(12, gridMagDb[idx] - rawOn);
        let dPh = gridPhaseRad[idx] - rawPh;
        while (dPh > Math.PI) dPh -= 2 * Math.PI;
        while (dPh < -Math.PI) dPh += 2 * Math.PI;
        offAxisPhaseRad[idx] = dPh;
      }
    }
    if (peakOnAxisDb > -100) {
      onAxisMagDb[k] -= peakOnAxisDb;
    }
  }

  let low3dBHz = frequenciesHz[0];
  let high3dBHz = frequenciesHz[F - 1];
  for (let k = 0; k < F; k++) {
    if (onAxisMagDb[k] >= -3.5) {
      low3dBHz = frequenciesHz[k];
      break;
    }
  }
  for (let k = F - 1; k >= 0; k--) {
    if (onAxisMagDb[k] >= -3.5) {
      high3dBHz = frequenciesHz[k];
      break;
    }
  }

  const sensitivityDbSpl =
    peakOnAxisDb > 45 && peakOnAxisDb < 135
      ? Number(peakOnAxisDb.toFixed(1))
      : entries[0]?.def.onAxisLevelDb > 45
        ? Number(entries[0].def.onAxisLevelDb.toFixed(1))
        : 98;

  return {
    balloon: {
      frequenciesHz,
      symmetry,
      polarAnglesDeg,
      meridianAnglesDeg,
      onAxisMagDb,
      onAxisPhaseRad,
      attenuationDb,
      offAxisPhaseRad,
    },
    sensitivityDbSpl,
    low3dBHz: Math.round(low3dBHz),
    high3dBHz: Math.round(high3dBHz),
  };
}
