// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEmptyProjectScene } from '../../domain/scene/default-scene.js';
import { ProjectStore } from '../../state/project-store.js';
import './wss-topbar.js';
import type { WssTopbar } from './wss-topbar.js';

describe('<wss-topbar> custom events & WCO CSS vars (happy-dom)', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('dispatches custom events for layout switching, modals, presets, and prefetch intents', async () => {
    const store = new ProjectStore(createEmptyProjectScene());
    const topbar = document.createElement('wss-topbar') as WssTopbar;
    topbar.store = store;
    topbar.activePresetId = 'club-cardioid-pa';
    topbar.layoutMode = 'split';
    topbar.chartDrawerExpanded = true;
    topbar.wcoVisible = true;
    topbar.wcoInsets = { left: 72, right: 16, top: 0, height: 32 };

    const layoutSpy = vi.fn();
    const speakerSpy = vi.fn();
    const prefetchSpy = vi.fn();
    const helpSpy = vi.fn();
    const presetSpy = vi.fn();

    topbar.addEventListener('set-layout-mode', (e) => layoutSpy((e as CustomEvent).detail));
    topbar.addEventListener('open-speaker-library', speakerSpy);
    topbar.addEventListener('prefetch-speaker-library', prefetchSpy);
    topbar.addEventListener('open-help', helpSpy);
    topbar.addEventListener('select-preset', (e) => presetSpy((e as CustomEvent).detail));

    document.body.appendChild(topbar);
    await topbar.updateComplete;

    expect(topbar.style.getPropertyValue('--sbus-wco-left')).toBe('72px');

    const root = topbar.renderRoot;
    (root.querySelector('[data-testid="layout-plan"]') as HTMLButtonElement).click();
    expect(layoutSpy).toHaveBeenCalledWith({ mode: 'plan' });

    const spkBtn = root.querySelector('[data-testid="btn-speaker-library"]') as HTMLButtonElement;
    spkBtn.dispatchEvent(new Event('pointerenter'));
    spkBtn.click();
    expect(prefetchSpy).toHaveBeenCalledTimes(1);
    expect(speakerSpy).toHaveBeenCalledTimes(1);

    (root.querySelector('[data-testid="btn-help"]') as HTMLButtonElement).click();
    expect(helpSpy).toHaveBeenCalledTimes(1);

    const presetSelect = root.querySelector('[data-testid="preset-select"]') as HTMLSelectElement;
    presetSelect.value = 'theater-raked-balcony';
    presetSelect.dispatchEvent(new Event('change'));
    expect(presetSpy).toHaveBeenCalledWith({ presetId: 'theater-raked-balcony' });
  });
});
