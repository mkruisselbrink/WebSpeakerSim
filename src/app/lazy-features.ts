// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Resilient dynamic-import and prefetch loaders for lazy runtimes, views, modals,
 * charts, and heavy custom-element inspectors backed by `stagebus/ui/lazy-load`.
 */

import { clearLazyLoadEntry, loadOnce, type LazyLoadRetryOptions } from 'stagebus/ui/lazy-load';
import type { EmbedDocSwitcherModule } from '../features/topbar/topbar-events.js';

/** Lazy chunk keys managed by `<web-speaker-sim-app>`. */
export type WssLazyFeatureKey =
  | 'session-runtime'
  | 'embed-runtime'
  | 'start-picker'
  | 'conflict-dialog'
  | 'event-speakers'
  | 'speaker-card'
  | 'speaker-library'
  | 'help-modal'
  | 'chart-panel'
  | 'dsp-group'
  | 'virtual-mic'
  | 'status-banner';

/** Mapping from lazy feature keys to raw dynamic import loader functions. */
export type WssLazyLoaderMap = Record<WssLazyFeatureKey, () => Promise<unknown>>;

/** Expected custom-element tag name registered by each UI lazy chunk. */
export const WSS_LAZY_TAGS: Partial<Readonly<Record<WssLazyFeatureKey, string>>> = {
  'start-picker': 'wss-start-picker',
  'conflict-dialog': 'sbus-session-conflict-dialog',
  'event-speakers': 'wss-event-speakers-panel',
  'speaker-card': 'wss-speaker-card-view',
  'speaker-library': 'wss-speaker-library-modal',
  'help-modal': 'sbus-help-modal',
  'chart-panel': 'wss-chart-panel',
  'dsp-group': 'wss-dsp-group-inspector',
  'virtual-mic': 'wss-virtual-mic-inspector',
  'status-banner': 'sbus-status-banner',
};

const DEFAULT_LOADERS: WssLazyLoaderMap = {
  'session-runtime': () => import('./wss-session-runtime.js'),
  'embed-runtime': () => import('../embed/wss-embed-controller.js'),
  'start-picker': () => import('../features/start/wss-start-picker.js'),
  'conflict-dialog': () => import('stagebus/define/sbus-session-conflict-dialog'),
  'event-speakers': () => import('../features/event-speakers/event-speakers-panel.js'),
  'speaker-card': () => import('../features/speaker-card/wss-speaker-card-view.js'),
  'speaker-library': () => import('../features/speaker-library/speaker-library-modal.js'),
  'help-modal': async () => {
    const [, helpContent] = await Promise.all([
      import('stagebus/define/sbus-help-modal'),
      import('../shared/help-content.js'),
    ]);
    return helpContent;
  },
  'chart-panel': () => import('../features/charts/chart-panel.js'),
  'dsp-group': () => import('../features/inspectors/dsp-group/dsp-group-inspector.js'),
  'virtual-mic': () => import('../features/inspectors/virtual-mic/virtual-mic-inspector.js'),
  'status-banner': async () => {
    const [, view] = await Promise.all([
      import('stagebus/define/sbus-status-banner'),
      import('./status-banners-view.js'),
    ]);
    return view;
  },
};

let activeLoaders: WssLazyLoaderMap = { ...DEFAULT_LOADERS };
let retryOverride: LazyLoadRetryOptions | undefined;

/**
 * Stable delegating loader map passed to `LazyElementController` so unit tests
 * can swap individual loaders without double-wrapping `loadOnce`.
 */
export const WSS_LAZY_LOADERS: Readonly<WssLazyLoaderMap> = {
  'session-runtime': () => activeLoaders['session-runtime'](),
  'embed-runtime': () => activeLoaders['embed-runtime'](),
  'start-picker': () => activeLoaders['start-picker'](),
  'conflict-dialog': () => activeLoaders['conflict-dialog'](),
  'event-speakers': () => activeLoaders['event-speakers'](),
  'speaker-card': () => activeLoaders['speaker-card'](),
  'speaker-library': () => activeLoaders['speaker-library'](),
  'help-modal': () => activeLoaders['help-modal'](),
  'chart-panel': () => activeLoaders['chart-panel'](),
  'dsp-group': () => activeLoaders['dsp-group'](),
  'virtual-mic': () => activeLoaders['virtual-mic'](),
  'status-banner': () => activeLoaders['status-banner'](),
};

/** Returns current retry options (overridable in unit tests for zero-delay rejection tests). */
export function getLazyFeatureRetryOptions(): LazyLoadRetryOptions | undefined {
  return retryOverride;
}

/**
 * Loads a lazy feature or runtime module via `loadOnce`, sharing state and test overrides
 * with `LazyElementController`.
 */
export function loadLazyFeatureModule<T = unknown>(key: WssLazyFeatureKey): Promise<T> {
  const expectedTag = WSS_LAZY_TAGS[key];
  return loadOnce(key, WSS_LAZY_LOADERS[key], {
    ...retryOverride,
    ...(expectedTag ? { expectedTag } : {}),
    origin: 'ensure',
  }) as Promise<T>;
}

/** Overrides lazy feature loaders/retry options in unit tests and resets cache. */
export function setLazyFeatureLoadersForTests(
  overrides?: Partial<WssLazyLoaderMap>,
  retry?: LazyLoadRetryOptions,
): void {
  clearLazyLoadEntry('embed-doc-switcher');
  for (const key of Object.keys(DEFAULT_LOADERS)) {
    clearLazyLoadEntry(key);
  }
  activeLoaders = { ...DEFAULT_LOADERS, ...overrides };
  retryOverride = retry;
}

/** Lazily loads `stagebus/ui/embed-doc-switcher`, embedded view template, and embedded topbar CSS in `?embed=1` mode. */
export function loadEmbedDocSwitcherModule(): Promise<EmbedDocSwitcherModule> {
  return loadOnce('embed-doc-switcher', () => import('../features/topbar/embed-topbar-view.js'), {
    ...retryOverride,
    origin: 'ensure',
  });
}
