// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Audience Listening Plane and Stage Rejection Zone painter for Plan and Section views.
 */

import type { SelectedEntity } from '../../state/workspace-view-state.js';
import type { ProjectScene } from '../../domain/scene/project-types.js';
import {
  chooseBestRectPlacement,
  type OccupiedPillRect,
  type ViewportMode,
} from './cad-grid-ruler.js';
import { worldToScreen, type ViewportCamera2D } from './viewport-coords.js';

/** Draws enabled audience listening planes and stage rejection zones in Plan or Section view. */
export function drawSurfaces(
  ctx: CanvasRenderingContext2D,
  params: {
    readonly mode: ViewportMode;
    readonly scene: ProjectScene;
    readonly selected: SelectedEntity | null;
    readonly camera: ViewportCamera2D;
    readonly cssWidth: number;
    readonly cssHeight: number;
    readonly occupiedPills?: OccupiedPillRect[];
  },
): void {
  const { mode, scene, selected, camera, cssWidth, cssHeight, occupiedPills } = params;

  for (const surf of scene.surfaces) {
    if (!surf.enabled) continue;
    const isSel = selected?.kind === 'surface' && selected.id === surf.id;
    const isStage = surf.role === 'stage';

    if (mode === 'plan') {
      const hw0 = surf.widthStart * 0.5;
      const hw1 = surf.widthEnd * 0.5;
      const c0 = worldToScreen(camera, cssWidth, cssHeight, surf.xStart, surf.yCenter + hw0);
      const c1 = worldToScreen(camera, cssWidth, cssHeight, surf.xEnd, surf.yCenter + hw1);
      const c2 = worldToScreen(camera, cssWidth, cssHeight, surf.xEnd, surf.yCenter - hw1);
      const c3 = worldToScreen(camera, cssWidth, cssHeight, surf.xStart, surf.yCenter - hw0);

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(c0.px, c0.py);
      ctx.lineTo(c1.px, c1.py);
      ctx.lineTo(c2.px, c2.py);
      ctx.lineTo(c3.px, c3.py);
      ctx.closePath();

      if (isStage) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
        ctx.fill();
        ctx.strokeStyle = isSel ? '#fde047' : 'rgba(245, 158, 11, 0.85)';
      } else {
        ctx.strokeStyle = isSel ? '#ffffff' : 'rgba(226, 232, 240, 0.82)';
      }
      ctx.lineWidth = isSel ? 2.4 : 1.5;
      ctx.stroke();

      ctx.font = '10px -apple-system, BlinkMacSystemFont, sans-serif';
      const tw = ctx.measureText(surf.name).width;
      const th = 13;
      const clampPx = (x: number) => Math.max(44, Math.min(cssWidth - tw - 6, x));
      const clampPy = (y: number) => Math.max(6, Math.min(cssHeight - th - 6, y));
      const planCandidates = [
        { x: clampPx(c0.px + 6), y: clampPy(c0.py + 5) },
        { x: clampPx(c3.px + 6), y: clampPy(c3.py - th - 5), penalty: 2 },
        { x: clampPx(c1.px - tw - 6), y: clampPy(c1.py + 5), penalty: 4 },
        { x: clampPx(c2.px - tw - 6), y: clampPy(c2.py - th - 5), penalty: 6 },
        { x: clampPx(c0.px + 6), y: clampPy(c0.py - th - 4), penalty: 8 },
        { x: clampPx(c3.px + 6), y: clampPy(c3.py + 4), penalty: 8 },
        { x: clampPx(c0.px + 6), y: clampPy(c0.py - th - 22), penalty: 14 },
        { x: clampPx(c3.px + 6), y: clampPy(c3.py + 22), penalty: 14 },
        { x: clampPx(c0.px + 6), y: clampPy(c0.py - th - 42), penalty: 18 },
        { x: clampPx(c3.px + 6), y: clampPy(c3.py + 42), penalty: 18 },
      ];
      const chosenPlan = chooseBestRectPlacement(planCandidates, tw, th, occupiedPills ?? []);
      ctx.strokeStyle = 'rgba(6, 9, 17, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.lineJoin = 'round';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.strokeText(surf.name, chosenPlan.x, chosenPlan.y);
      ctx.fillStyle = isStage ? '#fcd34d' : '#e2e8f0';
      ctx.fillText(surf.name, chosenPlan.x, chosenPlan.y);
      occupiedPills?.push({ x: chosenPlan.x - 2, y: chosenPlan.y - 1, w: tw + 4, h: th + 2 });
      ctx.restore();
    } else {
      const sliceOffset = Math.abs(scene.sectionBounds.sliceYM - surf.yCenter);
      const maxHalfWidth = Math.max(surf.widthStart, surf.widthEnd) * 0.5;
      const inSlice = sliceOffset <= maxHalfWidth + 1e-4;

      const d0 = worldToScreen(camera, cssWidth, cssHeight, surf.xStart, surf.zStart);
      const d1 = worldToScreen(camera, cssWidth, cssHeight, surf.xEnd, surf.zEnd);
      const e0 = worldToScreen(
        camera,
        cssWidth,
        cssHeight,
        surf.xStart,
        surf.zStart + surf.earHeightM,
      );
      const e1 = worldToScreen(camera, cssWidth, cssHeight, surf.xEnd, surf.zEnd + surf.earHeightM);

      ctx.save();
      ctx.globalAlpha = inSlice ? 1.0 : 0.4;

      ctx.strokeStyle = isStage ? '#f59e0b' : isSel ? '#ffffff' : '#cbd5e1';
      ctx.lineWidth = isSel ? 3 : 2.2;
      ctx.beginPath();
      ctx.moveTo(d0.px, d0.py);
      ctx.lineTo(d1.px, d1.py);
      ctx.stroke();

      ctx.strokeStyle = isStage ? 'rgba(251, 191, 36, 0.7)' : 'rgba(56, 189, 248, 0.85)';
      ctx.lineWidth = 1.25;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(e0.px, e0.py);
      ctx.lineTo(e1.px, e1.py);
      ctx.stroke();
      ctx.setLineDash([]);

      const secLabel = `${surf.name} (+${surf.earHeightM.toFixed(2)}m)`;
      ctx.font = '10px -apple-system, BlinkMacSystemFont, sans-serif';
      const tw = ctx.measureText(secLabel).width;
      const th = 13;
      const clampLx = (x: number) => Math.max(44, Math.min(cssWidth - tw - 6, x));
      const clampLy = (y: number) => Math.max(4, Math.min(cssHeight - th - 4, y));
      const midEx = 0.5 * (e0.px + e1.px);
      const midEy = 0.5 * (e0.py + e1.py);
      const candidates = [
        { x: clampLx(e0.px + 4), y: clampLy(e0.py - th - 3) },
        { x: clampLx(e0.px + 4), y: clampLy(d0.py + 4), penalty: 4 },
        { x: clampLx(midEx - tw * 0.5), y: clampLy(midEy - th - 4), penalty: 6 },
        { x: clampLx(e1.px - tw - 4), y: clampLy(e1.py - th - 3), penalty: 8 },
        { x: clampLx(midEx - tw * 0.5), y: clampLy(midEy + 6), penalty: 10 },
        { x: clampLx(e0.px + 4), y: clampLy(e0.py - th - 19), penalty: 14 },
        { x: clampLx(e0.px + 4), y: clampLy(d0.py + 19), penalty: 14 },
        { x: clampLx(e0.px + 4), y: clampLy(e0.py - th - 34), penalty: 18 },
        { x: clampLx(e0.px + 4), y: clampLy(d0.py + 34), penalty: 18 },
        { x: clampLx(e0.px + 4), y: clampLy(e0.py - th - 54), penalty: 22 },
        { x: clampLx(e0.px + 4), y: clampLy(d0.py + 54), penalty: 22 },
        { x: clampLx(e0.px + 4), y: clampLy(e0.py - th - 76), penalty: 26 },
        { x: clampLx(e0.px + 4), y: clampLy(d0.py + 76), penalty: 26 },
        { x: clampLx(e0.px + 4), y: clampLy(e0.py - th - 96), penalty: 30 },
        { x: clampLx(e0.px + 4), y: clampLy(d0.py + 96), penalty: 30 },
      ];
      const chosen = chooseBestRectPlacement(candidates, tw, th, occupiedPills ?? []);
      ctx.strokeStyle = 'rgba(6, 9, 17, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.lineJoin = 'round';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.strokeText(secLabel, chosen.x, chosen.y);
      ctx.fillStyle = isStage ? '#fcd34d' : '#bae6fd';
      ctx.fillText(secLabel, chosen.x, chosen.y);
      occupiedPills?.push({ x: chosen.x - 8, y: chosen.y - 2, w: tw + 16, h: th + 4 });
      ctx.restore();
    }
  }
}
