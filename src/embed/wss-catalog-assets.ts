// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Lazy `.gll` / `.wss-speaker.json` streaming cache backed by `wss-session-db` `'assets'`
 * store keyed by `(assetId, sha256)`, plus scene speaker hydration and deleted-asset fallback.
 */

import type {
  EmbedRequestAssetResult,
  HostAssetDescriptor,
  HostCatalogContext,
} from 'stagebus/embed/contracts';
import type { IdbAssetStoreLike } from 'stagebus/session';
import type { WssSpeakerCatalogRef } from '../domain/scene/project-types.js';
import { deserializeSpeakerFromJson } from '../domain/speaker/speaker-json-codec.js';
import type { SpeakerDefinition } from '../domain/speaker/speaker-schema.js';
import { buildSpeakerFromSpec } from '../domain/speaker/spec-builder.js';
import type { WssSessionDocument } from '../persistence/wss-project-codec.js';
import type { SpeakerCatalog } from '../state/speaker-catalog.js';
import type { MissingCatalogAssetDiagnostic } from './wss-embed-summary.js';

/** Result of parsing a cached or streamed catalog speaker attachment. */
export interface LoadedCatalogSpeakers {
  readonly speakers: readonly SpeakerDefinition[];
  readonly sha256?: string;
}

/** Result of hydrating catalog-linked speakers for an embedded `WssSessionDocument`. */
export interface HydrateCatalogSpeakersResult {
  readonly missingAssets: readonly MissingCatalogAssetDiagnostic[];
}

/** Builds the deterministic IDB `'assets'` store key for a catalog speaker attachment. */
export function buildCatalogAssetCacheKey(assetId: string, sha256?: string): string {
  return `catalog-asset:${assetId}:${sha256 || 'nohash'}`;
}

/** Returns `true` when `kind` represents a StageManifest speaker attachment (`.gll` or `.wss-speaker.json`). */
export function isSpeakerAttachmentKind(kind: string): boolean {
  return kind === 'gll_data' || kind === 'wss_speaker';
}

/** Returns `true` when a catalog item or packed item can be placed in WebSpeakerSim. */
export function isCatalogItemSpeakerModel(item: {
  readonly wssBuiltinSpeakerId?: string | null;
  readonly attachments?: readonly HostAssetDescriptor[];
}): boolean {
  if (typeof item.wssBuiltinSpeakerId === 'string' && item.wssBuiltinSpeakerId.trim().length > 0) {
    return true;
  }
  return Boolean(item.attachments?.some((att) => isSpeakerAttachmentKind(att.kind)));
}

/** Orders speaker attachments with `'gll_data'` prioritized ahead of `'wss_speaker'`. */
export function orderSpeakerAttachments(
  attachments?: readonly HostAssetDescriptor[],
): HostAssetDescriptor[] {
  if (!attachments || attachments.length === 0) return [];
  const gll: HostAssetDescriptor[] = [];
  const wss: HostAssetDescriptor[] = [];
  for (const att of attachments) {
    if (att.kind === 'gll_data') gll.push(att);
    else if (att.kind === 'wss_speaker') wss.push(att);
  }
  return [...gll, ...wss];
}

/** Returns the highest-precedence speaker attachment (`gll_data` before `wss_speaker`), if any. */
export function selectPrimarySpeakerAttachment(
  attachments?: readonly HostAssetDescriptor[],
): HostAssetDescriptor | undefined {
  return orderSpeakerAttachments(attachments)[0];
}

/** Searches `catalogContext` (`packedItems` and `catalogModels`) for an attachment descriptor by `assetId`. */
export function findCatalogAttachmentDescriptor(
  catalogContext: HostCatalogContext | null | undefined,
  assetId: string,
): HostAssetDescriptor | undefined {
  if (!catalogContext) return undefined;
  for (const item of catalogContext.packedItems) {
    const match = item.attachments?.find((att) => att.assetId === assetId);
    if (match) return match;
  }
  for (const model of catalogContext.catalogModels) {
    const match = model.attachments?.find((att) => att.assetId === assetId);
    if (match) return match;
  }
  return undefined;
}

/** Builds a safe fallback `SpeakerDefinition` when a catalog attachment cannot be fetched or parsed. */
export function buildMissingAssetPlaceholderSpeaker(
  speakerId: string,
  catalogRef: Pick<WssSpeakerCatalogRef, 'modelName'>,
  isSubwoofer = false,
): SpeakerDefinition {
  const base = buildSpeakerFromSpec({
    id: speakerId,
    name: `${catalogRef.modelName} (Missing Asset)`,
    manufacturer: 'StageManifest (Missing Asset)',
    category: isSubwoofer ? 'subwoofer' : 'point-source',
    horizontalDispersionDeg: isSubwoofer ? 360 : 90,
    verticalDispersionDeg: isSubwoofer ? 360 : 60,
    low3dBHz: isSubwoofer ? 35 : 55,
    high3dBHz: isSubwoofer ? 115 : 20000,
    maxContinuousSpl1mDb: isSubwoofer ? 132 : 128,
    sensitivity1W1mDbSpl: isSubwoofer ? 97 : 98,
  });
  return {
    ...base,
    id: speakerId,
    origin: 'json',
    description: `Placeholder speaker for missing StageManifest asset (${catalogRef.modelName}).`,
  };
}

function hasEgllMagic(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength >= 4 &&
    bytes[0] === 0x45 &&
    bytes[1] === 0x47 &&
    bytes[2] === 0x4c &&
    bytes[3] === 0x4c
  );
}

async function readAssetBytes(data: Blob | Uint8Array): Promise<Uint8Array> {
  if (data instanceof Uint8Array) return data;
  if (typeof (data as Blob).arrayBuffer === 'function') {
    return new Uint8Array(await (data as Blob).arrayBuffer());
  }
  return new Uint8Array(data as unknown as ArrayBuffer);
}

async function parseSpeakerBytes(
  bytes: Uint8Array,
  filename: string,
  kind?: string,
): Promise<SpeakerDefinition[]> {
  const lower = filename.toLowerCase();
  if (kind === 'gll_data' || lower.endsWith('.gll') || hasEgllMagic(bytes)) {
    const { parseGllBuffer } =
      await import('../features/speaker-library/importers/gll-importer.js');
    const parsed = await parseGllBuffer(bytes, filename || 'speaker.gll');
    if (parsed.length === 0) {
      throw new Error(`No loudspeaker definitions decoded from "${filename || 'asset.gll'}".`);
    }
    return parsed;
  }

  if (kind === 'wss_speaker' || lower.endsWith('.json')) {
    const text = new TextDecoder().decode(bytes);
    return [deserializeSpeakerFromJson(text, true)];
  }

  throw new Error(`Unsupported catalog speaker asset format: "${filename || kind || 'unknown'}".`);
}

/**
 * Caches streamed `.gll` and `.wss-speaker.json` payloads in IndexedDB `'assets'` keyed by
 * `(assetId, sha256)` and lazily parses `.gll` containers on demand.
 */
export class WssCatalogAssetCache {
  private readonly assetStore: IdbAssetStoreLike;

  constructor(assetStore: IdbAssetStoreLike) {
    this.assetStore = assetStore;
  }

  /**
   * Loads and parses speakers for a known `HostAssetDescriptor`, checking the IDB cache
   * first and fetching from the StageManifest host on miss or `sha256` change.
   */
  public async loadSpeakerFromAsset(
    descriptor: HostAssetDescriptor,
    requestAsset: (assetId: string) => Promise<EmbedRequestAssetResult>,
  ): Promise<LoadedCatalogSpeakers> {
    const cacheKey = buildCatalogAssetCacheKey(descriptor.assetId, descriptor.sha256);
    const cached = await this.assetStore.getAsset(cacheKey);
    if (cached) {
      const bytes = await readAssetBytes(cached.data);
      const speakers = await parseSpeakerBytes(
        bytes,
        cached.fileName ?? descriptor.filename,
        descriptor.kind,
      );
      return { speakers, sha256: descriptor.sha256 };
    }

    const fetched = await requestAsset(descriptor.assetId);
    const bytes = new Uint8Array(fetched.bytes);
    const effectiveSha = fetched.sha256 ?? descriptor.sha256;
    const storeKey = buildCatalogAssetCacheKey(descriptor.assetId, effectiveSha);
    await this.assetStore.putAsset(
      storeKey,
      bytes,
      fetched.mimeType || descriptor.mimeType,
      fetched.filename || descriptor.filename,
    );
    const speakers = await parseSpeakerBytes(
      bytes,
      fetched.filename || descriptor.filename,
      descriptor.kind,
    );
    return { speakers, sha256: effectiveSha };
  }

  /**
   * Requests an asset directly from the host without consulting local IDB cache first.
   * Used when `descriptor === undefined` in `catalogContext` so deleted assets are not masked
   * by stale local cache entries.
   */
  public async loadSpeakerByAssetId(
    assetId: string,
    requestAsset: (assetId: string) => Promise<EmbedRequestAssetResult>,
  ): Promise<LoadedCatalogSpeakers> {
    const fetched = await requestAsset(assetId);
    const bytes = new Uint8Array(fetched.bytes);
    const effectiveSha = fetched.sha256;
    await this.assetStore.putAsset(
      buildCatalogAssetCacheKey(assetId, effectiveSha),
      bytes,
      fetched.mimeType,
      fetched.filename,
    );
    const speakers = await parseSpeakerBytes(bytes, fetched.filename);
    return { speakers, sha256: effectiveSha };
  }
}

/** Input parameters for {@link hydrateSceneCatalogSpeakers}. */
export interface HydrateSceneCatalogSpeakersParams {
  readonly doc: WssSessionDocument;
  readonly catalogContext: HostCatalogContext | null | undefined;
  readonly assetCache: WssCatalogAssetCache;
  readonly requestAsset: (assetId: string) => Promise<EmbedRequestAssetResult>;
  readonly speakers: SpeakerCatalog;
}

/**
 * Retains non-catalog `doc.customSpeakers` and hydrates all catalog-linked speakers in `doc.scene`.
 * When `catalogRef.assetId` has no descriptor in `catalogContext` (deleted from StageManifest),
 * bypasses stale IDB cache and queries `requestAsset(assetId)` directly, installing a graceful
 * placeholder speaker and recording a `missingAssets` entry on failure.
 */
export async function hydrateSceneCatalogSpeakers(
  params: HydrateSceneCatalogSpeakersParams,
): Promise<HydrateCatalogSpeakersResult> {
  const { doc, catalogContext, assetCache, requestAsset, speakers } = params;
  speakers.setAll(doc.customSpeakers);

  const missingAssets: MissingCatalogAssetDiagnostic[] = [];
  const fetchMemo = new Map<string, Promise<LoadedCatalogSpeakers>>();

  const loadForRef = (
    catalogRef: WssSpeakerCatalogRef,
    descriptor: HostAssetDescriptor | undefined,
  ): Promise<LoadedCatalogSpeakers> => {
    const assetId = catalogRef.assetId!;
    const memoKey = descriptor
      ? buildCatalogAssetCacheKey(assetId, descriptor.sha256)
      : `direct:${assetId}`;
    let pending = fetchMemo.get(memoKey);
    if (!pending) {
      pending = descriptor
        ? assetCache.loadSpeakerFromAsset(descriptor, requestAsset)
        : assetCache.loadSpeakerByAssetId(assetId, requestAsset);
      fetchMemo.set(memoKey, pending);
    }
    return pending;
  };

  const hydrateEntity = async (entity: {
    readonly id: string;
    readonly name: string;
    readonly speakerId: string;
    readonly catalogRef?: WssSpeakerCatalogRef;
    readonly isSub: boolean;
  }): Promise<void> => {
    const ref = entity.catalogRef;
    if (!ref?.assetId) return;

    const descriptor = findCatalogAttachmentDescriptor(catalogContext, ref.assetId);
    try {
      const loaded = await loadForRef(ref, descriptor);
      const idx = ref.boxTypeIndex ?? 0;
      const chosen = loaded.speakers[idx] ?? loaded.speakers[0];
      if (!chosen) {
        throw new Error(`No speaker box types found for "${ref.modelName}".`);
      }
      speakers.upsert({ ...chosen, id: entity.speakerId });
    } catch {
      speakers.upsert(buildMissingAssetPlaceholderSpeaker(entity.speakerId, ref, entity.isSub));
      missingAssets.push({
        entityId: entity.id,
        entityName: entity.name.trim() || entity.id,
        modelId: ref.modelId,
        modelName: ref.modelName,
        assetId: ref.assetId,
      });
    }
  };

  const entities = [
    ...doc.scene.pointSources.map((ps) => ({
      id: ps.id,
      name: ps.name,
      speakerId: ps.speakerId,
      catalogRef: ps.catalogRef,
      isSub: false,
    })),
    ...doc.scene.subArrays.map((sa) => ({
      id: sa.id,
      name: sa.name,
      speakerId: sa.speakerId,
      catalogRef: sa.catalogRef,
      isSub: true,
    })),
  ];

  for (const entity of entities) {
    await hydrateEntity(entity);
  }

  return { missingAssets };
}
