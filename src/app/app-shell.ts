// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Root application shell `<web-speaker-sim-app>` (`src/ui/app-shell.ts`),
 * composing `ProjectStore`, `SimulationController`, `<wss-topbar>`,
 * `<wss-viewport-panel>`, `<wss-chart-panel>`, `<wss-projects-modal>`,
 * and `<wss-speaker-library-modal>`.
 */

import { observeServiceWorkerUpdate, observeWindowControlsOverlay } from 'stagebus/pwa/client';
import { DebouncedAutosave } from 'stagebus/state';
import 'stagebus/define/sbus-help-modal';
import 'stagebus/define/sbus-toast';
import { ShellWindowController } from 'stagebus/ui/controllers';
import { hasOpenPopover } from 'stagebus/ui/popover';
import { ToastController } from 'stagebus/ui/toast-controller';
import { LitElement, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import '../features/charts/chart-panel.js';
import { DEMO_VENUE_PRESETS, getDemoPresetById } from '../presets/demo-presets.js';
import type { SpeakerDefinition } from '../domain/speaker/speaker-schema.js';
import { findGroundReflector } from '../domain/scene/ground-reflector.js';
import {
  importProjectBundleFile,
  openProjectViaFilePicker,
  saveProjectAsViaPicker,
  saveProjectToHandle,
  saveSceneSnapshotToDb,
  type ProjectFileHandleLike,
} from '../persistence/project-file-io.js';
import { ProjectStore } from '../state/project-store.js';
import { SessionStorageRepository, type SavedProjectRecord } from '../persistence/idb-repository.js';
import {
  parseUrlState,
  replaceBrowserUrlState,
  type ViewportLayoutMode,
} from '../state/url-state.js';
import {
  clearWorkspaceSession,
  loadWorkspaceSession,
  saveWorkspaceSession,
} from '../state/workspace-session.js';
import { SimulationController, type SimulationSnapshot } from '../sim/sim-controller.js';
import '../features/viewport/viewport-panel.js';
import { appShellStyles } from './app-shell-styles.js';
import {
  WSS_GITHUB_REPO_URL,
  WSS_HELP_ATTRIBUTION,
  WSS_HELP_FOOTER_NOTE,
  WSS_HELP_RESOURCES,
  WSS_HELP_SHORTCUTS,
  WSS_HELP_SUMMARY,
} from '../shared/help-content.js';
import { renderEntityInspector } from '../features/inspectors/inspector-router.js';
import '../features/speaker-library/speaker-library-modal.js';
import { dispatchAppShortcut } from '../shared/keyboard-shortcuts.js';
import '../features/projects/projects-modal.js';
import { renderSceneSidebar } from '../features/sidebar/scene-sidebar.js';
import '../features/topbar/wss-topbar.js';
import type { WssTopbar } from '../features/topbar/wss-topbar.js';

@customElement('web-speaker-sim-app')
/** Root `<web-speaker-sim-app>` application shell custom element. */
export class WebSpeakerSimApp extends LitElement {
  static styles = appShellStyles;

  public readonly store: ProjectStore;
  public readonly simController: SimulationController;
  public readonly toast = new ToastController(this);
  public readonly repository = new SessionStorageRepository({
    onError: (err) => {
      this.toast.show(
        err.isQuotaExceeded
          ? 'Browser storage quota exceeded; delete old saved projects or export to disk.'
          : `Local storage error: ${err.message}`,
        'error',
      );
    },
  });

  @state() private snapshot: SimulationSnapshot | null = null;
  @state() private activePresetId = 'club-cardioid-pa';
  @state() private layoutMode: ViewportLayoutMode = 'split';
  @state() private chartDrawerExpanded = true;
  @state() private speakerLibraryOpen = false;
  @state() private projectsModalOpen = false;
  @state() private helpModalOpen = false;
  @state() private savedProjects: SavedProjectRecord[] = [];
  @state() private activeFileHandle: ProjectFileHandleLike | null = null;
  @state() private hasUnsavedFileChanges = false;
  @state() private isOffline = typeof navigator !== 'undefined' ? !navigator.onLine : false;

  // Alignment UI state for Virtual Mic inspector
  @state() private alignRefGroupId = '';
  @state() private alignTargetGroupId = '';
  @state() private alignFreqHz = 80;

  // Counter incremented on store notifications to trigger Lit re-render & viewport sync
  @state() private storeRevision = 0;

  private isSceneModified = false;
  private isLoadingPreset = false;
  private unsubStore: (() => void) | null = null;
  private unsubSim: (() => void) | null = null;

  private readonly autosave = new DebouncedAutosave({
    delayMs: 220,
    save: () => {
      saveWorkspaceSession({
        activePresetId: this.activePresetId,
        scene: this.store.scene,
        colormap: this.store.colormap,
        layoutMode: this.layoutMode,
        chartDrawerExpanded: this.chartDrawerExpanded,
      });
    },
  });

  private readonly shellWindow = new ShellWindowController(this, {
    observeWco: observeWindowControlsOverlay,
    observeSwUpdate: observeServiceWorkerUpdate,
    onFlushPersistence: () => {
      void this.autosave.flush();
    },
    onKeyDown: (ev) => this.handleKeyDown(ev),
  });

  constructor() {
    super();

    const urlState = typeof window !== 'undefined' ? parseUrlState(window.location.search) : {};
    const savedSession = loadWorkspaceSession();

    let initialScene = getDemoPresetById('club-cardioid-pa').createScene();
    if (urlState.presetId && DEMO_VENUE_PRESETS.some((p) => p.id === urlState.presetId)) {
      this.activePresetId = urlState.presetId;
      initialScene = getDemoPresetById(urlState.presetId).createScene();
    } else if (savedSession) {
      initialScene = savedSession.scene;
      this.isSceneModified = true;
      if (savedSession.activePresetId) {
        this.activePresetId = savedSession.activePresetId;
      }
      this.layoutMode = savedSession.layoutMode;
      this.chartDrawerExpanded = savedSession.chartDrawerExpanded;
    }

    if (urlState.layoutMode) {
      this.layoutMode = urlState.layoutMode;
    }

    this.store = new ProjectStore(initialScene);
    if (
      savedSession?.colormap &&
      (!urlState.presetId || savedSession.activePresetId === urlState.presetId)
    ) {
      this.store.setColormap(savedSession.colormap);
    }
    if (urlState.bandSelection) {
      this.store.setBandSelection(urlState.bandSelection);
    }

    this.simController = new SimulationController(this.store);
  }

  private readonly handleConnectivityChange = (): void => {
    this.isOffline = typeof navigator !== 'undefined' ? !navigator.onLine : false;
  };

  public connectedCallback(): void {
    super.connectedCallback();

    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.handleConnectivityChange);
      window.addEventListener('offline', this.handleConnectivityChange);
      this.handleConnectivityChange();
    }

    this.unsubStore = this.store.subscribe((changeKind) => {
      this.storeRevision++;
      if (changeKind === 'scene' && !this.isLoadingPreset) {
        this.isSceneModified = true;
        this.hasUnsavedFileChanges = true;
      }
      if (changeKind === 'colormap' && !this.isLoadingPreset) {
        this.hasUnsavedFileChanges = true;
      }
      if (changeKind === 'scene' || changeKind === 'colormap') {
        this.scheduleAutosave();
      }
      if (changeKind === 'scene') {
        this.syncUrlBar();
      }
    });

    this.unsubSim = this.simController.subscribe((snap) => {
      this.snapshot = snap;
    });

    void this.hydrateIndexedDb();
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.handleConnectivityChange);
      window.removeEventListener('offline', this.handleConnectivityChange);
    }
    this.unsubStore?.();
    this.unsubSim?.();
    this.autosave.cancel();
    this.simController.dispose();
  }

  private handleKeyDown(ev: KeyboardEvent): void {
    dispatchAppShortcut(ev, {
      undo: () => this.store.undo(),
      redo: () => this.store.redo(),
      save: () => {
        void this.handleSaveProjectFile();
      },
      addPointSource: () => this.store.addPointSource(),
      addSubArray: () => this.store.addSubArray(),
      addVirtualMic: () => this.store.addVirtualMic(),
      toggleGroundReflection: () => {
        const g = findGroundReflector(this.store.scene);
        this.store.setGroundReflection(!(g?.enabled ?? false));
      },
      setLayoutMode: (m) => this.setLayoutMode(m),
      openSpeakerLibrary: () => {
        this.speakerLibraryOpen = true;
      },
      openHelp: () => {
        this.helpModalOpen = !this.helpModalOpen;
      },
      onEscape: () => {
        if (hasOpenPopover(this.renderRoot)) {
          return;
        }
        if (this.helpModalOpen) {
          this.helpModalOpen = false;
        } else if (this.speakerLibraryOpen) {
          this.speakerLibraryOpen = false;
        } else if (this.projectsModalOpen) {
          this.projectsModalOpen = false;
        } else {
          this.store.setSelection(null);
        }
      },
    });
  }

  private async hydrateIndexedDb(): Promise<void> {
    const [speakers, projects, savedHandle] = await Promise.all([
      this.repository.listSpeakers(),
      this.repository.listProjects(),
      this.repository.loadActiveFileHandle().catch(() => null),
    ]);
    if (speakers.length > 0) {
      this.store.setCustomSpeakers(speakers);
    }
    this.savedProjects = projects;
    if (savedHandle) {
      this.activeFileHandle = savedHandle;
    }
  }

  private scheduleAutosave(): void {
    this.autosave.schedule();
  }

  private flushAutosave(): void {
    this.autosave.cancel();
    saveWorkspaceSession({
      activePresetId: this.activePresetId,
      scene: this.store.scene,
      colormap: this.store.colormap,
      layoutMode: this.layoutMode,
      chartDrawerExpanded: this.chartDrawerExpanded,
    });
  }

  private syncUrlBar(): void {
    replaceBrowserUrlState({
      presetId: this.isSceneModified ? undefined : this.activePresetId,
      bandSelection: this.store.scene.bandSelection,
      layoutMode: this.layoutMode,
    });
  }

  private setLayoutMode(mode: ViewportLayoutMode): void {
    this.layoutMode = mode;
    this.scheduleAutosave();
    this.syncUrlBar();
  }

  private handleSelectPreset(presetId: string): void {
    this.activePresetId = presetId;
    this.isSceneModified = false;
    this.hasUnsavedFileChanges = false;
    this.activeFileHandle = null;
    void this.repository.clearActiveFileHandle().catch(() => {});
    this.isLoadingPreset = true;
    try {
      this.store.replaceProject(getDemoPresetById(presetId).createScene(), true);
    } finally {
      this.isLoadingPreset = false;
    }
    this.syncUrlBar();
    this.scheduleAutosave();
    this.toast.show(`Loaded venue preset: ${this.store.scene.name}`);
  }

  private async handleSaveProjectFile(): Promise<void> {
    if (this.activeFileHandle) {
      const res = await saveProjectToHandle(this.activeFileHandle, this.store);
      if (res.ok) {
        this.hasUnsavedFileChanges = false;
        this.flushAutosave();
        this.toast.show(`Saved directly to "${res.fileName}".`, 'success');
        return;
      }
      if (res.reason === 'permission-denied') {
        this.toast.show(res.message, 'error');
        return;
      }
    }
    await this.handleSaveProjectAs();
  }

  private async handleSaveProjectAs(): Promise<void> {
    try {
      const res = await saveProjectAsViaPicker(this.store, this.repository);
      if (res.kind === 'cancelled') return;
      if (res.kind === 'saved-handle') {
        this.activeFileHandle = res.handle;
        this.hasUnsavedFileChanges = false;
        this.flushAutosave();
        this.toast.show(`Saved project to "${res.fileName}".`, 'success');
        return;
      }
      this.hasUnsavedFileChanges = false;
      this.toast.show(`Exported "${res.fileName}".`, 'success');
    } catch (err) {
      this.toast.show(
        `Project save failed: ${err instanceof Error ? err.message : String(err)}`,
        'error',
      );
    }
  }

  private async handleOpenProjectPickerOrFallback(): Promise<void> {
    try {
      const res = await openProjectViaFilePicker(this.store, this.repository);
      if (res.kind === 'cancelled') return;
      if (res.kind === 'opened') {
        this.activeFileHandle = res.handle;
        this.isSceneModified = true;
        this.hasUnsavedFileChanges = false;
        this.flushAutosave();
        this.toast.show(`Opened "${res.handle.name}".`, 'success');
        return;
      }
    } catch (err) {
      this.toast.show(
        `Project open failed: ${err instanceof Error ? err.message : String(err)}`,
        'error',
      );
      return;
    }
    const inp = this.renderRoot.querySelector('#project-file-input') as HTMLInputElement | null;
    inp?.click();
  }

  private async importProjectFile(file: File | undefined): Promise<void> {
    if (!file) return;
    try {
      const importedScene = await importProjectBundleFile(file, this.store, this.repository);
      this.activeFileHandle = null;
      this.isSceneModified = true;
      this.hasUnsavedFileChanges = false;
      this.scheduleAutosave();
      this.toast.show(`Imported project "${importedScene.name}".`, 'success');
    } catch (err) {
      this.toast.show(
        `Project import failed: ${err instanceof Error ? err.message : String(err)}`,
        'error',
      );
    }
  }

  private async saveCurrentProjectToDb(customName?: string): Promise<void> {
    if (customName && customName.trim() && customName.trim() !== this.store.scene.name) {
      const nextName = customName.trim();
      this.store.updateScene((s) => ({ ...s, name: nextName }));
    }
    const { record, projects } = await saveSceneSnapshotToDb(this.store, this.repository);
    this.savedProjects = projects;
    this.isSceneModified = false;
    this.toast.show(`Saved "${record.name}" to browser library.`, 'success');
  }

  protected render() {
    void this.storeRevision;

    return html`
      <wss-topbar
        .store=${this.store}
        .snapshot=${this.snapshot}
        .activePresetId=${this.activePresetId}
        .layoutMode=${this.layoutMode}
        .chartDrawerExpanded=${this.chartDrawerExpanded}
        .wcoVisible=${this.shellWindow.wcoVisible}
        .wcoInsets=${this.shellWindow.wcoInsets}
        .updateReady=${this.shellWindow.swUpdateReady}
        .isSceneModified=${this.isSceneModified}
        .activeFileName=${this.activeFileHandle?.name ?? ''}
        .hasUnsavedFileChanges=${this.hasUnsavedFileChanges}
        .isOffline=${this.isOffline}
        .onSelectPreset=${(id: string) => this.handleSelectPreset(id)}
        .onOpenProjectsModal=${() => {
          this.toast.clear();
          this.projectsModalOpen = true;
        }}
        .onSaveSnapshot=${() => {
          void this.saveCurrentProjectToDb();
        }}
        .onSaveProjectFile=${() => {
          void this.handleSaveProjectFile();
        }}
        .onExportProjectJson=${() => {
          void this.handleSaveProjectAs();
        }}
        .onTriggerImportProjectJson=${() => {
          void this.handleOpenProjectPickerOrFallback();
        }}
        .onOpenSpeakerLibrary=${() => {
          this.toast.clear();
          this.speakerLibraryOpen = true;
        }}
        .onSetLayoutMode=${(m: ViewportLayoutMode) => this.setLayoutMode(m)}
        .onToggleChartDrawer=${() => {
          this.chartDrawerExpanded = !this.chartDrawerExpanded;
          this.scheduleAutosave();
        }}
        .onOpenHelp=${() => {
          this.toast.clear();
          this.helpModalOpen = true;
        }}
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
          void this.importProjectFile(input.files?.[0]);
          input.value = '';
        }}
      />

      <main class="workspace">
        <div class="center-column">
          <div
            class="viewports-grid"
            data-layout=${this.layoutMode}
            @open-heatmap-popover=${() => {
              (
                this.renderRoot.querySelector('wss-topbar') as WssTopbar | null
              )?.openHeatmapPopover();
            }}
          >
            ${
              this.layoutMode !== 'section'
                ? html`
                    <wss-viewport-panel
                      data-testid="viewport-plan"
                      data-doc-region="viewport-plan"
                      mode="plan"
                      .store=${this.store}
                      .snapshot=${this.snapshot}
                      .revision=${this.storeRevision}
                    ></wss-viewport-panel>
                  `
                : ''
            }
            ${
              this.layoutMode !== 'plan'
                ? html`
                    <wss-viewport-panel
                      data-testid="viewport-section"
                      data-doc-region="viewport-section"
                      mode="section"
                      .store=${this.store}
                      .snapshot=${this.snapshot}
                      .revision=${this.storeRevision}
                    ></wss-viewport-panel>
                  `
                : ''
            }
          </div>

          ${
            this.chartDrawerExpanded
              ? html`
                  <div
                    class="chart-drawer"
                    data-testid="chart-drawer"
                    data-doc-region="chart-drawer"
                  >
                    <wss-chart-panel
                      .store=${this.store}
                      .snapshot=${this.snapshot}
                      .revision=${this.storeRevision}
                    ></wss-chart-panel>
                  </div>
                `
              : ''
          }
        </div>

        <aside class="right-dock" data-doc-region="right-dock">
          ${renderSceneSidebar(this.store)}
          <div class="inspector-pane" data-testid="inspector-pane" data-doc-region="inspector-pane">
            ${renderEntityInspector(this.store, this.snapshot, {
              refGroupId: this.alignRefGroupId,
              targetGroupId: this.alignTargetGroupId,
              alignFreqHz: this.alignFreqHz,
              onChange: (patch) => {
                if (patch.refGroupId !== undefined) this.alignRefGroupId = patch.refGroupId;
                if (patch.targetGroupId !== undefined)
                  this.alignTargetGroupId = patch.targetGroupId;
                if (patch.alignFreqHz !== undefined) this.alignFreqHz = patch.alignFreqHz;
              },
              onNotify: (msg) => this.toast.show(msg, 'success'),
            })}
          </div>
        </aside>
      </main>

      <wss-speaker-library-modal
        .open=${this.speakerLibraryOpen}
        .store=${this.store}
        .onSaveCustomSpeaker=${(spk: SpeakerDefinition) => {
          void this.repository.saveSpeaker(spk);
        }}
        .onDeleteCustomSpeaker=${(speakerId: string) => {
          void this.repository.deleteSpeaker(speakerId);
        }}
        @close-modal=${() => {
          this.speakerLibraryOpen = false;
        }}
      ></wss-speaker-library-modal>

      <wss-projects-modal
        .open=${this.projectsModalOpen}
        .sceneName=${this.store.scene.name}
        .savedProjects=${this.savedProjects}
        .onSaveCurrent=${(name?: string) => {
          void this.saveCurrentProjectToDb(name);
        }}
        .onResetAutosave=${() => {
          clearWorkspaceSession();
          this.handleSelectPreset('club-cardioid-pa');
          this.projectsModalOpen = false;
        }}
        .onLoadProject=${(proj: SavedProjectRecord) => {
          this.activeFileHandle = null;
          void this.repository.clearActiveFileHandle().catch(() => {});
          this.store.setColormap(proj.colormap);
          this.store.replaceProject(proj.scene, true);
          this.hasUnsavedFileChanges = false;
          this.projectsModalOpen = false;
          this.toast.show(`Loaded "${proj.name}".`);
        }}
        .onDeleteProject=${async (projectId: string) => {
          await this.repository.deleteProject(projectId);
          this.savedProjects = await this.repository.listProjects();
        }}
        @close-modal=${() => {
          this.projectsModalOpen = false;
        }}
      ></wss-projects-modal>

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
