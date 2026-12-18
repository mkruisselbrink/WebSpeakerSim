// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Topbar, viewports, acoustic chart drawer, and right-dock scene/inspector
 * layout template helper for `<web-speaker-sim-app>`.
 */

import type { SbusToastVariant, WcoSafeInsets } from 'stagebus/ui/controllers';
import { html, nothing, type TemplateResult } from 'lit';
import type { ViewportLayoutMode } from '../domain/scene/project-types.js';
import { renderEntityInspector } from '../features/inspectors/inspector-router.js';
import { renderSceneSidebar } from '../features/sidebar/scene-sidebar.js';
import '../features/topbar/wss-topbar.js';
import type { WssTopbar } from '../features/topbar/wss-topbar.js';
import '../features/viewport/viewport-panel.js';
import type { SimulationSnapshot } from '../sim/sim-controller.js';
import type { ProjectStore } from '../state/project-store.js';

/** Props supplied by `WebSpeakerSimApp` to `renderAppWorkspace`. */
export interface AppWorkspaceProps {
  readonly store: ProjectStore;
  readonly snapshot: SimulationSnapshot | null;
  readonly activePresetId: string;
  readonly layoutMode: ViewportLayoutMode;
  readonly chartDrawerExpanded: boolean;
  readonly chartPanelLoaded: boolean;
  readonly dspGroupInspectorLoaded: boolean;
  readonly wcoVisible: boolean;
  readonly wcoInsets: WcoSafeInsets | undefined;
  readonly updateReady: boolean;
  readonly isSceneModified: boolean;
  readonly activeFileName: string;
  readonly hasUnsavedFileChanges: boolean;
  readonly isOffline: boolean;
  readonly getTopbarElement: () => WssTopbar | null;
  readonly onSelectPreset: (presetId: string) => void;
  readonly onOpenProjectsModal: () => void;
  readonly onPrefetchProjects: () => void;
  readonly onSaveSnapshot: () => void;
  readonly onSaveProjectFile: () => void;
  readonly onExportProjectJson: () => void;
  readonly onTriggerImportProjectJson: () => void;
  readonly onImportProjectFile: (file: File | undefined) => void;
  readonly onOpenSpeakerLibrary: () => void;
  readonly onPrefetchSpeakerLibrary: () => void;
  readonly onSetLayoutMode: (mode: ViewportLayoutMode) => void;
  readonly onToggleChartDrawer: () => void;
  readonly onPrefetchCharts: () => void;
  readonly onOpenHelp: () => void;
  readonly onRequestLoadDspGroupInspector: () => void;
  readonly onNotify: (message: string, variant?: SbusToastVariant) => void;
}

/** Renders the `<wss-topbar>`, hidden file input, Plan/Section viewports, chart drawer, and right dock. */
export function renderAppWorkspace(p: AppWorkspaceProps): TemplateResult {
  return html`
    <wss-topbar
      .store=${p.store}
      .snapshot=${p.snapshot}
      .activePresetId=${p.activePresetId}
      .layoutMode=${p.layoutMode}
      .chartDrawerExpanded=${p.chartDrawerExpanded}
      .wcoVisible=${p.wcoVisible}
      .wcoInsets=${p.wcoInsets}
      .updateReady=${p.updateReady}
      .isSceneModified=${p.isSceneModified}
      .activeFileName=${p.activeFileName}
      .hasUnsavedFileChanges=${p.hasUnsavedFileChanges}
      .isOffline=${p.isOffline}
      @select-preset=${(ev: CustomEvent<{ readonly presetId: string }>) =>
        p.onSelectPreset(ev.detail.presetId)}
      @open-projects=${p.onOpenProjectsModal}
      @prefetch-projects=${p.onPrefetchProjects}
      @save-snapshot=${p.onSaveSnapshot}
      @save-project-file=${p.onSaveProjectFile}
      @export-project-json=${p.onExportProjectJson}
      @import-project-json=${p.onTriggerImportProjectJson}
      @open-speaker-library=${p.onOpenSpeakerLibrary}
      @prefetch-speaker-library=${p.onPrefetchSpeakerLibrary}
      @set-layout-mode=${(ev: CustomEvent<{ readonly mode: ViewportLayoutMode }>) =>
        p.onSetLayoutMode(ev.detail.mode)}
      @toggle-chart-drawer=${p.onToggleChartDrawer}
      @prefetch-charts=${p.onPrefetchCharts}
      @open-help=${p.onOpenHelp}
    ></wss-topbar>

    <input
      id="project-file-input"
      name="project-file-input"
      aria-label="Import Project Bundle JSON"
      data-testid="project-file-input"
      type="file"
      accept=".json"
      class="sbus-sr-only"
      tabindex="-1"
      @change=${(ev: Event) => {
        const input = ev.target as HTMLInputElement;
        p.onImportProjectFile(input.files?.[0]);
        input.value = '';
      }}
    />

    <main
      class="workspace"
      @wss-notify=${(
        ev: CustomEvent<{ readonly message: string; readonly variant?: SbusToastVariant }>,
      ) => p.onNotify(ev.detail.message, ev.detail.variant)}
    >
      <div class="center-column">
        <div
          class="viewports-grid"
          data-layout=${p.layoutMode}
          @open-heatmap-popover=${() => {
            p.getTopbarElement()?.openHeatmapPopover();
          }}
        >
          ${
            p.layoutMode !== 'section'
              ? html`
                  <wss-viewport-panel
                    data-testid="viewport-plan"
                    data-doc-region="viewport-plan"
                    mode="plan"
                    .store=${p.store}
                    .snapshot=${p.snapshot}
                  ></wss-viewport-panel>
                `
              : ''
          }
          ${
            p.layoutMode !== 'plan'
              ? html`
                  <wss-viewport-panel
                    data-testid="viewport-section"
                    data-doc-region="viewport-section"
                    mode="section"
                    .store=${p.store}
                    .snapshot=${p.snapshot}
                  ></wss-viewport-panel>
                `
              : ''
          }
        </div>

        ${
          p.chartDrawerExpanded
            ? html`
                <div class="chart-drawer" data-testid="chart-drawer" data-doc-region="chart-drawer">
                  ${
                    p.chartPanelLoaded
                      ? html`
                          <wss-chart-panel
                            .store=${p.store}
                            .snapshot=${p.snapshot}
                          ></wss-chart-panel>
                        `
                      : nothing
                  }
                </div>
              `
            : ''
        }
      </div>

      <aside class="right-dock" data-doc-region="right-dock">
        ${renderSceneSidebar(p.store)}
        <div class="inspector-pane" data-testid="inspector-pane" data-doc-region="inspector-pane">
          ${renderEntityInspector(p.store, p.snapshot, {
            dspGroupInspectorLoaded: p.dspGroupInspectorLoaded,
            onRequestLoadDspGroupInspector: p.onRequestLoadDspGroupInspector,
          })}
        </div>
      </aside>
    </main>
  `;
}
