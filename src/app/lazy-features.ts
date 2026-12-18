// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Memoized dynamic-import and prefetch loaders for lazy UI modals, charts,
 * and heavy custom-element inspectors.
 */

let speakerLibraryPromise: Promise<unknown> | null = null;
let projectsModalPromise: Promise<unknown> | null = null;
let helpModalPromise: Promise<unknown> | null = null;
let chartPanelPromise: Promise<unknown> | null = null;
let dspGroupInspectorPromise: Promise<unknown> | null = null;

/** Loads `<wss-speaker-library-modal>` once and caches the import promise. */
export function loadSpeakerLibraryModal(): Promise<unknown> {
  speakerLibraryPromise ??= import('../features/speaker-library/speaker-library-modal.js');
  return speakerLibraryPromise;
}

/** Warms the speaker-library modal chunk on hover/focus without blocking callers. */
export function prefetchSpeakerLibraryModal(): void {
  void loadSpeakerLibraryModal();
}

/** Loads `<wss-projects-modal>` once and caches the import promise. */
export function loadProjectsModal(): Promise<unknown> {
  projectsModalPromise ??= import('../features/projects/projects-modal.js');
  return projectsModalPromise;
}

/** Warms the saved-projects modal chunk on hover/focus without blocking callers. */
export function prefetchProjectsModal(): void {
  void loadProjectsModal();
}

/** Loads `<sbus-help-modal>` once and caches the import promise. */
export function loadHelpModal(): Promise<unknown> {
  helpModalPromise ??= import('stagebus/define/sbus-help-modal');
  return helpModalPromise;
}

/** Loads `<wss-chart-panel>` once and caches the import promise. */
export function loadChartPanel(): Promise<unknown> {
  chartPanelPromise ??= import('../features/charts/chart-panel.js');
  return chartPanelPromise;
}

/** Warms the acoustic chart drawer chunk during idle time or drawer toggle intent. */
export function prefetchChartPanel(): void {
  void loadChartPanel();
}

/** Loads `<wss-dsp-group-inspector>` once and caches the import promise. */
export function loadDspGroupInspector(): Promise<unknown> {
  dspGroupInspectorPromise ??= import('../features/inspectors/dsp-group/dsp-group-inspector.js');
  return dspGroupInspectorPromise;
}
