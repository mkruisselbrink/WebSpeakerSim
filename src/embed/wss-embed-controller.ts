// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Lit `ReactiveController` managing `?embed=1` StageManifest Event Sim and
 * `?embed=1&view=speaker-card` iframe lifecycles over `stagebus/embed` `EmbedGuest`.
 */

import type { ReactiveController, ReactiveControllerHost } from 'lit';
import {
  EmbedGuest,
  EmbedRpcError,
  type CompanionDocumentDescriptor,
  type EmbedApplyModelSpecsParams,
  type EmbedApplyModelSpecsResult,
  type EmbedGuestWindowTarget,
  type EmbedInitMessage,
  type EmbedMode,
  type EmbedModelContext,
  type EmbedRequestAssetResult,
  type EmbedTheme,
  type HostAssetDescriptor,
  type HostCatalogContext,
  type HostEventContext,
  type StoredSummaryMeta,
} from 'stagebus/embed';
import {
  pruneExpiredScopedDrafts,
  type DraftRecord,
  type IdbAssetStoreLike,
  type IdbDraftStoreLike,
} from 'stagebus/session';
import { DebouncedAutosave } from 'stagebus/state';
import type { ColormapConfig } from '../domain/acoustics/colormap.js';
import type { CoverageStatistics } from '../domain/acoustics/coverage-stats.js';
import type { ProjectScene } from '../domain/scene/project-types.js';
import { getBuiltinSpeakerMap } from '../domain/speaker/builtin-speakers.js';
import {
  wssProjectCodec,
  type WssDraftExtras,
  type WssSessionDocument,
} from '../persistence/wss-project-codec.js';
import type { SpeakerCatalog } from '../state/speaker-catalog.js';
import { WssCatalogAssetCache, hydrateSceneCatalogSpeakers } from './wss-catalog-assets.js';
import {
  buildEmbeddedRecoveryKey,
  computeSummarySha256,
  extractStageDimensionsFromCompanion,
  getInitialEmbedModeParam,
  isEmbeddedMode,
  isSpeakerCardView,
  parseEmbeddedInitDocument,
  resolveEmbedAllowedOrigins,
  serializeEmbeddedDocument,
  type CompanionStageDimensions,
} from './wss-embed-environment.js';
import {
  buildWssEventDemandSummary,
  type MissingCatalogAssetDiagnostic,
} from './wss-embed-summary.js';
import { buildWssSummarySvgs } from './wss-summary-svg.js';

export { buildEmbeddedRecoveryKey, computeSummarySha256 };

/** Default debounce delay (ms) for embedded IDB recovery autosave. */
export const DEFAULT_EMBED_AUTOSAVE_DELAY_MS = 400;

/** Maximum age (14 days) before orphaned `'embedded'` drafts are pruned on boot. */
export const EMBEDDED_DRAFT_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

/** Toast notification callback for {@link WssEmbedController}. */
export type WssEmbedToastNotifier = (
  message: string,
  variant?: 'info' | 'success' | 'error',
  durationMs?: number,
) => void;

/** Construction dependencies and callbacks for {@link WssEmbedController}. */
export interface WssEmbedControllerOptions {
  readonly draftStore: IdbDraftStoreLike<WssSessionDocument, WssDraftExtras>;
  readonly assetStore: IdbAssetStoreLike;
  readonly getCurrentScene?: () => ProjectScene;
  readonly getCurrentColormap?: () => ColormapConfig;
  readonly getSpeakerCatalog?: () => SpeakerCatalog;
  readonly getCoverageStats?: () => CoverageStatistics | null;
  readonly onHydrateDocument?: (doc: WssSessionDocument) => void;
  readonly onThemeChanged?: (theme: EmbedTheme) => void;
  readonly onRequestPrint?: () => void;
  readonly onToast?: WssEmbedToastNotifier;
  readonly embedded?: boolean;
  readonly speakerCardView?: boolean;
  readonly initialMode?: EmbedMode;
  readonly allowedHostOrigins?: readonly string[];
  readonly allowLocalhost?: boolean;
  readonly guestWindow?: EmbedGuestWindowTarget;
  readonly autosaveDelayMs?: number;
}

/**
 * Reactive controller coordinating `?embed=1` Event Sim and `?embed=1&view=speaker-card`
 * handshakes, 14-day draft pruning, recovery prompts, catalog asset caching, stale-summary
 * refreshes, and `save` / `applyModelSpecs` RPCs.
 */
export class WssEmbedController implements ReactiveController {
  public readonly embedded: boolean;
  public readonly speakerCardView: boolean;
  public readonly assetCache: WssCatalogAssetCache;

  public mode: EmbedMode;
  public theme: EmbedTheme = 'dark';
  public connected = false;
  public hasLoadedDocument = false;
  public isLoadedFromBlank = false;
  public originRejected: string | null = null;
  public initError: string | null = null;
  public documentId: string | null = null;
  public revision: number | null = null;
  public dirty = false;
  public saving = false;
  public lastSavedAt: string | null = null;
  public hostOrigin: string | null = null;
  public eventContext: HostEventContext | null = null;
  public catalogContext: HostCatalogContext | null = null;
  public modelContext: EmbedModelContext | null = null;
  public eventAssets: readonly HostAssetDescriptor[] = [];
  public companionDocuments: readonly CompanionDocumentDescriptor[] = [];
  public missingAssets: readonly MissingCatalogAssetDiagnostic[] = [];

  private readonly host: ReactiveControllerHost;
  private readonly options: WssEmbedControllerOptions;
  private readonly autosave: DebouncedAutosave;
  private readonly allowedHostOrigins: readonly string[];
  private readonly allowLocalhost: boolean;

  private guest: EmbedGuest | null = null;
  private recoveryDraft: DraftRecord<WssSessionDocument, WssDraftExtras> | null = null;
  private lastHostSavedDoc: WssSessionDocument | null = null;
  private storedSummaryMeta: StoredSummaryMeta | null = null;
  private initSeq = 0;

  constructor(host: ReactiveControllerHost, options: WssEmbedControllerOptions) {
    this.host = host;
    this.options = options;
    this.embedded = options.embedded ?? isEmbeddedMode();
    this.speakerCardView = options.speakerCardView ?? isSpeakerCardView();
    this.mode = options.initialMode ?? getInitialEmbedModeParam();
    this.allowedHostOrigins = options.allowedHostOrigins ?? resolveEmbedAllowedOrigins();
    const env = (import.meta as { readonly env?: { readonly DEV?: boolean } }).env;
    this.allowLocalhost = options.allowLocalhost ?? Boolean(env?.DEV);
    this.assetCache = new WssCatalogAssetCache(options.assetStore);
    this.autosave = new DebouncedAutosave({
      delayMs: options.autosaveDelayMs ?? DEFAULT_EMBED_AUTOSAVE_DELAY_MS,
      save: () => this.persistRecoveryDraft(),
      onError: (err) =>
        this.options.onToast?.(err instanceof Error ? err.message : String(err), 'error', 4000),
    });
    host.addController(this);
  }

  /** Whether an unsaved dirty `'embedded'` recovery draft is awaiting user decision. */
  public get hasRecoveryDraft(): boolean {
    return this.recoveryDraft !== null;
  }

  /** ISO timestamp of the pending recovery draft, or `null`. */
  public get recoveryDraftTimestamp(): string | null {
    return this.recoveryDraft?.updatedAt ?? null;
  }

  /** Title of the pending recovery draft, or `null`. */
  public get recoveryDraftTitle(): string | null {
    const d = this.recoveryDraft;
    return d ? d.title || wssProjectCodec.getTitle(d.document) || null : null;
  }

  /** Extracted companion stage-plot dimensions in meters, or `null` when unavailable. */
  public get companionStageDimensions(): CompanionStageDimensions | null {
    return extractStageDimensionsFromCompanion(this.companionDocuments);
  }

  /** Lifecycle hook starting the `EmbedGuest` handshake when connected in embedded mode. */
  public hostConnected(): void {
    if (this.embedded) this.connect();
  }

  /** Lifecycle hook cancelling timers and tearing down `EmbedGuest`. */
  public hostDisconnected(): void {
    this.autosave.cancel();
    this.guest?.destroy();
    this.guest = null;
  }

  /** Starts listening for host `'init'` and posts `'ready'` (`appKind: 'speakersim'`). */
  public connect(): void {
    if (!this.embedded || this.guest) return;
    this.guest = new EmbedGuest({
      appKind: 'speakersim',
      allowedHostOrigins: this.allowedHostOrigins,
      allowLocalhost: this.allowLocalhost,
      ...(this.options.guestWindow ? { window: this.options.guestWindow } : {}),
      onInit: (init, origin) => void this.handleInitAsync(init, origin),
      onCatalogUpdated: (catalog) => void this.handleCatalogUpdatedAsync(catalog),
      onThemeChanged: (theme) => this.applyTheme(theme),
      onImportDocument: ({ filename, text }) => void this.importDocumentText(filename, text),
      onRequestSave: () => void this.save(),
      onRequestPrint: () => this.options.onRequestPrint?.(),
      onOriginRejected: (origin) => {
        this.originRejected = origin;
        this.host.requestUpdate();
      },
      onError: (err) => {
        this.hasLoadedDocument = false;
        this.initError = err instanceof Error ? err.message : String(err);
        this.host.requestUpdate();
      },
    });
  }

  /** Flushes any pending debounced recovery draft write immediately. */
  public async flushRecoveryNow(): Promise<void> {
    if (this.autosave.pending) await this.autosave.flush();
  }

  private get canEditEventSim(): boolean {
    return !this.speakerCardView && this.hasLoadedDocument && this.mode === 'edit';
  }

  /** Marks the embedded Event Sim session dirty and schedules local IDB recovery autosave. */
  public notifyDocumentEdited(): void {
    if (!this.embedded || !this.canEditEventSim) return;
    this.setDirtyState(true);
    this.autosave.schedule();
  }

  /** Restores an unsaved local recovery draft over the host's saved revision. */
  public async restoreRecoveryDraft(): Promise<void> {
    if (!this.recoveryDraft || this.mode !== 'edit' || this.speakerCardView) return;
    const restored = this.recoveryDraft.document;
    this.recoveryDraft = null;
    await this.hydrateDocumentWithCatalog(restored);
    this.setDirtyState(true);
    this.options.onToast?.('Restored unsaved local recovery draft', 'info', 3000);
  }

  /** Discards the local recovery draft and keeps the host's saved revision active. */
  public async discardRecoveryDraft(): Promise<void> {
    const key = this.currentRecoveryKey();
    this.autosave.cancel();
    this.recoveryDraft = null;
    if (key) await this.options.draftStore.deleteDraft(key);
    if (this.dirty && this.lastHostSavedDoc) {
      await this.hydrateDocumentWithCatalog(this.lastHostSavedDoc);
    }
    this.setDirtyState(false);
    if (this.canEditEventSim && this.revision !== null) {
      const doc = this.captureCurrentDoc();
      if (doc)
        await this.refreshSummaryIfStale(doc, this.revision, this.storedSummaryMeta, this.initSeq);
    }
  }

  /** Saves the active scene, demand summary, and pure-vector plot SVGs to `StageManifest`. */
  public async save(): Promise<boolean> {
    if (!this.embedded || !this.guest || !this.connected || !this.canEditEventSim || this.saving) {
      return false;
    }
    const doc = this.captureCurrentDoc();
    if (!doc) return false;

    this.saving = true;
    this.host.requestUpdate();
    try {
      if (this.autosave.pending) await this.autosave.flush();
      const { speakerMap, summary, derivedExports } = this.buildSummaryPayload(doc);
      const res = await this.guest.save({
        baseRevision: this.revision,
        documentJson: serializeEmbeddedDocument(doc.scene, doc.colormap, speakerMap),
        summary,
        derivedExports,
      });
      this.revision = res.revision;
      this.lastSavedAt = res.updatedAt;
      this.storedSummaryMeta = {
        generatorVersion: summary.generatorVersion,
        summarySha256: res.summarySha256,
      };
      this.lastHostSavedDoc = doc;
      this.recoveryDraft = null;
      this.autosave.cancel();
      const key = this.currentRecoveryKey();
      if (key) await this.options.draftStore.deleteDraft(key);
      this.setDirtyState(false);
      this.options.onToast?.('Saved to StageManifest', 'success', 2500);
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isConflict = /conflict|revision/i.test(msg);
      const suffix = isConflict
        ? ' Reload StageManifest page to sync, or Export .wss-project.json… to keep a backup (local draft preserved).'
        : '';
      this.options.onToast?.(
        `Failed to save to StageManifest: ${msg}${suffix}`,
        'error',
        isConflict ? 10000 : 7500,
      );
      return false;
    } finally {
      this.saving = false;
      this.host.requestUpdate();
    }
  }

  /** Imports a `.wss-project.json` text payload into the active embedded Event Sim session. */
  public async importDocumentText(filename: string, text: string): Promise<boolean> {
    if (this.mode !== 'edit' || this.speakerCardView) {
      this.options.onToast?.('Cannot import in view-only mode.', 'error', 3600);
      return false;
    }
    try {
      const imported = await wssProjectCodec.deserialize(text);
      this.recoveryDraft = null;
      this.hasLoadedDocument = true;
      await this.hydrateDocumentWithCatalog(imported);
      this.setDirtyState(true);
      this.autosave.schedule();
      this.options.onToast?.(`Imported ${filename}`, 'success', 2600);
      return true;
    } catch (err) {
      this.options.onToast?.(err instanceof Error ? err.message : String(err), 'error', 4500);
      return false;
    }
  }

  /** Requests a binary attachment from the connected StageManifest host via RPC. */
  public async requestAsset(assetId: string): Promise<EmbedRequestAssetResult> {
    if (!this.guest || !this.connected) {
      throw new EmbedRpcError('NOT_CONNECTED', 'Cannot request asset before embed handshake.');
    }
    return this.guest.requestAsset(assetId);
  }

  /** Pushes derived acoustic specifications back to the host equipment model (`speaker-card`). */
  public async applyModelSpecs(
    params: EmbedApplyModelSpecsParams,
  ): Promise<EmbedApplyModelSpecsResult> {
    if (!this.guest || !this.connected) {
      throw new EmbedRpcError('NOT_CONNECTED', 'Cannot apply model specs before embed handshake.');
    }
    return this.guest.applyModelSpecs(params);
  }

  /** Requests the StageManifest host frame to toggle fullscreen presentation. */
  public toggleFullscreen(): boolean {
    return this.guest?.toggleFullscreen() ?? false;
  }

  private applyTheme(theme: EmbedTheme): void {
    this.theme = theme;
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.theme = theme;
      document.documentElement.style.colorScheme = theme;
      document.documentElement.style.setProperty('--sbus-color-scheme', theme);
    }
    this.options.onThemeChanged?.(theme);
    this.host.requestUpdate();
  }

  private currentRecoveryKey(): string | null {
    return this.hostOrigin && this.eventContext && this.documentId
      ? buildEmbeddedRecoveryKey(this.hostOrigin, this.eventContext.id, this.documentId)
      : null;
  }

  private setDirtyState(dirty: boolean): void {
    if (this.dirty !== dirty || !dirty) {
      this.dirty = dirty;
      this.guest?.setDirty(dirty);
    }
    this.host.requestUpdate();
  }

  private captureCurrentDoc(): WssSessionDocument | null {
    const scene = this.options.getCurrentScene?.();
    const colormap = this.options.getCurrentColormap?.();
    if (!scene || !colormap) return null;
    return {
      scene,
      colormap,
      customSpeakers: this.options.getSpeakerCatalog?.().getCustom() ?? [],
    };
  }

  private buildSummaryPayload(doc: WssSessionDocument) {
    const catalog = this.options.getSpeakerCatalog?.();
    const speakerMap = catalog ? catalog.getMap() : new Map(getBuiltinSpeakerMap());
    if (!catalog) for (const spk of doc.customSpeakers) speakerMap.set(spk.id, spk);
    const coverageStats = this.options.getCoverageStats?.() ?? null;
    const summary = buildWssEventDemandSummary({
      scene: doc.scene,
      speakerMap,
      coverageStats,
      missingAssets: this.missingAssets,
    });
    const derivedExports = {
      schemaVersion: 1 as const,
      plotSvgs: buildWssSummarySvgs({ scene: doc.scene, speakerMap, coverageStats }),
    };
    return { speakerMap, summary, derivedExports };
  }

  private async hydrateDocumentWithCatalog(
    doc: WssSessionDocument,
    notifyHost = true,
  ): Promise<void> {
    const catalog = this.options.getSpeakerCatalog?.();
    if (catalog && this.guest) {
      const res = await hydrateSceneCatalogSpeakers({
        doc,
        catalogContext: this.catalogContext,
        assetCache: this.assetCache,
        requestAsset: (assetId) => this.requestAsset(assetId),
        speakers: catalog,
      });
      this.missingAssets = res.missingAssets;
    } else {
      this.missingAssets = [];
    }
    if (notifyHost) this.options.onHydrateDocument?.(doc);
  }

  private async persistRecoveryDraft(): Promise<void> {
    const key = this.currentRecoveryKey();
    if (!key || !this.dirty || this.mode !== 'edit' || this.speakerCardView) return;
    const doc = this.captureCurrentDoc();
    if (!doc) return;
    await this.options.draftStore.putDraft({
      docId: key,
      title: wssProjectCodec.getTitle(doc),
      document: doc,
      dirty: true,
      fileName: null,
      fileHandle: null,
      lastSavedDiskHash: null,
      updatedAt: new Date().toISOString(),
      source: 'local',
      scope: 'embedded',
    });
  }

  private async handleCatalogUpdatedAsync(catalog: HostCatalogContext): Promise<void> {
    this.catalogContext = catalog;
    if (!this.speakerCardView && this.hasLoadedDocument) {
      const doc = this.captureCurrentDoc();
      if (doc) await this.hydrateDocumentWithCatalog(doc, false);
    }
    this.host.requestUpdate();
  }

  private async handleInitAsync(init: EmbedInitMessage, hostOrigin: string): Promise<void> {
    const seq = ++this.initSeq;
    this.autosave.cancel();
    this.connected = true;
    this.hostOrigin = hostOrigin;
    this.documentId = init.documentId;
    this.revision = init.revision;
    this.originRejected = null;
    this.missingAssets = [];
    this.recoveryDraft = null;
    this.eventContext = init.eventContext;
    this.catalogContext = init.catalogContext;
    this.eventAssets = init.eventAssets;
    this.companionDocuments = init.companionDocuments ?? [];
    this.storedSummaryMeta = init.storedSummaryMeta;
    this.applyTheme(init.theme);

    if (this.speakerCardView || init.scope === 'model') {
      const validCard =
        this.speakerCardView && init.scope === 'model' && Boolean(init.modelContext);
      this.mode = validCard ? init.mode : 'view';
      this.modelContext = validCard ? (init.modelContext ?? null) : null;
      this.isLoadedFromBlank = false;
      this.initError = !this.speakerCardView
        ? 'WebSpeakerSim Event Sim does not support scope "model" (use ?view=speaker-card).'
        : init.scope !== 'model'
          ? 'Speaker Card view requires scope "model".'
          : init.modelContext
            ? null
            : 'Missing modelContext for Speaker Card view.';
      this.hasLoadedDocument = validCard;
      this.setDirtyState(false);
      return;
    }

    this.mode = init.mode;
    this.modelContext = null;
    this.initError = null;
    const recoveryKey = buildEmbeddedRecoveryKey(hostOrigin, init.eventContext.id, init.documentId);
    await pruneExpiredScopedDrafts(
      this.options.draftStore,
      this.options.assetStore,
      'embedded',
      EMBEDDED_DRAFT_MAX_AGE_MS,
      { skipDocIds: new Set([recoveryKey]) },
    );
    if (seq !== this.initSeq) return;

    const parsed = parseEmbeddedInitDocument(init);
    if (!parsed.ok) {
      this.isLoadedFromBlank = false;
      this.initError = parsed.errorMessage;
      this.hasLoadedDocument = false;
      this.host.requestUpdate();
      return;
    }

    this.isLoadedFromBlank = parsed.isBlankInit;
    this.lastHostSavedDoc = parsed.doc;
    const existingDraft = await this.options.draftStore.getDraft(recoveryKey);
    if (seq !== this.initSeq) return;

    let dirtyRecovery: DraftRecord<WssSessionDocument, WssDraftExtras> | null = null;
    if (existingDraft && init.mode === 'edit' && existingDraft.dirty) {
      try {
        wssProjectCodec.validateDocument?.(existingDraft.document);
        dirtyRecovery = existingDraft;
      } catch {
        // Ignore corrupted recovery draft
      }
    }
    await this.hydrateDocumentWithCatalog(parsed.doc);
    if (seq !== this.initSeq) return;
    this.recoveryDraft = dirtyRecovery;
    this.hasLoadedDocument = true;
    this.setDirtyState(false);
    if (init.mode === 'edit' && !dirtyRecovery) {
      await this.refreshSummaryIfStale(parsed.doc, init.revision, init.storedSummaryMeta, seq);
    }
  }

  private async refreshSummaryIfStale(
    doc: WssSessionDocument,
    revision: number,
    storedMeta: StoredSummaryMeta | null,
    seq: number,
  ): Promise<void> {
    const { summary, derivedExports } = this.buildSummaryPayload(doc);
    const sha = await computeSummarySha256(summary);
    if (seq !== this.initSeq || !this.guest || this.mode !== 'edit') return;
    if (
      storedMeta?.generatorVersion === summary.generatorVersion &&
      storedMeta.summarySha256 === sha
    )
      return;
    try {
      const res = await this.guest.updateSummary({
        baseRevision: revision,
        summary,
        derivedExports,
      });
      if (seq === this.initSeq && typeof res.revision === 'number') {
        this.revision = res.revision;
        this.storedSummaryMeta = {
          generatorVersion: summary.generatorVersion,
          summarySha256: res.summarySha256,
        };
      }
    } catch (err) {
      this.options.onToast?.(
        `Summary refresh deferred: ${err instanceof Error ? err.message : String(err)}`,
        'info',
        3500,
      );
    }
  }
}
