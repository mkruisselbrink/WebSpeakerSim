// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { ToastController } from 'stagebus/ui/controllers';
import { LitElement } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_COLORMAP_CONFIG } from '../domain/acoustics/colormap.js';
import { createEmptyProjectScene } from '../domain/scene/default-scene.js';
import { SessionStorageRepository } from '../persistence/idb-repository.js';
import { serializeProjectBundle } from '../persistence/project-bundle-codec.js';
import { createClubCardioidPaScene } from '../presets/club-cardioid-pa.js';
import { ProjectStore } from '../state/project-store.js';
import { ProjectFileController } from './project-file-controller.js';

class TestHostElement extends LitElement {
  public readonly toast = new ToastController(this);
}

if (!customElements.get('wss-test-file-host')) {
  customElements.define('wss-test-file-host', TestHostElement);
}

describe('ProjectFileController (happy-dom)', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('hydrates saved projects, saves/loads/deletes IDB snapshots, and imports .wss-project.json files', async () => {
    const host = document.createElement('wss-test-file-host') as TestHostElement;
    const store = new ProjectStore(createClubCardioidPaScene());
    const repo = new SessionStorageRepository();
    const onProjectLoaded = vi.fn();
    const onDirtyChanged = vi.fn();

    const ctrl = new ProjectFileController(host, {
      store,
      toast: host.toast,
      repository: repo,
      onProjectLoaded,
      onDirtyChanged,
    });

    document.body.appendChild(host);
    await host.updateComplete;
    await ctrl.hydrateFromDb();

    await ctrl.saveCurrentProjectToDb('Test Snapshot 1');
    expect(ctrl.savedProjects).toHaveLength(1);
    expect(ctrl.savedProjects[0].name).toBe('Test Snapshot 1');
    expect(host.toast.message).toContain('Saved "Test Snapshot 1"');
    expect(onDirtyChanged).toHaveBeenCalledWith(false);

    // Load saved snapshot from empty-scene: must not leak empty-scene into undo history
    const saved = ctrl.savedProjects[0];
    store.replaceProject(createEmptyProjectScene(), false);
    expect(store.scene.id).toBe('empty-scene');
    ctrl.loadSavedProject(saved);
    expect(store.scene.name).toBe('Test Snapshot 1');
    expect(store.canUndo).toBe(false);
    expect(onProjectLoaded).toHaveBeenCalled();

    // Load saved snapshot from non-empty scene: records undo so user can revert
    const nextScene = { ...createClubCardioidPaScene(), id: 'club-2', name: 'Club 2' };
    ctrl.loadSavedProject({ ...saved, id: 'proj-club-2', name: 'Club 2', scene: nextScene });
    expect(store.scene.id).toBe('club-2');
    expect(store.canUndo).toBe(true);

    // Import valid bundle text via File object
    const importScene = { ...createEmptyProjectScene(), id: 'imported-1', name: 'Imported Venue' };
    const bundleJson = serializeProjectBundle(importScene, DEFAULT_COLORMAP_CONFIG, []);
    const file = new File([bundleJson], 'venue.wss-project.json', { type: 'application/json' });
    await ctrl.importProjectFile(file);
    expect(store.scene.id).toBe('imported-1');
    expect(store.scene.name).toBe('Imported Venue');
    expect(onDirtyChanged).toHaveBeenCalledWith(true);
    expect(host.toast.message).toContain('Imported project "Imported Venue"');

    // Delete snapshot
    await ctrl.deleteProject(saved.id);
    expect(ctrl.savedProjects).toHaveLength(0);
  });

  it('tracks dirty flag via markUnsaved and clears active handle cleanly', () => {
    const host = document.createElement('wss-test-file-host') as TestHostElement;
    const store = new ProjectStore(createEmptyProjectScene());
    const ctrl = new ProjectFileController(host, { store, toast: host.toast });

    document.body.appendChild(host);
    expect(ctrl.hasUnsavedFileChanges).toBe(false);
    ctrl.markUnsaved();
    expect(ctrl.hasUnsavedFileChanges).toBe(true);
    ctrl.clearActiveFileHandle();
    expect(ctrl.hasUnsavedFileChanges).toBe(false);
    expect(ctrl.activeFileHandle).toBeNull();
  });
});
