// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { createEmptyProjectScene } from '../domain/scene/default-scene.js';
import { buildSpeakerFromSpec } from '../domain/speaker/spec-builder.js';
import { createClubCardioidPaScene } from '../presets/club-cardioid-pa.js';
import { ProjectStore } from '../state/project-store.js';
import {
  buildProjectBundleDownload,
  importProjectBundleText,
  type SpeakerPersistenceLike,
} from './project-file-io.js';

function createMemorySpeakerRepo(): SpeakerPersistenceLike & {
  readonly speakers: Map<string, unknown>;
} {
  const speakers = new Map<string, unknown>();
  return {
    speakers,
    async saveSpeaker(spk) {
      speakers.set(spk.id, spk);
    },
  };
}

describe('project-file-io bundle helpers', () => {
  it('serializes and re-imports project bundles including custom speakers and colormap', async () => {
    const srcStore = new ProjectStore(createClubCardioidPaScene());
    srcStore.venue.setProjectName('Arena Main Hang #2');
    srcStore.view.setColormap({ palette: 'viridis', rangeMode: 'auto-12' });

    const customSpk = buildSpeakerFromSpec({
      name: 'Custom 15" Wedge',
      manufacturer: 'Test Labs',
      category: 'point-source',
      horizontalDispersionDeg: 80,
      verticalDispersionDeg: 50,
      low3dBHz: 52,
      high3dBHz: 18500,
      maxContinuousSpl1mDb: 133,
      lfPattern: 'omni',
    });
    srcStore.speakers.upsert(customSpk);

    const download = await buildProjectBundleDownload(srcStore);
    expect(download.filename).toBe('arena-main-hang-2.wss-project.json');

    const dstStore = new ProjectStore(createClubCardioidPaScene());
    const repo = createMemorySpeakerRepo();
    const importedScene = await importProjectBundleText(download.json, dstStore, repo);

    expect(importedScene.name).toBe('Arena Main Hang #2');
    expect(dstStore.scene.name).toBe('Arena Main Hang #2');
    expect(dstStore.view.colormap.palette).toBe('viridis');
    expect(dstStore.view.colormap.rangeMode).toBe('auto-12');
    expect(dstStore.speakers.getById(customSpk.id)?.name).toBe('Custom 15" Wedge');
    expect(repo.speakers.has(customSpk.id)).toBe(true);
  });

  it('throws a plain-language error on corrupt JSON project bundle import', async () => {
    const store = new ProjectStore(createClubCardioidPaScene());
    const repo = createMemorySpeakerRepo();
    await expect(importProjectBundleText('{ broken-json', store, repo)).rejects.toThrow(
      'File is not valid JSON.',
    );
  });

  it('does not leak empty-scene into undo history when importing onto empty-scene', async () => {
    const srcStore = new ProjectStore(createClubCardioidPaScene());
    const download = await buildProjectBundleDownload(srcStore);

    const emptyStore = new ProjectStore(createEmptyProjectScene());
    const repo = createMemorySpeakerRepo();
    await importProjectBundleText(download.json, emptyStore, repo);

    expect(emptyStore.scene.id).toBe(srcStore.scene.id);
    expect(emptyStore.canUndo).toBe(false);
    emptyStore.undo();
    expect(emptyStore.scene.id).toBe(srcStore.scene.id);
  });
});
