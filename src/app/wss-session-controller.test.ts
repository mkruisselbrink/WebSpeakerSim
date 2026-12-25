// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { LitElement } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveInitialShellBootState } from './app-boot.js';
import { setLazyFeatureLoadersForTests } from './lazy-features.js';
import { WssSessionController } from './wss-session-controller.js';

class TestSessionHost extends LitElement {}

if (!customElements.get('wss-test-session-host')) {
  customElements.define('wss-test-session-host', TestSessionHost);
}

describe('WssSessionController (happy-dom)', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    window.history.replaceState(null, '', '/');
    sessionStorage.clear();
    setLazyFeatureLoadersForTests();
    vi.restoreAllMocks();
  });

  it('boots bare / to start_picker, creates/opens/clones drafts, and supports returnToPicker', async () => {
    const host = document.createElement('wss-test-session-host') as TestSessionHost;
    const boot = resolveInitialShellBootState();
    expect(boot.bootMode).toBe('start-picker');

    const onEnsureSimulation = vi.fn();
    const onReturnToPicker = vi.fn();
    const onDocumentLoaded = vi.fn();

    const ctrl = new WssSessionController(host, {
      boot,
      getCoverageStats: () => null,
      whenPresetBootSettled: async () => {},
      onEnsureSimulation,
      onCancelPresetBoot: vi.fn(),
      onDocumentLoaded,
      onReturnToPicker,
      onHydrateAppState: vi.fn(),
      onThemeChanged: vi.fn(),
      onToast: vi.fn(),
    });

    document.body.appendChild(host);
    await ctrl.whenReady();

    expect(ctrl.showStartPicker).toBe(true);
    expect(ctrl.hasActiveDocument).toBe(false);
    expect(ctrl.snapshot.status).toBe('start_picker');

    await ctrl.openPreset('club-cardioid-pa');
    expect(ctrl.showStartPicker).toBe(false);
    expect(ctrl.hasActiveDocument).toBe(true);
    expect(ctrl.store.scene.id).toBe('club-cardioid-pa');
    expect(onEnsureSimulation).toHaveBeenCalled();
    expect(onDocumentLoaded).toHaveBeenCalled();

    await ctrl.newBlank();
    expect(ctrl.store.scene.name).toBe('Untitled Venue');
    expect(ctrl.recentDrafts.length).toBeGreaterThanOrEqual(2);

    await ctrl.returnToPicker();
    expect(ctrl.showStartPicker).toBe(true);
    expect(onReturnToPicker).toHaveBeenCalled();
  });

  it('connects ?embed=1&view=speaker-card only after speaker-card custom element is defined', async () => {
    window.history.replaceState(null, '', '?embed=1&view=speaker-card');
    const host = document.createElement('wss-test-session-host') as TestSessionHost;
    const boot = resolveInitialShellBootState();
    expect(boot.bootMode).toBe('embed-speaker-card');

    const ctrl = new WssSessionController(host, {
      boot,
      getCoverageStats: () => null,
      whenPresetBootSettled: async () => {},
      onEnsureSimulation: vi.fn(),
      onCancelPresetBoot: vi.fn(),
      onDocumentLoaded: vi.fn(),
      onReturnToPicker: vi.fn(),
      onHydrateAppState: vi.fn(),
      onThemeChanged: vi.fn(),
      onToast: vi.fn(),
    });

    document.body.appendChild(host);
    await ctrl.whenReady();

    expect(ctrl.isEmbedded).toBe(true);
    expect(ctrl.isSpeakerCardView).toBe(true);
    expect(customElements.get('wss-speaker-card-view')).toBeDefined();
    expect(ctrl.embedCtrl).not.toBeNull();
    expect(ctrl.embedCtrl?.speakerCardView).toBe(true);
  });
});
