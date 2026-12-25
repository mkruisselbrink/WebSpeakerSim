// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEmptyProjectScene } from '../../domain/scene/default-scene.js';
import { ProjectStore } from '../../state/project-store.js';
import './wss-topbar.js';
import type { WssTopbar } from './wss-topbar.js';

describe('<wss-topbar> custom events, readOnly gating, embedded doc slot, and WCO CSS vars (happy-dom)', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('dispatches custom events for start picker, layout switching, modals, presets, and prefetch intents', async () => {
    const store = new ProjectStore(createEmptyProjectScene());
    const topbar = document.createElement('wss-topbar') as WssTopbar;
    topbar.store = store;
    topbar.activePresetId = 'club-cardioid-pa';
    topbar.layoutMode = 'split';
    topbar.chartDrawerExpanded = true;
    topbar.wcoVisible = true;
    topbar.wcoInsets = { left: 72, right: 16, top: 0, height: 32 };

    const startSpy = vi.fn();
    const layoutSpy = vi.fn();
    const speakerSpy = vi.fn();
    const prefetchSpy = vi.fn();
    const helpSpy = vi.fn();
    const presetSpy = vi.fn();

    topbar.addEventListener('open-start', startSpy);
    topbar.addEventListener('set-layout-mode', (e) => layoutSpy((e as CustomEvent).detail));
    topbar.addEventListener('open-speaker-library', speakerSpy);
    topbar.addEventListener('prefetch-speaker-library', prefetchSpy);
    topbar.addEventListener('open-help', helpSpy);
    topbar.addEventListener('select-preset', (e) => presetSpy((e as CustomEvent).detail));

    document.body.appendChild(topbar);
    await topbar.updateComplete;

    expect(topbar.style.getPropertyValue('--sbus-wco-left')).toBe('72px');

    const root = topbar.renderRoot;
    (root.querySelector('[data-testid="btn-open-start"]') as HTMLButtonElement).click();
    expect(startSpy).toHaveBeenCalledTimes(1);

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

  it('renders isolated embedded doc slot, Save to StageManifest, and Fullscreen controls, and enforces readOnly', async () => {
    const store = new ProjectStore(createEmptyProjectScene());
    store.venue.setProjectName('Arena Rig');

    const topbar = document.createElement('wss-topbar') as WssTopbar;
    topbar.store = store;
    topbar.embedded = true;
    topbar.embeddedCanFullscreen = true;
    topbar.docTitle = 'Main Hall Sim';
    topbar.dirty = true;
    topbar.readOnly = false;

    const embedSaveSpy = vi.fn();
    const fullscreenSpy = vi.fn();
    topbar.addEventListener('embed-save', embedSaveSpy);
    topbar.addEventListener('toggle-fullscreen', fullscreenSpy);

    document.body.appendChild(topbar);
    await topbar.updateComplete;

    const root = topbar.renderRoot;
    const slot = root.querySelector('[data-embed-doc-slot="true"]');
    expect(slot).not.toBeNull();
    expect(slot?.textContent).toContain('Main Hall Sim');
    expect(slot?.textContent).toContain('Unsaved');
    expect(root.querySelector('[data-testid="btn-open-start"]')).toBeNull();
    expect(root.querySelector('[data-testid="preset-select"]')).toBeNull();

    (root.querySelector('[data-testid="wss-embed-save-btn"]') as HTMLButtonElement).click();
    expect(embedSaveSpy).toHaveBeenCalledTimes(1);

    (root.querySelector('[data-testid="wss-embed-fullscreen-btn"]') as HTMLButtonElement).click();
    expect(fullscreenSpy).toHaveBeenCalledTimes(1);

    // Enable readOnly and verify mutating controls are disabled while inspection controls stay enabled
    topbar.readOnly = true;
    await topbar.updateComplete;

    expect(
      (root.querySelector('[data-testid="wss-embed-save-btn"]') as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(
      (root.querySelector('[data-testid="btn-import-project"]') as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(
      (root.querySelector('[data-testid="btn-ground-bounce"]') as HTMLButtonElement).disabled,
    ).toBe(true);
    expect((root.querySelector('[data-testid="btn-undo"]') as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect(
      (root.querySelector('[data-testid="btn-export-project"]') as HTMLButtonElement).disabled,
    ).toBe(false);
    expect((root.querySelector('[data-testid="band-select"]') as HTMLSelectElement).disabled).toBe(
      false,
    );
    expect(
      (root.querySelector('[data-testid="wss-embed-fullscreen-btn"]') as HTMLButtonElement)
        .disabled,
    ).toBe(false);
  });
});
