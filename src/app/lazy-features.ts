// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Resilient dynamic-import and prefetch loaders for lazy UI modals, charts,
 * and heavy custom-element inspectors backed by `stagebus/ui/lazy-load`.
 */

import { clearLazyLoadEntry, type LazyLoadRetryOptions } from 'stagebus/ui/lazy-load';

/** Lazy chunk keys managed by `<web-speaker-sim-app>`. */
export type WssLazyFeatureKey =
  'speaker-library' | 'projects-modal' | 'help-modal' | 'chart-panel' | 'dsp-group';

/** Mapping from lazy feature keys to raw dynamic import loader functions. */
export type WssLazyLoaderMap = Record<WssLazyFeatureKey, () => Promise<unknown>>;

/** Expected custom-element tag name registered by each lazy chunk. */
export const WSS_LAZY_TAGS: Readonly<Record<WssLazyFeatureKey, string>> = {
  'speaker-library': 'wss-speaker-library-modal',
  'projects-modal': 'wss-projects-modal',
  'help-modal': 'sbus-help-modal',
  'chart-panel': 'wss-chart-panel',
  'dsp-group': 'wss-dsp-group-inspector',
};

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
  for (const key of Object.keys(DEFAULT_LOADERS)) {
    clearLazyLoadEntry(key);
  }
  activeLoaders = { ...DEFAULT_LOADERS, ...overrides };
  retryOverride = retry;
}
