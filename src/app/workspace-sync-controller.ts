// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Lit `ReactiveController` managing URL query-string sync, layout/drawer view preferences,
 * browser online/offline state, and forwarding edits to `WssSessionController`.
 */

import type { ReactiveController, ReactiveControllerHost } from 'lit';
import type { ViewportLayoutMode } from '../domain/scene/project-types.js';
import type { ProjectStore, StoreChangeKind } from '../state/project-store.js';
import { replaceBrowserUrlState } from '../state/url-state.js';
import type { InitialShellBootState } from './app-boot.js';

/** Configuration options for `WorkspaceSyncController`. */
export interface WorkspaceSyncControllerOptions {
  readonly boot: InitialShellBootState;
  readonly getActivePresetId: () => string;
  readonly isBulkLoading: () => boolean;
  readonly isSyncSuspended?: () => boolean;
  readonly isReadOnly?: () => boolean;
  readonly hasActiveDocument?: () => boolean;
  readonly onDocumentEdited?: (kind: 'scene' | 'colormap' | 'speakers') => void;
  readonly onAppStateChanged?: (appState: {
    readonly layoutMode: ViewportLayoutMode;
    readonly chartDrawerExpanded: boolean;
  }) => void;
  readonly onFlushPersistence?: () => void;
  readonly onMarkFileUnsaved?: () => void;
}

/** Reactive controller owning URL query sync, layout mode, drawer state, and connectivity state. */
export class WorkspaceSyncController implements ReactiveController {
  public layoutMode: ViewportLayoutMode;
  public chartDrawerExpanded: boolean;
  public isSceneModified: boolean;
  public isOffline: boolean = typeof navigator !== 'undefined' ? !navigator.onLine : false;

  private readonly host: ReactiveControllerHost;
  private readonly store: ProjectStore;
  private readonly opts: WorkspaceSyncControllerOptions;
  private unsubStore: (() => void) | null = null;

  private readonly handleConnectivityChange = (): void => {
    this.isOffline = typeof navigator !== 'undefined' ? !navigator.onLine : false;
    this.host.requestUpdate();
  };

  constructor(host: ReactiveControllerHost, opts: WorkspaceSyncControllerOptions) {
    this.host = host;
    this.opts = opts;
    this.store = opts.boot.store;
    this.layoutMode = opts.boot.layoutMode;
    this.chartDrawerExpanded = opts.boot.chartDrawerExpanded;
    this.isSceneModified = opts.boot.isSceneModified;
    this.host.addController(this);
  }

  public hostConnected(): void {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.handleConnectivityChange);
      window.addEventListener('offline', this.handleConnectivityChange);
      this.handleConnectivityChange();
    }

    this.unsubStore = this.store.subscribe((changeKind: StoreChangeKind) => {
      if (changeKind === 'alignment') {
        return;
      }
      const bulkLoading = this.opts.isBulkLoading() || Boolean(this.opts.isSyncSuspended?.());
      const readOnly = Boolean(this.opts.isReadOnly?.());
      if (!bulkLoading && !readOnly) {
        if (changeKind === 'scene') {
          this.isSceneModified = true;
          this.opts.onMarkFileUnsaved?.();
        }
        if (changeKind === 'colormap') {
          this.opts.onMarkFileUnsaved?.();
        }
        if (changeKind === 'scene' || changeKind === 'colormap' || changeKind === 'speakers') {
          this.opts.onDocumentEdited?.(changeKind);
        }
      }
      if (changeKind === 'scene' && this.opts.hasActiveDocument?.() !== false) {
        this.syncUrlBar();
      }
      this.host.requestUpdate();
    });
  }

  public hostDisconnected(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.handleConnectivityChange);
      window.removeEventListener('offline', this.handleConnectivityChange);
    }
    this.unsubStore?.();
    this.unsubStore = null;
  }

  /** Flushes any pending session autosave immediately. */
  public flushAutosave(): void {
    this.opts.onFlushPersistence?.();
  }

  /** Updates the browser URL query params while preserving `?doc=` and `?embed=1` params. */
  public syncUrlBar(): void {
    const search = typeof window !== 'undefined' ? window.location.search : undefined;
    replaceBrowserUrlState(
      {
        presetId: this.isSceneModified ? undefined : this.opts.getActivePresetId(),
        bandSelection: this.store.scene.bandSelection,
        layoutMode: this.layoutMode,
      },
      search,
    );
  }

  /** Applies restored draft UI preferences without marking the session dirty. */
  public hydrateViewState(appState?: {
    readonly layoutMode?: ViewportLayoutMode;
    readonly chartDrawerExpanded?: boolean;
  }): void {
    if (!appState) return;
    if (appState.layoutMode) {
      this.layoutMode = appState.layoutMode;
    }
    if (appState.chartDrawerExpanded !== undefined) {
      this.chartDrawerExpanded = appState.chartDrawerExpanded;
    }
    this.host.requestUpdate();
  }

  /** Switches viewport layout mode and syncs session appState + URL state. */
  public setLayoutMode(mode: ViewportLayoutMode): void {
    this.layoutMode = mode;
    this.opts.onAppStateChanged?.({
      layoutMode: this.layoutMode,
      chartDrawerExpanded: this.chartDrawerExpanded,
    });
    if (this.opts.hasActiveDocument?.() !== false) {
      this.syncUrlBar();
    }
    this.host.requestUpdate();
  }

  /** Toggles the bottom acoustic chart drawer and syncs session appState. */
  public toggleChartDrawer(): boolean {
    this.chartDrawerExpanded = !this.chartDrawerExpanded;
    this.opts.onAppStateChanged?.({
      layoutMode: this.layoutMode,
      chartDrawerExpanded: this.chartDrawerExpanded,
    });
    this.host.requestUpdate();
    return this.chartDrawerExpanded;
  }

  /** Updates the modified-scene flag used for URL `?preset=` precedence. */
  public setSceneModified(modifiedScene: boolean): void {
    this.isSceneModified = modifiedScene;
    this.host.requestUpdate();
  }
}
