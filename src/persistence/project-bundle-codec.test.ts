// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { DEFAULT_COLORMAP_CONFIG } from '../domain/acoustics/colormap.js';
import { buildSpeakerFromSpec } from '../domain/speaker/spec-builder.js';
import { createTheaterRakedBalconyScene } from '../presets/theater-raked-balcony.js';
import { deserializeProjectBundle, serializeProjectBundle } from './project-bundle-codec.js';

describe('project-bundle-codec', () => {
  it('round-trips self-contained .wss-project.json bundles with custom speakers', async () => {
    const customSub = buildSpeakerFromSpec({
      id: 'spk-custom-21-sub',
      name: '21" Touring Infra Sub',
      category: 'subwoofer',
      low3dBHz: 28,
      high3dBHz: 100,
      maxContinuousSpl1mDb: 139,
    });
    const scene = createTheaterRakedBalconyScene();

    const bundleText = serializeProjectBundle(scene, DEFAULT_COLORMAP_CONFIG, [customSub]);
    const restoredBundle = await deserializeProjectBundle(bundleText);
    expect(restoredBundle.scene.name).toBe(scene.name);
    expect(restoredBundle.customSpeakers).toHaveLength(1);
    expect(restoredBundle.customSpeakers[0].maxContinuousSpl1mDb).toBe(139);
  });
});
