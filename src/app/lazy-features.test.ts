// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import { getLazyLoadState } from 'stagebus/ui/lazy-load';
import {
  loadChartPanel,
  loadDspGroupInspector,
  loadHelpModal,
  loadProjectsModal,
  loadSpeakerLibraryModal,
  prefetchChartPanel,
  prefetchProjectsModal,
  prefetchSpeakerLibraryModal,
  setLazyFeatureLoadersForTests,
} from './lazy-features.js';

describe('lazy-features (stagebus/ui/lazy-load)', () => {
  afterEach(() => {
    setLazyFeatureLoadersForTests();
    vi.restoreAllMocks();
  });

  it('retries rejecting loaders with backoff, enters error state, and recovers on subsequent call', async () => {
    let fail = true;
    const loader = vi.fn(async () => {
      if (fail) throw new Error('chunk 404');
      return { loaded: true };
    });

    setLazyFeatureLoadersForTests({ 'speaker-library': loader }, { maxRetries: 1, baseDelayMs: 0 });

    await expect(loadSpeakerLibraryModal()).rejects.toThrow('chunk 404');
    expect(loader).toHaveBeenCalledTimes(2);
    expect(getLazyLoadState('speaker-library').status).toBe('error');

    fail = false;
    await expect(loadSpeakerLibraryModal()).resolves.toEqual({ loaded: true });
    expect(loader).toHaveBeenCalledTimes(3);
    expect(getLazyLoadState('speaker-library').status).toBe('loaded');
  });

  it('swallows rejecting prefetch calls across speaker-library, projects, and charts without unhandled rejections', async () => {
    const failing = vi.fn(async () => {
      throw new Error('offline chunk');
    });
    setLazyFeatureLoadersForTests(
      {
        'speaker-library': failing,
        'projects-modal': failing,
        'chart-panel': failing,
        'help-modal': failing,
        'dsp-group': failing,
      },
      { maxRetries: 0, baseDelayMs: 0 },
    );

    prefetchSpeakerLibraryModal();
    prefetchProjectsModal();
    prefetchChartPanel();

    await expect(loadProjectsModal()).rejects.toThrow('offline chunk');
    await expect(loadHelpModal()).rejects.toThrow('offline chunk');
    await expect(loadChartPanel()).rejects.toThrow('offline chunk');
    await expect(loadDspGroupInspector()).rejects.toThrow('offline chunk');
  });
});
