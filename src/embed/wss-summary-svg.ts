// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure zero-DOM vector summary SVG generator (`print_color` and `print_bw`)
 * for StageManifest advancing packets, share views, and offline previews.
 */

import { computeSpeedOfSoundMpS } from 'stagebus/acoustics';
import type { EmbeddedPlotSvgExport } from 'stagebus/embed/contracts';
import type { CoverageStatistics } from '../domain/acoustics/coverage-stats.js';
import {
  formatMirroredSourceLabel,
  isPointSourceMirrored,
  pointSourceCabinetCount,
} from '../domain/acoustics/radiator-expander.js';
import {
  clampSubArrayBoxCount,
  expandSubwooferArray,
} from '../domain/acoustics/sub-array-designer.js';
import { DEG_TO_RAD } from '../domain/acoustics/transform3d.js';
import type { ProjectScene, SubArrayMode } from '../domain/scene/project-types.js';
import type { SpeakerDefinition } from '../domain/speaker/speaker-schema.js';

/** Inputs for generating pure-vector summary SVG snapshots. */
export interface BuildWssSummarySvgsInput {
  readonly scene: ProjectScene;
  readonly speakerMap: ReadonlyMap<string, SpeakerDefinition>;
  readonly coverageStats?: CoverageStatistics | null;
  readonly colorModes?: readonly ('print_color' | 'print_bw')[];
}

interface PlotViewport {
  readonly scale: number;
  readonly xCenter: number;
  readonly yCenter: number;
  readonly boxCenterX: number;
  readonly boxCenterY: number;
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

interface SvgThemePalette {
  readonly bg: string;
  readonly headerBg: string;
  readonly border: string;
  readonly grid: string;
  readonly axis: string;
  readonly textPrimary: string;
  readonly textMuted: string;
  readonly audienceFill: string;
  readonly audienceStroke: string;
  readonly stageFill: string;
  readonly stageStroke: string;
  readonly topFill: string;
  readonly topStroke: string;
  readonly coneFill: string;
  readonly coneStroke: string;
  readonly subFill: string;
  readonly subStroke: string;
  readonly subInvFill: string;
  readonly subInvStroke: string;
  readonly micStroke: string;
  readonly cardBg: string;
}

const COLOR_PALETTE: SvgThemePalette = {
  bg: '#ffffff',
  headerBg: '#f8fafc',
  border: '#cbd5e1',
  grid: '#e2e8f0',
  axis: '#94a3b8',
  textPrimary: '#0f172a',
  textMuted: '#475569',
  audienceFill: 'rgba(14, 165, 233, 0.10)',
  audienceStroke: '#0284c7',
  stageFill: 'rgba(245, 158, 11, 0.14)',
  stageStroke: '#d97706',
  topFill: '#0f172a',
  topStroke: '#0284c7',
  coneFill: 'rgba(14, 165, 233, 0.12)',
  coneStroke: 'rgba(2, 132, 199, 0.55)',
  subFill: '#1e293b',
  subStroke: '#d97706',
  subInvFill: '#fee2e2',
  subInvStroke: '#dc2626',
  micStroke: '#059669',
  cardBg: '#f8fafc',
};

const BW_PALETTE: SvgThemePalette = {
  bg: '#ffffff',
  headerBg: '#f3f4f6',
  border: '#9ca3af',
  grid: '#e5e7eb',
  axis: '#6b7280',
  textPrimary: '#111827',
  textMuted: '#4b5563',
  audienceFill: '#f9fafb',
  audienceStroke: '#374151',
  stageFill: '#e5e7eb',
  stageStroke: '#111827',
  topFill: '#111827',
  topStroke: '#111827',
  coneFill: 'rgba(17, 24, 39, 0.08)',
  coneStroke: '#4b5563',
  subFill: '#1f2937',
  subStroke: '#111827',
  subInvFill: '#ffffff',
  subInvStroke: '#111827',
  micStroke: '#111827',
  cardBg: '#f9fafb',
};

const SUB_MODE_TAGS: Readonly<Record<SubArrayMode, string>> = {
  broadside: 'BS',
  'cardioid-csa': 'CSA',
  'end-fire': 'EF',
  'delay-arc': 'ARC',
};

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function fmt(n: number): string {
  return Number.isFinite(n) ? n.toFixed(1) : '0.0';
}

function chooseStepM(spanM: number): number {
  const target = Math.max(1, spanM / 8);
  const candidates = [1, 2, 5, 10, 20, 50];
  for (const c of candidates) {
    if (c >= target) return c;
  }
  let step = 50;
  while (Number.isFinite(spanM) && spanM / step > 40) step *= 2;
  return step;
}

function createPlotViewport(scene: ProjectScene): PlotViewport {
  const left = 56;
  const top = 74;
  const width = 876;
  const height = 428;
  const xMin = scene.planBounds.xMin;
  const xMax = Math.max(xMin + 2, scene.planBounds.xMax);
  const yMin = scene.planBounds.yMin;
  const yMax = Math.max(yMin + 2, scene.planBounds.yMax);
  const spanX = xMax - xMin;
  const spanY = yMax - yMin;
  const scale = Math.min((width - 24) / spanX, (height - 24) / spanY);
  return {
    scale,
    xCenter: 0.5 * (xMin + xMax),
    yCenter: 0.5 * (yMin + yMax),
    boxCenterX: left + width * 0.5,
    boxCenterY: top + height * 0.5,
    left,
    top,
    width,
    height,
  };
}

function toSvgX(vp: PlotViewport, worldX: number): number {
  return vp.boxCenterX + (worldX - vp.xCenter) * vp.scale;
}

function toSvgY(vp: PlotViewport, worldY: number): number {
  return vp.boxCenterY - (worldY - vp.yCenter) * vp.scale;
}

function formatBandSummary(scene: ProjectScene): string {
  const band = scene.bandSelection;
  return band.kind === 'single' ? `${band.frequencyHz} Hz` : band.label;
}

function renderGridAndAxes(vp: PlotViewport, pal: SvgThemePalette): string[] {
  const out: string[] = [];
  const xHalfSpan = (vp.width * 0.5) / vp.scale;
  const yHalfSpan = (vp.height * 0.5) / vp.scale;
  const uMin = vp.xCenter - xHalfSpan;
  const uMax = vp.xCenter + xHalfSpan;
  const vMin = vp.yCenter - yHalfSpan;
  const vMax = vp.yCenter + yHalfSpan;
  const step = chooseStepM(Math.max(uMax - uMin, vMax - vMin));

  const uStart = Math.ceil(uMin / step) * step;
  for (let u = uStart; u <= uMax + 1e-6; u += step) {
    const px = toSvgX(vp, u);
    const isZero = Math.abs(u) < 1e-6;
    out.push(
      `<line x1="${fmt(px)}" y1="${vp.top}" x2="${fmt(px)}" y2="${vp.top + vp.height}" stroke="${isZero ? pal.axis : pal.grid}" stroke-width="${isZero ? '1.2' : '0.8'}"/>`,
    );
    out.push(
      `<text x="${fmt(px)}" y="${vp.top + vp.height + 14}" font-size="9.5" text-anchor="middle" fill="${pal.textMuted}">${escapeXml(Number.isInteger(u) ? `${u}m` : `${u.toFixed(1)}m`)}</text>`,
    );
  }

  const vStart = Math.ceil(vMin / step) * step;
  for (let v = vStart; v <= vMax + 1e-6; v += step) {
    const py = toSvgY(vp, v);
    const isZero = Math.abs(v) < 1e-6;
    out.push(
      `<line x1="${vp.left}" y1="${fmt(py)}" x2="${vp.left + vp.width}" y2="${fmt(py)}" stroke="${isZero ? pal.axis : pal.grid}" stroke-width="${isZero ? '1.2' : '0.8'}"/>`,
    );
    out.push(
      `<text x="${vp.left - 6}" y="${fmt(py + 3)}" font-size="9.5" text-anchor="end" fill="${pal.textMuted}">${escapeXml(Number.isInteger(v) ? `${v}m` : `${v.toFixed(1)}m`)}</text>`,
    );
  }

  return out;
}

function renderSurfaces(scene: ProjectScene, vp: PlotViewport, pal: SvgThemePalette): string[] {
  const out: string[] = [];
  for (const surf of scene.surfaces) {
    if (!surf.enabled) continue;
    const hw0 = surf.widthStart * 0.5;
    const hw1 = surf.widthEnd * 0.5;
    const pts = [
      `${fmt(toSvgX(vp, surf.xStart))},${fmt(toSvgY(vp, surf.yCenter + hw0))}`,
      `${fmt(toSvgX(vp, surf.xEnd))},${fmt(toSvgY(vp, surf.yCenter + hw1))}`,
      `${fmt(toSvgX(vp, surf.xEnd))},${fmt(toSvgY(vp, surf.yCenter - hw1))}`,
      `${fmt(toSvgX(vp, surf.xStart))},${fmt(toSvgY(vp, surf.yCenter - hw0))}`,
    ].join(' ');
    const isStage = surf.role === 'stage';
    const fill = isStage ? pal.stageFill : pal.audienceFill;
    const stroke = isStage ? pal.stageStroke : pal.audienceStroke;
    const dash = isStage ? ' stroke-dasharray="5,3"' : '';
    out.push(
      `<polygon points="${pts}" fill="${fill}" stroke="${stroke}" stroke-width="1.5"${dash}/>`,
    );
    const labelX = toSvgX(vp, 0.5 * (surf.xStart + surf.xEnd));
    const labelY = toSvgY(vp, surf.yCenter) + 3;
    out.push(
      `<text x="${fmt(labelX)}" y="${fmt(labelY)}" font-size="10" font-weight="600" text-anchor="middle" fill="${pal.textMuted}">${escapeXml(surf.name)}</text>`,
    );
  }
  return out;
}

function renderSinglePointSource(
  vp: PlotViewport,
  pal: SvgThemePalette,
  params: {
    readonly x: number;
    readonly y: number;
    readonly azimuthDeg: number;
    readonly rollDeg: number;
    readonly speaker: SpeakerDefinition | undefined;
    readonly label: string;
    readonly muted: boolean;
    readonly isMirror: boolean;
  },
): string[] {
  const out: string[] = [];
  const cx = toSvgX(vp, params.x);
  const cy = toSvgY(vp, params.y);
  const isRolled90 = Math.abs(Math.abs(params.rollDeg) - 90) < 45;
  const dispDeg = params.speaker
    ? isRolled90
      ? params.speaker.nominalDispersionDeg.vertical
      : params.speaker.nominalDispersionDeg.horizontal
    : 80;
  const opacity = params.muted ? '0.45' : params.isMirror ? '0.72' : '1';

  out.push(`<g opacity="${opacity}">`);
  if (!params.muted && dispDeg < 200) {
    const rPx = Math.max(24, 6.0 * vp.scale);
    const centerRad = -params.azimuthDeg * DEG_TO_RAD;
    const halfSpread = dispDeg * 0.5 * DEG_TO_RAD;
    const x1 = cx + rPx * Math.cos(centerRad - halfSpread);
    const y1 = cy + rPx * Math.sin(centerRad - halfSpread);
    const x2 = cx + rPx * Math.cos(centerRad + halfSpread);
    const y2 = cy + rPx * Math.sin(centerRad + halfSpread);
    const largeArc = dispDeg > 180 ? 1 : 0;
    const dash = params.isMirror ? ' stroke-dasharray="4,3"' : '';
    out.push(
      `<path d="M ${fmt(cx)} ${fmt(cy)} L ${fmt(x1)} ${fmt(y1)} A ${fmt(rPx)} ${fmt(rPx)} 0 ${largeArc} 1 ${fmt(x2)} ${fmt(y2)} Z" fill="${pal.coneFill}" stroke="${pal.coneStroke}" stroke-width="1"${dash}/>`,
    );
  }

  out.push(
    `<g transform="translate(${fmt(cx)} ${fmt(cy)}) rotate(${fmt(-params.azimuthDeg)})"><polygon points="-6,-5 6,-7.5 6,7.5 -6,5" fill="${pal.topFill}" stroke="${pal.topStroke}" stroke-width="1.6"/></g>`,
  );
  const textLabel = `${params.label}${params.muted ? ' (M)' : ''}`;
  out.push(
    `<text x="${fmt(cx + 10)}" y="${fmt(cy - 8)}" font-size="9.5" font-weight="600" fill="${pal.textPrimary}">${escapeXml(textLabel)}</text>`,
  );
  out.push('</g>');
  return out;
}

function renderPointSources(
  scene: ProjectScene,
  speakerMap: ReadonlyMap<string, SpeakerDefinition>,
  vp: PlotViewport,
  pal: SvgThemePalette,
): string[] {
  const out: string[] = [];
  for (const ps of scene.pointSources) {
    const spk = speakerMap.get(ps.speakerId);
    if (isPointSourceMirrored(ps)) {
      out.push(
        ...renderSinglePointSource(vp, pal, {
          x: ps.position.x,
          y: -ps.position.y,
          azimuthDeg: -ps.orientation.azimuthDeg,
          rollDeg: -ps.orientation.rollDeg,
          speaker: spk,
          label: formatMirroredSourceLabel(ps.name),
          muted: ps.muted,
          isMirror: true,
        }),
      );
    }
    out.push(
      ...renderSinglePointSource(vp, pal, {
        x: ps.position.x,
        y: ps.position.y,
        azimuthDeg: ps.orientation.azimuthDeg,
        rollDeg: ps.orientation.rollDeg,
        speaker: spk,
        label: ps.name,
        muted: ps.muted,
        isMirror: false,
      }),
    );
  }
  return out;
}

function renderSubArrays(
  scene: ProjectScene,
  speakerMap: ReadonlyMap<string, SpeakerDefinition>,
  vp: PlotViewport,
  pal: SvgThemePalette,
): string[] {
  const out: string[] = [];
  const c = computeSpeedOfSoundMpS(scene.atmosphere);
  for (const sa of scene.subArrays) {
    const cabs = expandSubwooferArray(sa, c);
    const spk = speakerMap.get(sa.speakerId);
    const cabW = spk?.dimensionsMeters.width ?? 0.6;
    const cabD = spk?.dimensionsMeters.depth ?? 0.7;
    const wPx = Math.max(7, cabD * vp.scale);
    const hPx = Math.max(7, cabW * vp.scale);
    const opacity = sa.muted ? '0.45' : '1';
    out.push(`<g opacity="${opacity}">`);
    for (const cab of cabs) {
      const cx = toSvgX(vp, cab.position.x);
      const cy = toSvgY(vp, cab.position.y);
      const fill = cab.invertPolarity ? pal.subInvFill : pal.subFill;
      const stroke = cab.invertPolarity ? pal.subInvStroke : pal.subStroke;
      const dash = cab.invertPolarity ? ' stroke-dasharray="3,2"' : '';
      out.push(
        `<g transform="translate(${fmt(cx)} ${fmt(cy)}) rotate(${fmt(-cab.orientation.azimuthDeg)})"><rect x="${fmt(-wPx * 0.5)}" y="${fmt(-hPx * 0.5)}" width="${fmt(wPx)}" height="${fmt(hPx)}" fill="${fill}" stroke="${stroke}" stroke-width="1.3"${dash}/>${cab.invertPolarity ? `<text x="0" y="3" font-size="8" font-weight="700" text-anchor="middle" fill="${pal.subInvStroke}">Ø</text>` : ''}</g>`,
      );
    }
    const ox = toSvgX(vp, sa.origin.x);
    const oy = toSvgY(vp, sa.origin.y);
    const boxCount = clampSubArrayBoxCount(sa.boxCount);
    const label = `${sa.name} [${boxCount}× ${SUB_MODE_TAGS[sa.mode]}]${sa.muted ? ' (M)' : ''}`;
    out.push(
      `<text x="${fmt(ox + 10)}" y="${fmt(oy + 12)}" font-size="9.5" font-weight="600" fill="${pal.textPrimary}">${escapeXml(label)}</text>`,
    );
    out.push('</g>');
  }
  return out;
}

function renderVirtualMics(scene: ProjectScene, vp: PlotViewport, pal: SvgThemePalette): string[] {
  const out: string[] = [];
  for (const mic of scene.virtualMics) {
    if (!mic.enabled) continue;
    const cx = toSvgX(vp, mic.position.x);
    const cy = toSvgY(vp, mic.position.y);
    out.push(
      `<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="4.5" fill="${pal.bg}" stroke="${pal.micStroke}" stroke-width="1.6"/>`,
    );
    out.push(
      `<line x1="${fmt(cx - 6)}" y1="${fmt(cy)}" x2="${fmt(cx + 6)}" y2="${fmt(cy)}" stroke="${pal.micStroke}" stroke-width="1"/>`,
    );
    out.push(
      `<line x1="${fmt(cx)}" y1="${fmt(cy - 6)}" x2="${fmt(cx)}" y2="${fmt(cy + 6)}" stroke="${pal.micStroke}" stroke-width="1"/>`,
    );
    out.push(
      `<text x="${fmt(cx + 8)}" y="${fmt(cy + 3)}" font-size="9.5" fill="${pal.textPrimary}">${escapeXml(mic.name)}</text>`,
    );
  }
  return out;
}

function renderBottomCards(
  scene: ProjectScene,
  coverageStats: CoverageStatistics | null | undefined,
  pal: SvgThemePalette,
): string[] {
  let totalTops = 0;
  for (const ps of scene.pointSources) {
    totalTops += pointSourceCabinetCount(ps);
  }
  let totalSubs = 0;
  for (const sa of scene.subArrays) {
    totalSubs += clampSubArrayBoxCount(sa.boxCount);
  }
  const enabledMics = scene.virtualMics.filter((m) => m.enabled).length;
  const hasStats = Boolean(coverageStats && coverageStats.audienceSampleCount > 0);
  const meanSpl = hasStats ? `${coverageStats!.meanAudienceSplDb.toFixed(1)} dB` : '—';
  const homo = hasStats ? `${coverageStats!.homogeneityPlusMinus3DbPercent.toFixed(0)}%` : '—';
  const rej =
    hasStats && coverageStats!.audienceToStageRejectionDb !== null
      ? `${coverageStats!.audienceToStageRejectionDb.toFixed(1)} dB`
      : '—';

  const cards = [
    { label: 'Mains / Tops', value: `${totalTops}` },
    { label: 'Subwoofers', value: `${totalSubs}` },
    { label: 'DSP Groups / Mics', value: `${scene.dspGroups.length} / ${enabledMics}` },
    { label: 'Mean Audience SPL', value: meanSpl },
    { label: '±3 dB Homogeneity', value: homo },
    { label: 'Stage Rejection', value: rej },
  ];

  const out: string[] = [];
  const startX = 24;
  const gap = 10;
  const cardW = (912 - gap * (cards.length - 1)) / cards.length;
  const y = 536;
  const h = 80;
  cards.forEach((card, idx) => {
    const x = startX + idx * (cardW + gap);
    out.push(
      `<rect x="${fmt(x)}" y="${y}" width="${fmt(cardW)}" height="${h}" rx="6" fill="${pal.cardBg}" stroke="${pal.border}" stroke-width="1"/>`,
    );
    out.push(
      `<text x="${fmt(x + 12)}" y="${y + 26}" font-size="10" fill="${pal.textMuted}">${escapeXml(card.label)}</text>`,
    );
    out.push(
      `<text x="${fmt(x + 12)}" y="${y + 56}" font-size="18" font-weight="700" fill="${pal.textPrimary}">${escapeXml(card.value)}</text>`,
    );
  });
  return out;
}

function renderSingleSummarySvg(
  scene: ProjectScene,
  speakerMap: ReadonlyMap<string, SpeakerDefinition>,
  coverageStats: CoverageStatistics | null | undefined,
  colorMode: 'print_color' | 'print_bw',
): string {
  const pal = colorMode === 'print_bw' ? BW_PALETTE : COLOR_PALETTE;
  const vp = createPlotViewport(scene);
  const clipId = `wss-plot-clip-${colorMode}`;
  const title = scene.name.trim() || 'Acoustic Sim';
  const subtitle = `${formatBandSummary(scene)} · ${scene.atmosphere.temperatureCelsius.toFixed(0)}°C · ${scene.atmosphere.relativeHumidityPercent.toFixed(0)}% RH · Drive ${scene.driveOffsetDb >= 0 ? '+' : ''}${scene.driveOffsetDb.toFixed(1)} dB`;

  const lines: string[] = [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 640" width="960" height="640" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif">',
    `<defs><clipPath id="${clipId}"><rect x="${vp.left}" y="${vp.top}" width="${vp.width}" height="${vp.height}"/></clipPath></defs>`,
    `<rect x="0" y="0" width="960" height="640" fill="${pal.bg}"/>`,
    `<rect x="0" y="0" width="960" height="58" fill="${pal.headerBg}"/>`,
    `<line x1="0" y1="58" x2="960" y2="58" stroke="${pal.border}" stroke-width="1"/>`,
    `<text x="24" y="25" font-size="15" font-weight="700" fill="${pal.textPrimary}">${escapeXml(title)}</text>`,
    `<text x="24" y="45" font-size="11" fill="${pal.textMuted}">${escapeXml(subtitle)}</text>`,
    `<text x="936" y="34" font-size="10.5" font-weight="600" text-anchor="end" fill="${pal.textMuted}">WebSpeakerSim Plan (${colorMode === 'print_bw' ? 'B&amp;W' : 'Color'})</text>`,
    `<rect x="${vp.left}" y="${vp.top}" width="${vp.width}" height="${vp.height}" fill="${pal.bg}" stroke="${pal.border}" stroke-width="1"/>`,
    ...renderGridAndAxes(vp, pal),
    `<g clip-path="url(#${clipId})">`,
    ...renderSurfaces(scene, vp, pal),
    ...renderPointSources(scene, speakerMap, vp, pal),
    ...renderSubArrays(scene, speakerMap, vp, pal),
    ...renderVirtualMics(scene, vp, pal),
    '</g>',
    ...renderBottomCards(scene, coverageStats, pal),
    '</svg>',
  ];

  return lines.join('\n');
}

/**
 * Generates pure-vector Plan View summary SVGs (`print_color` and `print_bw` by default)
 * ready for `EmbeddedDerivedExports.plotSvgs`.
 */
export function buildWssSummarySvgs(input: BuildWssSummarySvgsInput): EmbeddedPlotSvgExport[] {
  const colorModes = input.colorModes ?? ['print_color', 'print_bw'];
  const actId = input.scene.id.trim() || 'venue';
  const actName = input.scene.name.trim() || 'Acoustic Sim';
  return colorModes.map((colorMode) => ({
    actId,
    actName,
    colorMode,
    svg: renderSingleSummarySvg(input.scene, input.speakerMap, input.coverageStats, colorMode),
  }));
}
