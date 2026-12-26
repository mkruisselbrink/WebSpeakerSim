// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Shell-owned `ReactiveController` lazily loading `wss-session-runtime.ts` (standalone)
 * or `wss-embed-controller.ts` (`?embed=1`), synchronizing `ProjectStore` with
 * `DocumentSessionManager` / `EmbedGuest`, and exposing read-only/conflict/embed state.
 */

import type { ReactiveController, ReactiveControllerHost } from 'lit';
import type { DocumentReplacedReason, DraftSummary } from 'stagebus/session';
import type { SbusToastVariant } from 'stagebus/ui/controllers';
import type { SessionConflictAction } from 'stagebus/ui/session-conflict-dialog';
import type { CoverageStatistics } from '../domain/acoustics/coverage-stats.js';
import type { ViewportLayoutMode } from '../domain/scene/project-types.js';
import type { SpeakerDefinition } from '../domain/speaker/speaker-schema.js';
import type {
  WssEmbedController,
  WssEmbedControllerOptions,
} from '../embed/wss-embed-controller.js';
import type { CompanionStageDimensions } from '../embed/wss-embed-environment.js';
import type {
  WssDraftExtras,
  WssDraftMeta,
  WssSessionDocument,
} from '../persistence/wss-project-codec.js';
import type { ProjectStore } from '../state/project-store.js';
import type { InitialShellBootState, ShellBootMode } from './app-boot.js';
import { loadEmbedDocSwitcherModule, loadLazyFeatureModule } from './lazy-features.js';
import type { EmbedDocSwitcherModule } from '../features/topbar/topbar-events.js';
import type {
  WssEmbedPersistence,
  WssSessionRuntime,
  WssSessionRuntimeOptions,
  WssSessionSnapshot,
} from './wss-session-runtime.js';

interface WssSessionRuntimeModule {
  createWssEmbedPersistence(options?: {
    readonly preferFallback?: () => boolean;
    readonly onStorageError?: (error: {
      readonly isQuotaExceeded: boolean;
      readonly message: string;
    }) => void;
  }): WssEmbedPersistence;
  createWssSessionRuntime(options: WssSessionRuntimeOptions): WssSessionRuntime;
  captureStoreSessionDocument(store: ProjectStore): WssSessionDocument;
  dispatchConflictResolution(
    session: WssSessionRuntime['session'],
    action: SessionConflictAction,
  ): Promise<void>;
  openPresetInSession(rt: WssSessionRuntime, store: ProjectStore, presetId: string): Promise<void>;
  executeSessionFileSave(params: {
    readonly rt: WssSessionRuntime;
    readonly store: ProjectStore;
    readonly isAs: boolean;
    readonly isEmbedded: boolean;
    readonly isReadOnly: boolean;
    readonly embedSave?: () => Promise<unknown>;
    readonly onToast: (message: string, variant?: SbusToastVariant, durationMs?: number) => void;
  }): Promise<void>;
  executeSessionFileOpen(params: {
    readonly rt: WssSessionRuntime;
    readonly isEmbedded: boolean;
    readonly isReadOnly: boolean;
    readonly embedImport?: (filename: string, content: string) => Promise<unknown>;
    readonly onToast: (message: string, variant?: SbusToastVariant, durationMs?: number) => void;
  }): Promise<void>;
}

interface WssEmbedModule {
  readonly WssEmbedController: new (
    host: ReactiveControllerHost,
    options: WssEmbedControllerOptions,
  ) => WssEmbedController;
}

/** Callbacks wiring session lifecycle events into `<web-speaker-sim-app>` UI state. */
export interface WssSessionControllerHooks {
  readonly boot: InitialShellBootState;
  readonly getCoverageStats: () => CoverageStatistics | null;
  readonly whenPresetBootSettled: () => Promise<void>;
  readonly onEnsureSimulation: () => void;
  readonly onCancelPresetBoot: () => void;
  readonly onDocumentLoaded: (
    doc: WssSessionDocument,
    reason: DocumentReplacedReason | 'embed',
  ) => void;
  readonly onReturnToPicker: () => void;
  readonly onHydrateAppState: (appState?: WssDraftExtras) => void;
  readonly onThemeChanged: (theme: 'dark' | 'light') => void;
  readonly onToast: (message: string, variant?: SbusToastVariant, durationMs?: number) => void;
}

const INITIAL_SNAPSHOT: WssSessionSnapshot = {
  status: 'start_picker',
  docId: null,
  document: null,
  appState: undefined,
  title: '',
  dirty: false,
  readOnly: false,
  readOnlyReason: null,
  fileName: null,
  fileHandle: null,
  lastSavedDiskHash: null,
  updatedAt: null,
  source: null,
  conflict: null,
  recentDrafts: [],
  error: null,
  lastSavedAt: null,
};

/**
 * Coordinates standalone multi-tab sessions (`DocumentSessionManager`) and `?embed=1`
 * Event Sim / Speaker Card lifecycles (`WssEmbedController`) via lazy runtime chunks.
 */
export class WssSessionController implements ReactiveController {
  public readonly store: ProjectStore;
  public readonly bootMode: ShellBootMode;
  public readonly isEmbedded: boolean;
  public readonly isSpeakerCardView: boolean;

  public snapshot: WssSessionSnapshot = INITIAL_SNAPSHOT;
  public embedCtrl: WssEmbedController | null = null;
  public embedDocSwitcher: EmbedDocSwitcherModule | null = null;
  public busy = false;
  public runtimeError: string | null = null;
  public syncingFromSession = false;

  private readonly host: ReactiveControllerHost;
  private readonly hooks: WssSessionControllerHooks;
  private runtime: WssSessionRuntime | null = null;
  private runtimeMod: WssSessionRuntimeModule | null = null;
  private unsubSession: (() => void) | null = null;
  private connected = false;
  private sessionBooted = false;
  private suppressNextTemplateHydration = false;
  private bootPromise: Promise<void> | null = null;

  constructor(host: ReactiveControllerHost, hooks: WssSessionControllerHooks) {
    this.host = host;
    this.hooks = hooks;
    this.store = hooks.boot.store;
    this.bootMode = hooks.boot.bootMode;
    this.isEmbedded = this.bootMode === 'embed-event' || this.bootMode === 'embed-speaker-card';
    this.isSpeakerCardView = this.bootMode === 'embed-speaker-card';
    host.addController(this);
  }

  /** Whether the current tab is read-only (standalone duplicate/taken-over tab or embed `view`). */
  public get isReadOnly(): boolean {
    if (this.isEmbedded) {
      return Boolean(
        this.embedCtrl &&
        (this.embedCtrl.mode === 'view' ||
          this.embedCtrl.initError !== null ||
          this.embedCtrl.originRejected !== null),
      );
    }
    return this.snapshot.readOnly || this.snapshot.status === 'read_only';
  }

  /** Whether an active document workspace is mounted (including synchronous `?preset=` boot). */
  public get hasActiveDocument(): boolean {
    if (this.isEmbedded) return Boolean(this.embedCtrl?.hasLoadedDocument);
    if (this.bootMode === 'preset' && !this.sessionBooted) return true;
    const st = this.snapshot.status;
    return st === 'ready' || st === 'read_only' || st === 'conflict';
  }

  /** Whether `<wss-start-picker>` should be displayed in standalone mode. */
  public get showStartPicker(): boolean {
    return !this.isEmbedded && !this.hasActiveDocument;
  }

  /** Display title of the active standalone or embedded document. */
  public get docTitle(): string {
    if (this.isEmbedded) {
      return this.store.scene.name || this.embedCtrl?.eventContext?.documentLabel || 'Acoustic Sim';
    }
    return this.snapshot.title || this.store.scene.name;
  }

  /** Whether the active standalone or embedded document has unsaved edits. */
  public get dirty(): boolean {
    return this.isEmbedded ? Boolean(this.embedCtrl?.dirty) : this.snapshot.dirty;
  }

  /** Active backing disk filename in standalone mode, or `''`. */
  public get fileName(): string {
    return this.isEmbedded ? '' : (this.snapshot.fileName ?? '');
  }

  /** Whether an embedded `save` RPC is currently in flight. */
  public get saving(): boolean {
    return Boolean(this.embedCtrl?.saving);
  }

  /** Recent standalone drafts sorted by `updatedAt` descending for `<wss-start-picker>`. */
  public get recentDrafts(): readonly DraftSummary<WssDraftMeta>[] {
    return this.snapshot.recentDrafts;
  }

  /** Companion stage dimensions extracted from Stage Plot in embedded mode. */
  public get companionStageDimensions(): CompanionStageDimensions | null {
    return this.embedCtrl?.companionStageDimensions ?? null;
  }

  /** Error banner text surfaced on `<wss-start-picker>` when session boot/open fails. */
  public get errorMessage(): string | null {
    return this.runtimeError ?? this.snapshot.error;
  }

  public hostConnected(): void {
    this.connected = true;
    this.bootPromise = this.isEmbedded
      ? this.initializeEmbedRuntime()
      : this.initializeStandaloneRuntime();
  }

  public hostDisconnected(): void {
    this.connected = false;
    this.unsubSession?.();
    this.unsubSession = null;
    this.embedCtrl?.hostDisconnected();
    this.embedCtrl = null;
    this.embedDocSwitcher = null;
    const rt = this.runtime;
    this.runtime = null;
    if (rt && !this.isEmbedded) void rt.session.dispose();
  }

  /** Waits until lazy session/embed runtime initialization has settled. */
  public async whenReady(): Promise<void> {
    if (this.bootPromise) await this.bootPromise;
  }

  private async initializeEmbedRuntime(): Promise<void> {
    try {
      const [rtMod, embedMod, , switcherMod] = await Promise.all([
        loadLazyFeatureModule<WssSessionRuntimeModule>('session-runtime'),
        loadLazyFeatureModule<WssEmbedModule>('embed-runtime'),
        this.isSpeakerCardView
          ? loadLazyFeatureModule('speaker-card')
          : loadLazyFeatureModule('event-speakers').catch(() => undefined),
        this.isSpeakerCardView ? Promise.resolve(null) : loadEmbedDocSwitcherModule(),
      ]);
      if (!this.connected) return;
      this.embedDocSwitcher = switcherMod;
      this.runtimeMod = rtMod;
      const persistence = rtMod.createWssEmbedPersistence({
        preferFallback: () => true,
        onStorageError: (err) => this.handleStorageError(err),
      });
      this.runtime = { ...persistence, speakerRepo: null as never, session: null as never };
      const ctrl = new embedMod.WssEmbedController(this.host, {
        draftStore: persistence.draftStore,
        assetStore: persistence.assetStore,
        embedded: true,
        speakerCardView: this.isSpeakerCardView,
        getCurrentScene: () => this.store.scene,
        getCurrentColormap: () => this.store.view.colormap,
        getSpeakerCatalog: () => this.store.speakers,
        getCoverageStats: () => this.hooks.getCoverageStats(),
        onHydrateDocument: (doc) => this.applyHydratedDoc(doc, 'embed'),
        onThemeChanged: (theme) => this.hooks.onThemeChanged(theme),
        onToast: (message, variant, durationMs) => this.hooks.onToast(message, variant, durationMs),
      });
      this.embedCtrl = ctrl;
      ctrl.connect();
      this.host.requestUpdate();
    } catch (err) {
      this.runtimeError = err instanceof Error ? err.message : String(err);
      this.host.requestUpdate();
    }
  }

  private async initializeStandaloneRuntime(): Promise<void> {
    try {
      const startPickerPromise =
        this.bootMode === 'start-picker'
          ? loadLazyFeatureModule('start-picker').catch(() => undefined)
          : Promise.resolve();
      const [rtMod] = await Promise.all([
        loadLazyFeatureModule<WssSessionRuntimeModule>('session-runtime'),
        startPickerPromise,
      ]);
      if (!this.connected) return;
      this.runtimeMod = rtMod;
      const rt = rtMod.createWssSessionRuntime({
        preferFallback: () => false,
        onStorageError: (err) => this.handleStorageError(err),
        onDocumentReplaced: (doc, reason) => this.handleStandaloneDocumentReplaced(doc, reason),
      });
      this.runtime = rt;

      const speakers = await rt.speakerRepo.listSpeakers();
      if (!this.connected) return;
      if (speakers.length > 0) {
        this.syncingFromSession = true;
        try {
          this.store.speakers.setAll(speakers);
        } finally {
          this.syncingFromSession = false;
        }
      }

      this.unsubSession = rt.session.subscribe((snap) => {
        const prevReason = this.snapshot.readOnlyReason ?? null;
        this.snapshot = snap;
        if (snap.status === 'conflict') {
          void loadLazyFeatureModule('conflict-dialog').catch(() => undefined);
        }
        if (snap.readOnlyReason === 'taken_over' && prevReason !== 'taken_over') {
          this.hooks.onToast(
            'Editing moved to another tab. Your latest changes were autosaved first; this tab is now Read-Only.',
            'info',
            6000,
          );
        }
        if (snap.error) this.hooks.onToast(snap.error, 'error', 4500);
        this.host.requestUpdate();
      });

      await this.withBusy(async () => {
        await rt.session.boot();
        if (!this.connected) return;
        if (this.bootMode === 'preset') {
          await this.hooks.whenPresetBootSettled();
          if (this.connected && this.store.scene.id !== 'empty-scene') {
            this.suppressNextTemplateHydration = true;
            await rt.session.openFromTemplate(rtMod.captureStoreSessionDocument(this.store));
          }
        }
        this.sessionBooted = true;
      });
    } catch (err) {
      this.runtimeError = err instanceof Error ? err.message : String(err);
      this.host.requestUpdate();
    }
  }

  private handleStorageError(err: {
    readonly isQuotaExceeded: boolean;
    readonly message: string;
  }): void {
    this.hooks.onToast(
      err.isQuotaExceeded
        ? 'Browser storage quota exceeded; delete old local drafts or export to disk.'
        : `Local storage error: ${err.message}`,
      'error',
      5000,
    );
  }

  private handleStandaloneDocumentReplaced(
    doc: WssSessionDocument | null,
    reason: DocumentReplacedReason,
  ): void {
    if (!doc || reason === 'close') {
      this.hooks.onReturnToPicker();
      return;
    }
    if (this.suppressNextTemplateHydration && reason === 'template') {
      this.suppressNextTemplateHydration = false;
      this.hooks.onEnsureSimulation();
      return;
    }
    this.applyHydratedDoc(doc, reason, this.runtime?.session.getSnapshot().appState);
  }

  private applyHydratedDoc(
    doc: WssSessionDocument,
    reason: DocumentReplacedReason | 'embed',
    appState?: WssDraftExtras,
  ): void {
    this.hooks.onCancelPresetBoot();
    this.syncingFromSession = true;
    try {
      for (const spk of doc.customSpeakers) {
        this.store.speakers.upsert(spk);
        if (!this.isEmbedded) void this.runtime?.speakerRepo.saveSpeaker(spk);
      }
      this.store.view.setColormap(doc.colormap);
      this.store.replaceProject(doc.scene, false);
    } finally {
      this.syncingFromSession = false;
    }
    this.hooks.onHydrateAppState(appState);
    this.hooks.onDocumentLoaded(doc, reason);
    this.hooks.onEnsureSimulation();
    this.host.requestUpdate();
  }

  /** Notifies active standalone or embedded session of store edits. */
  public notifyDocumentEdited(): void {
    if (this.syncingFromSession || this.isReadOnly) return;
    if (this.isEmbedded) {
      this.embedCtrl?.notifyDocumentEdited();
      return;
    }
    if (this.runtime && this.runtimeMod && this.snapshot.status === 'ready') {
      this.runtime.session.updateDocument(this.runtimeMod.captureStoreSessionDocument(this.store));
    }
  }

  /** Persists UI layout preferences (`layoutMode`, `chartDrawerExpanded`) onto standalone draft. */
  public notifyAppStateChanged(appState: {
    readonly layoutMode: ViewportLayoutMode;
    readonly chartDrawerExpanded: boolean;
  }): void {
    if (this.syncingFromSession || this.isEmbedded || this.isReadOnly) return;
    if (this.runtime && this.snapshot.status === 'ready') {
      this.runtime.session.updateAppState(appState);
    }
  }

  /** Flushes pending standalone or embedded IDB recovery autosave immediately. */
  public flushPersistence(): void {
    if (this.isEmbedded) void this.embedCtrl?.flushRecoveryNow();
    else void this.runtime?.session.flushNow();
  }

  /** Persists a custom speaker definition into `wss-session-db` `'speakers'` store. */
  public saveCustomSpeaker(speaker: SpeakerDefinition): void {
    if (!this.isEmbedded) void this.runtime?.speakerRepo.saveSpeaker(speaker);
  }

  /** Deletes a custom speaker definition from `wss-session-db` `'speakers'` store. */
  public deleteCustomSpeaker(speakerId: string): void {
    if (!this.isEmbedded) void this.runtime?.speakerRepo.deleteSpeaker(speakerId);
  }

  private async withBusy<T>(fn: () => Promise<T>): Promise<T> {
    this.busy = true;
    this.host.requestUpdate();
    try {
      return await fn();
    } finally {
      this.busy = false;
      this.host.requestUpdate();
    }
  }

  private async runStandaloneOp(
    op: (rt: WssSessionRuntime, mod: WssSessionRuntimeModule) => Promise<unknown>,
  ): Promise<void> {
    await this.whenReady();
    if (!this.runtime || !this.runtimeMod || this.isEmbedded) return;
    const rt = this.runtime;
    const mod = this.runtimeMod;
    await this.withBusy(() => op(rt, mod));
  }

  /** Creates and opens a fresh blank venue draft from `<wss-start-picker>`. */
  public newBlank(): Promise<void> {
    return this.runStandaloneOp((rt) => rt.session.newDoc());
  }

  /** Loads a demo venue preset and activates it as a fresh local draft. */
  public openPreset(presetId: string): Promise<void> {
    return this.runStandaloneOp((rt, mod) => mod.openPresetInSession(rt, this.store, presetId));
  }

  /** Opens an existing standalone draft by `docId`. */
  public openDraft(docId: string): Promise<void> {
    return this.runStandaloneOp((rt) => rt.session.openDoc(docId));
  }

  /** Clones an existing standalone draft into a fresh local draft. */
  public cloneDraft(docId: string): Promise<void> {
    return this.runStandaloneOp((rt) => rt.session.cloneDraft(docId));
  }

  /** Deletes an existing standalone draft from `wss-session-db`. */
  public deleteDraft(docId: string): Promise<void> {
    return this.runStandaloneOp(async (rt) => {
      await rt.session.deleteDraft(docId);
      this.hooks.onToast('Deleted local project draft', 'info', 2500);
    });
  }

  /** Duplicates the active standalone draft into an independent editable copy. */
  public openAsCopy(): Promise<void> {
    return this.runStandaloneOp((rt) => rt.session.openAsCopy());
  }

  /** Attempts to acquire the standalone edit lock from the active tab holder. */
  public takeOver(): Promise<void> {
    return this.runStandaloneOp((rt) => rt.session.takeOver());
  }

  /** Opens a `.wss-project.json` file via picker (or imports into `?embed=1`). */
  public async openFile(): Promise<void> {
    await this.whenReady();
    if (!this.runtime || !this.runtimeMod) return;
    const rt = this.runtime;
    const mod = this.runtimeMod;
    await this.withBusy(() =>
      mod.executeSessionFileOpen({
        rt,
        isEmbedded: this.isEmbedded,
        isReadOnly: this.isReadOnly,
        embedImport: (name, text) =>
          this.embedCtrl?.importDocumentText(name, text) ?? Promise.resolve(),
        onToast: this.hooks.onToast,
      }),
    );
  }

  /** Saves the active document (`Save to StageManifest` when embedded, or disk save when standalone). */
  public async saveToDisk(): Promise<void> {
    await this.whenReady();
    if (!this.runtime || !this.runtimeMod) return;
    await this.runtimeMod.executeSessionFileSave({
      rt: this.runtime,
      store: this.store,
      isAs: false,
      isEmbedded: this.isEmbedded,
      isReadOnly: this.isReadOnly,
      embedSave: () => this.embedCtrl?.save() ?? Promise.resolve(),
      onToast: this.hooks.onToast,
    });
  }

  /** Prompts Save As / Export for a portable `.wss-project.json` file. */
  public async saveAsToDisk(): Promise<void> {
    await this.whenReady();
    if (!this.runtime || !this.runtimeMod) return;
    await this.runtimeMod.executeSessionFileSave({
      rt: this.runtime,
      store: this.store,
      isAs: true,
      isEmbedded: this.isEmbedded,
      isReadOnly: this.isReadOnly,
      onToast: this.hooks.onToast,
    });
  }

  /** Flushes pending autosave, releases the active doc lock, and returns to `<wss-start-picker>`. */
  public returnToPicker(): Promise<void> {
    return this.runStandaloneOp(async (rt) => {
      await loadLazyFeatureModule('start-picker').catch(() => undefined);
      await rt.session.returnToPicker();
    });
  }

  /** Dispatches user resolution actions from `<sbus-session-conflict-dialog>`. */
  public resolveConflict(action: SessionConflictAction): Promise<void> {
    return this.runStandaloneOp((rt, mod) => mod.dispatchConflictResolution(rt.session, action));
  }
}
