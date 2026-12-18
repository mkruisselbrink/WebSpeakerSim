// Copyright (C) 2026 WebSpeakerSim Contributors
// Ported from gll-tools (https://github.com/cwBudde/gll-tools), Copyright (c) Christian-W. Budde (MIT)
// SPDX-License-Identifier: MIT

/**
 * Synthesizes `WebSpeakerSim` `SpeakerDefinition` models from parsed `EASE_GLL` containers.
 */

import type {
  CabinetDimensionsMeters,
  SpeakerCategory,
  SpeakerDefinition,
} from '../../../../domain/speaker/speaker-schema.js';
import {
  type PlacedSourceEntry,
  measureBeamwidthDeg,
  synthesizeCombinedBalloon,
} from './gll-balloon-synthesizer.js';
import type {
  GllBoxType,
  GllCaseGeometry,
  GllContainer,
  GllFilterGroup,
  GllSourceDefinitionItem,
} from './gll-container-types.js';

function inferDimensionsMeters(
  geom: GllCaseGeometry | null,
  category: SpeakerCategory,
): CabinetDimensionsMeters {
  const fallback =
    category === 'subwoofer'
      ? { width: 0.58, height: 0.62, depth: 0.68 }
      : { width: 0.36, height: 0.6, depth: 0.35 };
  if (!geom || geom.vertices.length < 4) return fallback;

  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  let minZ = Number.POSITIVE_INFINITY;
  let maxZ = Number.NEGATIVE_INFINITY;

  for (const v of geom.vertices) {
    if (v.x < minX) minX = v.x;
    if (v.x > maxX) maxX = v.x;
    if (v.y < minY) minY = v.y;
    if (v.y > maxY) maxY = v.y;
    if (v.z < minZ) minZ = v.z;
    if (v.z > maxZ) maxZ = v.z;
    if (geom.isSymmetric) {
      const mirroredY = 2 * geom.symmetryAxis - v.y;
      if (mirroredY < minY) minY = mirroredY;
      if (mirroredY > maxY) maxY = mirroredY;
    }
  }

  let spanX = maxX - minX;
  let spanY = maxY - minY;
  let spanZ = maxZ - minZ;
  const maxSpan = Math.max(spanX, spanY, spanZ);
  const scale = maxSpan > 5.0 ? 0.001 : 1.0;
  spanX *= scale;
  spanY *= scale;
  spanZ *= scale;

  return {
    depth: spanX >= 0.08 && spanX <= 3.0 ? Number(spanX.toFixed(3)) : fallback.depth,
    width: spanY >= 0.08 && spanY <= 3.0 ? Number(spanY.toFixed(3)) : fallback.width,
    height: spanZ >= 0.08 && spanZ <= 3.0 ? Number(spanZ.toFixed(3)) : fallback.height,
  };
}

function detectSpeakerCategory(
  name: string,
  container: GllContainer,
  sources: readonly GllSourceDefinitionItem[],
): SpeakerCategory {
  if (container.enableForSubArrays && /\b(sub|subwoofer|lf|b18|b21|sb|ks|800|900)\b/i.test(name)) {
    return 'subwoofer';
  }
  if (/\b(sub|subwoofer)\b/i.test(name)) {
    return 'subwoofer';
  }
  if (sources.length > 0) {
    const maxHigh = Math.max(...sources.map((s) => s.nominalBandwidthToHz || 0));
    if (maxHigh > 0 && maxHigh <= 250) {
      return 'subwoofer';
    }
  }
  return 'point-source';
}

function buildBoxSpeaker(
  box: GllBoxType,
  container: GllContainer,
  sourceMap: ReadonlyMap<string, GllSourceDefinitionItem>,
  filterMap: ReadonlyMap<string, GllFilterGroup>,
  fallbackFileName: string,
  index: number,
): SpeakerDefinition | null {
  const linkBySourceKey = new Map<string, GllFilterGroup>();
  if (box.inputConfig) {
    for (const inp of box.inputConfig.inputs) {
      for (const link of inp.sourceLinks) {
        const fg = filterMap.get(link.filterGrpKey);
        if (fg) linkBySourceKey.set(link.sourceKey, fg);
      }
    }
  }

  const maxCoord = box.sourcePlacements.reduce(
    (acc, sp) =>
      Math.max(acc, Math.abs(sp.position.x), Math.abs(sp.position.y), Math.abs(sp.position.z)),
    0,
  );
  const posScale = maxCoord > 5.0 ? 0.001 : 1.0;

  const placed: PlacedSourceEntry[] = [];
  for (const sp of box.sourcePlacements) {
    const def = sourceMap.get(sp.sourceDefKey);
    if (!def) continue;
    placed.push({
      def,
      // Convert GLL (+X front, +Y right, +Z up) -> WSS (+x_L front, +y_L left, +z_L up)
      offsetM: {
        x: (sp.position.x - box.referencePoint.x) * posScale,
        y: -(sp.position.y - box.referencePoint.y) * posScale,
        z: (sp.position.z - box.referencePoint.z) * posScale,
      },
      filterGroup: linkBySourceKey.get(sp.key),
    });
  }

  if (placed.length === 0) return null;

  const displayName =
    container.boxTypes.length === 1 && container.label && box.label !== container.label
      ? `${container.label} (${box.label})`
      : box.label || container.label || fallbackFileName.replace(/\.gll$/i, '');

  const category = detectSpeakerCategory(
    `${container.label} ${box.label}`,
    container,
    placed.map((p) => p.def),
  );
  const { balloon, sensitivityDbSpl, low3dBHz, high3dBHz } = synthesizeCombinedBalloon(
    placed,
    category,
  );

  const hDeg =
    category === 'subwoofer'
      ? 360
      : box.horizontalOpeningDeg > 5
        ? Math.round(box.horizontalOpeningDeg)
        : measureBeamwidthDeg(balloon, 'horizontal');
  const vDeg =
    category === 'subwoofer'
      ? 360
      : box.verticalOpeningDeg > 5
        ? Math.round(box.verticalOpeningDeg)
        : measureBeamwidthDeg(balloon, 'vertical');

  const slug = (box.key || displayName)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return {
    id: `gll-${slug || 'box'}-${index + 1}`,
    name: displayName,
    manufacturer: container.company || placed[0].def.companyLabel || 'Imported GLL',
    category,
    origin: 'gll',
    description:
      container.infoText?.replace(/\/n/g, ' ').trim() ||
      `Imported EASE_GLL v${container.formatVersion} (${placed.length} acoustic source${placed.length > 1 ? 's' : ''}) from ${fallbackFileName}`,
    dimensionsMeters: inferDimensionsMeters(box.caseGeometry, category),
    acousticCenterOffset: { x: 0, y: 0, z: 0 },
    nominalDispersionDeg: {
      horizontal: hDeg,
      vertical: vDeg,
    },
    passbandHz: {
      low3dB: low3dBHz,
      high3dB: Math.max(low3dBHz + 40, high3dBHz),
    },
    sensitivity1W1mDbSpl: sensitivityDbSpl,
    maxContinuousSpl1mDb: Math.min(148, Math.round(sensitivityDbSpl + 33)),
    balloon,
  };
}

/** Builds `SpeakerDefinition` entries from a parsed `GllContainer`. */
export function buildSpeakersFromGllContainer(
  container: GllContainer,
  fallbackFileName: string,
): SpeakerDefinition[] {
  const sourceMap = new Map<string, GllSourceDefinitionItem>();
  for (const s of container.sourceDefinitions) {
    sourceMap.set(s.key, s);
  }
  const filterMap = new Map<string, GllFilterGroup>();
  for (const fg of container.filterGroups) {
    filterMap.set(fg.key, fg);
  }

  const speakers: SpeakerDefinition[] = [];
  for (let i = 0; i < container.boxTypes.length; i++) {
    const spk = buildBoxSpeaker(
      container.boxTypes[i],
      container,
      sourceMap,
      filterMap,
      fallbackFileName,
      i,
    );
    if (spk) speakers.push(spk);
  }

  if (speakers.length > 0) {
    return speakers;
  }

  // Fallback when a GLL defines standalone SourceDefinitions without BoxTypes
  for (let i = 0; i < container.sourceDefinitions.length; i++) {
    const src = container.sourceDefinitions[i];
    const name = src.label || container.label || fallbackFileName.replace(/\.gll$/i, '');
    const category = detectSpeakerCategory(name, container, [src]);
    const { balloon, sensitivityDbSpl, low3dBHz, high3dBHz } = synthesizeCombinedBalloon(
      [{ def: src, offsetM: { x: 0, y: 0, z: 0 } }],
      category,
    );
    const slug = (src.key || name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    speakers.push({
      id: `gll-${slug || 'src'}-${i + 1}`,
      name,
      manufacturer: container.company || src.companyLabel || 'Imported GLL',
      category,
      origin: 'gll',
      description:
        src.description ||
        container.infoText ||
        `Imported EASE_GLL v${container.formatVersion} source from ${fallbackFileName}`,
      dimensionsMeters: inferDimensionsMeters(null, category),
      acousticCenterOffset: { x: 0, y: 0, z: 0 },
      nominalDispersionDeg: {
        horizontal: category === 'subwoofer' ? 360 : measureBeamwidthDeg(balloon, 'horizontal'),
        vertical: category === 'subwoofer' ? 360 : measureBeamwidthDeg(balloon, 'vertical'),
      },
      passbandHz: {
        low3dB: low3dBHz,
        high3dB: Math.max(low3dBHz + 40, high3dBHz),
      },
      sensitivity1W1mDbSpl: sensitivityDbSpl,
      maxContinuousSpl1mDb: Math.min(148, Math.round(sensitivityDbSpl + 33)),
      balloon,
    });
  }

  return speakers;
}
