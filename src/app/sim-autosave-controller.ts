// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Lit `ReactiveController` managing simulation worker lifecycle, debounced
 * workspace autosave, URL bar synchronization, preset hydration, and online state.
 */

import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { DebouncedAutosave } from 'stagebus/state';
import type { AnalysisBandSelection, ViewportLayoutMode } from '../domain/scene/project-types.js';
import {
  createDefaultPresetScene,
  DEFAULT_PRESET_ID,
  loadDemoPresetScene,
} from '../presets/preset-index.js';
import { SimulationController, type SimulationSnapshot } from '../sim/sim-controller.js';
import type { ProjectStore } from '../state/project-store.js';
import { replaceBrowserUrlState } from '../state/url-state.js';
import { saveWorkspaceSession, type WorkspaceSessionSnapshot } from '../state/workspace-session.js';
import type { InitialShellBootState } from './app-boot.js';

/** Host element interface required by `SimAutosaveController`. */
export interface SimAutosaveHost extends ReactiveControllerHost {
  readonly isConnected: boolean;
}

/** Configuration callbacks linking `SimAutosaveController` to sibling shell controllers. */
export interface SimAutosaveControllerOptions {
  readonly boot: InitialShellBootState;
  readonly onMarkFileUnsaved: () => void;
  readonly onClearActiveFileHandle: () => void;
  readonly onShowToast: (message: string) => void;
}

/** Reactive controller owning simulation lifecycle, autosave, preset loading, and connectivity. */
export class SimAutosaveController implements ReactiveController {
  public readonly store: ProjectStore;
  public simController: SimulationController | null = null;
  public snapshot: SimulationSnapshot | null = null;
  public activePresetId: string;
  public layoutMode: ViewportLayoutMode;
  public chartDrawerExpanded: boolean;
  public isSceneModified: boolean;
  public isOffline: boolean = typeof navigator !== 'undefined' ? !navigator.onLine : false;

  private readonly host: SimAutosaveHost;
  private readonly opts: SimAutosaveControllerOptions;
  private isLoadingPreset = false;
  private presetLoadSeq = 0;
  private pendingInitialPresetId: string | null;
  private pendingBandSelection: AnalysisBandSelection | null;
  private unsubStore: (() => void) | null = null;
  private unsubSim: (() => void) | null = null;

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

  constructor(host: SimAutosaveHost, opts: SimAutosaveControllerOptions) {
    this.host = host;
    this.opts = opts;
    this.store = opts.boot.store;
    this.activePresetId = opts.boot.activePresetId;
    this.layoutMode = opts.boot.layoutMode;
    this.chartDrawerExpanded = opts.boot.chartDrawerExpanded;
    this.isSceneModified = opts.boot.isSceneModified;
    this.pendingInitialPresetId = opts.boot.pendingInitialPresetId;
    this.pendingBandSelection = opts.boot.pendingBandSelection;
    this.host.addController(this);
  }

  public hostConnected(): void {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.handleConnectivityChange);
      window.addEventListener('offline', this.handleConnectivityChange);
      this.handleConnectivityChange();
    }

    this.unsubStore = this.store.subscribe((changeKind) => {
      if (changeKind === 'scene' && !this.isLoadingPreset) {
        this.isSceneModified = true;
        this.opts.onMarkFileUnsaved();
      }
      if (changeKind === 'colormap' && !this.isLoadingPreset) {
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

    if (this.pendingInitialPresetId) {
      void this.bootInitialPreset(this.pendingInitialPresetId);
    } else {
      this.startSimulation();
    }
  }

  public hostDisconnected(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.handleConnectivityChange);
      window.removeEventListener('offline', this.handleConnectivityChange);
    }
    this.unsubStore?.();
    this.unsubStore = null;
    this.unsubSim?.();
    this.unsubSim = null;
    this.autosave.cancel();
    this.simController?.dispose();
    this.simController = null;
  }

  /** Builds the serializable localStorage workspace session snapshot. */
  public buildWorkspaceSnapshot(): Omit<WorkspaceSessionSnapshot, 'version' | 'savedAtIso'> {
    return {
      activePresetId: this.activePresetId,
      scene: this.store.scene,
      colormap: this.store.colormap,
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
      presetId: this.isSceneModified ? undefined : this.activePresetId,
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

  /** Cancels any in-flight initial preset boot and ensures simulation is running after file/DB load. */
  public markExternalProjectLoaded(): void {
    this.presetLoadSeq++;
    this.pendingInitialPresetId = null;
    this.pendingBandSelection = null;
    if (!this.simController) {
      this.startSimulation();
    }
  }

  /** Loads a demo venue preset into the store without leaking `'empty-scene'` into undo history. */
  public async selectPreset(presetId: string): Promise<void> {
    const seq = ++this.presetLoadSeq;
    let loadedScene;
    try {
      loadedScene = await loadDemoPresetScene(presetId);
    } catch {
      if (seq === this.presetLoadSeq && this.host.isConnected) {
        this.opts.onShowToast(`Couldn't load venue preset "${presetId}". Reload to update.`);
      }
      return;
    }
    if (seq !== this.presetLoadSeq || !this.host.isConnected) return;
    this.pendingInitialPresetId = null;
    this.pendingBandSelection = null;
    this.activePresetId = presetId;
    this.isSceneModified = false;
    this.opts.onClearActiveFileHandle();
    const recordUndo = this.store.scene.id !== 'empty-scene';
    this.isLoadingPreset = true;
    try {
      this.store.replaceProject(loadedScene, recordUndo);
    } finally {
      this.isLoadingPreset = false;
    }
    if (!this.simController) {
      this.startSimulation();
    }
    this.syncUrlBar();
    this.scheduleAutosave();
    this.opts.onShowToast(`Loaded venue preset: ${this.store.scene.name}`);
    this.host.requestUpdate();
  }

  private startSimulation(): void {
    if (this.simController || !this.host.isConnected) return;
    this.simController = new SimulationController(this.store);
    this.unsubSim = this.simController.subscribe((snap) => {
      this.snapshot = snap;
      this.host.requestUpdate();
    });
  }

  private async bootInitialPreset(presetId: string): Promise<void> {
    const seq = ++this.presetLoadSeq;
    const bandSelection = this.pendingBandSelection;
    let loadedScene;
    try {
      loadedScene = await loadDemoPresetScene(presetId);
    } catch {
      if (seq !== this.presetLoadSeq || !this.host.isConnected) return;
      loadedScene = createDefaultPresetScene();
      this.activePresetId = DEFAULT_PRESET_ID;
      this.opts.onShowToast('Failed to load requested preset — loaded default venue.');
    }
    if (seq !== this.presetLoadSeq || !this.host.isConnected) return;
    this.pendingInitialPresetId = null;
    this.pendingBandSelection = null;
    const finalScene = bandSelection ? { ...loadedScene, bandSelection } : loadedScene;
    this.isLoadingPreset = true;
    try {
      this.store.replaceProject(finalScene, false);
    } finally {
      this.isLoadingPreset = false;
    }
    this.startSimulation();
  }
}
