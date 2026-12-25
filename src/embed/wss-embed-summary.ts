// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure zero-DOM Event Demand Summary builder (`EventDemandSummary`) mapping placed
 * catalog speakers and subwoofers to `EMBED_DOMAIN_GROUPS` (`pa_speakers` / `subwoofers`),
 * unlinked advisories, and acoustic preflight diagnostics.
 */

import {
  EMBED_DOMAIN_GROUPS,
  type EmbeddedPreflightHighlight,
  type EventDemandSummary,
  type LinkedModelDemand,
  type UnlinkedGearAdvisory,
} from 'stagebus/embed/contracts';
import type { CoverageStatistics } from '../domain/acoustics/coverage-stats.js';
import { pointSourceCabinetCount } from '../domain/acoustics/radiator-expander.js';
import { clampSubArrayBoxCount } from '../domain/acoustics/sub-array-designer.js';
import type { ProjectScene } from '../domain/scene/project-types.js';
import type { SpeakerDefinition } from '../domain/speaker/speaker-schema.js';

/** Monotonically incremented whenever summary demand rollup or preflight logic changes. */
export const WSS_DEMAND_SUMMARY_GENERATOR_VERSION = 1 as const;

/** Diagnostic describing a placed catalog speaker whose binary attachment could not be loaded. */
export interface MissingCatalogAssetDiagnostic {
  readonly entityId: string;
  readonly entityName: string;
  readonly modelId: string;
  readonly modelName: string;
  readonly assetId: string;
}

/** Inputs required to compute an `EventDemandSummary` for StageManifest. */
export interface BuildWssDemandSummaryInput {
  readonly scene: ProjectScene;
  readonly speakerMap: ReadonlyMap<string, SpeakerDefinition>;
  readonly coverageStats?: CoverageStatistics | null;
  readonly missingAssets?: readonly MissingCatalogAssetDiagnostic[];
}

/**
 * Computes hardware demands (`pa_speakers` / `subwoofers`), unlinked advisories, and
 * acoustic preflight highlights from the current `ProjectScene`.
 *
 * Muted point sources and subwoofer arrays still count toward physical hardware demand.
 */
export function buildWssEventDemandSummary(input: BuildWssDemandSummaryInput): EventDemandSummary {
  const { scene, speakerMap, coverageStats, missingAssets } = input;
  const demandMap = new Map<
    string,
    {
      readonly modelId: string;
      readonly modelName: string;
      quantity: number;
      readonly domainGroup: string;
    }
  >();
  const unlinkedAdvisories: UnlinkedGearAdvisory[] = [];

  const addDemand = (
    modelId: string,
    modelName: string,
    quantity: number,
    domainGroup: string,
  ): void => {
    const key = `${modelId}\0${domainGroup}`;
    const existing = demandMap.get(key);
    if (existing) {
      existing.quantity += quantity;
      return;
    }
    demandMap.set(key, {
      modelId,
      modelName,
      quantity,
      domainGroup,
    });
  };

  for (const ps of scene.pointSources) {
    if (!ps.catalogRef?.modelId) {
      unlinkedAdvisories.push({
        label: ps.name.trim() || ps.id,
        entityKind: 'item',
        reason: 'Not linked to a StageManifest catalog model',
      });
      continue;
    }
    const qty = pointSourceCabinetCount(ps);
    const spk = speakerMap.get(ps.speakerId);
    const domainGroup =
      spk?.category === 'subwoofer'
        ? EMBED_DOMAIN_GROUPS.SUBWOOFERS
        : EMBED_DOMAIN_GROUPS.PA_SPEAKERS;
    addDemand(ps.catalogRef.modelId, ps.catalogRef.modelName, qty, domainGroup);
  }

  for (const sa of scene.subArrays) {
    if (!sa.catalogRef?.modelId) {
      unlinkedAdvisories.push({
        label: sa.name.trim() || sa.id,
        entityKind: 'item',
        reason: 'Not linked to a StageManifest catalog model',
      });
      continue;
    }
    const qty = clampSubArrayBoxCount(sa.boxCount);
    addDemand(sa.catalogRef.modelId, sa.catalogRef.modelName, qty, EMBED_DOMAIN_GROUPS.SUBWOOFERS);
  }

  const linkedModelDemands: LinkedModelDemand[] = Array.from(demandMap.values())
    .sort(
      (a, b) => a.modelId.localeCompare(b.modelId) || a.domainGroup.localeCompare(b.domainGroup),
    )
    .map((entry) => ({
      modelId: entry.modelId,
      ...(entry.modelName.trim().length > 0 ? { modelName: entry.modelName.trim() } : {}),
      quantity: entry.quantity,
      domainGroup: entry.domainGroup,
    }));

  const highlights: EmbeddedPreflightHighlight[] = [];
  for (const missing of missingAssets ?? []) {
    highlights.push({
      severity: 'warning',
      code: 'missing_catalog_speaker_asset',
      title: `Missing catalog speaker asset for "${missing.entityName}" (${missing.modelName})`,
    });
  }

  if (scene.pointSources.length === 0 && scene.subArrays.length === 0) {
    highlights.push({
      severity: 'info',
      code: 'no_speakers_placed',
      title: 'No loudspeakers placed in acoustic simulation',
    });
  }

  if (!scene.surfaces.some((s) => s.enabled && s.role === 'audience')) {
    highlights.push({
      severity: 'warning',
      code: 'no_audience_surface',
      title: 'No active audience surface defined',
    });
  }

  if (coverageStats && coverageStats.audienceSampleCount > 0) {
    if (coverageStats.homogeneityPlusMinus3DbPercent < 50) {
      highlights.push({
        severity: 'warning',
        code: 'low_coverage_homogeneity',
        title: `Audience ±3 dB coverage homogeneity is ${coverageStats.homogeneityPlusMinus3DbPercent.toFixed(0)}% (below 50%)`,
      });
    }
    if (
      coverageStats.audienceToStageRejectionDb !== null &&
      coverageStats.audienceToStageRejectionDb < 0
    ) {
      highlights.push({
        severity: 'warning',
        code: 'negative_stage_rejection',
        title: `Stage SPL exceeds audience mean by ${Math.abs(coverageStats.audienceToStageRejectionDb).toFixed(1)} dB`,
      });
    }
  }

  let errorCount = 0;
  let warningCount = 0;
  let infoCount = 0;
  for (const h of highlights) {
    if (h.severity === 'error') errorCount++;
    else if (h.severity === 'warning') warningCount++;
    else infoCount++;
  }

  return {
    schemaVersion: 1,
    appKind: 'speakersim',
    generatorVersion: WSS_DEMAND_SUMMARY_GENERATOR_VERSION,
    title: scene.name.trim() || 'Acoustic Sim',
    linkedModelDemands,
    cableRunDemands: [],
    capabilityDemands: [],
    preflight: {
      errorCount,
      warningCount,
      infoCount,
      highlights,
    },
    unlinkedAdvisories,
  };
}
