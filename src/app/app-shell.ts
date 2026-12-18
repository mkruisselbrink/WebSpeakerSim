// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Root application shell `<web-speaker-sim-app>` (`src/app/app-shell.ts`),
 * composing `ProjectStore`, `SimAutosaveController`, `ProjectFileController`,
 * `<wss-topbar>`, `<wss-viewport-panel>`, `<wss-chart-panel>`, `<wss-projects-modal>`,
 * and `<wss-speaker-library-modal>`.
 */

import 'stagebus/define/sbus-toast';
import { observeServiceWorkerUpdate, observeWindowControlsOverlay } from 'stagebus/pwa/client';
import {
  ShellWindowController,
  ToastController,
  type SbusToastVariant,
} from 'stagebus/ui/controllers';
import { LitElement, html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import type { ViewportLayoutMode } from '../domain/scene/project-types.js';
import type { SpeakerDefinition } from '../domain/speaker/speaker-schema.js';
import { renderEntityInspector } from '../features/inspectors/inspector-router.js';
import { renderSceneSidebar } from '../features/sidebar/scene-sidebar.js';
import '../features/topbar/wss-topbar.js';
import type { WssTopbar } from '../features/topbar/wss-topbar.js';
import '../features/viewport/viewport-panel.js';
import type { SavedProjectRecord } from '../persistence/idb-repository.js';
import {
  WSS_GITHUB_REPO_URL,
  WSS_HELP_ATTRIBUTION,
  WSS_HELP_FOOTER_NOTE,
  WSS_HELP_RESOURCES,
  WSS_HELP_SHORTCUTS,
  WSS_HELP_SUMMARY,
} from '../shared/help-content.js';
import type { SimulationController } from '../sim/sim-controller.js';
import type { ProjectStore } from '../state/project-store.js';
import { clearWorkspaceSession } from '../state/workspace-session.js';
import { resolveInitialShellBootState, scheduleIdleTask } from './app-boot.js';
import { handleAppShortcutKeyDown } from './app-shortcuts.js';
import { appShellStyles } from './app-shell.css.js';
import {
  loadChartPanel,
  loadDspGroupInspector,
  loadHelpModal,
  loadProjectsModal,
  loadSpeakerLibraryModal,
  prefetchChartPanel,
  prefetchProjectsModal,
  prefetchSpeakerLibraryModal,
} from './lazy-features.js';
import { ProjectFileController } from './project-file-controller.js';
import { SimAutosaveController } from './sim-autosave-controller.js';

@customElement('web-speaker-sim-app')
/** Root `<web-speaker-sim-app>` application shell custom element. */
export class WebSpeakerSimApp extends LitElement {
  static styles = appShellStyles;

  public readonly store: ProjectStore;
  public readonly toast = new ToastController(this);
  public readonly fileController: ProjectFileController;
  private readonly session: SimAutosaveController;

  @state() private speakerLibraryOpen = false;
  @state() private speakerLibraryLoaded = false;
  @state() private projectsModalOpen = false;
  @state() private projectsModalLoaded = false;
  @state() private helpModalOpen = false;
  @state() private helpModalLoaded = false;
  @state() private chartPanelLoaded = false;
  @state() private dspGroupInspectorLoaded = false;

  private cancelChartPrefetch: (() => void) | null = null;

  private readonly shellWindow = new ShellWindowController(this, {
    observeWco: observeWindowControlsOverlay,
    observeSwUpdate: observeServiceWorkerUpdate,
    onFlushPersistence: () => {
      this.session.flushAutosave();
    },
    onKeyDown: (ev) => this.handleKeyDown(ev),
  });

  constructor() {
    super();
    const boot = resolveInitialShellBootState();
    this.store = boot.store;

    this.session = new SimAutosaveController(this, {
      boot,
      onMarkFileUnsaved: () => this.fileController.markUnsaved(),
      onClearActiveFileHandle: () => this.fileController.clearActiveFileHandle(),
      onShowToast: (message) => this.toast.show(message),
    });

    this.fileController = new ProjectFileController(this, {
      store: this.store,
      toast: this.toast,
      onFlushAutosave: () => this.session.flushAutosave(),
      onScheduleAutosave: () => this.session.scheduleAutosave(),
      onDirtyChanged: (modifiedScene) => this.session.setSceneModified(modifiedScene),
      onProjectLoaded: () => this.session.markExternalProjectLoaded(),
    });
  }

  /** Active simulation controller instance while connected, or `null` when disconnected. */
  public get simController(): SimulationController | null {
    return this.session.simController;
  }

  private async ensureChartPanelLoaded(): Promise<void> {
    if (this.chartPanelLoaded) return;
    await loadChartPanel();
    if (this.isConnected) {
      this.chartPanelLoaded = true;
    }
  }

  private openSpeakerLibrary(): void {
    this.toast.clear();
    this.speakerLibraryOpen = true;
    if (!this.speakerLibraryLoaded) {
      void loadSpeakerLibraryModal().then(() => {
        if (this.isConnected) this.speakerLibraryLoaded = true;
      });
    }
  }

  private openProjectsModal(): void {
    this.toast.clear();
    this.projectsModalOpen = true;
    if (!this.projectsModalLoaded) {
      void loadProjectsModal().then(() => {
        if (this.isConnected) this.projectsModalLoaded = true;
      });
    }
  }

  private openHelpModal(): void {
    this.toast.clear();
    this.helpModalOpen = true;
    if (!this.helpModalLoaded) {
      void loadHelpModal().then(() => {
        if (this.isConnected) this.helpModalLoaded = true;
      });
    }
  }

  private ensureDspGroupInspectorLoaded(): void {
    if (this.dspGroupInspectorLoaded) return;
    void loadDspGroupInspector().then(() => {
      if (this.isConnected) this.dspGroupInspectorLoaded = true;
    });
  }

  /** Resolves once the acoustic chart drawer chunk (if expanded) is loaded and rendered. */
  public async whenChartsReady(): Promise<void> {
    if (!this.session.chartDrawerExpanded) return;
    await this.ensureChartPanelLoaded();
    await this.updateComplete;
  }

  public connectedCallback(): void {
    super.connectedCallback();
    if (this.session.chartDrawerExpanded) {
      this.cancelChartPrefetch = scheduleIdleTask(() => {
        this.cancelChartPrefetch = null;
        if (this.isConnected && this.session.chartDrawerExpanded) {
          void this.ensureChartPanelLoaded();
        }
      });
    }
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    this.cancelChartPrefetch?.();
    this.cancelChartPrefetch = null;
  }

  private handleKeyDown(ev: KeyboardEvent): void {
    handleAppShortcutKeyDown(ev, {
      store: this.store,
      renderRoot: this.renderRoot,
      onSave: () => {
        void this.fileController.saveProjectFile();
      },
      onSetLayoutMode: (m) => this.session.setLayoutMode(m),
      onOpenSpeakerLibrary: () => this.openSpeakerLibrary(),
      onToggleHelp: () => {
        if (this.helpModalOpen) {
          this.helpModalOpen = false;
        } else {
          this.openHelpModal();
        }
      },
      onCloseTopModal: () => {
        if (this.helpModalOpen) {
          this.helpModalOpen = false;
          return true;
        }
        if (this.speakerLibraryOpen) {
          this.speakerLibraryOpen = false;
          return true;
        }
        if (this.projectsModalOpen) {
          this.projectsModalOpen = false;
          return true;
        }
        return false;
      },
    });
  }

  private async handleSelectPreset(presetId: string): Promise<void> {
    await this.session.selectPreset(presetId);
  }

  protected render() {
    const s = this.session;
    return html`
      <wss-topbar
        .store=${this.store}
        .snapshot=${s.snapshot}
        .activePresetId=${s.activePresetId}
        .layoutMode=${s.layoutMode}
        .chartDrawerExpanded=${s.chartDrawerExpanded}
        .wcoVisible=${this.shellWindow.wcoVisible}
        .wcoInsets=${this.shellWindow.wcoInsets}
        .updateReady=${this.shellWindow.swUpdateReady}
        .isSceneModified=${s.isSceneModified}
        .activeFileName=${this.fileController.activeFileHandle?.name ?? ''}
        .hasUnsavedFileChanges=${this.fileController.hasUnsavedFileChanges}
        .isOffline=${s.isOffline}
        @select-preset=${(ev: CustomEvent<{ readonly presetId: string }>) =>
          void this.handleSelectPreset(ev.detail.presetId)}
        @open-projects=${() => this.openProjectsModal()}
        @prefetch-projects=${prefetchProjectsModal}
        @save-snapshot=${() => void this.fileController.saveCurrentProjectToDb()}
        @save-project-file=${() => void this.fileController.saveProjectFile()}
        @export-project-json=${() => void this.fileController.saveProjectAs()}
        @import-project-json=${() => {
          const inp = this.renderRoot.querySelector(
            '#project-file-input',
          ) as HTMLInputElement | null;
          void this.fileController.openProjectPickerOrFallback(inp);
        }}
        @open-speaker-library=${() => this.openSpeakerLibrary()}
        @prefetch-speaker-library=${prefetchSpeakerLibraryModal}
        @set-layout-mode=${(ev: CustomEvent<{ readonly mode: ViewportLayoutMode }>) =>
          s.setLayoutMode(ev.detail.mode)}
        @toggle-chart-drawer=${() => {
          if (s.toggleChartDrawer()) void this.ensureChartPanelLoaded();
        }}
        @prefetch-charts=${prefetchChartPanel}
        @open-help=${() => this.openHelpModal()}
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
          void this.fileController.importProjectFile(input.files?.[0]);
          input.value = '';
        }}
      />

      <main
        class="workspace"
        @wss-notify=${(
          ev: CustomEvent<{ readonly message: string; readonly variant?: SbusToastVariant }>,
        ) => this.toast.show(ev.detail.message, ev.detail.variant)}
      >
        <div class="center-column">
          <div
            class="viewports-grid"
            data-layout=${s.layoutMode}
            @open-heatmap-popover=${() => {
              (
                this.renderRoot.querySelector('wss-topbar') as WssTopbar | null
              )?.openHeatmapPopover();
            }}
          >
            ${
              s.layoutMode !== 'section'
                ? html`
                    <wss-viewport-panel
                      data-testid="viewport-plan"
                      data-doc-region="viewport-plan"
                      mode="plan"
                      .store=${this.store}
                      .snapshot=${s.snapshot}
                    ></wss-viewport-panel>
                  `
                : ''
            }
            ${
              s.layoutMode !== 'plan'
                ? html`
                    <wss-viewport-panel
                      data-testid="viewport-section"
                      data-doc-region="viewport-section"
                      mode="section"
                      .store=${this.store}
                      .snapshot=${s.snapshot}
                    ></wss-viewport-panel>
                  `
                : ''
            }
          </div>

          ${
            s.chartDrawerExpanded
              ? html`
                  <div
                    class="chart-drawer"
                    data-testid="chart-drawer"
                    data-doc-region="chart-drawer"
                  >
                    ${
                      this.chartPanelLoaded
                        ? html`
                            <wss-chart-panel
                              .store=${this.store}
                              .snapshot=${s.snapshot}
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
          ${renderSceneSidebar(this.store)}
          <div class="inspector-pane" data-testid="inspector-pane" data-doc-region="inspector-pane">
            ${renderEntityInspector(this.store, s.snapshot, {
              dspGroupInspectorLoaded: this.dspGroupInspectorLoaded,
              onRequestLoadDspGroupInspector: () => this.ensureDspGroupInspectorLoaded(),
            })}
          </div>
        </aside>
      </main>

      ${
        this.speakerLibraryLoaded
          ? html`
              <wss-speaker-library-modal
                .open=${this.speakerLibraryOpen}
                .store=${this.store}
                .onSaveCustomSpeaker=${(spk: SpeakerDefinition) =>
                  this.fileController.saveCustomSpeaker(spk)}
                .onDeleteCustomSpeaker=${(speakerId: string) =>
                  this.fileController.deleteCustomSpeaker(speakerId)}
                @close-modal=${() => {
                  this.speakerLibraryOpen = false;
                }}
              ></wss-speaker-library-modal>
            `
          : nothing
      }
      ${
        this.projectsModalLoaded
          ? html`
              <wss-projects-modal
                .open=${this.projectsModalOpen}
                .sceneName=${this.store.scene.name}
                .savedProjects=${this.fileController.savedProjects}
                .onSaveCurrent=${(name?: string) =>
                  void this.fileController.saveCurrentProjectToDb(name)}
                .onResetAutosave=${() => {
                  clearWorkspaceSession();
                  void this.handleSelectPreset('club-cardioid-pa');
                  this.projectsModalOpen = false;
                }}
                .onLoadProject=${(proj: SavedProjectRecord) => {
                  this.fileController.loadSavedProject(proj);
                  this.projectsModalOpen = false;
                }}
                .onDeleteProject=${(projectId: string) =>
                  this.fileController.deleteProject(projectId)}
                @close-modal=${() => {
                  this.projectsModalOpen = false;
                }}
              ></wss-projects-modal>
            `
          : nothing
      }
      ${
        this.helpModalLoaded
          ? html`
              <sbus-help-modal
                .open=${this.helpModalOpen}
                .updateReady=${this.shellWindow.swUpdateReady}
                appName="WebSpeakerSim"
                .appSummary=${WSS_HELP_SUMMARY}
                .resources=${WSS_HELP_RESOURCES}
                .shortcuts=${WSS_HELP_SHORTCUTS}
                .footerNote=${WSS_HELP_FOOTER_NOTE}
                .attribution=${WSS_HELP_ATTRIBUTION}
                .repoUrl=${WSS_GITHUB_REPO_URL}
                dialogTestId="help-modal"
                @apply-app-update=${() => this.shellWindow.applyServiceWorkerUpdate()}
                @close-modal=${() => {
                  this.helpModalOpen = false;
                }}
              ></sbus-help-modal>
            `
          : nothing
      }

      <sbus-toast
        data-testid="toast-banner"
        .message=${this.toast.message}
        .variant=${this.toast.variant}
        .seq=${this.toast.seq}
        .durationMs=${3200}
        @dismiss-toast=${() => {
          this.toast.clear();
        }}
      ></sbus-toast>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'web-speaker-sim-app': WebSpeakerSimApp;
  }
}
