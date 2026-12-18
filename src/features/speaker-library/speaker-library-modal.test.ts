// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEmptyProjectScene } from '../../domain/scene/default-scene.js';
import { ProjectStore } from '../../state/project-store.js';
import './speaker-library-modal.js';
import type { WssSpeakerLibraryModal } from './speaker-library-modal.js';

describe('<wss-speaker-library-modal> (happy-dom)', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('switches tabs, synthesizes a custom speaker via Spec Builder, and dispatches save/delete events', async () => {
    const store = new ProjectStore(createEmptyProjectScene());
    const onSaveCustomSpeaker = vi.fn();
    const onDeleteCustomSpeaker = vi.fn();

    const modal = document.createElement('wss-speaker-library-modal') as WssSpeakerLibraryModal;
    modal.open = true;
    modal.store = store;
    modal.addEventListener('wss-save-custom-speaker', (ev) =>
      onSaveCustomSpeaker((ev as CustomEvent).detail),
    );
    modal.addEventListener('wss-delete-custom-speaker', (ev) =>
      onDeleteCustomSpeaker((ev as CustomEvent).detail),
    );

    document.body.appendChild(modal);
    await modal.updateComplete;

    const root = modal.renderRoot;
    const specTab = root.querySelector('[data-testid="tab-spec-builder"]') as HTMLButtonElement;
    specTab.click();
    await modal.updateComplete;

    const createBtn = root.querySelector(
      '[data-testid="btn-create-spec-speaker"]',
    ) as HTMLButtonElement;
    expect(createBtn).not.toBeNull();
    createBtn.click();
    await modal.updateComplete;

    expect(store.speakers.getCustom().length).toBeGreaterThanOrEqual(1);
    expect(onSaveCustomSpeaker).toHaveBeenCalledTimes(1);

    const savedId = store.speakers.getCustom()[0].id;
    const deleteBtn = root.querySelector(
      `[data-testid="btn-delete-speaker-${savedId}"]`,
    ) as HTMLButtonElement | null;
    expect(deleteBtn).not.toBeNull();
    deleteBtn!.click();
    await modal.updateComplete;

    const confirmBtn = root.querySelector(
      `[data-testid="btn-confirm-delete-speaker-${savedId}"]`,
    ) as HTMLButtonElement | null;
    expect(confirmBtn).not.toBeNull();
    confirmBtn!.click();
    await modal.updateComplete;

    expect(onDeleteCustomSpeaker).toHaveBeenCalledWith({ speakerId: savedId });
    expect(store.speakers.getCustom()).toHaveLength(0);
  });
});
