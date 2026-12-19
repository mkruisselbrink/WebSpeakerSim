// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Lit `ReactiveController` managing debounced `localStorage` workspace autosave,
 * URL query-string sync, layout/drawer view flags, and browser online/offline state.
 */

import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { DebouncedAutosave } from 'stagebus/state';
import type { ViewportLayoutMode } from '../domain/scene/project-types.js';
import type { ProjectStore } from '../state/project-store.js';
import { replaceBrowserUrlState } from '../state/url-state.js';
import { saveWorkspaceSession, type WorkspaceSessionSnapshot } from '../state/workspace-session.js';
import type { InitialShellBootState } from './app-boot.js';

/** Configuration options for `WorkspaceSyncController`. */
export interface WorkspaceSyncControllerOptions {
  readonly boot: InitialShellBootState;
  readonly getActivePresetId: () => string;
  readonly isBulkLoading: () => boolean;
  readonly onMarkFileUnsaved: () => void;
}

/** Reactive controller owning autosave persistence, URL sync, layout mode, and connectivity state. */
export class WorkspaceSyncController implements ReactiveController {
  public layoutMode: ViewportLayoutMode;
  public chartDrawerExpanded: boolean;
  public isSceneModified: boolean;
  public isOffline: boolean = typeof navigator !== 'undefined' ? !navigator.onLine : false;

  private readonly host: ReactiveControllerHost;
  private readonly store: ProjectStore;
  private readonly opts: WorkspaceSyncControllerOptions;
  private unsubStore: (() => void) | null = null;

  private readonly autosave = new DebouncedAutosave({
    delayMs: 220,
    save: () => {
      saveWorkspaceSession(this.buildWorkspaceSnapshot());
    },
  });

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

    this.unsubStore = this.store.subscribe((changeKind) => {
      if (changeKind === 'alignment') {
        return;
      }
      const bulkLoading = this.opts.isBulkLoading();
      if (changeKind === 'scene' && !bulkLoading) {
        this.isSceneModified = true;
        this.opts.onMarkFileUnsaved();
      }
      if (changeKind === 'colormap' && !bulkLoading) {
        this.opts.onMarkFileUnsaved();
      }
      if (changeKind === 'scene' || changeKind === 'colormap') {
        this.scheduleAutosave();
      }
      if (changeKind === 'scene') {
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
    this.autosave.cancel();
  }

  /** Builds the serializable `localStorage` workspace session snapshot. */
  public buildWorkspaceSnapshot(): Omit<WorkspaceSessionSnapshot, 'version' | 'savedAtIso'> {
    return {
      activePresetId: this.opts.getActivePresetId(),
      scene: this.store.scene,
      colormap: this.store.view.colormap,
      layoutMode: this.layoutMode,
      chartDrawerExpanded: this.chartDrawerExpanded,
    };
  }

  /** Schedules a debounced `localStorage` workspace autosave. */
  public scheduleAutosave(): void {
    this.autosave.schedule();
  }

  /** Flushes any pending workspace autosave immediately. */
  public flushAutosave(): void {
    this.autosave.cancel();
    saveWorkspaceSession(this.buildWorkspaceSnapshot());
  }

  /** Updates the browser URL query params to reflect clean preset vs. modified scene state. */
  public syncUrlBar(): void {
    replaceBrowserUrlState({
      presetId: this.isSceneModified ? undefined : this.opts.getActivePresetId(),
      bandSelection: this.store.scene.bandSelection,
      layoutMode: this.layoutMode,
    });
  }

  /** Switches viewport layout mode and syncs autosave + URL state. */
  public setLayoutMode(mode: ViewportLayoutMode): void {
    this.layoutMode = mode;
    this.scheduleAutosave();
    this.syncUrlBar();
    this.host.requestUpdate();
  }

  /** Toggles the bottom acoustic chart drawer and schedules autosave. */
  public toggleChartDrawer(): boolean {
    this.chartDrawerExpanded = !this.chartDrawerExpanded;
    this.scheduleAutosave();
    this.host.requestUpdate();
    return this.chartDrawerExpanded;
  }

  /** Updates the modified-scene flag used for URL `?preset=` precedence. */
  public setSceneModified(modifiedScene: boolean): void {
    this.isSceneModified = modifiedScene;
    this.host.requestUpdate();
  }
}
