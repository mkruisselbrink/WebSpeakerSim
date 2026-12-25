// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import type { DraftSummary } from 'stagebus/session';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WssDraftMeta } from '../../persistence/wss-project-codec.js';
import './wss-start-picker.js';
import type { WssStartPicker } from './wss-start-picker.js';

describe('<wss-start-picker> (happy-dom)', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('pins Reopen last project at the top when drafts exist and emits draft, preset, and delete actions', async () => {
    const picker = document.createElement('wss-start-picker') as WssStartPicker;
    const drafts: DraftSummary<WssDraftMeta>[] = [
      {
        docId: 'draft-old',
        title: 'Older Theater',
        dirty: false,
        fileName: 'older.wss-project.json',
        updatedAt: '2026-12-20T10:00:00.000Z',
        source: 'file',
        openInOtherTab: false,
        metadata: { cabinetCount: 2, subCount: 2, surfaceCount: 2, micCount: 2 },
      },
      {
        docId: 'draft-new',
        title: 'Newest Arena',
        dirty: true,
        fileName: null,
        updatedAt: '2026-12-25T15:30:00.000Z',
        source: 'template',
        openInOtherTab: true,
        metadata: { cabinetCount: 4, subCount: 8, surfaceCount: 3, micCount: 4 },
      },
    ];
    picker.recentDrafts = drafts;
    picker.presets = [
      { id: 'club-cardioid-pa', name: 'Live Club', summary: 'Club rig' },
      { id: 'festival-endfire-delays', name: 'Festival Field', summary: 'Outdoor rig' },
    ];

    const openDraftSpy = vi.fn();
    const cloneDraftSpy = vi.fn();
    const deleteDraftSpy = vi.fn();
    const openPresetSpy = vi.fn();
    const newBlankSpy = vi.fn();
    const openFileSpy = vi.fn();

    picker.addEventListener('wss-open-draft', (e) => openDraftSpy((e as CustomEvent).detail));
    picker.addEventListener('wss-clone-draft', (e) => cloneDraftSpy((e as CustomEvent).detail));
    picker.addEventListener('wss-delete-draft', (e) => deleteDraftSpy((e as CustomEvent).detail));
    picker.addEventListener('wss-open-preset', (e) => openPresetSpy((e as CustomEvent).detail));
    picker.addEventListener('wss-new-blank', newBlankSpy);
    picker.addEventListener('wss-open-file', openFileSpy);

    document.body.appendChild(picker);
    await picker.updateComplete;

    const root = picker.renderRoot;
    const reopenCard = root.querySelector('[data-testid="reopen-last-project-card"]');
    expect(reopenCard).not.toBeNull();
    expect(reopenCard?.textContent).toContain('Newest Arena');
    expect(reopenCard?.textContent).toContain('4 tops · 8 subs');
    expect(reopenCard?.textContent).toContain('Open in another tab');

    (root.querySelector('[data-testid="btn-reopen-last-project"]') as HTMLButtonElement).click();
    expect(openDraftSpy).toHaveBeenCalledWith({ docId: 'draft-new' });

    // Open-in-other-tab draft has Delete disabled; closed draft can be deleted via confirm dialog
    const newDeleteBtn = root.querySelector(
      '[data-testid="btn-delete-draft-draft-new"]',
    ) as HTMLButtonElement;
    expect(newDeleteBtn.disabled).toBe(true);

    const oldDeleteBtn = root.querySelector(
      '[data-testid="btn-delete-draft-draft-old"]',
    ) as HTMLButtonElement;
    expect(oldDeleteBtn.disabled).toBe(false);
    oldDeleteBtn.click();
    await picker.updateComplete;

    const confirmDialog = root.querySelector('sbus-confirm-dialog') as HTMLElement & {
      open: boolean;
      updateComplete: Promise<boolean>;
    };
    expect(confirmDialog.open).toBe(true);
    await confirmDialog.updateComplete;
    confirmDialog.dispatchEvent(new CustomEvent('sbus-confirm', { bubbles: true, composed: true }));
    expect(deleteDraftSpy).toHaveBeenCalledWith({ docId: 'draft-old' });

    (root.querySelector('[data-testid="btn-clone-draft-draft-old"]') as HTMLButtonElement).click();
    expect(cloneDraftSpy).toHaveBeenCalledWith({ docId: 'draft-old' });

    (
      root.querySelector(
        '[data-testid="btn-start-preset-festival-endfire-delays"]',
      ) as HTMLButtonElement
    ).click();
    expect(openPresetSpy).toHaveBeenCalledWith({ presetId: 'festival-endfire-delays' });

    (root.querySelector('[data-testid="btn-start-new-blank"]') as HTMLButtonElement).click();
    expect(newBlankSpy).toHaveBeenCalledTimes(1);

    (root.querySelector('[data-testid="btn-start-open-file"]') as HTMLButtonElement).click();
    expect(openFileSpy).toHaveBeenCalledTimes(1);
  });

  it('omits Reopen last project card when recentDrafts is empty', async () => {
    const picker = document.createElement('wss-start-picker') as WssStartPicker;
    picker.recentDrafts = [];
    picker.presets = [{ id: 'club-cardioid-pa', name: 'Live Club', summary: 'Club rig' }];
    document.body.appendChild(picker);
    await picker.updateComplete;

    expect(picker.renderRoot.querySelector('[data-testid="reopen-last-project-card"]')).toBeNull();
  });
});
