// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { html, render } from 'lit';
import { afterEach, describe, expect, it } from 'vitest';
import { createEmptyProjectScene } from '../../domain/scene/default-scene.js';
import { createClubCardioidPaScene } from '../../presets/club-cardioid-pa.js';
import { ProjectStore } from '../../state/project-store.js';
import { renderSceneSidebar } from './scene-sidebar.js';

describe('scene-sidebar & <wss-entity-tree> (happy-dom)', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('renders scene entity groups, adds entities via quick-add buttons, and updates selection', async () => {
    const store = new ProjectStore(createClubCardioidPaScene());
    const container = document.createElement('div');
    document.body.appendChild(container);

    const paint = () => render(html`${renderSceneSidebar(store)}`, container);
    paint();

    const tree = container.querySelector('wss-entity-tree') as HTMLElement & {
      updateComplete: Promise<boolean>;
    };
    expect(tree).not.toBeNull();
    await tree.updateComplete;

    const addMicBtn = container.querySelector(
      '[data-testid="btn-add-virtual-mic"]',
    ) as HTMLButtonElement;
    const prevMicCount = store.scene.virtualMics.length;
    addMicBtn.click();
    expect(store.scene.virtualMics).toHaveLength(prevMicCount + 1);
    expect(store.view.selectedEntity?.kind).toBe('virtual-mic');

    // Empty scene fallback also adds a point source cleanly
    const emptyStore = new ProjectStore(createEmptyProjectScene());
    render(html`${renderSceneSidebar(emptyStore)}`, container);
    (container.querySelector('[data-testid="btn-add-point-source"]') as HTMLButtonElement).click();
    expect(emptyStore.scene.pointSources).toHaveLength(1);
    expect(emptyStore.view.selectedEntity?.kind).toBe('point-source');
  });
});
