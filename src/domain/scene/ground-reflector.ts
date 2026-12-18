// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Default ground-plane reflector definition and scene reflector lookup helper.
 */

import type { PlanarReflector } from '../acoustics/transform3d.js';
import type { ProjectScene } from './project-types.js';

/** Default hard ground reflector at Z = 0. */
export const DEFAULT_GROUND_REFLECTOR: PlanarReflector = {
  id: 'ground-plane',
  normal: { x: 0, y: 0, z: 1 },
  offset: 0,
  reflectionFactor: 0.9,
  enabled: true,
};

/** Returns the ground-plane reflector entry from `scene.reflectors`, if present. */
export function findGroundReflector(
  scene: Pick<ProjectScene, 'reflectors'>,
): PlanarReflector | undefined {
  return scene.reflectors.find((r) => r.id === DEFAULT_GROUND_REFLECTOR.id);
}
