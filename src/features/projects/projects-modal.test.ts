// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_COLORMAP_CONFIG } from '../../domain/acoustics/colormap.js';
import { createEmptyProjectScene } from '../../domain/scene/default-scene.js';
import './projects-modal.js';
import type { WssProjectsModal } from './projects-modal.js';

describe('<wss-projects-modal> (happy-dom)', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('dispatches save, load, two-step delete, and reset-autosave custom events', async () => {
    const onSaveCurrent = vi.fn();
    const onLoadProject = vi.fn();
    const onDeleteProject = vi.fn();
    const onResetAutosave = vi.fn();

    const modal = document.createElement('wss-projects-modal') as WssProjectsModal;
    modal.open = true;
    modal.sceneName = 'Arena Main';
    modal.savedProjects = [
      {
        id: 'proj-1',
        name: 'Saved Arena',
        updatedAtIso: '2026-12-01T12:00:00.000Z',
        scene: createEmptyProjectScene(),
        colormap: DEFAULT_COLORMAP_CONFIG,
      },
    ];
    modal.addEventListener('wss-save-project', (ev) => onSaveCurrent((ev as CustomEvent).detail));
    modal.addEventListener('wss-load-project', (ev) => onLoadProject((ev as CustomEvent).detail));
    modal.addEventListener('wss-delete-project', (ev) =>
      onDeleteProject((ev as CustomEvent).detail),
    );
    modal.addEventListener('wss-reset-autosave', onResetAutosave);

    document.body.appendChild(modal);
    await modal.updateComplete;

    const root = modal.renderRoot;
    (root.querySelector('[data-testid="btn-save-project-db"]') as HTMLButtonElement).click();
    expect(onSaveCurrent).toHaveBeenCalledWith({ name: 'Arena Main' });

    const loadBtn = root.querySelector('[data-testid="btn-load-proj-proj-1"]') as HTMLButtonElement;
    loadBtn.click();
    expect(onLoadProject).toHaveBeenCalledTimes(1);

    const delBtn = Array.from(root.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Delete',
    ) as HTMLButtonElement;
    delBtn.click();
    await modal.updateComplete;
    const confirmDelBtn = Array.from(root.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Confirm',
    ) as HTMLButtonElement;
    confirmDelBtn.click();
    expect(onDeleteProject).toHaveBeenCalledWith({ projectId: 'proj-1' });

    const resetBtn = Array.from(root.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Reset to Default Scene',
    ) as HTMLButtonElement;
    resetBtn.click();
    await modal.updateComplete;
    const confirmResetBtn = Array.from(root.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Confirm Reset',
    ) as HTMLButtonElement;
    confirmResetBtn.click();
    expect(onResetAutosave).toHaveBeenCalledTimes(1);
  });
});
