// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import './app-shell.js';
import type { WebSpeakerSimApp } from './app-shell.js';

describe('<web-speaker-sim-app> lifecycle, toast, and lazy modal gating (happy-dom)', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    localStorage.clear();
  });

  it('mounts with lazy modals unmounted until opened and spawns a fresh SimulationController on reconnect', async () => {
    const app = document.createElement('web-speaker-sim-app') as WebSpeakerSimApp;
    document.body.appendChild(app);
    await app.updateComplete;

    // Wait for async initial preset boot + simulation start
    await vi.waitFor(() => {
      expect(app.simController).not.toBeNull();
    });
    await app.updateComplete;

    // Lazy modals must not exist in shadow DOM before being triggered
    expect(app.renderRoot.querySelector('wss-speaker-library-modal')).toBeNull();
    expect(app.renderRoot.querySelector('wss-projects-modal')).toBeNull();
    expect(app.renderRoot.querySelector('sbus-help-modal')).toBeNull();

    // ToastController updates <sbus-toast>
    app.toast.show('Ready check', 'success');
    await app.updateComplete;
    const toast = app.renderRoot.querySelector('sbus-toast') as HTMLElement & { message: string };
    expect(toast).not.toBeNull();
    expect(toast.message).toBe('Ready check');

    // Trigger lazy speaker library via keyboard shortcut 'l'
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'l' }));
    await vi.waitFor(async () => {
      await app.updateComplete;
      expect(app.renderRoot.querySelector('wss-speaker-library-modal')).not.toBeNull();
    });

    // Disconnect clears simController; reconnect spawns a fresh live controller
    const firstController = app.simController;
    document.body.removeChild(app);
    expect(app.simController).toBeNull();

    document.body.appendChild(app);
    await app.updateComplete;
    expect(app.simController).not.toBeNull();
    expect(app.simController).not.toBe(firstController);
  });

  it('does not record empty-scene into undo history when handleSelectPreset runs before initial boot completes', async () => {
    const app = document.createElement('web-speaker-sim-app') as WebSpeakerSimApp;
    document.body.appendChild(app);

    // Immediately after connect (before async initial boot resolves), scene is still empty-scene
    expect(app.store.scene.id).toBe('empty-scene');
    await (
      app as unknown as { handleSelectPreset: (id: string) => Promise<void> }
    ).handleSelectPreset('theater-raked-balcony');
    await app.updateComplete;

    expect(app.store.scene.id).toBe('theater-raked-balcony');
    expect(app.store.canUndo).toBe(false);
    app.store.undo();
    expect(app.store.scene.id).toBe('theater-raked-balcony');
  });
});
