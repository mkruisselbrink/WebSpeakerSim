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

    // Explicit ?preset=club-cardioid-pa query param also resolves synchronously
    document.body.removeChild(app);
    window.history.replaceState(null, '', '?preset=club-cardioid-pa');
    const urlApp = document.createElement('web-speaker-sim-app') as WebSpeakerSimApp;
    expect(urlApp.store.scene.id).toBe('club-cardioid-pa');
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

  it('shows inspector-dsp-group-loading while dsp-group chunk is pending and handles projects/help modal rejections', async () => {
    let resolveDspPending!: () => void;
    let rejectDspPending!: (err: Error) => void;
    let failDsp = true;
    let failProjects = true;
    let failHelp = true;

    const dspLoader = vi.fn(
      () =>
        new Promise<unknown>((resolve, reject) => {
          resolveDspPending = () => {
            void import('../features/inspectors/dsp-group/dsp-group-inspector.js').then(resolve);
          };
          rejectDspPending = reject;
        }),
    );
    const projectsLoader = vi.fn(async () => {
      if (failProjects) throw new Error('projects chunk missing');
      return import('../features/projects/projects-modal.js');
    });
    const helpLoader = vi.fn(async () => {
      if (failHelp) throw new Error('help chunk missing');
      return import('stagebus/define/sbus-help-modal');
    });

    setLazyFeatureLoadersForTests(
      {
        'dsp-group': dspLoader,
        'projects-modal': projectsLoader,
        'help-modal': helpLoader,
      },
      { maxRetries: 0, baseDelayMs: 0 },
    );

    const app = document.createElement('web-speaker-sim-app') as WebSpeakerSimApp;
    document.body.appendChild(app);
    await app.updateComplete;

    // Pending DSP group load renders distinct loading placeholder (not inspector-dsp-group)
    app.store.view.setSelection({ kind: 'dsp-group', id: app.store.scene.dspGroups[0].id });
    await app.updateComplete;
    expect(
      app.renderRoot.querySelector('[data-testid="inspector-dsp-group-loading"]'),
    ).not.toBeNull();
    expect(app.renderRoot.querySelector('[data-testid="inspector-dsp-group"]')).toBeNull();

    // Rejecting DSP group load renders error fallback, retry restores loading then loaded
    if (failDsp) {
      rejectDspPending(new Error('dsp offline'));
    }
    await vi.waitFor(async () => {
      await app.updateComplete;
      expect(
        app.renderRoot.querySelector('[data-testid="inspector-dsp-group-error"]'),
      ).not.toBeNull();
    });

    failDsp = false;
    app.renderRoot
      .querySelector<HTMLButtonElement>(
        '[data-testid="inspector-dsp-group-error"] [data-testid="lazy-retry-btn"]',
      )
      ?.click();
    await app.updateComplete;
    expect(
      app.renderRoot.querySelector('[data-testid="inspector-dsp-group-loading"]'),
    ).not.toBeNull();
    resolveDspPending();
    await vi.waitFor(async () => {
      await app.updateComplete;
      expect(app.renderRoot.querySelector('wss-dsp-group-inspector')).not.toBeNull();
    });

    // Rejecting projects modal + retry
    const topbar = app.renderRoot.querySelector('wss-topbar');
    topbar?.dispatchEvent(new CustomEvent('open-projects', { bubbles: true, composed: true }));
    await vi.waitFor(async () => {
      await app.updateComplete;
      expect(app.renderRoot.querySelector('[data-testid="projects-modal-error"]')).not.toBeNull();
    });
    failProjects = false;
    app.renderRoot
      .querySelector<HTMLButtonElement>(
        '[data-testid="projects-modal-error"] [data-testid="lazy-retry-btn"]',
      )
      ?.click();
    await vi.waitFor(async () => {
      await app.updateComplete;
      expect(app.renderRoot.querySelector('wss-projects-modal')).not.toBeNull();
    });
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await app.updateComplete;

    // Rejecting help modal + retry
    topbar?.dispatchEvent(new CustomEvent('open-help', { bubbles: true, composed: true }));
    await vi.waitFor(async () => {
      await app.updateComplete;
      expect(app.renderRoot.querySelector('[data-testid="help-modal-error"]')).not.toBeNull();
    });
    failHelp = false;
    app.renderRoot
      .querySelector<HTMLButtonElement>(
        '[data-testid="help-modal-error"] [data-testid="lazy-retry-btn"]',
      )
      ?.click();
    await vi.waitFor(async () => {
      await app.updateComplete;
      expect(app.renderRoot.querySelector('sbus-help-modal')).not.toBeNull();
    });
  });

  it('preserves virtual-mic alignment state across entity switches and reverts alignment in a single undo step', async () => {
    const app = document.createElement('web-speaker-sim-app') as WebSpeakerSimApp;
    document.body.appendChild(app);
    await app.updateComplete;

    app.store.view.setSelection({ kind: 'virtual-mic', id: app.store.scene.virtualMics[0].id });
    await app.updateComplete;
    const micInsp1 = app.renderRoot.querySelector('wss-virtual-mic-inspector') as HTMLElement & {
      updateComplete: Promise<boolean>;
    };
    await micInsp1.updateComplete;

    const refSel = micInsp1.shadowRoot?.querySelector(
      '[data-testid="align-ref-select"]',
    ) as HTMLSelectElement;
    const tgtSel = micInsp1.shadowRoot?.querySelector(
      '[data-testid="align-target-select"]',
    ) as HTMLSelectElement;
    const freqInput = micInsp1.shadowRoot?.querySelector('#align-freq-hz') as HTMLInputElement;

    refSel.value = 'grp-subs';
    refSel.dispatchEvent(new Event('change'));
    tgtSel.value = 'grp-mains';
    tgtSel.dispatchEvent(new Event('change'));
    freqInput.value = '100';
    freqInput.dispatchEvent(new Event('input'));
    await micInsp1.updateComplete;
    expect(app.store.view.alignmentUi).toEqual({
      refGroupId: 'grp-subs',
      targetGroupId: 'grp-mains',
      freqHz: 100,
    });

    // Cycle through other entity types before returning to virtual-mic
    app.store.view.setSelection({ kind: 'point-source', id: app.store.scene.pointSources[0].id });
    await app.updateComplete;
    app.store.view.setSelection({ kind: 'sub-array', id: app.store.scene.subArrays[0].id });
    await app.updateComplete;
    app.store.view.setSelection({ kind: 'surface', id: app.store.scene.surfaces[0].id });
    await app.updateComplete;
    app.store.view.setSelection({ kind: 'environment' });
    await app.updateComplete;
    expect(app.renderRoot.querySelector('wss-virtual-mic-inspector')).toBeNull();

    app.store.view.setSelection({ kind: 'virtual-mic', id: app.store.scene.virtualMics[0].id });
    await app.updateComplete;
    const micInsp2 = app.renderRoot.querySelector('wss-virtual-mic-inspector') as HTMLElement & {
      updateComplete: Promise<boolean>;
    };
    await micInsp2.updateComplete;

    expect(app.store.view.alignmentUi).toEqual({
      refGroupId: 'grp-subs',
      targetGroupId: 'grp-mains',
      freqHz: 100,
    });
    const refSel2 = micInsp2.shadowRoot?.querySelector(
      '[data-testid="align-ref-select"]',
    ) as HTMLSelectElement;
    expect(refSel2.value).toBe('grp-subs');
    expect(
      (
        micInsp2.shadowRoot?.querySelector(
          '[data-testid="align-target-select"]',
        ) as HTMLSelectElement
      ).value,
    ).toBe('grp-mains');
    expect((micInsp2.shadowRoot?.querySelector('#align-freq-hz') as HTMLInputElement).value).toBe(
      '100',
    );

    // Apply alignment and verify single-step undo reverts both ref and target group delays
    const preDelays = app.store.scene.dspGroups.map((g) => g.dsp.delayMs);
    const applyBtn = micInsp2.shadowRoot?.querySelector(
      '[data-testid="btn-apply-alignment"]',
    ) as HTMLButtonElement;
    expect(applyBtn.disabled).toBe(false);
    applyBtn.click();
    await app.updateComplete;

    expect(app.store.scene.dspGroups.map((g) => g.dsp.delayMs)).not.toEqual(preDelays);
    expect(app.store.undo()).toBe(true);
    expect(app.store.scene.dspGroups.map((g) => g.dsp.delayMs)).toEqual(preDelays);
    expect(app.store.canUndo).toBe(false);
  });
});
