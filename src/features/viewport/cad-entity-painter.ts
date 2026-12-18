// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * CAD entity glyph painters for Subwoofer Arrays and Point Sources (with nominal
 * dispersion cones and aim handles).
 */

import type { SpeakerDefinition } from '../../domain/speaker/speaker-schema.js';
import type { SelectedEntity } from '../../state/workspace-view-state.js';
import type { ProjectScene } from '../../domain/scene/project-types.js';
import { formatMirroredSourceLabel } from '../../domain/acoustics/radiator-expander.js';
import { expandSubwooferArray } from '../../domain/acoustics/sub-array-designer.js';
import { DEG_TO_RAD } from '../../domain/acoustics/transform3d.js';
import {
  chooseBestRectPlacement,
  type OccupiedPillRect,
  type ViewportMode,
} from './cad-grid-ruler.js';
import { worldToScreen, type ViewportCamera2D, type WorldPoint2D } from './viewport-coords.js';

const AIM_HANDLE_LENGTH_M = 3.2;

/** Computes the world coordinates of a point-source aim handle in Plan or Section view. */
export function getAimHandleWorldPoint(
  mode: ViewportMode,
  pos: { x: number; y: number; z: number },
  orientation: { azimuthDeg: number; tiltDeg: number },
): WorldPoint2D {
  if (mode === 'plan') {
    const az = orientation.azimuthDeg * DEG_TO_RAD;
    return {
      u: pos.x + Math.cos(az) * AIM_HANDLE_LENGTH_M,
      v: pos.y + Math.sin(az) * AIM_HANDLE_LENGTH_M,
    };
  }
  const tilt = orientation.tiltDeg * DEG_TO_RAD;
  return {
    u: pos.x + Math.cos(tilt) * AIM_HANDLE_LENGTH_M,
    v: pos.z + Math.sin(tilt) * AIM_HANDLE_LENGTH_M,
  };
}

/** Draws subwoofer array enclosures, acoustic origins, and mode labels on the CAD canvas. */
export function drawSubArrays(
  ctx: CanvasRenderingContext2D,
  params: {
    readonly mode: ViewportMode;
    readonly scene: ProjectScene;
    readonly speakerMap: ReadonlyMap<string, SpeakerDefinition>;
    readonly selected: SelectedEntity | null;
    readonly groupColors: ReadonlyMap<string, string>;
    readonly speedOfSoundMpS: number;
    readonly camera: ViewportCamera2D;
    readonly cssWidth: number;
    readonly cssHeight: number;
    readonly occupiedPills?: OccupiedPillRect[];
  },
): void {
  const {
    mode,
    scene,
    speakerMap,
    selected,
    groupColors,
    speedOfSoundMpS,
    camera,
    cssWidth,
    cssHeight,
    occupiedPills,
  } = params;

  for (const sa of scene.subArrays) {
    const isSel = selected?.kind === 'sub-array' && selected.id === sa.id;
    const color = groupColors.get(sa.dspGroupId) ?? '#f59e0b';
    const cabs = expandSubwooferArray(sa, speedOfSoundMpS);
    const spk = speakerMap.get(sa.speakerId);
    const cabW = spk?.dimensionsMeters.width ?? 0.6;
    const cabD = spk?.dimensionsMeters.depth ?? 0.7;
    const cabH = spk?.dimensionsMeters.height ?? 0.65;

    for (const cab of cabs) {
      const p = worldToScreen(
        camera,
        cssWidth,
        cssHeight,
        cab.position.x,
        mode === 'plan' ? cab.position.y : cab.position.z,
      );
      ctx.save();
      ctx.translate(p.px, p.py);
      if (mode === 'plan') {
        ctx.rotate(-cab.orientation.azimuthDeg * DEG_TO_RAD);
      }
      const wPx = Math.max(6, cabD * camera.pixelsPerMeter);
      const hPx = Math.max(6, (mode === 'plan' ? cabW : cabH) * camera.pixelsPerMeter);

      ctx.fillStyle = cab.invertPolarity ? 'rgba(239, 68, 68, 0.4)' : 'rgba(15, 23, 42, 0.85)';
      ctx.strokeStyle = cab.invertPolarity ? '#f87171' : color;
      ctx.lineWidth = isSel ? 2 : 1.25;
      ctx.fillRect(-wPx * 0.5, -hPx * 0.5, wPx, hPx);
      ctx.strokeRect(-wPx * 0.5, -hPx * 0.5, wPx, hPx);

      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(wPx * 0.5, -hPx * 0.4);
      ctx.lineTo(wPx * 0.5, hPx * 0.4);
      ctx.stroke();
      ctx.restore();
    }

    const originScr = worldToScreen(
      camera,
      cssWidth,
      cssHeight,
      sa.origin.x,
      mode === 'plan' ? sa.origin.y : sa.origin.z,
    );
    ctx.save();
    if (isSel) {
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(originScr.px, originScr.py, 10, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(originScr.px, originScr.py, 5, 0, Math.PI * 2);
    ctx.fill();
    occupiedPills?.push({
      x: originScr.px - 9,
      y: originScr.py - 9,
      w: 18,
      h: 18,
    });

    ctx.font = 'bold 10px -apple-system, BlinkMacSystemFont, sans-serif';
    const modeTag =
      sa.mode === 'cardioid-csa'
        ? 'CSA'
        : sa.mode === 'end-fire'
          ? 'EF'
          : sa.mode === 'delay-arc'
            ? 'ARC'
            : 'BS';
    const saLabel = `${sa.name} [${sa.boxCount}× ${modeTag}]${sa.muted ? ' (M)' : ''}`;
    const saTw = ctx.measureText(saLabel).width;
    const saTh = 13;
    const clampSaX = (x: number) => Math.max(44, Math.min(cssWidth - saTw - 6, x));
    const clampSaY = (y: number) => Math.max(4, Math.min(cssHeight - saTh - 4, y));
    const saCandidates = [
      { x: clampSaX(originScr.px + 10), y: clampSaY(originScr.py - 18) },
      { x: clampSaX(originScr.px + 10), y: clampSaY(originScr.py + 8) },
      { x: clampSaX(originScr.px - saTw - 10), y: clampSaY(originScr.py - 18), penalty: 6 },
      { x: clampSaX(originScr.px - saTw * 0.5), y: clampSaY(originScr.py + 16), penalty: 8 },
      { x: clampSaX(originScr.px - saTw * 0.5), y: clampSaY(originScr.py - 34), penalty: 12 },
      { x: clampSaX(originScr.px + 10), y: clampSaY(originScr.py + 28), penalty: 14 },
      { x: clampSaX(originScr.px + 10), y: clampSaY(originScr.py - 36), penalty: 14 },
      { x: clampSaX(originScr.px + 10), y: clampSaY(originScr.py + 52), penalty: 18 },
      { x: clampSaX(originScr.px + 10), y: clampSaY(originScr.py - 56), penalty: 18 },
      { x: clampSaX(originScr.px + 10), y: clampSaY(originScr.py + 74), penalty: 22 },
      { x: clampSaX(originScr.px + 10), y: clampSaY(originScr.py - 78), penalty: 22 },
      { x: clampSaX(originScr.px + 10), y: clampSaY(originScr.py + 96), penalty: 26 },
      { x: clampSaX(originScr.px + 10), y: clampSaY(originScr.py - 100), penalty: 26 },
    ];
    const saPos = chooseBestRectPlacement(saCandidates, saTw, saTh, occupiedPills ?? []);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.strokeStyle = 'rgba(6, 9, 17, 0.9)';
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.strokeText(saLabel, saPos.x, saPos.y);
    ctx.fillStyle = '#fde68a';
    ctx.fillText(saLabel, saPos.x, saPos.y);
    occupiedPills?.push({ x: saPos.x - 2, y: saPos.y - 1, w: saTw + 4, h: saTh + 2 });
    ctx.restore();
  }
}

/** Draws point-source loudspeaker enclosures, dispersion cones, and mirrored twins. */
export function drawPointSources(
  ctx: CanvasRenderingContext2D,
  params: {
    readonly mode: ViewportMode;
    readonly scene: ProjectScene;
    readonly speakerMap: ReadonlyMap<string, SpeakerDefinition>;
    readonly selected: SelectedEntity | null;
    readonly groupColors: ReadonlyMap<string, string>;
    readonly camera: ViewportCamera2D;
    readonly cssWidth: number;
    readonly cssHeight: number;
    readonly occupiedPills?: OccupiedPillRect[];
  },
): void {
  const {
    mode,
    scene,
    speakerMap,
    selected,
    groupColors,
    camera,
    cssWidth,
    cssHeight,
    occupiedPills,
  } = params;

  for (const ps of scene.pointSources) {
    const isSel = selected?.kind === 'point-source' && selected.id === ps.id;
    const color = groupColors.get(ps.dspGroupId) ?? '#38bdf8';
    const spk = speakerMap.get(ps.speakerId);

    if (ps.mirrorLeftRight && Math.abs(ps.position.y) > 1e-3 && mode === 'plan') {
      drawSinglePointSourceGlyph(ctx, {
        mode,
        camera,
        cssWidth,
        cssHeight,
        position: { x: ps.position.x, y: -ps.position.y, z: ps.position.z },
        orientation: {
          azimuthDeg: -ps.orientation.azimuthDeg,
          tiltDeg: ps.orientation.tiltDeg,
          rollDeg: -ps.orientation.rollDeg,
        },
        speaker: spk,
        color,
        label: formatMirroredSourceLabel(ps.name),
        isSelected: false,
        isMirroredTwin: true,
        muted: ps.muted,
        occupiedPills,
      });
    }

    drawSinglePointSourceGlyph(ctx, {
      mode,
      camera,
      cssWidth,
      cssHeight,
      position: ps.position,
      orientation: ps.orientation,
      speaker: spk,
      color,
      label: ps.name,
      isSelected: isSel,
      isMirroredTwin: false,
      muted: ps.muted,
      occupiedPills,
    });
  }
}

function drawSinglePointSourceGlyph(
  ctx: CanvasRenderingContext2D,
  params: {
    mode: ViewportMode;
    camera: ViewportCamera2D;
    cssWidth: number;
    cssHeight: number;
    position: { x: number; y: number; z: number };
    orientation: { azimuthDeg: number; tiltDeg: number; rollDeg: number };
    speaker: SpeakerDefinition | undefined;
    color: string;
    label: string;
    isSelected: boolean;
    isMirroredTwin: boolean;
    muted: boolean;
    occupiedPills?: OccupiedPillRect[];
  },
): void {
  const {
    mode,
    camera,
    cssWidth,
    cssHeight,
    position,
    orientation,
    speaker,
    color,
    occupiedPills,
  } = params;
  const p = worldToScreen(
    camera,
    cssWidth,
    cssHeight,
    position.x,
    mode === 'plan' ? position.y : position.z,
  );
  const aimAngleDeg = mode === 'plan' ? orientation.azimuthDeg : orientation.tiltDeg;
  const isRolled90 = Math.abs(Math.abs(orientation.rollDeg) - 90) < 45;
  const nominalBeamDeg = speaker
    ? mode === 'plan'
      ? isRolled90
        ? speaker.nominalDispersionDeg.vertical
        : speaker.nominalDispersionDeg.horizontal
      : isRolled90
        ? speaker.nominalDispersionDeg.horizontal
        : speaker.nominalDispersionDeg.vertical
    : 80;

  ctx.save();
  ctx.globalAlpha = params.muted ? 0.4 : params.isMirroredTwin ? 0.65 : 1.0;

  if (!params.muted && nominalBeamDeg < 200) {
    const coneLenPx = 6.5 * camera.pixelsPerMeter;
    const centerScreenRad = -aimAngleDeg * DEG_TO_RAD;
    const halfSpread = nominalBeamDeg * 0.5 * DEG_TO_RAD;

    ctx.beginPath();
    ctx.moveTo(p.px, p.py);
    ctx.arc(p.px, p.py, coneLenPx, centerScreenRad - halfSpread, centerScreenRad + halfSpread);
    ctx.closePath();
    ctx.fillStyle = params.isSelected ? 'rgba(56, 189, 248, 0.14)' : 'rgba(248, 250, 252, 0.05)';
    ctx.fill();
    ctx.strokeStyle = params.isSelected ? 'rgba(56, 189, 248, 0.55)' : 'rgba(248, 250, 252, 0.22)';
    ctx.lineWidth = 1;
    if (params.isMirroredTwin) ctx.setLineDash([4, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (!params.isMirroredTwin) {
    const handleWorld = getAimHandleWorldPoint(mode, position, orientation);
    const hScr = worldToScreen(camera, cssWidth, cssHeight, handleWorld.u, handleWorld.v);

    ctx.strokeStyle = color;
    ctx.lineWidth = params.isSelected ? 1.8 : 1.2;
    ctx.beginPath();
    ctx.moveTo(p.px, p.py);
    ctx.lineTo(hScr.px, hScr.py);
    ctx.stroke();

    ctx.fillStyle = params.isSelected ? '#ffffff' : color;
    ctx.strokeStyle = '#060911';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(hScr.px, hScr.py, params.isSelected ? 5 : 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.save();
  ctx.translate(p.px, p.py);
  ctx.rotate(-aimAngleDeg * DEG_TO_RAD);

  if (params.isSelected) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = '#0f172a';
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-6, -5);
  ctx.lineTo(6, -7.5);
  ctx.lineTo(6, 7.5);
  ctx.lineTo(-6, 5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  occupiedPills?.push({ x: p.px - 9, y: p.py - 9, w: 18, h: 18 });

  ctx.font = 'bold 10px -apple-system, BlinkMacSystemFont, sans-serif';
  const psLabel = `${params.label}${params.muted ? ' (M)' : ''}`;
  const psTw = ctx.measureText(psLabel).width;
  const psTh = 13;
  const clampPsX = (x: number) => Math.max(44, Math.min(cssWidth - psTw - 6, x));
  const clampPsY = (y: number) => Math.max(4, Math.min(cssHeight - psTh - 4, y));
  const psCandidates = [
    { x: clampPsX(p.px + 10), y: clampPsY(p.py - 18) },
    { x: clampPsX(p.px + 10), y: clampPsY(p.py + 8) },
    { x: clampPsX(p.px - psTw - 10), y: clampPsY(p.py - 18), penalty: 4 },
    { x: clampPsX(p.px - psTw - 10), y: clampPsY(p.py + 8), penalty: 5 },
    { x: clampPsX(p.px - psTw * 0.5), y: clampPsY(p.py - 26), penalty: 6 },
    { x: clampPsX(p.px - psTw * 0.5), y: clampPsY(p.py + 14), penalty: 6 },
    { x: clampPsX(p.px + 10), y: clampPsY(p.py - 34), penalty: 10 },
    { x: clampPsX(p.px + 10), y: clampPsY(p.py + 24), penalty: 10 },
    { x: clampPsX(p.px - psTw * 0.5), y: clampPsY(p.py - 44), penalty: 14 },
    { x: clampPsX(p.px - psTw * 0.5), y: clampPsY(p.py + 34), penalty: 14 },
    { x: clampPsX(p.px + 18), y: clampPsY(p.py - 56), penalty: 18 },
    { x: clampPsX(p.px + 18), y: clampPsY(p.py + 48), penalty: 18 },
  ];
  const psPos = chooseBestRectPlacement(psCandidates, psTw, psTh, occupiedPills ?? []);
  ctx.globalAlpha = params.muted ? 0.9 : params.isMirroredTwin ? 0.82 : 1.0;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.strokeStyle = 'rgba(6, 9, 17, 0.92)';
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.strokeText(psLabel, psPos.x, psPos.y);
  ctx.fillStyle = params.muted ? '#cbd5e1' : '#f8fafc';
  ctx.fillText(psLabel, psPos.x, psPos.y);
  occupiedPills?.push({ x: psPos.x - 2, y: psPos.y - 1, w: psTw + 4, h: psTh + 2 });

  ctx.restore();
}
