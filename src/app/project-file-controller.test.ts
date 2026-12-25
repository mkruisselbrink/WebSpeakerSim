// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { ToastController } from 'stagebus/ui/controllers';
import { LitElement } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_COLORMAP_CONFIG } from '../domain/acoustics/colormap.js';
import { createEmptyProjectScene } from '../domain/scene/default-scene.js';
import { buildSpeakerFromSpec } from '../domain/speaker/spec-builder.js';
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

  it('imports .wss-project.json files and delegates custom speaker persistence', async () => {
    const host = document.createElement('wss-test-file-host') as TestHostElement;
    const store = new ProjectStore(createClubCardioidPaScene());
    const savedSpeakers = new Map<string, unknown>();
    const onProjectLoaded = vi.fn();
    const onDirtyChanged = vi.fn();
    const onScheduleAutosave = vi.fn();

    const ctrl = new ProjectFileController(host, {
      store,
      toast: host.toast,
      speakerRepository: {
        async saveSpeaker(spk) {
          savedSpeakers.set(spk.id, spk);
        },
        async deleteSpeaker(id) {
          savedSpeakers.delete(id);
        },
      },
      onProjectLoaded,
      onDirtyChanged,
      onScheduleAutosave,
    });

    document.body.appendChild(host);
    await host.updateComplete;

    const customSpk = buildSpeakerFromSpec({
      name: 'Test Touring Wedge',
      category: 'point-source',
      low3dBHz: 55,
      high3dBHz: 18000,
      maxContinuousSpl1mDb: 132,
    });
    ctrl.saveCustomSpeaker(customSpk);
    expect(savedSpeakers.has(customSpk.id)).toBe(true);

    const importScene = { ...createEmptyProjectScene(), id: 'imported-1', name: 'Imported Venue' };
    const bundleJson = serializeProjectBundle(importScene, DEFAULT_COLORMAP_CONFIG, [customSpk]);
    const file = new File([bundleJson], 'venue.wss-project.json', { type: 'application/json' });
    await ctrl.importProjectFile(file);

    expect(store.scene.id).toBe('imported-1');
    expect(store.scene.name).toBe('Imported Venue');
    expect(onProjectLoaded).toHaveBeenCalledTimes(1);
    expect(onDirtyChanged).toHaveBeenCalledWith(true);
    expect(onScheduleAutosave).toHaveBeenCalledTimes(1);
    expect(host.toast.message).toContain('Imported project "Imported Venue"');

    ctrl.deleteCustomSpeaker(customSpk.id);
    expect(savedSpeakers.has(customSpk.id)).toBe(false);
  });

  it('surfaces error toast when importing corrupt .wss-project.json text', async () => {
    const host = document.createElement('wss-test-file-host') as TestHostElement;
    const store = new ProjectStore(createEmptyProjectScene());
    const ctrl = new ProjectFileController(host, { store, toast: host.toast });

    document.body.appendChild(host);
    const badFile = new File(['{bad-json'], 'broken.wss-project.json', {
      type: 'application/json',
    });
    await ctrl.importProjectFile(badFile);

    expect(host.toast.variant).toBe('error');
    expect(host.toast.message).toContain('Project import failed');
  });
});
