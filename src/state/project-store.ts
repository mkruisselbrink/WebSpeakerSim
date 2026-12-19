// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Reactive `ProjectStore` composing undoable `ProjectScene` history with
 * `SpeakerCatalog`, `WorkspaceViewState`, `SceneVenueMutator`, and `SceneEntityMutator`.
 */

import { ReactiveUndoStore } from 'stagebus/state';
import { createEmptyProjectScene } from '../domain/scene/default-scene.js';
import type { ProjectScene } from '../domain/scene/project-types.js';
import { SceneEntityMutator, SceneVenueMutator } from './scene-store-mutators.js';
import { SpeakerCatalog } from './speaker-catalog.js';
import { WorkspaceViewState } from './workspace-view-state.js';

/** Category of state mutation emitted by `ProjectStore`. */
export type StoreChangeKind = 'scene' | 'selection' | 'colormap' | 'speakers' | 'alignment';

/** Subscriber callback invoked whenever scene, selection, colormap, or speaker library state changes. */
export type ProjectStoreListener = (changeKind: StoreChangeKind, isInteractive: boolean) => void;

/** Reactive root store composing undoable scene history, speaker catalog, view state, and scene mutators. */
export class ProjectStore {
  private readonly sceneStore: ReactiveUndoStore<ProjectScene>;
  private readonly listeners = new Set<ProjectStoreListener>();
  private idCounter = 1;

  public readonly speakers: SpeakerCatalog;
  public readonly view: WorkspaceViewState;
  public readonly venue: SceneVenueMutator;
  public readonly entities: SceneEntityMutator;

  constructor(initialScene?: ProjectScene, maxHistory: number = 60) {
    const startScene = initialScene ?? createEmptyProjectScene();
    this.sceneStore = new ReactiveUndoStore<ProjectScene>(startScene, { maxHistory });
    this.speakers = new SpeakerCatalog(() => this.emit('speakers', false));
    this.view = new WorkspaceViewState(startScene, (kind) => this.emit(kind, false));

    const getScene = (): ProjectScene => this.scene;
    const mutatorHost = {
      get scene() {
        return getScene();
      },
      view: this.view,
      nextId: (prefix: string) => this.nextId(prefix),
      updateScene: (updater: (prev: ProjectScene) => ProjectScene, txKey?: string) =>
        this.updateScene(updater, txKey),
    };
    this.venue = new SceneVenueMutator(mutatorHost);
    this.entities = new SceneEntityMutator(mutatorHost);

    this.sceneStore.subscribe((_state, isInteractive) => {
      this.emit('scene', isInteractive);
    });
  }

  public get scene(): ProjectScene {
    return this.sceneStore.state;
  }

  public get canUndo(): boolean {
    return this.sceneStore.canUndo;
  }

  public get canRedo(): boolean {
    return this.sceneStore.canRedo;
  }

  public subscribe(listener: ProjectStoreListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(kind: StoreChangeKind, isInteractive: boolean = false): void {
    for (const fn of this.listeners) {
      fn(kind, isInteractive);
    }
  }

  private nextId(prefix: string): string {
    return `${prefix}-${Date.now().toString(36)}-${this.idCounter++}`;
  }

  public endTransaction(): void {
    this.sceneStore.endTransaction();
  }

  /**
   * Applies an immutable scene update. Consecutive updates sharing a non-empty `transactionKey`
   * within 800 ms coalesce into a single Undo snapshot while firing live interactive updates.
   */
  private updateScene(
    updater: (prev: ProjectScene) => ProjectScene,
    transactionKey?: string,
  ): void {
    this.sceneStore.update(updater, transactionKey);
  }

  /** Replaces the entire active project (e.g. preset load or file open) and clears undo history. */
  public replaceProject(scene: ProjectScene, recordUndo: boolean = false): void {
    this.view.resetForProject(scene);
    this.sceneStore.replace(scene, recordUndo);
  }

  public undo(): boolean {
    return this.sceneStore.undo();
  }

  public redo(): boolean {
    return this.sceneStore.redo();
  }
}
