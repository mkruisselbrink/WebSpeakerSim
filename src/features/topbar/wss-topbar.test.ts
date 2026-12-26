// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import type { HostDocumentDescriptor } from 'stagebus/embed/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEmptyProjectScene } from '../../domain/scene/default-scene.js';
import { ProjectStore } from '../../state/project-store.js';
import * as embedDocSwitcher from './embed-topbar-view.js';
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

  it('renders wss-embed-doc switcher when embedDocSwitcher + siblingDocuments are provided and falls back when null', async () => {
    const store = new ProjectStore(createEmptyProjectScene());
    const siblings: readonly HostDocumentDescriptor[] = [
      { id: 'sim-1', label: 'PA Acoustic Sim', revision: 3 },
      { id: 'sim-2', label: 'Delay Fill Sim', revision: 1 },
    ];

    const topbar = document.createElement('wss-topbar') as WssTopbar;
    topbar.store = store;
    topbar.embedded = true;
    topbar.embeddedCanFullscreen = true;
    topbar.embedDocSwitcher = embedDocSwitcher;
    topbar.siblingDocuments = null;
    topbar.docTitle = 'Legacy Sim';
    document.body.appendChild(topbar);
    await topbar.updateComplete;

    const root = topbar.renderRoot;
    // Legacy fallback when siblingDocuments === null
    expect(root.querySelector('.sbus-brand')).not.toBeNull();
    expect(root.querySelector('.wss-embed-doc-title')?.textContent?.trim()).toBe('Legacy Sim');
    expect(root.querySelector('[data-testid="wss-embed-doc-switcher"]')).toBeNull();

    // Switch to unified embed-doc-switcher with canManageDocuments: false
    topbar.siblingDocuments = siblings;
    topbar.activeDocumentId = 'sim-1';
    topbar.activeDocumentRevision = 3;
    topbar.canManageDocuments = false;
    await topbar.updateComplete;

    expect(root.querySelector('.sbus-brand')).toBeNull();
    const switcher = root.querySelector<HTMLButtonElement>(
      '[data-testid="wss-embed-doc-switcher"]',
    )!;
    expect(switcher).not.toBeNull();
    expect(switcher.textContent).toContain('PA Acoustic Sim');
    expect(root.querySelector('[data-testid="wss-embed-doc-add"]')).toBeNull();
    expect(root.querySelector('[data-testid="wss-embed-doc-more"]')).toBeNull();

    const opt1 = root.querySelector<HTMLButtonElement>(
      '[data-testid="wss-embed-doc-option-sim-1"]',
    )!;
    const opt2 = root.querySelector<HTMLButtonElement>(
      '[data-testid="wss-embed-doc-option-sim-2"]',
    )!;
    expect(opt1.dataset.active).toBe('true');
    expect(opt1.textContent).toContain('Rev 3');
    expect(opt2.dataset.active).toBe('false');
    expect(opt2.textContent).toContain('Rev 1');

    // Enable management + dirty + readOnly states
    topbar.canManageDocuments = true;
    topbar.dirty = true;
    topbar.readOnly = false;
    await topbar.updateComplete;

    expect(root.querySelector('.sbus-embed-doc-dirty')).not.toBeNull();
    expect(root.querySelector('.wss-embed-dirty-pill')?.textContent?.trim()).toBe('Unsaved');
    expect(
      root.querySelector('#wss-embed-doc-more-popover .sbus-popover-title')?.textContent?.trim(),
    ).toBe('PA Acoustic Sim · Rev 3');

    const actions: Array<{ action: string; documentId?: string }> = [];
    topbar.addEventListener('embed-document-action', (e) => {
      actions.push((e as CustomEvent<{ action: string; documentId?: string }>).detail);
    });

    switcher.click();
    opt2.click();
    root.querySelector<HTMLButtonElement>('[data-testid="wss-embed-doc-add"]')!.click();
    root.querySelector<HTMLButtonElement>('[data-testid="wss-embed-doc-more"]')!.click();
    root.querySelector<HTMLButtonElement>('[data-testid="wss-embed-doc-rename"]')!.click();
    root.querySelector<HTMLButtonElement>('[data-testid="wss-embed-doc-more"]')!.click();
    root.querySelector<HTMLButtonElement>('[data-testid="wss-embed-doc-delete"]')!.click();

    expect(actions).toEqual([
      { action: 'select', documentId: 'sim-2' },
      { action: 'create' },
      { action: 'rename', documentId: 'sim-1' },
      { action: 'delete', documentId: 'sim-1' },
    ]);

    topbar.readOnly = true;
    await topbar.updateComplete;
    expect(root.querySelector('[data-testid="wss-embed-doc-readonly"]')?.textContent?.trim()).toBe(
      'View-Only',
    );
    expect(root.querySelector('.wss-embed-dirty-pill')).toBeNull();
  });
});
