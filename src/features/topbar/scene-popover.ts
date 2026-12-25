// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Venue preset selector & `.wss-project.json` direct file Save / Open / Copy popover
 * (`#wss-scene-popover`) rendered inside `<wss-topbar>` so `popovertarget` stays in the same Shadow Root.
 */

import {
  closePopoverById,
  syncAnchoredPopoverToggle,
  type PopoverParentRootLike,
} from 'stagebus/ui/popover';
import { html, nothing, type TemplateResult } from 'lit';
import { DEMO_VENUE_PRESETS } from '../../presets/preset-index.js';
import type { TopbarEmitFn } from './topbar-events.js';

/** Props passed to `renderScenePopover` for venue preset and project file actions. */
export interface ScenePopoverProps {
  readonly activePresetId: string;
  readonly readOnly?: boolean;
  readonly isSceneModified?: boolean;
  readonly activeFileName?: string;
  readonly hasUnsavedFileChanges?: boolean;
  readonly isOffline?: boolean;
  readonly popoverRoot?: PopoverParentRootLike;
  readonly onEmit: TopbarEmitFn;
}

/** Renders the anchored venue preset and `.wss-project.json` file menu popover. */
export function renderScenePopover(props: ScenePopoverProps): TemplateResult {
  const {
    activePresetId,
    readOnly = false,
    isSceneModified,
    activeFileName,
    hasUnsavedFileChanges,
    isOffline,
    popoverRoot,
    onEmit,
  } = props;

  return html`
    <div
      id="wss-scene-popover"
      popover="auto"
      class="sbus-popover"
      data-doc-region="scene-popover"
      @toggle=${(ev: Event) => {
        if (popoverRoot) syncAnchoredPopoverToggle(ev, popoverRoot);
      }}
    >
      <div class="sbus-popover-title">Venue Scene &amp; Project File</div>
      <div class="sbus-popover-grid">
        <div class="sbus-popover-row">
          <label for="preset-select">Load Demo Venue Preset</label>
          <select
            id="preset-select"
            name="venue-preset"
            data-testid="preset-select"
            ?disabled=${readOnly}
            .value=${activePresetId}
            @change=${(ev: Event) => {
              if (readOnly) return;
              onEmit('select-preset', { presetId: (ev.target as HTMLSelectElement).value });
              closePopoverById(popoverRoot, 'wss-scene-popover');
            }}
          >
            ${DEMO_VENUE_PRESETS.map(
              (p) =>
                html`<option value=${p.id} ?selected=${p.id === activePresetId}>${p.name}</option>`,
            )}
          </select>
        </div>

        <div class="wss-sim-time wss-session-line">
          <span>
            ${
              readOnly
                ? 'Session: Read-Only (viewing)'
                : activeFileName
                  ? html`File: <strong>${activeFileName}</strong>${
                        hasUnsavedFileChanges ? ' (unsaved edits)' : ' (saved)'
                      }`
                  : isSceneModified
                    ? 'Session: Modified (autosaved locally)'
                    : 'Session: Clean preset'
            }
          </span>
          ${
            isOffline
              ? html`<span
                  class="wss-offline-pill"
                  data-testid="scene-offline-pill"
                  title="Browser is offline — simulation and local storage continue working"
                  >Offline</span
                >`
              : nothing
          }
        </div>

        <div class="wss-popover-section-label">Project File (.wss-project.json)</div>
        <div class="sbus-popover-actions">
          <button
            type="button"
            class="sbus-tb-pill ${hasUnsavedFileChanges && !readOnly ? 'sbus-tb-primary' : ''}"
            data-testid="btn-save-project-file"
            ?disabled=${readOnly}
            title="Save to .wss-project.json file (Cmd/Ctrl+S)"
            @click=${() => {
              if (readOnly) return;
              closePopoverById(popoverRoot, 'wss-scene-popover');
              onEmit('save-project-file');
            }}
          >
            Save .json
          </button>
          <button
            type="button"
            class="sbus-tb-pill"
            data-testid="btn-export-project"
            title="Save a copy / export .wss-project.json bundle"
            @click=${() => {
              closePopoverById(popoverRoot, 'wss-scene-popover');
              onEmit('export-project-json');
            }}
          >
            ${activeFileName ? 'Save As…' : 'Export .json'}
          </button>
          <button
            type="button"
            class="sbus-tb-pill"
            data-testid="btn-import-project"
            ?disabled=${readOnly}
            title="Open or import a .wss-project.json bundle"
            @click=${() => {
              if (readOnly) return;
              closePopoverById(popoverRoot, 'wss-scene-popover');
              onEmit('import-project-json');
            }}
          >
            Open .json
          </button>
        </div>

        <div class="wss-popover-section-label">Workspace Session</div>
        <div class="sbus-popover-actions">
          <button
            type="button"
            class="sbus-tb-pill"
            data-testid="btn-save-as-copy"
            title="Duplicate this project into an independent editable local draft"
            @click=${() => {
              closePopoverById(popoverRoot, 'wss-scene-popover');
              onEmit('save-as-copy');
            }}
          >
            Save as Copy
          </button>
          <button
            type="button"
            class="sbus-tb-pill"
            data-testid="btn-popover-open-start"
            title="Return to Recent Projects & Demo Venues Start Picker"
            @click=${() => {
              closePopoverById(popoverRoot, 'wss-scene-popover');
              onEmit('open-start');
            }}
          >
            All Projects (Start)…
          </button>
        </div>
      </div>
    </div>
  `;
}
