// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * HiDPI 2D Canvas CAD Overlay coordinator for Plan View (X-Y) and Side Section View (X-Z).
 */

import { computeSpeedOfSoundMpS } from 'stagebus/acoustics';
import type { SpeakerDefinition } from '../../domain/speaker/speaker-schema.js';
import type { ColormapConfig } from '../../domain/acoustics/colormap.js';
import type { SelectedEntity } from '../../state/workspace-view-state.js';
import type { ProjectScene } from '../../domain/scene/project-types.js';
import type { VirtualMicResponse } from '../../domain/acoustics/sim-types.js';
import { expandSubwooferArray } from '../../domain/acoustics/sub-array-designer.js';
import { drawPointSources, drawSubArrays, getAimHandleWorldPoint } from './cad-entity-painter.js';
import { drawVirtualMics } from './cad-mic-painter.js';
import {
  drawColormapLegendBar,
  drawDatumOrSliceLine,
  drawMetricGrid,
  drawMetricGridTicks,
  drawRulerOverlay,
  type OccupiedPillRect,
  type RulerOverlayState,
  type ViewportMode,
} from './cad-grid-ruler.js';
import { drawSurfaces } from './cad-zone-painter.js';
import { worldToScreen, type ViewportCamera2D } from './viewport-coords.js';

/** Input snapshot and configuration options for `paintViewportCadOverlay`. */
export interface CadPaintOptions {
  readonly mode: ViewportMode;
  readonly scene: ProjectScene;
  readonly speakerMap: ReadonlyMap<string, SpeakerDefinition>;
  readonly selected: SelectedEntity | null;
  readonly virtualMicResponses: readonly VirtualMicResponse[];
  readonly camera: ViewportCamera2D;
  readonly cssWidth: number;
  readonly cssHeight: number;
  readonly ruler: RulerOverlayState | null;
  readonly colormap?: ColormapConfig;
  readonly effectiveSplRange?: { readonly minSplDb: number; readonly maxSplDb: number };
}

/** Paints the full 2D CAD overlay layer (grid, surfaces, sources, mics, ruler, and legend). */
export function paintViewportCadOverlay(
  ctx: CanvasRenderingContext2D,
  opts: CadPaintOptions,
): void {
  const { mode, scene, speakerMap, selected, virtualMicResponses, camera, cssWidth, cssHeight } =
    opts;
  if (cssWidth <= 0 || cssHeight <= 0) return;

  ctx.clearRect(0, 0, cssWidth, cssHeight);

  const groupColors = new Map<string, string>();
  for (const g of scene.dspGroups) {
    groupColors.set(g.id, g.color);
  }
  const micSplMap = new Map<string, number>();
  for (const mr of virtualMicResponses) {
    micSplMap.set(mr.micId, mr.broadbandSplADb);
  }

  drawMetricGrid(ctx, camera, cssWidth, cssHeight, mode);

  const occupiedPills: OccupiedPillRect[] = [];
  if (opts.colormap && opts.effectiveSplRange) {
    occupiedPills.push({
      x: Math.max(0, cssWidth - 206),
      y: Math.max(0, cssHeight - 42),
      w: 204,
      h: 40,
    });
  }
  drawDatumOrSliceLine(ctx, scene, camera, cssWidth, cssHeight, mode, occupiedPills);
  drawMetricGridTicks(ctx, camera, cssWidth, cssHeight, mode, occupiedPills);

  const c = computeSpeedOfSoundMpS(scene.atmosphere);
  // Pre-reserve entity glyph anchor circles, aim handles, and sub-array footprints so surface/entity labels never overlap them.
  for (const sa of scene.subArrays) {
    const p = worldToScreen(
      camera,
      cssWidth,
      cssHeight,
      sa.origin.x,
      mode === 'plan' ? sa.origin.y : sa.origin.z,
    );
    occupiedPills.push({ x: p.px - 12, y: p.py - 12, w: 24, h: 24 });
    const cabs = expandSubwooferArray(sa, c);
    for (const cab of cabs) {
      const cp = worldToScreen(
        camera,
        cssWidth,
        cssHeight,
        cab.position.x,
        mode === 'plan' ? cab.position.y : cab.position.z,
      );
      occupiedPills.push({ x: cp.px - 7, y: cp.py - 7, w: 14, h: 14 });
    }
  }
  for (const ps of scene.pointSources) {
    const p = worldToScreen(
      camera,
      cssWidth,
      cssHeight,
      ps.position.x,
      mode === 'plan' ? ps.position.y : ps.position.z,
    );
    occupiedPills.push({ x: p.px - 12, y: p.py - 12, w: 24, h: 24 });
    const aimWorld = getAimHandleWorldPoint(mode, ps.position, ps.orientation);
    const ap = worldToScreen(camera, cssWidth, cssHeight, aimWorld.u, aimWorld.v);
    occupiedPills.push({ x: ap.px - 8, y: ap.py - 8, w: 16, h: 16 });
    if (ps.mirrorLeftRight && Math.abs(ps.position.y) > 1e-3 && mode === 'plan') {
      const pm = worldToScreen(camera, cssWidth, cssHeight, ps.position.x, -ps.position.y);
      occupiedPills.push({ x: pm.px - 12, y: pm.py - 12, w: 24, h: 24 });
    }
  }
  for (const mic of scene.virtualMics) {
    if (!mic.enabled) continue;
    const p = worldToScreen(
      camera,
      cssWidth,
      cssHeight,
      mic.position.x,
      mode === 'plan' ? mic.position.y : mic.position.z,
    );
    occupiedPills.push({ x: p.px - 12, y: p.py - 12, w: 24, h: 24 });
  }

  drawSurfaces(ctx, {
    mode,
    scene,
    selected,
    camera,
    cssWidth,
    cssHeight,
    occupiedPills,
  });

  drawSubArrays(ctx, {
    mode,
    scene,
    speakerMap,
    selected,
    groupColors,
    speedOfSoundMpS: c,
    camera,
    cssWidth,
    cssHeight,
    occupiedPills,
  });

  drawPointSources(ctx, {
    mode,
    scene,
    speakerMap,
    selected,
    groupColors,
    camera,
    cssWidth,
    cssHeight,
    occupiedPills,
  });

  drawVirtualMics(ctx, {
    mode,
    scene,
    selected,
    micSplMap,
    camera,
    cssWidth,
    cssHeight,
    occupiedPills,
  });

  if (opts.ruler) {
    drawRulerOverlay(ctx, opts.ruler, camera, cssWidth, cssHeight, c, occupiedPills);
  }

  if (opts.colormap && opts.effectiveSplRange) {
    drawColormapLegendBar(ctx, opts.colormap, opts.effectiveSplRange, cssWidth, cssHeight);
  }
}
