// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import { LAZY_LOAD_FALLBACK_MESSAGE } from 'stagebus/ui/lazy-load';
import './app-shell.js';
import type { WebSpeakerSimApp } from './app-shell.js';
import { setLazyFeatureLoadersForTests } from './lazy-features.js';

describe('<web-speaker-sim-app> lifecycle, toast, and lazy modal gating (happy-dom)', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    localStorage.clear();
    window.history.replaceState(null, '', '/');
    setLazyFeatureLoadersForTests();
    vi.restoreAllMocks();
  });

  it('synchronously boots the default club-cardioid-pa preset without an empty-scene flash', async () => {
    const app = document.createElement('web-speaker-sim-app') as WebSpeakerSimApp;
    expect(app.store.scene.id).toBe('club-cardioid-pa');

    document.body.appendChild(app);
    await app.updateComplete;
    expect(app.store.scene.id).toBe('club-cardioid-pa');
    expect(app.simController).not.toBeNull();
  });

  it('mounts with lazy modals unmounted until opened and spawns a fresh SimulationController on reconnect', async () => {
    const app = document.createElement('web-speaker-sim-app') as WebSpeakerSimApp;
    document.body.appendChild(app);
    await app.updateComplete;

    await vi.waitFor(() => {
      expect(app.simController).not.toBeNull();
    });
    await app.updateComplete;

    // Lazy modals must not exist in shadow DOM before being triggered
    expect(app.renderRoot.querySelector('wss-speaker-library-modal')).toBeNull();
    expect(app.renderRoot.querySelector('wss-projects-modal')).toBeNull();
    expect(app.renderRoot.querySelector('sbus-help-modal')).toBeNull();

    // ToastController updates <sbus-toast>
    app.toast.show('Ready check', 'success');
    await app.updateComplete;
    const toast = app.renderRoot.querySelector('sbus-toast') as HTMLElement & { message: string };
    expect(toast).not.toBeNull();
    expect(toast.message).toBe('Ready check');

    // Trigger lazy speaker library via keyboard shortcut 'l'
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'l' }));
    await vi.waitFor(
      async () => {
        await app.updateComplete;
        expect(app.renderRoot.querySelector('wss-speaker-library-modal')).not.toBeNull();
      },
      { timeout: 4000 },
    );

    // Disconnect clears simController; reconnect spawns a fresh live controller
    const firstController = app.simController;
    document.body.removeChild(app);
    expect(app.simController).toBeNull();

    document.body.appendChild(app);
    await app.updateComplete;
    expect(app.simController).not.toBeNull();
    expect(app.simController).not.toBe(firstController);
  });

  it('does not record empty-scene into undo history when handleSelectPreset runs before lazy URL preset boot completes', async () => {
    window.history.replaceState(null, '', '?preset=festival-endfire-delays');
    const app = document.createElement('web-speaker-sim-app') as WebSpeakerSimApp;
    document.body.appendChild(app);

    // Immediately after connect (before async lazy preset boot resolves), scene is still empty-scene
    expect(app.store.scene.id).toBe('empty-scene');
    await (
      app as unknown as { handleSelectPreset: (id: string) => Promise<void> }
    ).handleSelectPreset('theater-raked-balcony');
    await app.updateComplete;

    expect(app.store.scene.id).toBe('theater-raked-balcony');
    expect(app.store.canUndo).toBe(false);
    app.store.undo();
    expect(app.store.scene.id).toBe('theater-raked-balcony');
  });

  it('renders fallback UI with Retry recovery and prevents retry storms when lazy modal/chart/inspector loaders reject', async () => {
    let failModals = true;
    let failCharts = true;
    let failDsp = true;

    const speakerLoader = vi.fn(async () => {
      if (failModals) throw new Error('modal chunk missing');
      return import('../features/speaker-library/speaker-library-modal.js');
    });
    const chartLoader = vi.fn(async () => {
      if (failCharts) throw new Error('chart chunk missing');
      return import('../features/charts/chart-panel.js');
    });
    const dspLoader = vi.fn(async () => {
      if (failDsp) throw new Error('dsp chunk missing');
      return import('../features/inspectors/dsp-group/dsp-group-inspector.js');
    });

    setLazyFeatureLoadersForTests(
      {
        'speaker-library': speakerLoader,
        'chart-panel': chartLoader,
        'dsp-group': dspLoader,
      },
      { maxRetries: 0, baseDelayMs: 0 },
    );

    const app = document.createElement('web-speaker-sim-app') as WebSpeakerSimApp;
    document.body.appendChild(app);
    await app.updateComplete;

    // Trigger chart drawer load failure + Retry recovery
    await app.whenChartsReady();
    await app.updateComplete;
    const chartErr = app.renderRoot.querySelector('[data-testid="chart-panel-error"]');
    expect(chartErr).not.toBeNull();
    expect(chartErr?.textContent).toContain(LAZY_LOAD_FALLBACK_MESSAGE);

    failCharts = false;
    const chartRetryBtn = app.renderRoot.querySelector<HTMLButtonElement>(
      '[data-testid="chart-panel-error"] [data-testid="lazy-retry-btn"]',
    );
    chartRetryBtn?.click();
    await vi.waitFor(async () => {
      await app.updateComplete;
      expect(app.renderRoot.querySelector('wss-chart-panel')).not.toBeNull();
    });

    // Trigger DSP group inspector load failure without retry storms on subsequent store updates
    app.store.view.setSelection({ kind: 'dsp-group', id: app.store.scene.dspGroups[0].id });
    await vi.waitFor(async () => {
      await app.updateComplete;
      expect(
        app.renderRoot.querySelector('[data-testid="inspector-dsp-group-error"]'),
      ).not.toBeNull();
    });
    expect(dspLoader).toHaveBeenCalledTimes(1);
    app.store.view.setSelection({ kind: 'dsp-group', id: app.store.scene.dspGroups[1].id });
    await app.updateComplete;
    expect(dspLoader).toHaveBeenCalledTimes(1);

    // Retry DSP group inspector recovers
    failDsp = false;
    const dspRetryBtn = app.renderRoot.querySelector<HTMLButtonElement>(
      '[data-testid="inspector-dsp-group-error"] [data-testid="lazy-retry-btn"]',
    );
    dspRetryBtn?.click();
    await vi.waitFor(async () => {
      await app.updateComplete;
      expect(app.renderRoot.querySelector('wss-dsp-group-inspector')).not.toBeNull();
    });

    // Trigger speaker library modal load failure + Retry recovery
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'l' }));
    await vi.waitFor(async () => {
      await app.updateComplete;
      expect(app.renderRoot.querySelector('[data-testid="speaker-library-error"]')).not.toBeNull();
    });

    failModals = false;
    const modalRetryBtn = app.renderRoot.querySelector<HTMLButtonElement>(
      '[data-testid="speaker-library-error"] [data-testid="lazy-retry-btn"]',
    );
    modalRetryBtn?.click();
    await vi.waitFor(async () => {
      await app.updateComplete;
      expect(app.renderRoot.querySelector('wss-speaker-library-modal')).not.toBeNull();
    });
  });

  it('handles vite:preloadError by preventing default and marking updateReady on topbar', async () => {
    const app = document.createElement('web-speaker-sim-app') as WebSpeakerSimApp;
    document.body.appendChild(app);
    await app.updateComplete;

    const preloadEv = new CustomEvent('vite:preloadError', { cancelable: true });
    window.dispatchEvent(preloadEv);
    expect(preloadEv.defaultPrevented).toBe(true);

    await app.updateComplete;
    const topbar = app.renderRoot.querySelector('wss-topbar');
    const helpBtn = topbar?.shadowRoot?.querySelector('[data-testid="btn-help"]');
    expect(helpBtn?.getAttribute('data-update-ready')).toBe('true');
  });
});
