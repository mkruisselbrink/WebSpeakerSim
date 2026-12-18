// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Single-row 3-Zone Topbar template view (`src/features/topbar/topbar-view.ts`),
 * composing `scene-popover.ts`, `heatmap-popover.ts`, and `analysis-band-options.ts`.
 */

import {
  renderChevronDownSvg,
  renderHelpQuestionSvg,
  renderRedoIconSvg,
  renderUndoIconSvg,
} from 'stagebus/ui/icons';
import type { PopoverParentRootLike } from 'stagebus/ui/popover';
import { html, nothing, type TemplateResult } from 'lit';
import { findGroundReflector } from '../../domain/scene/ground-reflector.js';
import type { ViewportLayoutMode } from '../../domain/scene/project-types.js';
import type { SimulationSnapshot } from '../../sim/sim-controller.js';
import type { ProjectStore } from '../../state/project-store.js';
import { ANALYSIS_BAND_OPTIONS, matchBandOptionKey } from './analysis-band-options.js';
import { SHORT_RANGE_LABELS, renderHeatmapPopover } from './heatmap-popover.js';
import { renderScenePopover } from './scene-popover.js';
import type { TopbarEmitFn } from './topbar-events.js';
import {
  renderGroundBounceIconSvg,
  renderSpeakerCabinetIconSvg,
  renderWssAppMarkSvg,
} from './wss-icons.js';

/** Props consumed by `renderTopbarZone1`. */
export interface TopbarZone1Props {
  readonly store: ProjectStore;
  readonly activePresetId: string;
  readonly isSceneModified?: boolean;
  readonly activeFileName?: string;
  readonly hasUnsavedFileChanges?: boolean;
  readonly isOffline?: boolean;
  readonly popoverRoot?: PopoverParentRootLike;
  readonly onEmit: TopbarEmitFn;
}

/** Props consumed by `renderTopbarZone3`. */
export interface TopbarZone3Props {
  readonly layoutMode: ViewportLayoutMode;
  readonly chartDrawerExpanded: boolean;
  readonly updateReady?: boolean;
  readonly onEmit: TopbarEmitFn;
}

/** Renders Zone 1 of the toolbar: Brand, Scene/Project Menu, and Undo/Redo. */
export function renderTopbarZone1(props: TopbarZone1Props): TemplateResult {
  const { store, activePresetId } = props;
  const scene = store.scene;

  return html`
    <div class="sbus-topbar-zone">
      <div class="sbus-brand">
        <span class="sbus-brand-mark">${renderWssAppMarkSvg()}</span>
        <span class="sbus-brand-name">WebSpeakerSim</span>
      </div>

      <button
        type="button"
        class="sbus-tb-pill wss-scene-pill"
        data-testid="btn-scene-popover"
        data-popover-trigger="wss-scene-popover"
        popovertarget="wss-scene-popover"
        aria-expanded="false"
        title="Switch Demo Venue Preset, Save/Load Projects, or Import/Export .wss-project.json"
      >
        <span class="sbus-pill-k sbus-hide-below-medium">Scene</span>
        <span class="sbus-pill-val">${scene.name}</span>
        ${
          props.isSceneModified
            ? html`<span
                class="wss-edited-badge sbus-hide-below-medium"
                title="Modified scene (autosaved to local browser session)"
                aria-label="Modified scene"
                >Edited</span
              >`
            : nothing
        }
        ${renderChevronDownSvg()}
      </button>

      ${renderScenePopover({
        activePresetId,
        isSceneModified: props.isSceneModified,
        activeFileName: props.activeFileName,
        hasUnsavedFileChanges: props.hasUnsavedFileChanges,
        isOffline: props.isOffline,
        popoverRoot: props.popoverRoot,
        onEmit: props.onEmit,
      })}

      <div class="sbus-segmented" role="group" aria-label="Edit History">
        <button
          type="button"
          class="sbus-seg-btn"
          data-testid="btn-undo"
          aria-label="Undo"
          aria-disabled=${String(!store.canUndo)}
          title="Undo (Cmd/Ctrl+Z)"
          @click=${() => {
            if (store.canUndo) store.undo();
          }}
        >
          ${renderUndoIconSvg()}
        </button>
        <button
          type="button"
          class="sbus-seg-btn"
          data-testid="btn-redo"
          aria-label="Redo"
          aria-disabled=${String(!store.canRedo)}
          title="Redo (Cmd/Ctrl+Shift+Z)"
          @click=${() => {
            if (store.canRedo) store.redo();
          }}
        >
          ${renderRedoIconSvg()}
        </button>
      </div>
    </div>
  `;
}

/** Renders Zone 2 of the toolbar: Band selector, Ground Bounce/Heatmap split pill, and Coverage LCD. */
export function renderTopbarZone2(
  store: ProjectStore,
  snapshot: SimulationSnapshot | null,
  popoverRoot?: PopoverParentRootLike,
): TemplateResult {
  const scene = store.scene;
  const cmap = store.view.colormap;
  const stats = snapshot?.planGrid?.stats;
  const hasStats = Boolean(stats && stats.audienceSampleCount > 0);
  const groundRef = findGroundReflector(scene);
  const groundEnabled = groundRef?.enabled ?? false;
  const activeBandKey = matchBandOptionKey(scene.bandSelection);
  const rangeShort = SHORT_RANGE_LABELS[cmap.rangeMode];
  const heatmapPillLabel =
    cmap.isolineStepDb > 0 ? `${rangeShort} · ${cmap.isolineStepDb}dB` : rangeShort;

  return html`
    <div class="sbus-topbar-zone">
      <select
        id="band-select"
        name="analysis-band"
        aria-label="Analysis Frequency Band"
        data-testid="band-select"
        class="sbus-tb-select wss-band-select"
        title="Acoustic Analysis Frequency Band"
        .value=${activeBandKey}
        @change=${(ev: Event) => {
          const key = (ev.target as HTMLSelectElement).value;
          const found = ANALYSIS_BAND_OPTIONS.find((o) => o.key === key);
          if (found) store.venue.setBandSelection(found.selection);
        }}
      >
        ${ANALYSIS_BAND_OPTIONS.map(
          (opt) =>
            html`<option value=${opt.key} ?selected=${opt.key === activeBandKey}>
              ${opt.label}
            </option>`,
        )}
      </select>

      <div class="sbus-split-pill" role="group" aria-label="Ground Reflection and Heatmap Display">
        <button
          type="button"
          class="wss-bounce-btn"
          data-testid="btn-ground-bounce"
          aria-label="Ground Bounce"
          aria-pressed=${String(groundEnabled)}
          title="Toggle 1st-Order Ground Reflection (G)"
          @click=${() => store.venue.setGroundReflection(!groundEnabled)}
        >
          ${renderGroundBounceIconSvg()}
          <span class="sbus-hide-below-medium">Bounce</span>
        </button>
        <button
          type="button"
          class="wss-heatmap-btn"
          data-testid="btn-heatmap-popover"
          data-popover-trigger="wss-heatmap-popover"
          popovertarget="wss-heatmap-popover"
          aria-label="Heatmap Scale, Palette and Contours"
          aria-expanded="false"
          title="Configure SPL Color Window, Palette, Isobar Contours & Stepped Bands"
        >
          <span class="wss-palette-swatch" data-palette=${cmap.palette} aria-hidden="true"></span>
          <span class="sbus-hide-below-medium">${heatmapPillLabel}</span>
          ${renderChevronDownSvg()}
        </button>
      </div>

      ${renderHeatmapPopover({
        store,
        computeTimeMs: snapshot?.computeTimeMs ?? 0,
        popoverRoot,
      })}

      <div
        class="sbus-lcd"
        data-testid="coverage-metrics"
        role="group"
        aria-label="Audience Coverage Telemetry"
      >
        <span class="sbus-lcd-kv">
          <span class="sbus-lcd-k">Mean</span>
          <span class="sbus-lcd-v wss-lcd-mean">
            ${hasStats && stats ? `${stats.meanAudienceSplDb.toFixed(1)} dB` : '—'}
          </span>
        </span>
        <span class="sbus-lcd-sep sbus-hide-below-narrow" aria-hidden="true"></span>
        <span class="sbus-lcd-kv sbus-hide-below-narrow">
          <span class="sbus-lcd-k wss-lcd-unit-preserve">±3 dB</span>
          <span
            class="sbus-lcd-v wss-lcd-homog ${
              hasStats && stats && stats.homogeneityPlusMinus3DbPercent >= 75 ? 'good' : ''
            }"
          >
            ${hasStats && stats ? `${stats.homogeneityPlusMinus3DbPercent.toFixed(0)}%` : '—'}
          </span>
        </span>
        <span class="sbus-lcd-sep sbus-hide-below-full" aria-hidden="true"></span>
        <span class="sbus-lcd-kv sbus-hide-below-full">
          <span class="sbus-lcd-k">Stage Rej</span>
          <span
            class="sbus-lcd-v wss-lcd-stagerej ${
              hasStats && stats && stats.audienceToStageRejectionDb !== null
                ? stats.audienceToStageRejectionDb < 0
                  ? 'warn'
                  : stats.audienceToStageRejectionDb >= 6
                    ? 'good'
                    : ''
                : ''
            }"
          >
            ${
              hasStats && stats && stats.audienceToStageRejectionDb !== null
                ? `${stats.audienceToStageRejectionDb.toFixed(1)} dB`
                : '—'
            }
          </span>
        </span>
      </div>
    </div>
  `;
}

/** Renders Zone 3 of the toolbar: Speaker Library, Viewport Layout, Charts toggle, and Help. */
export function renderTopbarZone3(props: TopbarZone3Props): TemplateResult {
  const { layoutMode, chartDrawerExpanded, updateReady, onEmit } = props;
  return html`
    <div class="sbus-topbar-zone">
      <button
        type="button"
        class="sbus-tb-pill sbus-tb-primary"
        data-testid="btn-speaker-library"
        aria-label="Speakers"
        title="Open Loudspeaker Library, Spec Builder & .gll/.clf/.frd Importer (L)"
        @pointerenter=${() => onEmit('prefetch-speaker-library')}
        @focusin=${() => onEmit('prefetch-speaker-library')}
        @click=${() => onEmit('open-speaker-library')}
      >
        ${renderSpeakerCabinetIconSvg()}
        <span class="sbus-hide-below-medium">Speakers</span>
      </button>

      <div class="sbus-segmented" role="group" aria-label="Viewport layout">
        <button
          type="button"
          class="sbus-seg-btn"
          data-testid="layout-split"
          aria-pressed=${String(layoutMode === 'split')}
          @click=${() => onEmit('set-layout-mode', { mode: 'split' })}
        >
          Split
        </button>
        <button
          type="button"
          class="sbus-seg-btn"
          data-testid="layout-plan"
          aria-pressed=${String(layoutMode === 'plan')}
          @click=${() => onEmit('set-layout-mode', { mode: 'plan' })}
        >
          Plan
        </button>
        <button
          type="button"
          class="sbus-seg-btn"
          data-testid="layout-section"
          aria-pressed=${String(layoutMode === 'section')}
          @click=${() => onEmit('set-layout-mode', { mode: 'section' })}
        >
          Section
        </button>
      </div>

      <button
        type="button"
        class="sbus-tb-pill"
        data-testid="btn-toggle-charts"
        aria-pressed=${String(chartDrawerExpanded)}
        title="Toggle Frequency Response & Histogram Drawer"
        @pointerenter=${() => onEmit('prefetch-charts')}
        @focusin=${() => onEmit('prefetch-charts')}
        @click=${() => onEmit('toggle-chart-drawer')}
      >
        Charts
      </button>

      <button
        type="button"
        class="sbus-tb-pill sbus-tb-icon-btn"
        data-testid="btn-help"
        data-update-ready=${String(Boolean(updateReady))}
        aria-label=${
          updateReady
            ? 'Help, Keyboard Shortcuts and App Update Ready'
            : 'Help, Keyboard Shortcuts and User Guide'
        }
        title=${
          updateReady
            ? 'Update Ready — Open Help, Shortcuts & Apply Update (?)'
            : 'Help, Keyboard Shortcuts, User Guide & Report Issue (?)'
        }
        @click=${() => onEmit('open-help')}
      >
        ${renderHelpQuestionSvg()}
        ${updateReady ? html`<span class="sbus-update-dot" aria-hidden="true"></span>` : nothing}
      </button>
    </div>
  `;
}
