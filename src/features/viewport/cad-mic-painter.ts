// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * CAD overlay painter for Virtual Measurement Microphones and collision-avoided SPL badge pills.
 */

import type { ProjectScene } from '../../domain/scene/project-types.js';
import type { SelectedEntity } from '../../state/workspace-view-state.js';
import {
  chooseBestRectPlacement,
  traceRoundRect,
  type OccupiedPillRect,
  type ViewportMode,
} from './cad-grid-ruler.js';
import { worldToScreen, type ViewportCamera2D } from './viewport-coords.js';

/** Draws active virtual measurement microphones and collision-avoided SPL badge pills. */
export function drawVirtualMics(
  ctx: CanvasRenderingContext2D,
  params: {
    readonly mode: ViewportMode;
    readonly scene: ProjectScene;
    readonly selected: SelectedEntity | null;
    readonly micSplMap: ReadonlyMap<string, number>;
    readonly camera: ViewportCamera2D;
    readonly cssWidth: number;
    readonly cssHeight: number;
    readonly occupiedPills: OccupiedPillRect[];
  },
): void {
  const { mode, scene, selected, micSplMap, camera, cssWidth, cssHeight, occupiedPills } = params;
  const activeMics = scene.virtualMics
    .filter((mic) => mic.enabled)
    .map((mic) => ({
      mic,
      isSel: selected?.kind === 'virtual-mic' && selected.id === mic.id,
      screen: worldToScreen(
        camera,
        cssWidth,
        cssHeight,
        mic.position.x,
        mode === 'plan' ? mic.position.y : mic.position.z,
      ),
    }));

  // Pass 1: Draw all mic dots and reserve their circles in occupiedPills so no pill covers a mic dot
  for (const { mic, isSel, screen: p } of activeMics) {
    ctx.save();
    if (isSel) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.px, p.py, 11, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = mic.color;
    ctx.lineWidth = 2.25;
    ctx.beginPath();
    ctx.arc(p.px, p.py, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = mic.color;
    ctx.beginPath();
    ctx.arc(p.px, p.py, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    occupiedPills.push({ x: p.px - 9, y: p.py - 9, w: 18, h: 18 });
  }

  // Pass 2: Place and draw all mic pills against all zones, speakers, sub arrays, and mic dots
  for (const { mic, screen: p } of activeMics) {
    ctx.save();
    const splVal = micSplMap.get(mic.id);
    const badge =
      splVal !== undefined && splVal > -100 ? `${mic.name} · ${splVal.toFixed(1)} dBA` : mic.name;
    ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
    const bw = ctx.measureText(badge).width + 10;
    const bh = 19;
    const minLeftX = Math.min(mode === 'section' ? 46 : 38, Math.max(6, cssWidth - bw - 6));
    const clampX = (x: number) => Math.max(minLeftX, Math.min(cssWidth - bw - 6, x));
    const clampY = (y: number) => Math.max(6, Math.min(cssHeight - bh - 6, y));
    const candidates = [
      { x: clampX(p.px + 11), y: clampY(p.py - bh * 0.5) },
      { x: clampX(p.px - bw * 0.5), y: clampY(p.py - bh - 11), penalty: 2 },
      { x: clampX(p.px - bw * 0.5), y: clampY(p.py + 11), penalty: 2 },
      { x: clampX(p.px - 11 - bw), y: clampY(p.py - bh * 0.5), penalty: 4 },
      { x: clampX(p.px + 10), y: clampY(p.py - bh - 10), penalty: 6 },
      { x: clampX(p.px + 10), y: clampY(p.py + 10), penalty: 6 },
      { x: clampX(p.px - bw - 10), y: clampY(p.py - bh - 10), penalty: 8 },
      { x: clampX(p.px - bw - 10), y: clampY(p.py + 10), penalty: 8 },
      { x: clampX(p.px - bw * 0.5), y: clampY(p.py - bh - 34), penalty: 12 },
      { x: clampX(p.px - bw * 0.5), y: clampY(p.py + 34), penalty: 12 },
      { x: clampX(p.px - bw * 0.5), y: clampY(p.py - bh - 56), penalty: 16 },
      { x: clampX(p.px - bw * 0.5), y: clampY(p.py + 56), penalty: 16 },
      { x: clampX(p.px + 16), y: clampY(p.py - bh - 34), penalty: 18 },
      { x: clampX(p.px + 16), y: clampY(p.py + 34), penalty: 18 },
      { x: clampX(p.px - bw * 0.5), y: clampY(p.py - bh - 76), penalty: 20 },
      { x: clampX(p.px - bw * 0.5), y: clampY(p.py + 76), penalty: 20 },
      { x: clampX(p.px - bw * 0.5), y: clampY(p.py - bh - 98), penalty: 24 },
      { x: clampX(p.px - bw * 0.5), y: clampY(p.py + 98), penalty: 24 },
      { x: clampX(p.px - bw * 0.5), y: clampY(p.py - bh - 122), penalty: 28 },
      { x: clampX(p.px - bw * 0.5), y: clampY(p.py + 122), penalty: 28 },
      { x: clampX(p.px - bw * 0.5), y: clampY(p.py - bh - 148), penalty: 32 },
      { x: clampX(p.px - bw * 0.5), y: clampY(p.py + 148), penalty: 32 },
    ];
    const chosen = chooseBestRectPlacement(candidates, bw, bh, occupiedPills);
    const bx = chosen.x;
    const by = chosen.y;
    occupiedPills.push({ x: bx - 3, y: by - 3, w: bw + 6, h: bh + 6 });

    const nearX = Math.max(bx, Math.min(bx + bw, p.px));
    const nearY = Math.max(by, Math.min(by + bh, p.py));
    const edgeDist = Math.hypot(nearX - p.px, nearY - p.py);
    if (edgeDist > 9) {
      const ux = (nearX - p.px) / edgeDist;
      const uy = (nearY - p.py) / edgeDist;
      ctx.strokeStyle = mic.color;
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(p.px + ux * 7, p.py + uy * 7);
      ctx.lineTo(nearX, nearY);
      ctx.stroke();
      ctx.globalAlpha = 1.0;
    }

    ctx.fillStyle = 'rgba(6, 9, 17, 0.90)';
    ctx.strokeStyle = mic.color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    traceRoundRect(ctx, bx, by, bw, bh, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(badge, bx + 5, by + bh * 0.5);
    ctx.restore();
  }
}
