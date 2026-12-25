// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Lit `ReactiveController` coordinating async URL preset hydration and interactive
 * demo venue preset switching without leaking `'empty-scene'` into undo history.
 */

import type { ReactiveController, ReactiveControllerHost } from 'lit';
import type { AnalysisBandSelection, ProjectScene } from '../domain/scene/project-types.js';
import {
  createDefaultPresetScene,
  DEFAULT_PRESET_ID,
  loadDemoPresetScene,
} from '../presets/preset-index.js';
import type { ProjectStore } from '../state/project-store.js';
import type { InitialShellBootState } from './app-boot.js';

/** Host interface required by `PresetBootController`. */
export interface PresetBootHost extends ReactiveControllerHost {
  readonly isConnected: boolean;
}

/** Configuration callbacks linking `PresetBootController` to simulation and workspace sync. */
export interface PresetBootControllerOptions {
  readonly boot: InitialShellBootState;
  readonly onEnsureSimulation: () => void;
  readonly onSyncAfterPreset: (modified: boolean) => void;
  readonly onClearActiveFileHandle: () => void;
  readonly onShowToast: (message: string) => void;
  readonly onPresetBootReady?: (scene: ProjectScene) => void;
}

/** Reactive controller owning active preset ID, lazy URL preset hydration, and preset switching. */
export class PresetBootController implements ReactiveController {
  public activePresetId: string;
  public isLoadingPreset = false;

  private readonly host: PresetBootHost;
  private readonly store: ProjectStore;
  private readonly opts: PresetBootControllerOptions;
  private presetLoadSeq = 0;
  private pendingInitialPresetId: string | null;
  private pendingBandSelection: AnalysisBandSelection | null;
  private readonly bootWaiters: Array<() => void> = [];

  constructor(host: PresetBootHost, opts: PresetBootControllerOptions) {
    this.host = host;
    this.opts = opts;
    this.store = opts.boot.store;
    this.activePresetId = opts.boot.activePresetId;
    this.pendingInitialPresetId = opts.boot.pendingInitialPresetId;
    this.pendingBandSelection = opts.boot.pendingBandSelection;
    this.host.addController(this);
  }

  /** Whether a non-default `?preset=` URL scene is still hydrating prior to viewport mount. */
  public get isBootingInitialPreset(): boolean {
    return this.pendingInitialPresetId !== null;
  }

  public hostConnected(): void {
    if (this.pendingInitialPresetId) {
      void this.bootInitialPreset(this.pendingInitialPresetId);
    }
  }

  /** Resolves once any pending lazy `?preset=<id>` URL hydration has completed or been cancelled. */
  public whenBootSettled(): Promise<void> {
    if (!this.pendingInitialPresetId) return Promise.resolve();
    return new Promise((resolve) => {
      this.bootWaiters.push(resolve);
    });
  }

  private resolveBootWaiters(): void {
    while (this.bootWaiters.length > 0) {
      this.bootWaiters.shift()?.();
    }
  }

  /** Cancels any pending lazy URL preset boot after an external file/DB project is loaded. */
  public cancelPendingBoot(): void {
    this.presetLoadSeq++;
    this.pendingInitialPresetId = null;
    this.pendingBandSelection = null;
    this.resolveBootWaiters();
    this.opts.onEnsureSimulation();
    this.host.requestUpdate();
  }

  /** Loads a demo venue preset into the store without leaking `'empty-scene'` into undo history. */
  public async selectPreset(presetId: string): Promise<void> {
    const seq = ++this.presetLoadSeq;
    let loadedScene: ProjectScene;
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
    this.opts.onClearActiveFileHandle();
    const recordUndo = this.store.scene.id !== 'empty-scene';
    this.isLoadingPreset = true;
    try {
      this.store.replaceProject(loadedScene, recordUndo);
    } finally {
      this.isLoadingPreset = false;
    }
    this.resolveBootWaiters();
    this.opts.onEnsureSimulation();
    this.opts.onSyncAfterPreset(false);
    this.opts.onShowToast(`Loaded venue preset: ${this.store.scene.name}`);
    this.host.requestUpdate();
  }

  private async bootInitialPreset(presetId: string): Promise<void> {
    const seq = ++this.presetLoadSeq;
    const bandSelection = this.pendingBandSelection;
    let loadedScene: ProjectScene;
    try {
      loadedScene = await loadDemoPresetScene(presetId);
    } catch {
      if (seq !== this.presetLoadSeq || !this.host.isConnected) {
        this.resolveBootWaiters();
        return;
      }
      loadedScene = createDefaultPresetScene();
      this.activePresetId = DEFAULT_PRESET_ID;
      this.opts.onShowToast('Failed to load requested preset — loaded default venue.');
    }
    if (seq !== this.presetLoadSeq || !this.host.isConnected) {
      this.resolveBootWaiters();
      return;
    }
    this.pendingInitialPresetId = null;
    this.pendingBandSelection = null;
    const finalScene = bandSelection ? { ...loadedScene, bandSelection } : loadedScene;
    this.isLoadingPreset = true;
    try {
      this.store.replaceProject(finalScene, false);
    } finally {
      this.isLoadingPreset = false;
    }
    this.opts.onEnsureSimulation();
    this.opts.onPresetBootReady?.(finalScene);
    this.resolveBootWaiters();
    this.host.requestUpdate();
  }
}
