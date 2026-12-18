// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Portable `wss-speaker-v1` JSON serialization and deserialization for `SpeakerDefinition`.
 */

import type { WssSpeakerJson } from 'stagebus/contracts/wss';
import { createId } from 'stagebus/utils';
import type { DirectivityBalloon } from '../acoustics/directivity-balloon.js';
import type { SpeakerDefinition } from './speaker-schema.js';

/** Converts a `SpeakerDefinition` into its portable `WssSpeakerJson` (`wss-speaker-v1`) payload. */
export function toWssSpeakerJson(speaker: SpeakerDefinition): WssSpeakerJson {
  return {
    format: 'wss-speaker-v1',
    ...speaker,
    balloon: {
      frequenciesHz: Array.from(speaker.balloon.frequenciesHz),
      symmetry: speaker.balloon.symmetry,
      polarAnglesDeg: Array.from(speaker.balloon.polarAnglesDeg),
      meridianAnglesDeg: Array.from(speaker.balloon.meridianAnglesDeg),
      onAxisMagDb: Array.from(speaker.balloon.onAxisMagDb),
      onAxisPhaseRad: Array.from(speaker.balloon.onAxisPhaseRad),
      attenuationDb: Array.from(speaker.balloon.attenuationDb),
      offAxisPhaseRad: speaker.balloon.offAxisPhaseRad
        ? Array.from(speaker.balloon.offAxisPhaseRad)
        : undefined,
    },
  };
}

/** Lossless JSON serialization for custom/imported `SpeakerDefinition` objects. */
export function serializeSpeakerToJson(speaker: SpeakerDefinition): string {
  return JSON.stringify(toWssSpeakerJson(speaker), null, 2);
}

/** Parses a serialized `.wss-speaker.json` string back into a `SpeakerDefinition`. */
export function deserializeSpeakerFromJson(
  jsonText: string,
  preserveOrigin: boolean = false,
): SpeakerDefinition {
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(jsonText) as Record<string, unknown>;
  } catch (err) {
    if (err instanceof SyntaxError) {
      throw new Error('File is not valid JSON.');
    }
    throw err;
  }
  if (!raw || typeof raw !== 'object' || typeof raw.name !== 'string' || !raw.balloon) {
    throw new Error('Invalid .json speaker definition.');
  }
  const b = raw.balloon as Record<string, unknown>;
  const balloon: DirectivityBalloon = {
    frequenciesHz: Float32Array.from(b.frequenciesHz as number[]),
    symmetry: (b.symmetry as DirectivityBalloon['symmetry']) ?? 'quadrant',
    polarAnglesDeg: Float32Array.from(b.polarAnglesDeg as number[]),
    meridianAnglesDeg: Float32Array.from(b.meridianAnglesDeg as number[]),
    onAxisMagDb: Float32Array.from(b.onAxisMagDb as number[]),
    onAxisPhaseRad: Float32Array.from(b.onAxisPhaseRad as number[]),
    attenuationDb: Float32Array.from(b.attenuationDb as number[]),
    offAxisPhaseRad: Array.isArray(b.offAxisPhaseRad)
      ? Float32Array.from(b.offAxisPhaseRad as number[])
      : undefined,
  };

  const validOrigins = new Set(['builtin', 'spec-builder', 'gll', 'clf', 'frd', 'json']);
  const origin =
    preserveOrigin && typeof raw.origin === 'string' && validOrigins.has(raw.origin)
      ? (raw.origin as SpeakerDefinition['origin'])
      : 'json';

  return {
    id: typeof raw.id === 'string' ? raw.id : createId('json-spk'),
    name: raw.name,
    manufacturer: typeof raw.manufacturer === 'string' ? raw.manufacturer : 'Custom JSON',
    category: raw.category === 'subwoofer' ? 'subwoofer' : 'point-source',
    origin,
    description: typeof raw.description === 'string' ? raw.description : undefined,
    dimensionsMeters: (raw.dimensionsMeters as SpeakerDefinition['dimensionsMeters']) ?? {
      width: 0.36,
      height: 0.6,
      depth: 0.35,
    },
    acousticCenterOffset:
      (raw.acousticCenterOffset as SpeakerDefinition['acousticCenterOffset']) ?? {
        x: 0,
        y: 0,
        z: 0,
      },
    nominalDispersionDeg:
      (raw.nominalDispersionDeg as SpeakerDefinition['nominalDispersionDeg']) ?? {
        horizontal: 90,
        vertical: 60,
      },
    passbandHz: (raw.passbandHz as SpeakerDefinition['passbandHz']) ?? {
      low3dB: 50,
      high3dB: 20000,
    },
    sensitivity1W1mDbSpl:
      typeof raw.sensitivity1W1mDbSpl === 'number' ? raw.sensitivity1W1mDbSpl : 98,
    maxContinuousSpl1mDb:
      typeof raw.maxContinuousSpl1mDb === 'number' ? raw.maxContinuousSpl1mDb : 130,
    balloon,
  };
}
