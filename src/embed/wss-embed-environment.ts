// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * URL/environment configuration, StageManifest `init` document parsing, slim embedded
 * document serialization, companion stage-plot dimension extraction, and SHA-256 summary
 * hashing for `?embed=1` StageManifest integration.
 */

import type { WssSpeakerJson } from 'stagebus/contracts/wss';
import {
  DEFAULT_EMBED_PRODUCTION_ORIGINS,
  type CompanionDocumentDescriptor,
  type EmbedInitPayload,
  type EmbedMode,
  type EmbedTheme,
  type EmbeddedDerivedExports,
  type EventDemandSummary,
  type HostDocumentDescriptor,
  type HostEventContext,
  type StoredSummaryMeta,
} from 'stagebus/embed/contracts';
import { computePayloadHash, type DraftRecord, type IdbDraftStoreLike } from 'stagebus/session';
import { createId, feetToMeters } from 'stagebus/utils';
import type { CoverageStatistics } from '../domain/acoustics/coverage-stats.js';
import { DEFAULT_COLORMAP_CONFIG, type ColormapConfig } from '../domain/acoustics/colormap.js';
import { createEmptyProjectScene } from '../domain/scene/default-scene.js';
import type { AudienceSurface, ProjectScene } from '../domain/scene/project-types.js';
import { getBuiltinSpeakerById, getBuiltinSpeakerMap } from '../domain/speaker/builtin-speakers.js';
import {
  deserializeSpeakerFromJson,
  toWssSpeakerJson,
} from '../domain/speaker/speaker-json-codec.js';
import type { SpeakerDefinition } from '../domain/speaker/speaker-schema.js';
import {
  wssProjectCodec,
  type WssDraftExtras,
  type WssSessionDocument,
} from '../persistence/wss-project-codec.js';
import type { SpeakerCatalog } from '../state/speaker-catalog.js';
import {
  buildWssEventDemandSummary,
  type MissingCatalogAssetDiagnostic,
} from './wss-embed-summary.js';
import { buildWssSummarySvgs } from './wss-summary-svg.js';

/** Result of parsing `init.documentJson` on embedded StageManifest handshake. */
export type EmbeddedInitParseResult =
  | {
      readonly ok: true;
      readonly doc: WssSessionDocument;
      readonly isBlankInit: boolean;
    }
  | {
      readonly ok: false;
      readonly errorMessage: string;
    };

/** Stage dimensions extracted from a companion `stageplot` document in meters. */
export interface CompanionStageDimensions {
  readonly widthM: number;
  readonly depthM: number;
  readonly label: string;
}

/** Returns `true` when `?embed=1` is present in the URL query string. */
export function isEmbeddedMode(
  search: string = typeof window !== 'undefined' ? window.location.search : '',
): boolean {
  return new URLSearchParams(search).get('embed') === '1';
}

/** Returns `true` when `?view=speaker-card` is requested in the URL query string. */
export function isSpeakerCardView(
  search: string = typeof window !== 'undefined' ? window.location.search : '',
): boolean {
  return new URLSearchParams(search).get('view') === 'speaker-card';
}

/** Reads `?mode=view` as the initial pre-`init` default (`init.mode` overrides it on handshake). */
export function getInitialEmbedModeParam(
  search: string = typeof window !== 'undefined' ? window.location.search : '',
): EmbedMode {
  return new URLSearchParams(search).get('mode') === 'view' ? 'view' : 'edit';
}

/** Resolves permitted host origins from `VITE_EMBED_ALLOWED_ORIGINS` or `stagebus` production defaults. */
export function resolveEmbedAllowedOrigins(envValue?: string): readonly string[] {
  const raw =
    envValue ??
    ((import.meta as { readonly env?: { readonly VITE_EMBED_ALLOWED_ORIGINS?: string } }).env
      ?.VITE_EMBED_ALLOWED_ORIGINS as string | undefined);
  if (typeof raw === 'string' && raw.trim().length > 0) {
    const parsed = raw
      .split(',')
      .map((entry) => entry.trim())
      .filter((entry) => entry.length > 0);
    if (parsed.length > 0) return parsed;
  }
  return DEFAULT_EMBED_PRODUCTION_ORIGINS;
}

/** Returns the namespaced IDB recovery key for an embedded StageManifest document. */
export function buildEmbeddedRecoveryKey(
  hostOrigin: string,
  eventId: string,
  documentId: string,
): string {
  return `wss-embed:${hostOrigin}:${eventId}:${documentId}`;
}

/** Extracts stage width and depth (in meters) from a companion `stageplot` document, if available. */
export function extractStageDimensionsFromCompanion(
  companionDocuments?: readonly CompanionDocumentDescriptor[],
): CompanionStageDimensions | null {
  if (!companionDocuments || companionDocuments.length === 0) {
    return null;
  }
  for (const doc of companionDocuments) {
    if (doc.appKind !== 'stageplot' || typeof doc.documentJson !== 'string') {
      continue;
    }
    const trimmed = doc.documentJson.trim();
    if (!trimmed || trimmed === '{}') continue;
    try {
      const parsed = JSON.parse(trimmed) as {
        readonly stage?: { readonly widthFt?: unknown; readonly depthFt?: unknown };
      };
      const widthFt = parsed?.stage?.widthFt;
      const depthFt = parsed?.stage?.depthFt;
      if (
        typeof widthFt === 'number' &&
        Number.isFinite(widthFt) &&
        widthFt > 0 &&
        typeof depthFt === 'number' &&
        Number.isFinite(depthFt) &&
        depthFt > 0
      ) {
        return {
          widthM: feetToMeters(widthFt),
          depthM: feetToMeters(depthFt),
          label: doc.label.trim() || 'Stage Plot',
        };
      }
    } catch {
      // Ignore malformed companion JSON and continue scanning
    }
  }
  return null;
}

function buildBlankEmbeddedScene(init: EmbedInitPayload): ProjectScene {
  const base = createEmptyProjectScene();
  const companionStage = extractStageDimensionsFromCompanion(init.companionDocuments);
  const stageWidthM = companionStage ? companionStage.widthM : 9;
  const stageDepthM = companionStage ? companionStage.depthM : 4.2;

  const audienceSurface: AudienceSurface = {
    id: 'surf-floor',
    name: 'Main Standing Floor',
    role: 'audience',
    enabled: true,
    xStart: 1.5,
    xEnd: 18.5,
    yCenter: 0,
    widthStart: 12,
    widthEnd: 12,
    zStart: 0,
    zEnd: 0,
    earHeightM: 1.65,
  };
  const stageSurface: AudienceSurface = {
    id: 'surf-stage',
    name: 'Stage Deck',
    role: 'stage',
    enabled: true,
    xStart: -stageDepthM,
    xEnd: 0,
    yCenter: 0,
    widthStart: stageWidthM,
    widthEnd: stageWidthM,
    zStart: 0.9,
    zEnd: 0.9,
    earHeightM: 1.55,
  };

  const xMin = Math.min(-5, Math.floor(-stageDepthM - 1));
  const halfWidthCeil = Math.ceil(stageWidthM * 0.5 + 1.5);
  const yMin = Math.min(-7, -halfWidthCeil);
  const yMax = Math.max(7, halfWidthCeil);

  return {
    ...base,
    id: init.documentId.trim() || createId('proj'),
    name:
      init.eventContext.documentLabel?.trim() || init.eventContext.name.trim() || 'Acoustic Sim',
    planBounds: { xMin, xMax: 20, yMin, yMax },
    sectionBounds: { xMin, xMax: 20, zMin: 0, zMax: 6, sliceYM: 0 },
    surfaces: [audienceSurface, stageSurface],
  };
}

function validateParsedEmbeddedScene(scene: unknown): asserts scene is ProjectScene {
  if (!scene || typeof scene !== 'object' || Array.isArray(scene)) {
    throw new Error('Embedded document JSON is missing a valid scene object.');
  }
  const s = scene as Partial<ProjectScene>;
  if (typeof s.id !== 'string' || s.id.trim().length === 0) {
    throw new Error('Embedded scene is missing a non-empty id.');
  }
  if (typeof s.name !== 'string') {
    throw new Error('Embedded scene is missing a valid name.');
  }
  for (const key of [
    'surfaces',
    'dspGroups',
    'pointSources',
    'subArrays',
    'virtualMics',
    'reflectors',
  ] as const) {
    if (!Array.isArray(s[key])) {
      throw new Error(`Embedded scene is missing array "${key}".`);
    }
  }
}

/**
 * Parses an embedded host `init` payload, treating empty/`{}` JSON as a fresh blank
 * acoustic venue seeded from `eventContext` and optional companion `stageplot` dimensions.
 */
export function parseEmbeddedInitDocument(init: EmbedInitPayload): EmbeddedInitParseResult {
  const rawDocJson = typeof init.documentJson === 'string' ? init.documentJson.trim() : '';
  const isBlankInit = init.documentJson == null || rawDocJson === '' || rawDocJson === '{}';
  if (isBlankInit) {
    return {
      ok: true,
      isBlankInit: true,
      doc: {
        scene: buildBlankEmbeddedScene(init),
        colormap: { ...DEFAULT_COLORMAP_CONFIG },
        customSpeakers: [],
      },
    };
  }

  try {
    const parsed = JSON.parse(rawDocJson) as {
      readonly scene?: unknown;
      readonly colormap?: unknown;
      readonly customSpeakers?: unknown;
    };
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Embedded document JSON must be an object.');
    }
    validateParsedEmbeddedScene(parsed.scene);
    const colormap: ColormapConfig =
      parsed.colormap && typeof parsed.colormap === 'object'
        ? { ...DEFAULT_COLORMAP_CONFIG, ...(parsed.colormap as Partial<ColormapConfig>) }
        : { ...DEFAULT_COLORMAP_CONFIG };
    const rawSpeakers = Array.isArray(parsed.customSpeakers) ? parsed.customSpeakers : [];
    const customSpeakers: SpeakerDefinition[] = rawSpeakers.map((item) =>
      deserializeSpeakerFromJson(JSON.stringify(item), true),
    );
    return {
      ok: true,
      isBlankInit: false,
      doc: {
        scene: parsed.scene,
        colormap,
        customSpeakers,
      },
    };
  } catch (err) {
    return {
      ok: false,
      errorMessage: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * Serializes an embedded `ProjectScene` + `ColormapConfig` for StageManifest persistence,
 * omitting catalog-backed `.gll`/`.wss-speaker.json` balloons while retaining any
 * non-catalog custom speakers referenced by unlinked entities.
 */
export function serializeEmbeddedDocument(
  scene: ProjectScene,
  colormap: ColormapConfig,
  speakerMap: ReadonlyMap<string, SpeakerDefinition>,
): string {
  const nonCatalogSpeakerIds = new Set<string>();
  for (const ps of scene.pointSources) {
    if (!ps.catalogRef) {
      nonCatalogSpeakerIds.add(ps.speakerId);
    }
  }
  for (const sa of scene.subArrays) {
    if (!sa.catalogRef) {
      nonCatalogSpeakerIds.add(sa.speakerId);
    }
  }

  const customSpeakers: WssSpeakerJson[] = [];
  for (const speakerId of nonCatalogSpeakerIds) {
    if (getBuiltinSpeakerById(speakerId)) continue;
    const spk = speakerMap.get(speakerId);
    if (spk) {
      customSpeakers.push(toWssSpeakerJson(spk));
    }
  }

  return JSON.stringify({
    schemaVersion: 1,
    scene,
    colormap,
    ...(customSpeakers.length > 0 ? { customSpeakers } : {}),
  });
}

/**
 * Computes raw lowercase hex SHA-256 digest (without `sha256:` prefix) of `JSON.stringify(summary)`
 * for stale-summary detection against StageManifest's `storedSummaryMeta.summarySha256`.
 */
export async function computeSummarySha256(summary: EventDemandSummary): Promise<string> {
  const hash = await computePayloadHash(JSON.stringify(summary));
  if (hash.startsWith('sha256:')) {
    return hash.slice('sha256:'.length);
  }
  if (hash.startsWith('fnv1a:')) {
    return `fnv-${hash.slice('fnv1a:'.length)}`;
  }
  return hash;
}

/** Creates an `'embedded'`-scoped IDB recovery draft record for a dirty Event Sim session. */
export function createEmbeddedRecoveryDraftRecord(
  docId: string,
  document: WssSessionDocument,
): DraftRecord<WssSessionDocument, WssDraftExtras> {
  return {
    docId,
    title: wssProjectCodec.getTitle(document),
    document,
    dirty: true,
    fileName: null,
    fileHandle: null,
    lastSavedDiskHash: null,
    updatedAt: new Date().toISOString(),
    source: 'local',
    scope: 'embedded',
  };
}

/** Applies the host `light` / `dark` theme attributes to the iframe document root when present. */
export function applyEmbeddedThemeToDocument(theme: EmbedTheme): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  document.documentElement.style.setProperty('--sbus-color-scheme', theme);
}

/** Result of building the StageManifest demand summary and pure-vector SVG exports. */
export interface BuiltEmbeddedSummaryPayload {
  readonly speakerMap: Map<string, SpeakerDefinition>;
  readonly summary: EventDemandSummary;
  readonly derivedExports: EmbeddedDerivedExports;
}

/** Builds demand summary, speaker map, and vector SVG exports for an embedded save or refresh. */
export function buildEmbeddedSummaryPayload(params: {
  readonly doc: WssSessionDocument;
  readonly speakerCatalog?: SpeakerCatalog;
  readonly coverageStats: CoverageStatistics | null;
  readonly missingAssets: readonly MissingCatalogAssetDiagnostic[];
}): BuiltEmbeddedSummaryPayload {
  const speakerMap = params.speakerCatalog
    ? params.speakerCatalog.getMap()
    : new Map(getBuiltinSpeakerMap());
  if (!params.speakerCatalog) {
    for (const spk of params.doc.customSpeakers) speakerMap.set(spk.id, spk);
  }
  const summary = buildWssEventDemandSummary({
    scene: params.doc.scene,
    speakerMap,
    coverageStats: params.coverageStats,
    missingAssets: params.missingAssets,
  });
  const derivedExports: EmbeddedDerivedExports = {
    schemaVersion: 1,
    plotSvgs: buildWssSummarySvgs({
      scene: params.doc.scene,
      speakerMap,
      coverageStats: params.coverageStats,
    }),
  };
  return { speakerMap, summary, derivedExports };
}

/** Returns `true` when the host's stored summary metadata already matches the computed summary. */
export function isStoredSummaryFresh(
  storedMeta: StoredSummaryMeta | null,
  generatorVersion: number,
  summarySha256: string,
): boolean {
  return (
    storedMeta?.generatorVersion === generatorVersion && storedMeta.summarySha256 === summarySha256
  );
}

/** Loads and validates a dirty local recovery draft from IDB when in `'edit'` mode. */
export async function loadValidEmbeddedRecoveryDraft(
  draftStore: IdbDraftStoreLike<WssSessionDocument, WssDraftExtras>,
  recoveryKey: string,
  mode: EmbedMode,
): Promise<DraftRecord<WssSessionDocument, WssDraftExtras> | null> {
  if (mode !== 'edit') return null;
  const existingDraft = await draftStore.getDraft(recoveryKey);
  if (!existingDraft || !existingDraft.dirty) return null;
  try {
    wssProjectCodec.validateDocument?.(existingDraft.document);
    return existingDraft;
  } catch {
    return null;
  }
}

/** Updates `eventContext.documentLabel` when the active sibling document's descriptor changes. */
export function syncEventContextFromDocument(
  eventContext: HostEventContext | null,
  activeDescriptor: HostDocumentDescriptor | undefined,
): HostEventContext | null {
  if (!eventContext || !activeDescriptor) return eventContext;
  return { ...eventContext, documentLabel: activeDescriptor.label };
}
