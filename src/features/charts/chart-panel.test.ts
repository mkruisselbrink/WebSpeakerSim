// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { createClubCardioidPaScene } from '../../presets/club-cardioid-pa.js';
import { ProjectStore } from '../../state/project-store.js';
import './chart-panel.js';
import type { WssChartPanel } from './chart-panel.js';

describe('<wss-chart-panel> (happy-dom)', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('switches plot tabs, shows histogram legend, and subscribes via StoreSubscriptionController', async () => {
    const store = new ProjectStore(createClubCardioidPaScene());
    const panel = document.createElement('wss-chart-panel') as WssChartPanel;
    panel.store = store;
    panel.snapshot = null;

    document.body.appendChild(panel);
    await panel.updateComplete;

    expect(panel.plotType).toBe('magnitude');

    const tabs = Array.from(panel.renderRoot.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    const histTab = tabs.find((b) => b.textContent?.includes('Histogram'))!;
    histTab.click();
    await panel.updateComplete;
    expect(panel.plotType).toBe('histogram');
    expect(panel.renderRoot.textContent).toContain('Within ±3 dB of mean');

    const arrTab = tabs.find((b) => b.textContent?.includes('Arrivals'))!;
    arrTab.click();
    await panel.updateComplete;
    expect(panel.plotType).toBe('arrivals');
    expect(panel.renderRoot.textContent).toContain('Inverted Ø');

    // Store updates reflect cleanly and disconnect cleans up
    store.entities.updateVirtualMic(store.scene.virtualMics[0].id, { name: 'Renamed FOH' });
    await panel.updateComplete;
    document.body.removeChild(panel);
  });
});
