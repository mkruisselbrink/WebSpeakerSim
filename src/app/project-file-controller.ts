// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Lit `ReactiveController` managing `.wss-project.json` File System Access API
 * persistence, fallback file imports, IndexedDB snapshots, and custom speakers.
 */

import type { ReactiveController, ReactiveControllerHost } from 'lit';
import type { ToastController } from 'stagebus/ui/toast-controller';
import type { SpeakerDefinition } from '../domain/speaker/speaker-schema.js';
import {
  SessionStorageRepository,
  type ProjectFileHandleLike,
  type SavedProjectRecord,
} from '../persistence/idb-repository.js';
import {
  importProjectBundleFile,
  openProjectViaFilePicker,
  saveProjectAsViaPicker,
  saveProjectToHandle,
  saveSceneSnapshotToDb,
} from '../persistence/project-file-io.js';
import type { ProjectStore } from '../state/project-store.js';

/** Configuration hooks supplied by the host shell to `ProjectFileController`. */
export interface ProjectFileControllerOptions {
  readonly store: ProjectStore;
  readonly toast: ToastController;
  readonly repository?: SessionStorageRepository;
  readonly onFlushAutosave?: () => void;
  readonly onScheduleAutosave?: () => void;
  readonly onDirtyChanged?: (modifiedScene: boolean) => void;
  readonly onProjectLoaded?: () => void;
}

/** Reactive controller owning active file handles, dirty flags, and IndexedDB persistence. */
export class ProjectFileController implements ReactiveController {
  public readonly repository: SessionStorageRepository;
  public activeFileHandle: ProjectFileHandleLike | null = null;
  public hasUnsavedFileChanges = false;
  public savedProjects: SavedProjectRecord[] = [];

  private readonly host: ReactiveControllerHost;
  private readonly opts: ProjectFileControllerOptions;
  private connected = false;

  constructor(host: ReactiveControllerHost, opts: ProjectFileControllerOptions) {
    this.host = host;
    this.opts = opts;
    this.repository =
      opts.repository ??
      new SessionStorageRepository({
        onError: (err) => {
          this.opts.toast.show(
            err.isQuotaExceeded
              ? 'Browser storage quota exceeded; delete old saved projects or export to disk.'
              : `Local storage error: ${err.message}`,
            'error',
          );
        },
      });
    this.host.addController(this);
  }

  public hostConnected(): void {
    this.connected = true;
    void this.hydrateFromDb();
  }

  public hostDisconnected(): void {
    this.connected = false;
  }

  /** Hydrates custom speakers, saved project snapshots, and active file handles from IndexedDB. */
  public async hydrateFromDb(): Promise<void> {
    const [speakers, projects, savedHandle] = await Promise.all([
      this.repository.listSpeakers(),
      this.repository.listProjects(),
      this.repository.loadActiveFileHandle().catch(() => null),
    ]);
    if (!this.connected) return;
    if (speakers.length > 0) {
      this.opts.store.speakers.setAll(speakers);
    }
    this.savedProjects = projects;
    if (savedHandle) {
      this.activeFileHandle = savedHandle;
    }
    this.host.requestUpdate();
  }

  /** Clears the active File System Access handle and persists the removal in IndexedDB. */
  public clearActiveFileHandle(): void {
    this.activeFileHandle = null;
    this.hasUnsavedFileChanges = false;
    void this.repository.clearActiveFileHandle().catch(() => {});
    this.host.requestUpdate();
  }

  /** Marks local edits as unsaved relative to the active `.wss-project.json` file. */
  public markUnsaved(): void {
    this.hasUnsavedFileChanges = true;
    this.host.requestUpdate();
  }

  /** Saves directly to the active file handle if available, otherwise falls back to Save As. */
  public async saveProjectFile(): Promise<void> {
    if (this.activeFileHandle) {
      const res = await saveProjectToHandle(this.activeFileHandle, this.opts.store);
      if (res.ok) {
        this.hasUnsavedFileChanges = false;
        this.opts.onFlushAutosave?.();
        this.opts.toast.show(`Saved directly to "${res.fileName}".`, 'success');
        this.host.requestUpdate();
        return;
      }
      if (res.reason === 'permission-denied') {
        this.opts.toast.show(res.message, 'error');
        return;
      }
    }
    await this.saveProjectAs();
  }

  /** Opens a native Save As picker or triggers a browser download of `.wss-project.json`. */
  public async saveProjectAs(): Promise<void> {
    try {
      const res = await saveProjectAsViaPicker(this.opts.store, this.repository);
      if (res.kind === 'cancelled') return;
      if (res.kind === 'saved-handle') {
        this.activeFileHandle = res.handle;
        this.hasUnsavedFileChanges = false;
        this.opts.onFlushAutosave?.();
        this.opts.toast.show(`Saved project to "${res.fileName}".`, 'success');
        this.host.requestUpdate();
        return;
      }
      this.hasUnsavedFileChanges = false;
      this.opts.toast.show(`Exported "${res.fileName}".`, 'success');
      this.host.requestUpdate();
    } catch (err) {
      this.opts.toast.show(
        `Project save failed: ${err instanceof Error ? err.message : String(err)}`,
        'error',
      );
    }
  }

  /** Opens a `.wss-project.json` file via File System Access API or clicks `fileInputEl`. */
  public async openProjectPickerOrFallback(fileInputEl: HTMLInputElement | null): Promise<void> {
    try {
      const res = await openProjectViaFilePicker(this.opts.store, this.repository);
      if (res.kind === 'cancelled') return;
      if (res.kind === 'opened') {
        this.opts.onProjectLoaded?.();
        this.activeFileHandle = res.handle;
        this.hasUnsavedFileChanges = false;
        this.opts.onDirtyChanged?.(true);
        this.opts.onFlushAutosave?.();
        this.opts.toast.show(`Opened "${res.handle.name}".`, 'success');
        this.host.requestUpdate();
        return;
      }
    } catch (err) {
      this.opts.toast.show(
        `Project open failed: ${err instanceof Error ? err.message : String(err)}`,
        'error',
      );
      return;
    }
    fileInputEl?.click();
  }

  /** Imports a `.wss-project.json` `File` selected via fallback file input into the store. */
  public async importProjectFile(file: File | undefined): Promise<void> {
    if (!file) return;
    try {
      const importedScene = await importProjectBundleFile(file, this.opts.store, this.repository);
      this.opts.onProjectLoaded?.();
      this.activeFileHandle = null;
      this.hasUnsavedFileChanges = false;
      this.opts.onDirtyChanged?.(true);
      this.opts.onScheduleAutosave?.();
      this.opts.toast.show(`Imported project "${importedScene.name}".`, 'success');
      this.host.requestUpdate();
    } catch (err) {
      this.opts.toast.show(
        `Project import failed: ${err instanceof Error ? err.message : String(err)}`,
        'error',
      );
    }
  }

  /** Saves the current scene and colormap snapshot to IndexedDB and refreshes `savedProjects`. */
  public async saveCurrentProjectToDb(customName?: string): Promise<void> {
    if (customName && customName.trim() && customName.trim() !== this.opts.store.scene.name) {
      const nextName = customName.trim();
      this.opts.store.updateScene((s) => ({ ...s, name: nextName }));
    }
    const { record, projects } = await saveSceneSnapshotToDb(this.opts.store, this.repository);
    this.savedProjects = projects;
    this.hasUnsavedFileChanges = false;
    this.opts.onDirtyChanged?.(false);
    this.opts.toast.show(`Saved "${record.name}" to browser library.`, 'success');
    this.host.requestUpdate();
  }

  /** Deletes a saved snapshot from IndexedDB and refreshes `savedProjects`. */
  public async deleteProject(projectId: string): Promise<void> {
    await this.repository.deleteProject(projectId);
    this.savedProjects = await this.repository.listProjects();
    this.host.requestUpdate();
  }

  /** Loads a saved project snapshot into the store and resets file handle state. */
  public loadSavedProject(proj: SavedProjectRecord): void {
    this.opts.onProjectLoaded?.();
    this.clearActiveFileHandle();
    this.opts.store.view.setColormap(proj.colormap);
    this.opts.store.replaceProject(proj.scene, this.opts.store.scene.id !== 'empty-scene');
    this.hasUnsavedFileChanges = false;
    this.opts.toast.show(`Loaded "${proj.name}".`);
    this.host.requestUpdate();
  }

  /** Persists a custom speaker definition to IndexedDB. */
  public saveCustomSpeaker(speaker: SpeakerDefinition): void {
    void this.repository.saveSpeaker(speaker);
  }

  /** Deletes a custom speaker definition from IndexedDB. */
  public deleteCustomSpeaker(speakerId: string): void {
    void this.repository.deleteSpeaker(speakerId);
  }
}
