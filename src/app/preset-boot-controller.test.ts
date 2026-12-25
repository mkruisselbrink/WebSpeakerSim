// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearLazyLoadEntry, getLazyLoadState } from 'stagebus/ui/lazy-load';
import { createEmptyProjectScene } from '../domain/scene/default-scene.js';
import { DEFAULT_PRESET_ID, loadDemoPresetScene } from '../presets/preset-index.js';
import type * as PresetIndexModule from '../presets/preset-index.js';
import { ProjectStore } from '../state/project-store.js';
import type { InitialShellBootState } from './app-boot.js';
import { PresetBootController, type PresetBootHost } from './preset-boot-controller.js';

function createMockHost(): PresetBootHost & {
  readonly controllers: Array<{ hostConnected?: () => void }>;
  readonly updateCount: () => number;
} {
  let updates = 0;
  const controllers: Array<{ hostConnected?: () => void }> = [];
  return {
    isConnected: true,
    controllers,
    updateCount: () => updates,
    addController(controller) {
      controllers.push(controller);
    },
    removeController() {},
    requestUpdate() {
      updates += 1;
    },
    get updateComplete() {
      return Promise.resolve(true);
    },
  };
}

describe('PresetBootController & loadOnce preset loading', () => {
  afterEach(() => {
    clearLazyLoadEntry('preset:festival-endfire-delays');
    clearLazyLoadEntry('preset:theater-raked-balcony');
    vi.doUnmock('../presets/festival-endfire-delays.js');
    vi.doUnmock('../presets/theater-raked-balcony.js');
    vi.doUnmock('../presets/preset-index.js');
    vi.resetModules();
    vi.restoreAllMocks();
  });

  it('caches non-default presets via loadOnce and recovers after clearLazyLoadEntry', async () => {
    clearLazyLoadEntry('preset:festival-endfire-delays');
    expect(getLazyLoadState('preset:festival-endfire-delays').status).toBe('idle');

    const scene1 = await loadDemoPresetScene('festival-endfire-delays');
    expect(scene1.id).toBe('festival-endfire-delays');
    expect(getLazyLoadState('preset:festival-endfire-delays').status).toBe('loaded');

    const scene2 = await loadDemoPresetScene('theater-raked-balcony');
    expect(scene2.id).toBe('theater-raked-balcony');
    expect(getLazyLoadState('preset:theater-raked-balcony').status).toBe('loaded');
  });

  it('bootInitialPreset catch branch falls back to DEFAULT_PRESET_ID and notifies without undo leak', async () => {
    vi.resetModules();
    vi.doMock('../presets/preset-index.js', async () => {
      const actual = await vi.importActual<typeof PresetIndexModule>('../presets/preset-index.js');
      return {
        ...actual,
        loadDemoPresetScene: vi.fn(async () => {
          throw new Error('preset chunk 404');
        }),
      };
    });

    const { PresetBootController: MockedController } = await import('./preset-boot-controller.js');
    const host = createMockHost();
    const store = new ProjectStore(createEmptyProjectScene());
    const onEnsureSimulation = vi.fn();
    const onSyncAfterPreset = vi.fn();
    const onClearActiveFileHandle = vi.fn();
    const onShowToast = vi.fn();

    const boot: InitialShellBootState = {
      store,
      bootMode: 'preset',
      initialDocId: null,
      activePresetId: 'festival-endfire-delays',
      layoutMode: 'split',
      chartDrawerExpanded: true,
      isSceneModified: false,
      pendingInitialPresetId: 'festival-endfire-delays',
      pendingBandSelection: {
        kind: 'single',
        frequencyHz: 100,
      },
    };

    const controller = new MockedController(host, {
      boot,
      onEnsureSimulation,
      onSyncAfterPreset,
      onClearActiveFileHandle,
      onShowToast,
    });

    expect(controller.isBootingInitialPreset).toBe(true);
    controller.hostConnected();

    await vi.waitFor(() => {
      expect(controller.isBootingInitialPreset).toBe(false);
    });

    expect(controller.activePresetId).toBe(DEFAULT_PRESET_ID);
    expect(store.scene.id).toBe(DEFAULT_PRESET_ID);
    expect(store.scene.bandSelection).toEqual(boot.pendingBandSelection);
    expect(store.canUndo).toBe(false);
    expect(onShowToast).toHaveBeenCalledWith(
      'Failed to load requested preset — loaded default venue.',
    );
    expect(onEnsureSimulation).toHaveBeenCalledTimes(1);
  });

  it('selectPreset catch branch preserves current scene and shows reload toast', async () => {
    vi.resetModules();
    vi.doMock('../presets/preset-index.js', async () => {
      const actual = await vi.importActual<typeof PresetIndexModule>('../presets/preset-index.js');
      return {
        ...actual,
        loadDemoPresetScene: vi.fn(async () => {
          throw new Error('offline preset chunk');
        }),
      };
    });

    const { PresetBootController: MockedController } = await import('./preset-boot-controller.js');
    const { createDefaultPresetScene } = await import('../presets/preset-index.js');
    const host = createMockHost();
    const store = new ProjectStore(createDefaultPresetScene());
    const onEnsureSimulation = vi.fn();
    const onSyncAfterPreset = vi.fn();
    const onClearActiveFileHandle = vi.fn();
    const onShowToast = vi.fn();

    const boot: InitialShellBootState = {
      store,
      bootMode: 'preset',
      initialDocId: null,
      activePresetId: DEFAULT_PRESET_ID,
      layoutMode: 'split',
      chartDrawerExpanded: true,
      isSceneModified: false,
      pendingInitialPresetId: null,
      pendingBandSelection: null,
    };

    const controller = new MockedController(host, {
      boot,
      onEnsureSimulation,
      onSyncAfterPreset,
      onClearActiveFileHandle,
      onShowToast,
    });

    await controller.selectPreset('theater-raked-balcony');

    expect(controller.activePresetId).toBe(DEFAULT_PRESET_ID);
    expect(store.scene.id).toBe(DEFAULT_PRESET_ID);
    expect(onSyncAfterPreset).not.toHaveBeenCalled();
    expect(onClearActiveFileHandle).not.toHaveBeenCalled();
    expect(onShowToast).toHaveBeenCalledWith(
      'Couldn\'t load venue preset "theater-raked-balcony". Reload to update.',
    );
  });

  it('cancelPendingBoot clears pendingInitialPresetId and starts simulation', () => {
    const host = createMockHost();
    const store = new ProjectStore(createEmptyProjectScene());
    const onEnsureSimulation = vi.fn();
    const controller = new PresetBootController(host, {
      boot: {
        store,
        bootMode: 'preset',
        initialDocId: null,
        activePresetId: 'festival-endfire-delays',
        layoutMode: 'split',
        chartDrawerExpanded: true,
        isSceneModified: false,
        pendingInitialPresetId: 'festival-endfire-delays',
        pendingBandSelection: null,
      },
      onEnsureSimulation,
      onSyncAfterPreset: vi.fn(),
      onClearActiveFileHandle: vi.fn(),
      onShowToast: vi.fn(),
    });

    expect(controller.isBootingInitialPreset).toBe(true);
    controller.cancelPendingBoot();
    expect(controller.isBootingInitialPreset).toBe(false);
    expect(onEnsureSimulation).toHaveBeenCalledTimes(1);
  });
});
