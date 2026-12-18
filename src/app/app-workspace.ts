// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Topbar, viewports, acoustic chart drawer, and right-dock scene/inspector
 * layout template helper for `<web-speaker-sim-app>`.
 */

import type { WcoSafeInsets } from 'stagebus/ui/controllers';
import { html, nothing, type TemplateResult } from 'lit';
import {
  renderEntityInspector,
  type AlignmentUiState,
} from '../features/inspectors/inspector-router.js';
import { renderSceneSidebar } from '../features/sidebar/scene-sidebar.js';
import '../features/topbar/wss-topbar.js';
import type { WssTopbar } from '../features/topbar/wss-topbar.js';
import '../features/viewport/viewport-panel.js';
import type { SimulationSnapshot } from '../sim/sim-controller.js';
import type { ProjectStore } from '../state/project-store.js';
import type { ViewportLayoutMode } from '../state/url-state.js';

/** Props supplied by `WebSpeakerSimApp` to `renderAppWorkspace`. */
export interface AppWorkspaceProps {
  readonly store: ProjectStore;
  readonly snapshot: SimulationSnapshot | null;
  readonly storeRevision: number;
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
  readonly alignUi: AlignmentUiState;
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
      .onSelectPreset=${p.onSelectPreset}
      .onOpenProjectsModal=${p.onOpenProjectsModal}
      .onPrefetchProjects=${p.onPrefetchProjects}
      .onSaveSnapshot=${p.onSaveSnapshot}
      .onSaveProjectFile=${p.onSaveProjectFile}
      .onExportProjectJson=${p.onExportProjectJson}
      .onTriggerImportProjectJson=${p.onTriggerImportProjectJson}
      .onOpenSpeakerLibrary=${p.onOpenSpeakerLibrary}
      .onPrefetchSpeakerLibrary=${p.onPrefetchSpeakerLibrary}
      .onSetLayoutMode=${p.onSetLayoutMode}
      .onToggleChartDrawer=${p.onToggleChartDrawer}
      .onPrefetchCharts=${p.onPrefetchCharts}
      .onOpenHelp=${p.onOpenHelp}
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

    <main class="workspace">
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
                    .revision=${p.storeRevision}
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
                    .revision=${p.storeRevision}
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
                            .revision=${p.storeRevision}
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
          ${renderEntityInspector(p.store, p.snapshot, p.alignUi, {
            dspGroupInspectorLoaded: p.dspGroupInspectorLoaded,
            onRequestLoadDspGroupInspector: p.onRequestLoadDspGroupInspector,
          })}
        </div>
      </aside>
    </main>
  `;
}
