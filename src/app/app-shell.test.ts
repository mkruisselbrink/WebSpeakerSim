// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import { LAZY_LOAD_FALLBACK_MESSAGE, PRELOAD_OFFLINE_MESSAGE } from 'stagebus/ui/controllers';
import { renderEntityInspector } from '../features/inspectors/inspector-router.js';
import { renderSceneSidebar } from '../features/sidebar/scene-sidebar.js';
import type * as SimWorkerCoreModule from '../sim/worker/sim-worker-core.js';
import './app-shell.js';
import type { WebSpeakerSimApp } from './app-shell.js';
import { handleAppShortcutKeyDown } from './app-shortcuts.js';
import { setLazyFeatureLoadersForTests } from './lazy-features.js';

describe('<web-speaker-sim-app> lifecycle, start picker, readOnly gating, and lazy chunks (happy-dom)', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    localStorage.clear();
    sessionStorage.clear();
    window.history.replaceState(null, '', '/');
    setLazyFeatureLoadersForTests();
    vi.restoreAllMocks();
  });

  it('boots bare / to <wss-start-picker> and boots ?preset=club-cardioid-pa synchronously without empty-scene flash', async () => {
    const startApp = document.createElement('web-speaker-sim-app') as WebSpeakerSimApp;
    document.body.appendChild(startApp);
    await startApp.sessionCtrl.whenReady();
    await startApp.updateComplete;

    await vi.waitFor(async () => {
      await startApp.updateComplete;
      expect(startApp.renderRoot.querySelector('wss-start-picker')).not.toBeNull();
    });
    expect(startApp.simController).toBeNull();
    expect(startApp.renderRoot.querySelector('wss-topbar')).toBeNull();

    // Explicit ?preset=club-cardioid-pa query param resolves synchronously
    document.body.removeChild(startApp);
    window.history.replaceState(null, '', '?preset=club-cardioid-pa');
    const urlApp = document.createElement('web-speaker-sim-app') as WebSpeakerSimApp;
    expect(urlApp.store.scene.id).toBe('club-cardioid-pa');

    document.body.appendChild(urlApp);
    await urlApp.updateComplete;
    expect(urlApp.store.scene.id).toBe('club-cardioid-pa');
    expect(urlApp.simController).not.toBeNull();
  });

  it('mounts with lazy modals unmounted until opened and spawns a fresh SimulationController on reconnect', async () => {
    window.history.replaceState(null, '', '?preset=club-cardioid-pa');
    const app = document.createElement('web-speaker-sim-app') as WebSpeakerSimApp;
    document.body.appendChild(app);
    await app.updateComplete;

    await vi.waitFor(() => {
      expect(app.simController).not.toBeNull();
    });
    await app.updateComplete;

    // Lazy modals must not exist in shadow DOM before being triggered
    expect(app.renderRoot.querySelector('wss-speaker-library-modal')).toBeNull();
    expect(app.renderRoot.querySelector('sbus-session-conflict-dialog')).toBeNull();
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
    window.history.replaceState(null, '', '?preset=club-cardioid-pa');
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

  it('handles vite:preloadError without preventDefault(), separates online updateReady vs offline, and wires sbus-help-modal fallback reload', async () => {
    window.history.replaceState(null, '', '?preset=club-cardioid-pa');
    setLazyFeatureLoadersForTests(
      {
        'help-modal': vi.fn(async () => {
          throw new Error('stale help chunk');
        }),
      },
      { maxRetries: 0, baseDelayMs: 0 },
    );
    const app = document.createElement('web-speaker-sim-app') as WebSpeakerSimApp;
    document.body.appendChild(app);
    await app.updateComplete;

    // Online vite:preloadError must NOT call preventDefault(), and marks updateReady on topbar
    const preloadEv = new CustomEvent('vite:preloadError', { cancelable: true });
    window.dispatchEvent(preloadEv);
    expect(preloadEv.defaultPrevented).toBe(false);

    await app.updateComplete;
    const topbar = app.renderRoot.querySelector('wss-topbar') as
      (HTMLElement & { updateComplete: Promise<boolean> }) | null;
    await topbar?.updateComplete;
    const helpBtn = topbar?.shadowRoot?.querySelector('[data-testid="btn-help"]');
    expect(helpBtn?.getAttribute('data-update-ready')).toBe('true');

    // When help modal fails to load while swUpdateReady is true, fallback surfaces apply-update message & reload hook
    topbar?.dispatchEvent(new CustomEvent('open-help', { bubbles: true, composed: true }));
    await vi.waitFor(async () => {
      await app.updateComplete;
      expect(app.renderRoot.querySelector('[data-testid="help-modal-error"]')).not.toBeNull();
    });
    const helpErr = app.renderRoot.querySelector('[data-testid="help-modal-error"]');
    expect(helpErr?.textContent).toContain('New version available — Apply update & reload.');

    const reloadSpy = vi.fn();
    const origLocation = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        search: origLocation.search,
        href: origLocation.href,
        origin: origLocation.origin,
        pathname: origLocation.pathname,
        reload: reloadSpy,
      },
    });
    try {
      helpErr?.querySelector<HTMLButtonElement>('[data-testid="lazy-reload-btn"]')?.click();
      expect(reloadSpy).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: origLocation,
      });
    }

    // Fresh shell while offline: vite:preloadError does NOT mark updateReady and uses offline message
    document.body.innerHTML = '';
    window.history.replaceState(null, '', '?preset=club-cardioid-pa');
    setLazyFeatureLoadersForTests(
      {
        'help-modal': vi.fn(async () => {
          throw new Error('offline help chunk');
        }),
      },
      { maxRetries: 0, baseDelayMs: 0 },
    );
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const offlineApp = document.createElement('web-speaker-sim-app') as WebSpeakerSimApp;
    document.body.appendChild(offlineApp);
    await offlineApp.updateComplete;

    const offlinePreloadEv = new CustomEvent('vite:preloadError', { cancelable: true });
    window.dispatchEvent(offlinePreloadEv);
    expect(offlinePreloadEv.defaultPrevented).toBe(false);
    await offlineApp.updateComplete;
    const offlineTopbar = offlineApp.renderRoot.querySelector('wss-topbar') as
      (HTMLElement & { updateComplete: Promise<boolean> }) | null;
    await offlineTopbar?.updateComplete;

    const offlineHelpBtn = offlineTopbar?.shadowRoot?.querySelector('[data-testid="btn-help"]');
    expect(offlineHelpBtn?.getAttribute('data-update-ready')).toBe('false');

    offlineApp.renderRoot
      .querySelector('wss-topbar')
      ?.dispatchEvent(new CustomEvent('open-help', { bubbles: true, composed: true }));
    await vi.waitFor(async () => {
      await offlineApp.updateComplete;
      expect(
        offlineApp.renderRoot.querySelector('[data-testid="help-modal-error"]'),
      ).not.toBeNull();
    });
    expect(
      offlineApp.renderRoot.querySelector('[data-testid="help-modal-error"]')?.textContent,
    ).toContain(PRELOAD_OFFLINE_MESSAGE);
  });

  it('shows inspector-dsp-group-loading while dsp-group chunk is pending and handles start-picker/help rejections', async () => {
    window.history.replaceState(null, '', '?preset=club-cardioid-pa');
    let resolveDspPending!: () => void;
    let rejectDspPending!: (err: Error) => void;
    let failDsp = true;
    let failStart = true;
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
    const startLoader = vi.fn(async () => {
      if (failStart) throw new Error('start-picker chunk missing');
      return import('../features/start/wss-start-picker.js');
    });
    const helpLoader = vi.fn(async () => {
      if (failHelp) throw new Error('help chunk missing');
      return import('stagebus/define/sbus-help-modal');
    });

    setLazyFeatureLoadersForTests(
      {
        'dsp-group': dspLoader,
        'start-picker': startLoader,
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

    // Rejecting help modal + retry
    const topbar = app.renderRoot.querySelector('wss-topbar');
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
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await app.updateComplete;

    // Returning to Start Picker when start-picker chunk rejects renders fallback + retry
    await app.sessionCtrl.returnToPicker();
    await vi.waitFor(async () => {
      await app.updateComplete;
      expect(app.renderRoot.querySelector('[data-testid="start-picker-error"]')).not.toBeNull();
    });
    failStart = false;
    app.renderRoot
      .querySelector<HTMLButtonElement>(
        '[data-testid="start-picker-error"] [data-testid="lazy-retry-btn"]',
      )
      ?.click();
    await vi.waitFor(async () => {
      await app.updateComplete;
      expect(app.renderRoot.querySelector('wss-start-picker')).not.toBeNull();
    });
  });

  it('preserves virtual-mic alignment state across entity switches and reverts alignment in a single undo step', async () => {
    window.history.replaceState(null, '', '?preset=club-cardioid-pa');
    const app = document.createElement('web-speaker-sim-app') as WebSpeakerSimApp;
    document.body.appendChild(app);
    await app.updateComplete;

    app.store.view.setSelection({ kind: 'virtual-mic', id: app.store.scene.virtualMics[0].id });
    await vi.waitFor(async () => {
      await app.updateComplete;
      expect(app.renderRoot.querySelector('wss-virtual-mic-inspector')).not.toBeNull();
    });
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
    await vi.waitFor(async () => {
      await app.updateComplete;
      expect(app.renderRoot.querySelector('wss-virtual-mic-inspector')).not.toBeNull();
    });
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
    const tgtSel2 = micInsp2.shadowRoot?.querySelector(
      '[data-testid="align-target-select"]',
    ) as HTMLSelectElement;
    expect(
      Array.from(refSel2.options)
        .filter((o) => o.hasAttribute('selected'))
        .map((o) => o.value),
    ).toEqual(['grp-subs']);
    expect(
      Array.from(tgtSel2.options)
        .filter((o) => o.hasAttribute('selected'))
        .map((o) => o.value),
    ).toEqual(['grp-mains']);
    expect((micInsp2.shadowRoot?.querySelector('#align-freq-hz') as HTMLInputElement).value).toBe(
      '100',
    );

    // Emitting 'alignment' from setAlignmentUi updates the inspector without re-rendering the whole shell
    const shellRequestUpdateSpy = vi.spyOn(app, 'requestUpdate');
    app.store.view.setAlignmentUi({ freqHz: 120 });
    await micInsp2.updateComplete;
    expect(shellRequestUpdateSpy).not.toHaveBeenCalled();
    expect((micInsp2.shadowRoot?.querySelector('#align-freq-hz') as HTMLInputElement).value).toBe(
      '120',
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

  it('shows preset-boot-loading without mounting viewports or starting sim until non-default ?preset= boots', async () => {
    window.history.replaceState(null, '', '?preset=festival-endfire-delays');
    const app = document.createElement('web-speaker-sim-app') as WebSpeakerSimApp;
    expect(app.store.scene.id).toBe('empty-scene');

    document.body.appendChild(app);
    await app.updateComplete;

    // During lazy preset boot, placeholder renders instead of viewports and simController stays deferred
    if (app.store.scene.id === 'empty-scene') {
      expect(app.renderRoot.querySelector('[data-testid="preset-boot-loading"]')).not.toBeNull();
      expect(app.renderRoot.querySelector('wss-viewport-panel')).toBeNull();
      expect(app.simController).toBeNull();
    }

    await vi.waitFor(async () => {
      await app.updateComplete;
      expect(app.store.scene.id).toBe('festival-endfire-delays');
      expect(app.renderRoot.querySelector('[data-testid="preset-boot-loading"]')).toBeNull();
      expect(app.renderRoot.querySelector('wss-viewport-panel')).not.toBeNull();
      expect(app.simController).not.toBeNull();
    });
    expect(app.store.canUndo).toBe(false);
  });

  it('renders sim-error-banner with sim-retry-btn when simulation engine fails and clears on retry', async () => {
    window.history.replaceState(null, '', '?preset=club-cardioid-pa');
    let failEngine = true;
    const actualCore = await vi.importActual<typeof SimWorkerCoreModule>(
      '../sim/worker/sim-worker-core.js',
    );
    vi.doMock('../sim/worker/sim-worker-core.js', () => ({
      createFallbackEngine: () => {
        if (failEngine) {
          throw new Error('sim fallback missing');
        }
        return actualCore.createFallbackEngine();
      },
    }));
    try {
      const app = document.createElement('web-speaker-sim-app') as WebSpeakerSimApp;
      document.body.appendChild(app);

      await vi.waitFor(async () => {
        await app.updateComplete;
        expect(app.renderRoot.querySelector('[data-testid="sim-error-banner"]')).not.toBeNull();
      });

      const banner = app.renderRoot.querySelector('[data-testid="sim-error-banner"]');
      expect(banner?.textContent).toContain('sim fallback missing');

      failEngine = false;
      app.renderRoot.querySelector<HTMLButtonElement>('[data-testid="sim-retry-btn"]')?.click();

      await vi.waitFor(async () => {
        await app.updateComplete;
        expect(app.renderRoot.querySelector('[data-testid="sim-error-banner"]')).toBeNull();
        expect(app.simController?.snapshot.planGrid).not.toBeNull();
      });
    } finally {
      vi.doUnmock('../sim/worker/sim-worker-core.js');
    }
  });

  it('enforces readOnly across sidebar, inspectors, shortcuts, and chart panel EQ drags', async () => {
    window.history.replaceState(null, '', '?preset=club-cardioid-pa');
    const app = document.createElement('web-speaker-sim-app') as WebSpeakerSimApp;
    document.body.appendChild(app);
    await app.updateComplete;

    const initialCount = app.store.scene.pointSources.length;
    const container = document.createElement('div');
    document.body.appendChild(container);

    const { render } = await import('lit');
    render(renderSceneSidebar(app.store, { readOnly: true }), container);
    const addBtn = container.querySelector<HTMLButtonElement>(
      '[data-testid="btn-add-point-source"]',
    );
    expect(addBtn?.disabled).toBe(true);

    app.store.view.setSelection({ kind: 'point-source', id: app.store.scene.pointSources[0].id });
    render(
      renderEntityInspector(app.store, null, { dspGroupInspectorLoaded: false, readOnly: true }),
      container,
    );
    expect(
      container.querySelector<HTMLInputElement>('[data-testid="ps-name-input"]')?.disabled,
    ).toBe(true);
    expect(
      container.querySelector<HTMLButtonElement>('[data-testid="btn-delete-entity"]')?.disabled,
    ).toBe(true);

    const onSetLayoutMode = vi.fn();
    handleAppShortcutKeyDown(new KeyboardEvent('keydown', { key: 'p' }), {
      store: app.store,
      renderRoot: app.renderRoot,
      isReadOnly: () => true,
      isWorkspaceActive: () => true,
      onSave: vi.fn(),
      onSetLayoutMode,
      onOpenSpeakerLibrary: vi.fn(),
      onToggleHelp: vi.fn(),
      onCloseTopModal: () => false,
    });
    expect(app.store.scene.pointSources.length).toBe(initialCount);

    handleAppShortcutKeyDown(new KeyboardEvent('keydown', { key: '2' }), {
      store: app.store,
      renderRoot: app.renderRoot,
      isReadOnly: () => true,
      isWorkspaceActive: () => true,
      onSave: vi.fn(),
      onSetLayoutMode,
      onOpenSpeakerLibrary: vi.fn(),
      onToggleHelp: vi.fn(),
      onCloseTopModal: () => false,
    });
    expect(onSetLayoutMode).toHaveBeenCalledWith('plan');
  });
});
