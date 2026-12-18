// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Resilient dynamic-import and prefetch loaders for lazy UI modals, charts,
 * and heavy custom-element inspectors backed by `stagebus/ui/lazy-load`.
 */

import {
  loadOnce,
  prefetchOnHover,
  resetLazyLoadCacheForTests,
  type LazyLoadRetryOptions,
} from 'stagebus/ui/lazy-load';

/** Lazy chunk keys managed by `<web-speaker-sim-app>`. */
export type WssLazyFeatureKey =
  'speaker-library' | 'projects-modal' | 'help-modal' | 'chart-panel' | 'dsp-group';

/** Mapping from lazy feature keys to raw dynamic import loader functions. */
export type WssLazyLoaderMap = Record<WssLazyFeatureKey, () => Promise<unknown>>;

const DEFAULT_LOADERS: WssLazyLoaderMap = {
  'speaker-library': () => import('../features/speaker-library/speaker-library-modal.js'),
  'projects-modal': () => import('../features/projects/projects-modal.js'),
  'help-modal': () => import('stagebus/define/sbus-help-modal'),
  'chart-panel': () => import('../features/charts/chart-panel.js'),
  'dsp-group': () => import('../features/inspectors/dsp-group/dsp-group-inspector.js'),
};

let activeLoaders: WssLazyLoaderMap = { ...DEFAULT_LOADERS };
let retryOverride: LazyLoadRetryOptions | undefined;

/**
 * Stable delegating loader map passed to `LazyElementController` so unit tests
 * can swap individual loaders without double-wrapping `loadOnce`.
 */
export const WSS_LAZY_LOADERS: Readonly<WssLazyLoaderMap> = {
  'speaker-library': () => activeLoaders['speaker-library'](),
  'projects-modal': () => activeLoaders['projects-modal'](),
  'help-modal': () => activeLoaders['help-modal'](),
  'chart-panel': () => activeLoaders['chart-panel'](),
  'dsp-group': () => activeLoaders['dsp-group'](),
};

/** Returns current retry options (overridable in unit tests for zero-delay rejection tests). */
export function getLazyFeatureRetryOptions(): LazyLoadRetryOptions | undefined {
  return retryOverride;
}

/** Overrides lazy feature loaders/retry options in unit tests and resets cache. */
export function setLazyFeatureLoadersForTests(
  overrides?: Partial<WssLazyLoaderMap>,
  retry?: LazyLoadRetryOptions,
): void {
  resetLazyLoadCacheForTests();
  activeLoaders = { ...DEFAULT_LOADERS, ...overrides };
  retryOverride = retry;
}

/** Loads `<wss-speaker-library-modal>` once with retry/backoff via `loadOnce`. */
export function loadSpeakerLibraryModal(): Promise<unknown> {
  return loadOnce('speaker-library', WSS_LAZY_LOADERS['speaker-library'], retryOverride);
}

/** Warms the speaker-library modal chunk on hover/focus without emitting unhandled rejections. */
export function prefetchSpeakerLibraryModal(): void {
  prefetchOnHover('speaker-library', WSS_LAZY_LOADERS['speaker-library'], retryOverride);
}

/** Loads `<wss-projects-modal>` once with retry/backoff via `loadOnce`. */
export function loadProjectsModal(): Promise<unknown> {
  return loadOnce('projects-modal', WSS_LAZY_LOADERS['projects-modal'], retryOverride);
}

/** Warms the saved-projects modal chunk on hover/focus without emitting unhandled rejections. */
export function prefetchProjectsModal(): void {
  prefetchOnHover('projects-modal', WSS_LAZY_LOADERS['projects-modal'], retryOverride);
}

/** Loads `<sbus-help-modal>` once with retry/backoff via `loadOnce`. */
export function loadHelpModal(): Promise<unknown> {
  return loadOnce('help-modal', WSS_LAZY_LOADERS['help-modal'], retryOverride);
}

/** Loads `<wss-chart-panel>` once with retry/backoff via `loadOnce`. */
export function loadChartPanel(): Promise<unknown> {
  return loadOnce('chart-panel', WSS_LAZY_LOADERS['chart-panel'], retryOverride);
}

/** Warms the acoustic chart drawer chunk during hover intent without unhandled rejections. */
export function prefetchChartPanel(): void {
  prefetchOnHover('chart-panel', WSS_LAZY_LOADERS['chart-panel'], retryOverride);
}

/** Loads `<wss-dsp-group-inspector>` once with retry/backoff via `loadOnce`. */
export function loadDspGroupInspector(): Promise<unknown> {
  return loadOnce('dsp-group', WSS_LAZY_LOADERS['dsp-group'], retryOverride);
}
