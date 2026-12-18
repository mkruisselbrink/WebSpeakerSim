// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Initial workspace boot resolver (URL query overrides, saved local session,
 * or deferred default preset) and idle scheduling helper for `<web-speaker-sim-app>`.
 */

import { createEmptyProjectScene } from '../domain/scene/default-scene.js';
import type {
  AnalysisBandSelection,
  ProjectScene,
  ViewportLayoutMode,
} from '../domain/scene/project-types.js';
import {
  createDefaultPresetScene,
  DEFAULT_PRESET_ID,
  DEMO_VENUE_PRESETS,
} from '../presets/preset-index.js';
import { ProjectStore } from '../state/project-store.js';
import { parseUrlState } from '../state/url-state.js';
import { loadWorkspaceSession } from '../state/workspace-session.js';

/** Resolved initial shell state constructed synchronously prior to lazy preset hydration. */
export interface InitialShellBootState {
  readonly store: ProjectStore;
  readonly activePresetId: string;
  readonly layoutMode: ViewportLayoutMode;
  readonly chartDrawerExpanded: boolean;
  readonly isSceneModified: boolean;
  readonly pendingInitialPresetId: string | null;
  readonly pendingBandSelection: AnalysisBandSelection | null;
}

/** Resolves initial `ProjectStore` and layout configuration from URL params and saved session state. */
export function resolveInitialShellBootState(): InitialShellBootState {
  const urlState = typeof window !== 'undefined' ? parseUrlState(window.location.search) : {};
  const savedSession = loadWorkspaceSession();

  let activePresetId: string = DEFAULT_PRESET_ID;
  let layoutMode: ViewportLayoutMode = 'split';
  let chartDrawerExpanded = true;
  let isSceneModified = false;
  let pendingInitialPresetId: string | null = null;
  let pendingBandSelection: AnalysisBandSelection | null = null;
  let initialScene: ProjectScene;

  if (urlState.presetId && DEMO_VENUE_PRESETS.some((p) => p.id === urlState.presetId)) {
    activePresetId = urlState.presetId;
    if (urlState.presetId === DEFAULT_PRESET_ID) {
      initialScene = createDefaultPresetScene();
    } else {
      initialScene = createEmptyProjectScene();
      pendingInitialPresetId = urlState.presetId;
      pendingBandSelection = urlState.bandSelection ?? null;
    }
  } else if (savedSession) {
    initialScene = savedSession.scene;
    isSceneModified = true;
    if (savedSession.activePresetId) {
      activePresetId = savedSession.activePresetId;
    }
    layoutMode = savedSession.layoutMode;
    chartDrawerExpanded = savedSession.chartDrawerExpanded;
  } else {
    initialScene = createDefaultPresetScene();
  }

  if (urlState.layoutMode) {
    layoutMode = urlState.layoutMode;
  }
  if (!pendingInitialPresetId && urlState.bandSelection) {
    initialScene = { ...initialScene, bandSelection: urlState.bandSelection };
  }

  const store = new ProjectStore(initialScene);
  if (
    savedSession?.colormap &&
    (!urlState.presetId || savedSession.activePresetId === urlState.presetId)
  ) {
    store.view.setColormap(savedSession.colormap);
  }

  return {
    store,
    activePresetId,
    layoutMode,
    chartDrawerExpanded,
    isSceneModified,
    pendingInitialPresetId,
    pendingBandSelection,
  };
}

/** Schedules a cancellable callback during browser idle time with a short fallback timeout. */
export function scheduleIdleTask(cb: () => void, timeoutMs: number = 150): () => void {
  if (typeof window === 'undefined') return () => {};
  const w = window as Window & {
    requestIdleCallback?: (fn: () => void, opts?: { timeout: number }) => number;
    cancelIdleCallback?: (id: number) => void;
  };
  if (typeof w.requestIdleCallback === 'function') {
    const id = w.requestIdleCallback(cb, { timeout: timeoutMs });
    return () => w.cancelIdleCallback?.(id);
  }
  const timer = window.setTimeout(cb, 0);
  return () => window.clearTimeout(timer);
}
