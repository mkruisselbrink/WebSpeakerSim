// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Single-row 3-Zone Topbar template view (`src/features/topbar/topbar-view.ts`),
 * composing `scene-popover.ts`, `heatmap-popover.ts`, `analysis-band-options.ts`,
 * and an isolated `renderEmbeddedDocSlot` container for future multi-doc switcher swaps.
 */

import type { HostDocumentDescriptor } from 'stagebus/embed/contracts';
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
import type { EmbedDocSwitcherModule, TopbarEmitFn } from './topbar-events.js';
import {
  renderGroundBounceIconSvg,
  renderSpeakerCabinetIconSvg,
  renderWssAppMarkSvg,
} from './wss-icons.js';

/** Props consumed by `renderTopbarZone1`. */
export interface TopbarZone1Props {
  readonly store: ProjectStore;
  readonly activePresetId: string;
  readonly docTitle?: string;
  readonly dirty?: boolean;
  readonly readOnly?: boolean;
  readonly embedded?: boolean;
  readonly embedDocSwitcher?: EmbedDocSwitcherModule | null;
  readonly siblingDocuments?: readonly HostDocumentDescriptor[] | null;
  readonly activeDocumentId?: string;
  readonly activeDocumentRevision?: number | null;
  readonly canManageDocuments?: boolean;
  readonly saving?: boolean;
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
  readonly embedded?: boolean;
  readonly embeddedCanFullscreen?: boolean;
  readonly onEmit: TopbarEmitFn;
}

/** Renders Zone 1 of the toolbar: Brand/Start/Scene Menu (or Embedded Doc Slot + Save) and Undo/Redo. */
export function renderTopbarZone1(props: TopbarZone1Props): TemplateResult {
  const { store, activePresetId } = props;
  const scene = store.scene;
  const readOnly = Boolean(props.readOnly);
  const embedded = Boolean(props.embedded);
  const dirty = Boolean(props.dirty);
  const title = props.docTitle?.trim() || scene.name;

  return html`
    <div class="sbus-topbar-zone">
      ${
        embedded
          ? html`
              ${
                props.embedDocSwitcher
                  ? props.embedDocSwitcher.renderEmbeddedDocSlot({
                      docTitle: title,
                      dirty,
                      readOnly,
                      siblingDocuments: props.siblingDocuments,
                      activeDocumentId: props.activeDocumentId,
                      activeDocumentRevision: props.activeDocumentRevision,
                      canManageDocuments: props.canManageDocuments,
                      popoverRoot: props.popoverRoot,
                      onDocumentAction: (action, documentId) =>
                        props.onEmit(
                          'embed-document-action',
                          documentId ? { action, documentId } : { action },
                        ),
                    })
                  : html`<div class="wss-embed-doc-slot" data-embed-doc-slot="true">
                      <span class="wss-embed-doc-title" title=${title}>${title}</span>${
                        readOnly
                          ? html`<span class="wss-readonly-badge">View-Only</span>`
                          : dirty
                            ? html`<span class="wss-edited-badge">Unsaved</span>`
                            : nothing
                      }
                    </div>`
              }

              <button
                type="button"
                class="sbus-tb-pill sbus-tb-primary wss-embed-save-btn"
                data-testid="wss-embed-save-btn"
                data-short-label=${props.saving ? nothing : 'Save'}
                aria-label="Save to StageManifest"
                ?disabled=${readOnly || Boolean(props.saving)}
                title="Save acoustic simulation to StageManifest (Cmd/Ctrl+S)"
                @click=${() => {
                  if (!readOnly && !props.saving) props.onEmit('embed-save');
                }}
              >
                ${
                  props.saving
                    ? 'Saving…'
                    : html`<span class="wss-lbl-full">Save to StageManifest</span>`
                }
              </button>

              <button
                type="button"
                class="sbus-tb-pill"
                data-testid="btn-export-project"
                title="Export portable .wss-project.json bundle"
                @click=${() => props.onEmit('export-project-json')}
              >
                Export
              </button>

              <button
                type="button"
                class="sbus-tb-pill"
                data-testid="btn-import-project"
                ?disabled=${readOnly}
                title="Import .wss-project.json bundle"
                @click=${() => {
                  if (!readOnly) props.onEmit('import-project-json');
                }}
              >
                Import
              </button>
            `
          : html`
              <div class="sbus-brand">
                <span class="sbus-brand-mark">${renderWssAppMarkSvg()}</span>
                <span class="sbus-brand-name">WebSpeakerSim</span>
              </div>

              <button
                type="button"
                class="sbus-tb-pill"
                data-testid="btn-open-start"
                title="Return to Recent Projects & Demo Venues Start Picker"
                @click=${() => props.onEmit('open-start')}
              >
                Projects
              </button>

              <button
                type="button"
                class="sbus-tb-pill wss-scene-pill"
                data-testid="btn-scene-popover"
                data-popover-trigger="wss-scene-popover"
                popovertarget="wss-scene-popover"
                aria-expanded="false"
                title="Switch Demo Venue Preset, Save, or Import/Export .wss-project.json"
              >
                <span class="sbus-pill-k sbus-hide-below-xlarge">Scene</span>
                <span class="sbus-pill-val">${title}</span>
                ${
                  readOnly
                    ? html`<span class="wss-readonly-badge sbus-hide-below-medium">View-Only</span>`
                    : props.isSceneModified || dirty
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
                readOnly,
                isSceneModified: props.isSceneModified,
                activeFileName: props.activeFileName,
                hasUnsavedFileChanges: props.hasUnsavedFileChanges,
                isOffline: props.isOffline,
                popoverRoot: props.popoverRoot,
                onEmit: props.onEmit,
              })}
            `
      }

      <div class="sbus-segmented" role="group" aria-label="Edit History">
        <button
          type="button"
          class="sbus-seg-btn"
          data-testid="btn-undo"
          aria-label="Undo"
          aria-disabled=${String(readOnly || !store.canUndo)}
          ?disabled=${readOnly || !store.canUndo}
          title="Undo (Cmd/Ctrl+Z)"
          @click=${() => {
            if (!readOnly && store.canUndo) store.undo();
          }}
        >
          ${renderUndoIconSvg()}
        </button>
        <button
          type="button"
          class="sbus-seg-btn"
          data-testid="btn-redo"
          aria-label="Redo"
          aria-disabled=${String(readOnly || !store.canRedo)}
          ?disabled=${readOnly || !store.canRedo}
          title="Redo (Cmd/Ctrl+Shift+Z)"
          @click=${() => {
            if (!readOnly && store.canRedo) store.redo();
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
  readOnly: boolean = false,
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
          ?disabled=${readOnly}
          title="Toggle 1st-Order Ground Reflection (G)"
          @click=${() => {
            if (!readOnly) store.venue.setGroundReflection(!groundEnabled);
          }}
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

/** Renders Zone 3 of the toolbar: Speaker Library, Viewport Layout, Charts toggle, Fullscreen (embed), and Help. */
export function renderTopbarZone3(props: TopbarZone3Props): TemplateResult {
  const { layoutMode, chartDrawerExpanded, updateReady, embedded, embeddedCanFullscreen, onEmit } =
    props;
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

      ${
        embedded && embeddedCanFullscreen
          ? html`
              <button
                type="button"
                class="sbus-tb-pill"
                data-testid="wss-embed-fullscreen-btn"
                title="Toggle Fullscreen inside StageManifest"
                @click=${() => onEmit('toggle-fullscreen')}
              >
                Fullscreen
              </button>
            `
          : nothing
      }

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
