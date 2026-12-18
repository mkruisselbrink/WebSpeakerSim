// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import type { StorageLike } from 'stagebus/state';
import { DEFAULT_COLORMAP_CONFIG } from '../domain/acoustics/colormap.js';
import { createClubCardioidPaScene } from '../presets/club-cardioid-pa.js';
import {
  WORKSPACE_STORAGE_KEY,
  clearWorkspaceSession,
  loadWorkspaceSession,
  saveWorkspaceSession,
} from './workspace-session.js';

class MemoryStorage implements StorageLike {
  private readonly map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

describe('workspace-session', () => {
  it('saves, hydrates, and clears Tier-2 localStorage workspace snapshots', () => {
    const mem = new MemoryStorage();
    const scene = createClubCardioidPaScene();

    expect(WORKSPACE_STORAGE_KEY).toBe('wss.workspace.v1');
    expect(
      saveWorkspaceSession(
        {
          activePresetId: 'club-cardioid-pa',
          scene,
          colormap: { ...DEFAULT_COLORMAP_CONFIG, minSplDb: 78, maxSplDb: 108 },
          layoutMode: 'section',
          chartDrawerExpanded: true,
        },
        mem,
      ),
    ).toBe(true);

    const loaded = loadWorkspaceSession(mem);
    expect(loaded).not.toBeNull();
    expect(loaded!.scene.id).toBe(scene.id);
    expect(loaded!.colormap.minSplDb).toBe(78);
    expect(loaded!.layoutMode).toBe('section');

    clearWorkspaceSession(mem);
    expect(loadWorkspaceSession(mem)).toBeNull();
  });
});
