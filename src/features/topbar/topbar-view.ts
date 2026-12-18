// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Single-row 3-Zone Topbar template view (`src/ui/topbar/topbar-view.ts`),
 * composing `scene-popover.ts`, `heatmap-popover.ts`, and `analysis-band-options.ts`.
 */

import { type WcoSafeInsets } from 'stagebus/ui/controllers';
import {
  renderChevronDownSvg,
  renderHelpQuestionSvg,
  renderRedoIconSvg,
  renderUndoIconSvg,
} from 'stagebus/ui/icons';
import { type PopoverParentRootLike } from 'stagebus/ui/popover';
import { html, nothing, type TemplateResult } from 'lit';
import { findGroundReflector } from '../../domain/scene/ground-reflector.js';
import type { ProjectStore } from '../../state/project-store.js';
import type { ViewportLayoutMode } from '../../state/url-state.js';
import type { SimulationSnapshot } from '../../sim/sim-controller.js';
import { ANALYSIS_BAND_OPTIONS, matchBandOptionKey } from './analysis-band-options.js';
import { PALETTE_SWATCH_CSS, SHORT_RANGE_LABELS, renderHeatmapPopover } from './heatmap-popover.js';
import { renderScenePopover } from './scene-popover.js';
import {
  renderGroundBounceIconSvg,
  renderSpeakerCabinetIconSvg,
  renderWssAppMarkSvg,
} from './wss-icons.js';

/** Custom event payload map dispatched by `<wss-topbar>`. */
export interface WssTopbarEventMap {
  readonly 'select-preset': { readonly presetId: string };
  readonly 'open-projects': undefined;
  readonly 'save-snapshot': undefined;
  readonly 'save-project-file': undefined;
  readonly 'export-project-json': undefined;
  readonly 'import-project-json': undefined;
  readonly 'open-speaker-library': undefined;
  readonly 'prefetch-speaker-library': undefined;
  readonly 'prefetch-projects': undefined;
  readonly 'set-layout-mode': { readonly mode: ViewportLayoutMode };
  readonly 'toggle-chart-drawer': undefined;
  readonly 'prefetch-charts': undefined;
  readonly 'open-help': undefined;
}

/** Typed custom-event dispatcher passed from `<wss-topbar>` to view templates. */
export type TopbarEmitFn = <K extends keyof WssTopbarEventMap>(
  name: K,
  ...args: WssTopbarEventMap[K] extends undefined ? [] : [detail: WssTopbarEventMap[K]]
) => void;

/** Single props object consumed by `renderTopbar`. */
export interface TopbarRenderProps {
  readonly store: ProjectStore;
  readonly snapshot: SimulationSnapshot | null;
  readonly activePresetId: string;
  readonly layoutMode: ViewportLayoutMode;
  readonly chartDrawerExpanded: boolean;
  readonly wcoVisible?: boolean;
  readonly wcoInsets?: WcoSafeInsets;
  readonly updateReady?: boolean;
  readonly isSceneModified?: boolean;
  readonly activeFileName?: string;
  readonly hasUnsavedFileChanges?: boolean;
  readonly isOffline?: boolean;
  readonly popoverRoot?: PopoverParentRootLike;
  readonly onEmit: TopbarEmitFn;
}

/** Renders the 3-zone top toolbar and its anchored scene and heatmap popovers. */
export function renderTopbar(props: TopbarRenderProps): TemplateResult {
  const { store, snapshot, activePresetId, layoutMode, chartDrawerExpanded } = props;
  const scene = store.scene;
  const cmap = store.colormap;
  const stats = snapshot?.planGrid?.stats;
  const hasStats = Boolean(stats && stats.audienceSampleCount > 0);
  const groundRef = findGroundReflector(scene);
  const groundEnabled = groundRef?.enabled ?? false;
  const activeBandKey = matchBandOptionKey(scene.bandSelection);

  const rangeShort = SHORT_RANGE_LABELS[cmap.rangeMode];
  const heatmapPillLabel =
    cmap.isolineStepDb > 0 ? `${rangeShort} · ${cmap.isolineStepDb}dB` : rangeShort;

  const wcoStyle =
    props.wcoVisible && props.wcoInsets
      ? `--sbus-wco-left:${props.wcoInsets.left}px;--sbus-wco-right:${props.wcoInsets.right}px;--sbus-wco-top:${props.wcoInsets.top}px;--sbus-wco-height:${props.wcoInsets.height}px`
      : '';

  return html`
    <header
      class="sbus-topbar"
      role="toolbar"
      aria-label="WebSpeakerSim Workspace Toolbar"
      data-testid="app-topbar"
      data-doc-region="topbar"
      data-wco-visible=${String(Boolean(props.wcoVisible))}
      style=${wcoStyle || nothing}
    >
      <div class="sbus-topbar-track">
        <!-- Zone 1: Brand + Scene/Project Menu + Undo/Redo -->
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
            onSelectPreset: (presetId) => props.onEmit('select-preset', { presetId }),
            onOpenProjectsModal: () => props.onEmit('open-projects'),
            onPrefetchProjects: () => props.onEmit('prefetch-projects'),
            onSaveSnapshot: () => props.onEmit('save-snapshot'),
            onSaveProjectFile: () => props.onEmit('save-project-file'),
            onTriggerImportProjectJson: () => props.onEmit('import-project-json'),
            onExportProjectJson: () => props.onEmit('export-project-json'),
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

        <div class="sbus-topbar-spacer" aria-hidden="true"></div>

        <!-- Zone 2: Primary Band + Ground Bounce / Heatmap Split-Pill + Zero-Jitter Coverage LCD -->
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
              if (found) store.setBandSelection(found.selection);
            }}
          >
            ${ANALYSIS_BAND_OPTIONS.map(
              (opt) =>
                html`<option value=${opt.key} ?selected=${opt.key === activeBandKey}>
                  ${opt.label}
                </option>`,
            )}
          </select>

          <div
            class="sbus-split-pill"
            role="group"
            aria-label="Ground Reflection and Heatmap Display"
          >
            <button
              type="button"
              class="wss-bounce-btn"
              data-testid="btn-ground-bounce"
              aria-label="Ground Bounce"
              aria-pressed=${String(groundEnabled)}
              title="Toggle 1st-Order Ground Reflection (G)"
              @click=${() => store.setGroundReflection(!groundEnabled)}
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
              <span
                class="wss-palette-swatch"
                style="background:${PALETTE_SWATCH_CSS[cmap.palette]}"
                aria-hidden="true"
              ></span>
              <span class="sbus-hide-below-medium">${heatmapPillLabel}</span>
              ${renderChevronDownSvg()}
            </button>
          </div>

          ${renderHeatmapPopover({
            store,
            computeTimeMs: snapshot?.computeTimeMs ?? 0,
            popoverRoot: props.popoverRoot,
          })}

          <div
            class="sbus-lcd"
            data-testid="coverage-metrics"
            role="group"
            aria-label="Audience Coverage Telemetry"
          >
            <span class="sbus-lcd-kv">
              <span class="sbus-lcd-k">Mean</span>
              <span
                class="sbus-lcd-v"
                style="inline-size:8.0ch;color:var(--_sbus-accent-bright, #38bdf8)"
              >
                ${hasStats && stats ? `${stats.meanAudienceSplDb.toFixed(1)} dB` : '—'}
              </span>
            </span>
            <span class="sbus-lcd-sep sbus-hide-below-narrow" aria-hidden="true"></span>
            <span class="sbus-lcd-kv sbus-hide-below-narrow">
              <span class="sbus-lcd-k wss-lcd-unit-preserve">±3 dB</span>
              <span
                class="sbus-lcd-v ${
                  hasStats && stats && stats.homogeneityPlusMinus3DbPercent >= 75 ? 'good' : ''
                }"
                style="inline-size:3.8ch"
              >
                ${hasStats && stats ? `${stats.homogeneityPlusMinus3DbPercent.toFixed(0)}%` : '—'}
              </span>
            </span>
            <span class="sbus-lcd-sep sbus-hide-below-full" aria-hidden="true"></span>
            <span class="sbus-lcd-kv sbus-hide-below-full">
              <span class="sbus-lcd-k">Stage Rej</span>
              <span
                class="sbus-lcd-v ${
                  hasStats && stats && stats.audienceToStageRejectionDb !== null
                    ? stats.audienceToStageRejectionDb < 0
                      ? 'warn'
                      : stats.audienceToStageRejectionDb >= 6
                        ? 'good'
                        : ''
                    : ''
                }"
                style="inline-size:8.4ch"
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

        <div class="sbus-topbar-spacer" aria-hidden="true"></div>

        <!-- Zone 3: Speaker Library + Viewport Layout + Charts + Help -->
        <div class="sbus-topbar-zone">
          <button
            type="button"
            class="sbus-tb-pill sbus-tb-primary"
            data-testid="btn-speaker-library"
            aria-label="Speakers"
            title="Open Loudspeaker Library, Spec Builder & .gll/.clf/.frd Importer (L)"
            @pointerenter=${() => props.onEmit('prefetch-speaker-library')}
            @focusin=${() => props.onEmit('prefetch-speaker-library')}
            @click=${() => props.onEmit('open-speaker-library')}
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
              @click=${() => props.onEmit('set-layout-mode', { mode: 'split' })}
            >
              Split
            </button>
            <button
              type="button"
              class="sbus-seg-btn"
              data-testid="layout-plan"
              aria-pressed=${String(layoutMode === 'plan')}
              @click=${() => props.onEmit('set-layout-mode', { mode: 'plan' })}
            >
              Plan
            </button>
            <button
              type="button"
              class="sbus-seg-btn"
              data-testid="layout-section"
              aria-pressed=${String(layoutMode === 'section')}
              @click=${() => props.onEmit('set-layout-mode', { mode: 'section' })}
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
            @pointerenter=${() => props.onEmit('prefetch-charts')}
            @focusin=${() => props.onEmit('prefetch-charts')}
            @click=${() => props.onEmit('toggle-chart-drawer')}
          >
            Charts
          </button>

          <button
            type="button"
            class="sbus-tb-pill sbus-tb-icon-btn"
            data-testid="btn-help"
            data-update-ready=${String(Boolean(props.updateReady))}
            aria-label=${
              props.updateReady
                ? 'Help, Keyboard Shortcuts and App Update Ready'
                : 'Help, Keyboard Shortcuts and User Guide'
            }
            title=${
              props.updateReady
                ? 'Update Ready — Open Help, Shortcuts & Apply Update (?)'
                : 'Help, Keyboard Shortcuts, User Guide & Report Issue (?)'
            }
            @click=${() => props.onEmit('open-help')}
          >
            ${renderHelpQuestionSvg()}
            ${
              props.updateReady
                ? html`<span class="sbus-update-dot" aria-hidden="true"></span>`
                : nothing
            }
          </button>
        </div>
      </div>
    </header>
  `;
}
