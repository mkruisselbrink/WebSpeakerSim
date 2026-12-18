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

/** Callbacks and window-chrome state consumed by `renderTopbar`. */
export interface TopbarRenderCallbacks {
  readonly wcoVisible?: boolean;
  readonly wcoInsets?: WcoSafeInsets;
  readonly updateReady?: boolean;
  readonly isSceneModified?: boolean;
  readonly activeFileName?: string;
  readonly hasUnsavedFileChanges?: boolean;
  readonly isOffline?: boolean;
  readonly popoverRoot?: PopoverParentRootLike;
  readonly onSelectPreset: (presetId: string) => void;
  readonly onOpenProjectsModal: () => void;
  readonly onPrefetchProjects?: () => void;
  readonly onSaveSnapshot?: () => void;
  readonly onSaveProjectFile?: () => void;
  readonly onExportProjectJson: () => void;
  readonly onTriggerImportProjectJson: () => void;
  readonly onOpenSpeakerLibrary: () => void;
  readonly onPrefetchSpeakerLibrary?: () => void;
  readonly onSetLayoutMode: (mode: ViewportLayoutMode) => void;
  readonly onToggleChartDrawer: () => void;
  readonly onPrefetchCharts?: () => void;
  readonly onOpenHelp: () => void;
}

/** Renders the 3-zone top toolbar and its anchored scene and heatmap popovers. */
export function renderTopbar(
  store: ProjectStore,
  snapshot: SimulationSnapshot | null,
  activePresetId: string,
  layoutMode: ViewportLayoutMode,
  chartDrawerExpanded: boolean,
  cb: TopbarRenderCallbacks,
): TemplateResult {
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
    cb.wcoVisible && cb.wcoInsets
      ? `--sbus-wco-left:${cb.wcoInsets.left}px;--sbus-wco-right:${cb.wcoInsets.right}px;--sbus-wco-top:${cb.wcoInsets.top}px;--sbus-wco-height:${cb.wcoInsets.height}px`
      : '';

  return html`
    <header
      class="sbus-topbar"
      role="toolbar"
      aria-label="WebSpeakerSim Workspace Toolbar"
      data-testid="app-topbar"
      data-doc-region="topbar"
      data-wco-visible=${String(Boolean(cb.wcoVisible))}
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
              cb.isSceneModified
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
            isSceneModified: cb.isSceneModified,
            activeFileName: cb.activeFileName,
            hasUnsavedFileChanges: cb.hasUnsavedFileChanges,
            isOffline: cb.isOffline,
            popoverRoot: cb.popoverRoot,
            onSelectPreset: cb.onSelectPreset,
            onOpenProjectsModal: cb.onOpenProjectsModal,
            onPrefetchProjects: cb.onPrefetchProjects,
            onSaveSnapshot: cb.onSaveSnapshot,
            onSaveProjectFile: cb.onSaveProjectFile,
            onTriggerImportProjectJson: cb.onTriggerImportProjectJson,
            onExportProjectJson: cb.onExportProjectJson,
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
            popoverRoot: cb.popoverRoot,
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
            @pointerenter=${() => cb.onPrefetchSpeakerLibrary?.()}
            @focusin=${() => cb.onPrefetchSpeakerLibrary?.()}
            @click=${cb.onOpenSpeakerLibrary}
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
              @click=${() => cb.onSetLayoutMode('split')}
            >
              Split
            </button>
            <button
              type="button"
              class="sbus-seg-btn"
              data-testid="layout-plan"
              aria-pressed=${String(layoutMode === 'plan')}
              @click=${() => cb.onSetLayoutMode('plan')}
            >
              Plan
            </button>
            <button
              type="button"
              class="sbus-seg-btn"
              data-testid="layout-section"
              aria-pressed=${String(layoutMode === 'section')}
              @click=${() => cb.onSetLayoutMode('section')}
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
            @pointerenter=${() => cb.onPrefetchCharts?.()}
            @focusin=${() => cb.onPrefetchCharts?.()}
            @click=${cb.onToggleChartDrawer}
          >
            Charts
          </button>

          <button
            type="button"
            class="sbus-tb-pill sbus-tb-icon-btn"
            data-testid="btn-help"
            data-update-ready=${String(Boolean(cb.updateReady))}
            aria-label=${
              cb.updateReady
                ? 'Help, Keyboard Shortcuts and App Update Ready'
                : 'Help, Keyboard Shortcuts and User Guide'
            }
            title=${
              cb.updateReady
                ? 'Update Ready — Open Help, Shortcuts & Apply Update (?)'
                : 'Help, Keyboard Shortcuts, User Guide & Report Issue (?)'
            }
            @click=${cb.onOpenHelp}
          >
            ${renderHelpQuestionSvg()}
            ${
              cb.updateReady
                ? html`<span class="sbus-update-dot" aria-hidden="true"></span>`
                : nothing
            }
          </button>
        </div>
      </div>
    </header>
  `;
}
