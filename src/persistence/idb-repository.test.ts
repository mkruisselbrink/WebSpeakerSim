// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { DEFAULT_COLORMAP_CONFIG } from '../domain/acoustics/colormap.js';
import { buildSpeakerFromSpec } from '../domain/speaker/spec-builder.js';
import { createTheaterRakedBalconyScene } from '../presets/theater-raked-balcony.js';
import {
  IDB_DATABASE_NAME,
  IDB_DATABASE_VERSION,
  IDB_STORE_FILE_HANDLES,
  IDB_STORE_PROJECTS,
  IDB_STORE_SPEAKERS,
  SessionStorageRepository,
} from './idb-repository.js';

describe('idb-repository', () => {
  it('enforces exact browser storage keys and persists projects & custom speakers', async () => {
    expect(IDB_DATABASE_NAME).toBe('web-speaker-sim-db');
    expect(IDB_DATABASE_VERSION).toBe(2);
    expect([IDB_STORE_PROJECTS, IDB_STORE_SPEAKERS, IDB_STORE_FILE_HANDLES]).toEqual([
      'projects',
      'speakers',
      'file-handles',
    ]);

    const repo = new SessionStorageRepository();
    const customSub = buildSpeakerFromSpec({
      id: 'spk-custom-21-sub',
      name: '21" Touring Infra Sub',
      category: 'subwoofer',
      low3dBHz: 28,
      high3dBHz: 100,
      maxContinuousSpl1mDb: 139,
    });

    await repo.saveSpeaker(customSub);
    const speakers = await repo.listSpeakers();
    expect(speakers).toHaveLength(1);
    expect(speakers[0].id).toBe('spk-custom-21-sub');

    const scene = createTheaterRakedBalconyScene();
    await repo.saveProject({
      id: scene.id,
      name: scene.name,
      updatedAtIso: '2026-11-10T22:00:00.000Z',
      scene,
      colormap: DEFAULT_COLORMAP_CONFIG,
    });

    const projects = await repo.listProjects();
    expect(projects).toHaveLength(1);
    expect(projects[0].name).toBe(scene.name);

    await repo.deleteSpeaker(customSub.id);
    await repo.deleteProject(scene.id);
    expect(await repo.listSpeakers()).toHaveLength(0);
    expect(await repo.listProjects()).toHaveLength(0);
  });
});
