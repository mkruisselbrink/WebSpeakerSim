// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearLazyLoadEntry,
  getLazyLoadState,
  loadOnce,
  prefetchIdle,
  prefetchOnHover,
} from 'stagebus/ui/lazy-load';
import {
  WSS_LAZY_LOADERS,
  WSS_LAZY_TAGS,
  getLazyFeatureRetryOptions,
  loadLazyFeatureModule,
  setLazyFeatureLoadersForTests,
} from './lazy-features.js';

describe('lazy-features (stagebus/ui/lazy-load)', () => {
  afterEach(() => {
    setLazyFeatureLoadersForTests();
    vi.restoreAllMocks();
  });

  it('exposes stable delegating loaders and expected custom-element tags for all lazy chunks', () => {
    expect(WSS_LAZY_TAGS).toEqual({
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
    });
    expect(Object.keys(WSS_LAZY_LOADERS).sort()).toEqual(
      ['session-runtime', 'embed-runtime', ...Object.keys(WSS_LAZY_TAGS)].sort(),
    );
  });

  it('retries rejecting loaders with backoff, enters error state, and recovers on subsequent call', async () => {
    let fail = true;
    const loader = vi.fn(async () => {
      if (fail) throw new Error('chunk 404');
      return { loaded: true };
    });

    setLazyFeatureLoadersForTests({ 'speaker-library': loader }, { maxRetries: 1, baseDelayMs: 0 });
    const retry = getLazyFeatureRetryOptions();

    await expect(
      loadOnce('speaker-library', WSS_LAZY_LOADERS['speaker-library'], retry),
    ).rejects.toThrow('chunk 404');
    expect(loader).toHaveBeenCalledTimes(2);
    expect(getLazyLoadState('speaker-library').status).toBe('error');

    fail = false;
    await expect(
      loadOnce('speaker-library', WSS_LAZY_LOADERS['speaker-library'], retry),
    ).resolves.toEqual({ loaded: true });
    expect(loader).toHaveBeenCalledTimes(3);
    expect(getLazyLoadState('speaker-library').status).toBe('loaded');

    clearLazyLoadEntry('speaker-library');
    expect(getLazyLoadState('speaker-library').status).toBe('idle');
  });

  it('swallows rejecting prefetch calls without poisoning subsequent ensure loads', async () => {
    let failPrefetch = true;
    const failingThenRecovering = vi.fn(async () => {
      if (failPrefetch) throw new Error('offline chunk');
      return { recovered: true };
    });
    setLazyFeatureLoadersForTests(
      {
        'speaker-library': failingThenRecovering,
        'start-picker': failingThenRecovering,
        'chart-panel': failingThenRecovering,
        'help-modal': failingThenRecovering,
        'dsp-group': failingThenRecovering,
        'virtual-mic': failingThenRecovering,
        'status-banner': failingThenRecovering,
        'session-runtime': failingThenRecovering,
      },
      { maxRetries: 0, baseDelayMs: 0 },
    );
    const retry = getLazyFeatureRetryOptions();

    prefetchOnHover('speaker-library', WSS_LAZY_LOADERS['speaker-library'], retry);
    prefetchOnHover('start-picker', WSS_LAZY_LOADERS['start-picker'], retry);
    const cancelIdle = prefetchIdle('chart-panel', WSS_LAZY_LOADERS['chart-panel'], { retry });

    await vi.waitFor(() => {
      expect(failingThenRecovering).toHaveBeenCalledTimes(3);
    });
    cancelIdle();

    // Prefetch failures must NOT poison keys into sticky 'error' state
    expect(getLazyLoadState('speaker-library').status).toBe('idle');
    expect(getLazyLoadState('start-picker').status).toBe('idle');
    expect(getLazyLoadState('chart-panel').status).toBe('idle');

    // Subsequent user-initiated ensure loads succeed once network recovers
    failPrefetch = false;
    await expect(
      loadOnce('speaker-library', WSS_LAZY_LOADERS['speaker-library'], retry),
    ).resolves.toEqual({ recovered: true });
    await expect(
      loadOnce('start-picker', WSS_LAZY_LOADERS['start-picker'], retry),
    ).resolves.toEqual({ recovered: true });
    await expect(loadOnce('chart-panel', WSS_LAZY_LOADERS['chart-panel'], retry)).resolves.toEqual({
      recovered: true,
    });
    await expect(loadLazyFeatureModule('session-runtime')).resolves.toEqual({ recovered: true });

    // Ensure failures on remaining keys reject cleanly
    failPrefetch = true;
    await expect(loadOnce('help-modal', WSS_LAZY_LOADERS['help-modal'], retry)).rejects.toThrow(
      'offline chunk',
    );
    await expect(loadOnce('dsp-group', WSS_LAZY_LOADERS['dsp-group'], retry)).rejects.toThrow(
      'offline chunk',
    );
    await expect(loadOnce('virtual-mic', WSS_LAZY_LOADERS['virtual-mic'], retry)).rejects.toThrow(
      'offline chunk',
    );
    await expect(
      loadOnce('status-banner', WSS_LAZY_LOADERS['status-banner'], retry),
    ).rejects.toThrow('offline chunk');
  });
});
