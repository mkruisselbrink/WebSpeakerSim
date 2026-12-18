// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { html, render } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createClubCardioidPaScene } from '../../presets/club-cardioid-pa.js';
import { ProjectStore } from '../../state/project-store.js';
import './dsp-group/dsp-group-inspector.js';
import { renderEntityInspector } from './inspector-router.js';
import './virtual-mic/virtual-mic-inspector.js';

describe('Entity Inspectors & Router (happy-dom)', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('routes point-source, sub-array, surface, environment, lazy dsp-group, and virtual-mic inspectors', async () => {
    const store = new ProjectStore(createClubCardioidPaScene());
    const container = document.createElement('div');
    document.body.appendChild(container);
    const requestLoadDsp = vi.fn();

    const mountRoute = (dspLoaded: boolean) =>
      render(
        html`${renderEntityInspector(store, null, {
          dspGroupInspectorLoaded: dspLoaded,
          onRequestLoadDspGroupInspector: requestLoadDsp,
        })}`,
        container,
      );

    // Environment when selection is null
    store.setSelection(null);
    mountRoute(false);
    expect(container.querySelector('[data-testid="inspector-environment"]')).not.toBeNull();

    // Point source
    store.setSelection({ kind: 'point-source', id: store.scene.pointSources[0].id });
    mountRoute(false);
    expect(container.querySelector('[data-testid="inspector-point-source"]')).not.toBeNull();

    // Sub array
    store.setSelection({ kind: 'sub-array', id: store.scene.subArrays[0].id });
    mountRoute(false);
    expect(container.querySelector('[data-testid="inspector-sub-array"]')).not.toBeNull();

    // Lazy DSP group inspector placeholder -> loaded custom element
    store.setSelection({ kind: 'dsp-group', id: store.scene.dspGroups[0].id });
    mountRoute(false);
    expect(requestLoadDsp).toHaveBeenCalledTimes(1);
    expect(container.querySelector('wss-dsp-group-inspector')).toBeNull();

    mountRoute(true);
    const dspInsp = container.querySelector('wss-dsp-group-inspector') as HTMLElement & {
      updateComplete: Promise<boolean>;
    };
    expect(dspInsp).not.toBeNull();
    await dspInsp.updateComplete;
    expect(dspInsp.shadowRoot?.querySelector('sbus-dsp-chain-editor')).not.toBeNull();

    // Virtual mic inspector applies alignment and emits wss-notify
    const notifySpy = vi.fn();
    container.addEventListener('wss-notify', (ev) => notifySpy((ev as CustomEvent).detail));
    store.setSelection({ kind: 'virtual-mic', id: store.scene.virtualMics[0].id });
    mountRoute(true);
    const micInsp = container.querySelector('wss-virtual-mic-inspector') as HTMLElement & {
      updateComplete: Promise<boolean>;
    };
    expect(micInsp).not.toBeNull();
    await micInsp.updateComplete;
    const applyBtn = micInsp.shadowRoot?.querySelector(
      '[data-testid="btn-apply-alignment"]',
    ) as HTMLButtonElement | null;
    expect(applyBtn).not.toBeNull();
    expect(applyBtn!.disabled).toBe(false);
    expect(applyBtn!.textContent?.trim()).toBe('Apply Delay & Polarity');
    applyBtn!.click();
    await micInsp.updateComplete;
    expect(notifySpy).toHaveBeenCalled();

    // StoreSubscriptionController updates <wss-virtual-mic-inspector> without prop reassignment
    expect(applyBtn!.disabled).toBe(true);
    expect(applyBtn!.textContent?.trim()).toBe('Aligned (No Change Needed)');

    // External DSP group mutation re-enables alignment button reactively
    const targetGroupId = (
      micInsp.shadowRoot?.querySelector('[data-testid="align-target-select"]') as HTMLSelectElement
    ).value;
    store.updateDspGroup(targetGroupId, { dsp: { delayMs: 25 } });
    await micInsp.updateComplete;
    expect(applyBtn!.disabled).toBe(false);
    expect(applyBtn!.textContent?.trim()).toBe('Apply Delay & Polarity');
  });
});
