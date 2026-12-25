// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Initial workspace boot resolver (bare `/` Start Picker, `?doc=<uuid>`, `?preset=<id>`,
 * `?embed=1`, and `?embed=1&view=speaker-card`) and idle scheduling helper.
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

/** High-level shell boot route determined synchronously from URL parameters. */
export type ShellBootMode =
  'embed-speaker-card' | 'embed-event' | 'doc' | 'preset' | 'start-picker';

/** Resolved initial shell state constructed synchronously prior to lazy runtime/preset hydration. */
export interface InitialShellBootState {
  readonly store: ProjectStore;
  readonly bootMode: ShellBootMode;
  readonly initialDocId: string | null;
  readonly activePresetId: string;
  readonly layoutMode: ViewportLayoutMode;
  readonly chartDrawerExpanded: boolean;
  readonly isSceneModified: boolean;
  readonly pendingInitialPresetId: string | null;
  readonly pendingBandSelection: AnalysisBandSelection | null;
}

/** Resolves initial `ProjectStore`, boot mode, and layout configuration from URL query params. */
export function resolveInitialShellBootState(): InitialShellBootState {
  const urlState = typeof window !== 'undefined' ? parseUrlState(window.location.search) : {};

  let bootMode: ShellBootMode = 'start-picker';
  let initialDocId: string | null = null;
  let activePresetId: string = DEFAULT_PRESET_ID;
  const layoutMode: ViewportLayoutMode = urlState.layoutMode ?? 'split';
  const chartDrawerExpanded = true;
  const isSceneModified = false;
  let pendingInitialPresetId: string | null = null;
  let pendingBandSelection: AnalysisBandSelection | null = null;
  let initialScene: ProjectScene = createEmptyProjectScene();

  if (urlState.embed && urlState.view === 'speaker-card') {
    bootMode = 'embed-speaker-card';
  } else if (urlState.embed) {
    bootMode = 'embed-event';
  } else if (urlState.docId) {
    bootMode = 'doc';
    initialDocId = urlState.docId;
  } else if (urlState.presetId && DEMO_VENUE_PRESETS.some((p) => p.id === urlState.presetId)) {
    bootMode = 'preset';
    activePresetId = urlState.presetId;
    if (urlState.presetId === DEFAULT_PRESET_ID) {
      initialScene = createDefaultPresetScene();
    } else {
      pendingInitialPresetId = urlState.presetId;
      pendingBandSelection = urlState.bandSelection ?? null;
    }
  }

  if (bootMode === 'preset' && !pendingInitialPresetId && urlState.bandSelection) {
    initialScene = { ...initialScene, bandSelection: urlState.bandSelection };
  }

  const store = new ProjectStore(initialScene);

  return {
    store,
    bootMode,
    initialDocId,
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
