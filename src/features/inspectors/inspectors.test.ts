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
    const mountRoute = (dspLoaded: boolean) =>
      render(
        html`${renderEntityInspector(store, null, {
          dspGroupInspectorLoaded: dspLoaded,
        })}`,
        container,
      );

    // Environment when selection is null
    store.view.setSelection(null);
    mountRoute(false);
    expect(container.querySelector('[data-testid="inspector-environment"]')).not.toBeNull();

    // Point source
    store.view.setSelection({ kind: 'point-source', id: store.scene.pointSources[0].id });
    mountRoute(false);
    expect(container.querySelector('[data-testid="inspector-point-source"]')).not.toBeNull();

    // Sub array
    store.view.setSelection({ kind: 'sub-array', id: store.scene.subArrays[0].id });
    mountRoute(false);
    expect(container.querySelector('[data-testid="inspector-sub-array"]')).not.toBeNull();

    // Lazy DSP group inspector placeholder (distinct testid) -> loaded custom element
    store.view.setSelection({ kind: 'dsp-group', id: store.scene.dspGroups[0].id });
    mountRoute(false);
    expect(container.querySelector('[data-testid="inspector-dsp-group-loading"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="inspector-dsp-group"]')).toBeNull();
    expect(container.querySelector('wss-dsp-group-inspector')).toBeNull();

    mountRoute(true);
    const dspInsp = container.querySelector('wss-dsp-group-inspector') as HTMLElement & {
      updateComplete: Promise<boolean>;
    };
    expect(dspInsp).not.toBeNull();
    await dspInsp.updateComplete;
    expect(dspInsp.shadowRoot?.querySelector('sbus-dsp-chain-editor')).not.toBeNull();

    // Virtual mic inspector applies alignment in a single atomic Undo step and emits wss-notify
    const notifySpy = vi.fn();
    container.addEventListener('wss-notify', (ev) => notifySpy((ev as CustomEvent).detail));
    store.view.setSelection({ kind: 'virtual-mic', id: store.scene.virtualMics[0].id });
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
    const preAlignDelays = store.scene.dspGroups.map((g) => g.dsp.delayMs);
    applyBtn!.click();
    await micInsp.updateComplete;
    expect(notifySpy).toHaveBeenCalled();

    // Single undo reverts alignment completely
    expect(store.canUndo).toBe(true);
    store.undo();
    expect(store.scene.dspGroups.map((g) => g.dsp.delayMs)).toEqual(preAlignDelays);
    expect(store.canUndo).toBe(false);
    store.redo();
    await micInsp.updateComplete;

    // StoreSubscriptionController updates <wss-virtual-mic-inspector> without prop reassignment
    expect(applyBtn!.disabled).toBe(true);
    expect(applyBtn!.textContent?.trim()).toBe('Aligned (No Change Needed)');

    // External DSP group mutation re-enables alignment button reactively
    const targetGroupId = (
      micInsp.shadowRoot?.querySelector('[data-testid="align-target-select"]') as HTMLSelectElement
    ).value;
    store.entities.updateDspGroup(targetGroupId, { dsp: { delayMs: 25 } });
    await micInsp.updateComplete;
    expect(applyBtn!.disabled).toBe(false);
    expect(applyBtn!.textContent?.trim()).toBe('Apply Delay & Polarity');
  });

  it('preserves virtual-mic alignment selections when switching to another entity and back', async () => {
    const store = new ProjectStore(createClubCardioidPaScene());
    const container = document.createElement('div');
    document.body.appendChild(container);

    const mountRoute = () =>
      render(
        html`${renderEntityInspector(store, null, { dspGroupInspectorLoaded: true })}`,
        container,
      );

    store.view.setSelection({ kind: 'virtual-mic', id: store.scene.virtualMics[0].id });
    mountRoute();
    const micInsp1 = container.querySelector('wss-virtual-mic-inspector') as HTMLElement & {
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

    refSel.value = 'grp-fills';
    refSel.dispatchEvent(new Event('change'));
    tgtSel.value = 'grp-mains';
    tgtSel.dispatchEvent(new Event('change'));
    freqInput.value = '125';
    freqInput.dispatchEvent(new Event('input'));
    await micInsp1.updateComplete;

    // Switch away to a point source (unmounts <wss-virtual-mic-inspector>)
    store.view.setSelection({ kind: 'point-source', id: store.scene.pointSources[0].id });
    mountRoute();
    expect(container.querySelector('wss-virtual-mic-inspector')).toBeNull();

    // Switch back to virtual mic -> alignment state is preserved via store
    store.view.setSelection({ kind: 'virtual-mic', id: store.scene.virtualMics[0].id });
    mountRoute();
    const micInsp2 = container.querySelector('wss-virtual-mic-inspector') as HTMLElement & {
      updateComplete: Promise<boolean>;
    };
    await micInsp2.updateComplete;

    expect(
      (micInsp2.shadowRoot?.querySelector('[data-testid="align-ref-select"]') as HTMLSelectElement)
        .value,
    ).toBe('grp-fills');
    expect(
      (
        micInsp2.shadowRoot?.querySelector(
          '[data-testid="align-target-select"]',
        ) as HTMLSelectElement
      ).value,
    ).toBe('grp-mains');
    expect((micInsp2.shadowRoot?.querySelector('#align-freq-hz') as HTMLInputElement).value).toBe(
      '125',
    );

    // Selecting the 3rd DSP group ('grp-subs') updates ?selected attribute on the matching <option>
    const refSel2 = micInsp2.shadowRoot?.querySelector(
      '[data-testid="align-ref-select"]',
    ) as HTMLSelectElement;
    refSel2.value = 'grp-subs';
    refSel2.dispatchEvent(new Event('change'));
    await micInsp2.updateComplete;
    expect(
      Array.from(refSel2.options)
        .filter((o) => o.hasAttribute('selected'))
        .map((o) => o.value),
    ).toEqual(['grp-subs']);
  });
});
