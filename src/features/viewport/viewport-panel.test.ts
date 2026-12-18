// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { createClubCardioidPaScene } from '../../presets/club-cardioid-pa.js';
import { ProjectStore } from '../../state/project-store.js';
import './viewport-panel.js';
import type { WssViewportPanel } from './viewport-panel.js';

describe('<wss-viewport-panel> lifecycle and controls (happy-dom)', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('renders plan/section header, toggles ruler tool, and handles disconnect/reconnect cleanly', async () => {
    const store = new ProjectStore(createClubCardioidPaScene());
    const panel = document.createElement('wss-viewport-panel') as WssViewportPanel;
    panel.mode = 'section';
    panel.store = store;
    panel.snapshot = null;

    document.body.appendChild(panel);
    await panel.updateComplete;

    expect(panel.renderRoot.textContent).toContain('Side Section');

    const rulerBtn = Array.from(panel.renderRoot.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Ruler',
    ) as HTMLButtonElement;
    expect(rulerBtn.getAttribute('aria-pressed')).toBe('false');
    rulerBtn.click();
    await panel.updateComplete;
    expect(rulerBtn.getAttribute('aria-pressed')).toBe('true');

    // Escape key clears active ruler
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await panel.updateComplete;
    expect(rulerBtn.getAttribute('aria-pressed')).toBe('false');

    // Disconnect and reconnect reattaches cleanly without throwing
    document.body.removeChild(panel);
    document.body.appendChild(panel);
    await panel.updateComplete;

    // Triggering store update after reconnect continues working
    store.venue.setSliceYM(2.5);
    await panel.updateComplete;
    expect(panel.renderRoot.textContent).toContain('Y = 2.5 m');

    // Rebinding panel.store and panel.mode updates ViewportGestureController context in willUpdate()
    const nextStore = new ProjectStore(createClubCardioidPaScene());
    panel.store = nextStore;
    panel.mode = 'plan';
    await panel.updateComplete;
    const gestures = (
      panel as unknown as {
        gestures: { store: ProjectStore; mode: string } | null;
      }
    ).gestures;
    expect(gestures).not.toBeNull();
    expect(gestures!.store).toBe(nextStore);
    expect(gestures!.mode).toBe('plan');
  });
});
