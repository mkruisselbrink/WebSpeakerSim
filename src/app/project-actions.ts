// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Project file, IndexedDB snapshot, and workspace session persistence actions
 * orchestrated by `<web-speaker-sim-app>`.
 */

import type { ToastController } from 'stagebus/ui/toast-controller';
import type {
  SavedProjectRecord,
  SessionStorageRepository,
} from '../persistence/idb-repository.js';
import {
  importProjectBundleFile,
  openProjectViaFilePicker,
  saveProjectAsViaPicker,
  saveProjectToHandle,
  saveSceneSnapshotToDb,
  type ProjectFileHandleLike,
} from '../persistence/project-file-io.js';
import type { ProjectStore } from '../state/project-store.js';

/** Context bridge supplied by `WebSpeakerSimApp` for file and IDB persistence actions. */
export interface ProjectActionHost {
  readonly store: ProjectStore;
  readonly repository: SessionStorageRepository;
  readonly toast: ToastController;
  getActiveFileHandle: () => ProjectFileHandleLike | null;
  setActiveFileHandle: (handle: ProjectFileHandleLike | null) => void;
  markFileSaved: (modifiedScene: boolean) => void;
  setSavedProjects: (projects: SavedProjectRecord[]) => void;
  flushAutosave: () => void;
  scheduleAutosave: () => void;
  requestFallbackFileInput: () => void;
  ensureStartedAfterImport: () => void;
}

/** Saves directly to the active file handle if held, otherwise falls through to Save As. */
export async function saveProjectFileAction(host: ProjectActionHost): Promise<void> {
  const handle = host.getActiveFileHandle();
  if (handle) {
    const res = await saveProjectToHandle(handle, host.store);
    if (res.ok) {
      host.markFileSaved(false);
      host.flushAutosave();
      host.toast.show(`Saved directly to "${res.fileName}".`, 'success');
      return;
    }
    if (res.reason === 'permission-denied') {
      host.toast.show(res.message, 'error');
      return;
    }
  }
  await saveProjectAsAction(host);
}

/** Opens the Save As file picker (or downloads `.wss-project.json`) and updates file state. */
export async function saveProjectAsAction(host: ProjectActionHost): Promise<void> {
  try {
    const res = await saveProjectAsViaPicker(host.store, host.repository);
    if (res.kind === 'cancelled') return;
    if (res.kind === 'saved-handle') {
      host.setActiveFileHandle(res.handle);
      host.markFileSaved(false);
      host.flushAutosave();
      host.toast.show(`Saved project to "${res.fileName}".`, 'success');
      return;
    }
    host.markFileSaved(false);
    host.toast.show(`Exported "${res.fileName}".`, 'success');
  } catch (err) {
    host.toast.show(
      `Project save failed: ${err instanceof Error ? err.message : String(err)}`,
      'error',
    );
  }
}

/** Opens `.wss-project.json` via File System Access API or triggers fallback `<input type="file">`. */
export async function openProjectPickerAction(host: ProjectActionHost): Promise<void> {
  try {
    const res = await openProjectViaFilePicker(host.store, host.repository);
    if (res.kind === 'cancelled') return;
    if (res.kind === 'opened') {
      host.ensureStartedAfterImport();
      host.setActiveFileHandle(res.handle);
      host.markFileSaved(true);
      host.flushAutosave();
      host.toast.show(`Opened "${res.handle.name}".`, 'success');
      return;
    }
  } catch (err) {
    host.toast.show(
      `Project open failed: ${err instanceof Error ? err.message : String(err)}`,
      'error',
    );
    return;
  }
  host.requestFallbackFileInput();
}

/** Imports a `.wss-project.json` bundle from a chosen `File` object into the active store. */
export async function importProjectFileAction(
  host: ProjectActionHost,
  file: File | undefined,
): Promise<void> {
  if (!file) return;
  try {
    const importedScene = await importProjectBundleFile(file, host.store, host.repository);
    host.ensureStartedAfterImport();
    host.setActiveFileHandle(null);
    host.markFileSaved(true);
    host.scheduleAutosave();
    host.toast.show(`Imported project "${importedScene.name}".`, 'success');
  } catch (err) {
    host.toast.show(
      `Project import failed: ${err instanceof Error ? err.message : String(err)}`,
      'error',
    );
  }
}

/** Saves the current scene and colormap snapshot to the browser IndexedDB repository. */
export async function saveCurrentProjectToDbAction(
  host: ProjectActionHost,
  customName?: string,
): Promise<void> {
  if (customName && customName.trim() && customName.trim() !== host.store.scene.name) {
    const nextName = customName.trim();
    host.store.updateScene((s) => ({ ...s, name: nextName }));
  }
  const { record, projects } = await saveSceneSnapshotToDb(host.store, host.repository);
  host.setSavedProjects(projects);
  host.markFileSaved(false);
  host.toast.show(`Saved "${record.name}" to browser library.`, 'success');
}
