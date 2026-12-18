// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Root application shell `<web-speaker-sim-app>` (`src/app/app-shell.ts`),
 * composing `ProjectStore`, `SimulationController`, `ProjectFileController`,
 * `<wss-topbar>`, `<wss-viewport-panel>`, `<wss-chart-panel>`, `<wss-projects-modal>`,
 * and `<wss-speaker-library-modal>`.
 */

import { observeServiceWorkerUpdate, observeWindowControlsOverlay } from 'stagebus/pwa/client';
import { DebouncedAutosave } from 'stagebus/state';
import {
  ShellWindowController,
  ToastController,
  type SbusToastVariant,
} from 'stagebus/ui/controllers';
import { hasOpenPopover } from 'stagebus/ui/popover';
import { LitElement, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { findGroundReflector } from '../domain/scene/ground-reflector.js';
import type { AnalysisBandSelection } from '../domain/scene/project-types.js';
import type { SpeakerDefinition } from '../domain/speaker/speaker-schema.js';
import type { WssTopbar } from '../features/topbar/wss-topbar.js';
import type { SavedProjectRecord } from '../persistence/idb-repository.js';
import { loadDemoPresetScene } from '../presets/preset-index.js';
import { dispatchAppShortcut } from '../shared/keyboard-shortcuts.js';
import { SimulationController, type SimulationSnapshot } from '../sim/sim-controller.js';
import type { ProjectStore } from '../state/project-store.js';
import { replaceBrowserUrlState, type ViewportLayoutMode } from '../state/url-state.js';
import {
  clearWorkspaceSession,
  saveWorkspaceSession,
  type WorkspaceSessionSnapshot,
} from '../state/workspace-session.js';
import { resolveInitialShellBootState, scheduleIdleTask } from './app-boot.js';
import { renderAppModals } from './app-modals.js';
import { appShellStyles } from './app-shell-styles.js';
import { renderAppWorkspace } from './app-workspace.js';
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

@customElement('web-speaker-sim-app')
/** Root `<web-speaker-sim-app>` application shell custom element. */
export class WebSpeakerSimApp extends LitElement {
  static styles = appShellStyles;

  public readonly store: ProjectStore;
  public simController: SimulationController | null = null;
  public readonly toast = new ToastController(this);
  public readonly fileController: ProjectFileController;

  @state() private snapshot: SimulationSnapshot | null = null;
  @state() private activePresetId = 'club-cardioid-pa';
  @state() private layoutMode: ViewportLayoutMode = 'split';
  @state() private chartDrawerExpanded = true;
  @state() private speakerLibraryOpen = false;
  @state() private speakerLibraryLoaded = false;
  @state() private projectsModalOpen = false;
  @state() private projectsModalLoaded = false;
  @state() private helpModalOpen = false;
  @state() private helpModalLoaded = false;
  @state() private chartPanelLoaded = false;
  @state() private dspGroupInspectorLoaded = false;
  @state() private isOffline = typeof navigator !== 'undefined' ? !navigator.onLine : false;

  private isSceneModified = false;
  private isLoadingPreset = false;
  private presetLoadSeq = 0;
  private pendingInitialPresetId: string | null = null;
  private pendingBandSelection: AnalysisBandSelection | null = null;
  private cancelChartPrefetch: (() => void) | null = null;
  private unsubStore: (() => void) | null = null;
  private unsubSim: (() => void) | null = null;

  private readonly autosave = new DebouncedAutosave({
    delayMs: 220,
    save: () => {
      saveWorkspaceSession(this.buildWorkspaceSnapshot());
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
    const boot = resolveInitialShellBootState();
    this.store = boot.store;
    this.activePresetId = boot.activePresetId;
    this.layoutMode = boot.layoutMode;
    this.chartDrawerExpanded = boot.chartDrawerExpanded;
    this.isSceneModified = boot.isSceneModified;
    this.pendingInitialPresetId = boot.pendingInitialPresetId;
    this.pendingBandSelection = boot.pendingBandSelection;

    this.fileController = new ProjectFileController(this, {
      store: this.store,
      toast: this.toast,
      onFlushAutosave: () => this.flushAutosave(),
      onScheduleAutosave: () => this.scheduleAutosave(),
      onDirtyChanged: (modifiedScene) => {
        this.isSceneModified = modifiedScene;
      },
      onProjectLoaded: () => {
        this.presetLoadSeq++;
        this.pendingInitialPresetId = null;
        this.pendingBandSelection = null;
        if (!this.simController) {
          this.startSimulation();
        }
      },
    });
  }

  private readonly handleConnectivityChange = (): void => {
    this.isOffline = typeof navigator !== 'undefined' ? !navigator.onLine : false;
  };

  private buildWorkspaceSnapshot(): Omit<WorkspaceSessionSnapshot, 'version' | 'savedAtIso'> {
    return {
      activePresetId: this.activePresetId,
      scene: this.store.scene,
      colormap: this.store.colormap,
      layoutMode: this.layoutMode,
      chartDrawerExpanded: this.chartDrawerExpanded,
    };
  }

  private startSimulation(): void {
    if (this.simController || !this.isConnected) return;
    this.simController = new SimulationController(this.store);
    this.unsubSim = this.simController.subscribe((snap) => {
      this.snapshot = snap;
    });
  }

  private async bootInitialPreset(presetId: string): Promise<void> {
    const seq = ++this.presetLoadSeq;
    const bandSelection = this.pendingBandSelection;
    const loadedScene = await loadDemoPresetScene(presetId);
    if (seq !== this.presetLoadSeq || !this.isConnected) return;
    this.pendingInitialPresetId = null;
    this.pendingBandSelection = null;
    const finalScene = bandSelection ? { ...loadedScene, bandSelection } : loadedScene;
    this.isLoadingPreset = true;
    try {
      this.store.replaceProject(finalScene, false);
    } finally {
      this.isLoadingPreset = false;
    }
    this.startSimulation();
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
    if (!this.chartDrawerExpanded) return;
    await this.ensureChartPanelLoaded();
    await this.updateComplete;
  }

  public connectedCallback(): void {
    super.connectedCallback();

    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.handleConnectivityChange);
      window.addEventListener('offline', this.handleConnectivityChange);
      this.handleConnectivityChange();
    }

    this.unsubStore = this.store.subscribe((changeKind) => {
      if (changeKind === 'scene' && !this.isLoadingPreset) {
        this.isSceneModified = true;
        this.fileController.markUnsaved();
      }
      if (changeKind === 'colormap' && !this.isLoadingPreset) {
        this.fileController.markUnsaved();
      }
      if (changeKind === 'scene' || changeKind === 'colormap') {
        this.scheduleAutosave();
      }
      if (changeKind === 'scene') {
        this.syncUrlBar();
      }
      this.requestUpdate();
    });

    if (this.pendingInitialPresetId) {
      void this.bootInitialPreset(this.pendingInitialPresetId);
    } else {
      this.startSimulation();
    }

    if (this.chartDrawerExpanded) {
      this.cancelChartPrefetch = scheduleIdleTask(() => {
        this.cancelChartPrefetch = null;
        if (this.isConnected && this.chartDrawerExpanded) {
          void this.ensureChartPanelLoaded();
        }
      });
    }
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.handleConnectivityChange);
      window.removeEventListener('offline', this.handleConnectivityChange);
    }
    this.cancelChartPrefetch?.();
    this.cancelChartPrefetch = null;
    this.unsubStore?.();
    this.unsubStore = null;
    this.unsubSim?.();
    this.unsubSim = null;
    this.autosave.cancel();
    this.simController?.dispose();
    this.simController = null;
  }

  private handleKeyDown(ev: KeyboardEvent): void {
    dispatchAppShortcut(ev, {
      undo: () => this.store.undo(),
      redo: () => this.store.redo(),
      save: () => {
        void this.fileController.saveProjectFile();
      },
      addPointSource: () => this.store.addPointSource(),
      addSubArray: () => this.store.addSubArray(),
      addVirtualMic: () => this.store.addVirtualMic(),
      toggleGroundReflection: () => {
        const g = findGroundReflector(this.store.scene);
        this.store.setGroundReflection(!(g?.enabled ?? false));
      },
      setLayoutMode: (m) => this.setLayoutMode(m),
      openSpeakerLibrary: () => this.openSpeakerLibrary(),
      openHelp: () => {
        if (this.helpModalOpen) {
          this.helpModalOpen = false;
        } else {
          this.openHelpModal();
        }
      },
      onEscape: () => {
        if (hasOpenPopover(this.renderRoot)) return;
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

  private scheduleAutosave(): void {
    this.autosave.schedule();
  }

  private flushAutosave(): void {
    this.autosave.cancel();
    saveWorkspaceSession(this.buildWorkspaceSnapshot());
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

  private async handleSelectPreset(presetId: string): Promise<void> {
    const seq = ++this.presetLoadSeq;
    this.pendingInitialPresetId = null;
    this.pendingBandSelection = null;
    this.activePresetId = presetId;
    this.isSceneModified = false;
    this.fileController.clearActiveFileHandle();
    const loadedScene = await loadDemoPresetScene(presetId);
    if (seq !== this.presetLoadSeq || !this.isConnected) return;
    this.isLoadingPreset = true;
    try {
      this.store.replaceProject(loadedScene, true);
    } finally {
      this.isLoadingPreset = false;
    }
    if (!this.simController) {
      this.startSimulation();
    }
    this.syncUrlBar();
    this.scheduleAutosave();
    this.toast.show(`Loaded venue preset: ${this.store.scene.name}`);
  }

  protected render() {
    return html`
      ${renderAppWorkspace({
        store: this.store,
        snapshot: this.snapshot,
        activePresetId: this.activePresetId,
        layoutMode: this.layoutMode,
        chartDrawerExpanded: this.chartDrawerExpanded,
        chartPanelLoaded: this.chartPanelLoaded,
        dspGroupInspectorLoaded: this.dspGroupInspectorLoaded,
        wcoVisible: this.shellWindow.wcoVisible,
        wcoInsets: this.shellWindow.wcoInsets,
        updateReady: this.shellWindow.swUpdateReady,
        isSceneModified: this.isSceneModified,
        activeFileName: this.fileController.activeFileHandle?.name ?? '',
        hasUnsavedFileChanges: this.fileController.hasUnsavedFileChanges,
        isOffline: this.isOffline,
        getTopbarElement: () => this.renderRoot.querySelector('wss-topbar') as WssTopbar | null,
        onSelectPreset: (id: string) => void this.handleSelectPreset(id),
        onOpenProjectsModal: () => this.openProjectsModal(),
        onPrefetchProjects: prefetchProjectsModal,
        onSaveSnapshot: () => void this.fileController.saveCurrentProjectToDb(),
        onSaveProjectFile: () => void this.fileController.saveProjectFile(),
        onExportProjectJson: () => void this.fileController.saveProjectAs(),
        onTriggerImportProjectJson: () => {
          const inp = this.renderRoot.querySelector(
            '#project-file-input',
          ) as HTMLInputElement | null;
          void this.fileController.openProjectPickerOrFallback(inp);
        },
        onImportProjectFile: (file: File | undefined) =>
          void this.fileController.importProjectFile(file),
        onOpenSpeakerLibrary: () => this.openSpeakerLibrary(),
        onPrefetchSpeakerLibrary: prefetchSpeakerLibraryModal,
        onSetLayoutMode: (m: ViewportLayoutMode) => this.setLayoutMode(m),
        onToggleChartDrawer: () => {
          this.chartDrawerExpanded = !this.chartDrawerExpanded;
          if (this.chartDrawerExpanded) void this.ensureChartPanelLoaded();
          this.scheduleAutosave();
        },
        onPrefetchCharts: prefetchChartPanel,
        onOpenHelp: () => this.openHelpModal(),
        onRequestLoadDspGroupInspector: () => this.ensureDspGroupInspectorLoaded(),
        onNotify: (msg: string, variant?: SbusToastVariant) => this.toast.show(msg, variant),
      })}
      ${renderAppModals({
        store: this.store,
        toast: this.toast,
        speakerLibraryLoaded: this.speakerLibraryLoaded,
        speakerLibraryOpen: this.speakerLibraryOpen,
        projectsModalLoaded: this.projectsModalLoaded,
        projectsModalOpen: this.projectsModalOpen,
        helpModalLoaded: this.helpModalLoaded,
        helpModalOpen: this.helpModalOpen,
        updateReady: this.shellWindow.swUpdateReady,
        savedProjects: this.fileController.savedProjects,
        onSaveCustomSpeaker: (spk: SpeakerDefinition) => this.fileController.saveCustomSpeaker(spk),
        onDeleteCustomSpeaker: (speakerId: string) =>
          this.fileController.deleteCustomSpeaker(speakerId),
        onCloseSpeakerLibrary: () => {
          this.speakerLibraryOpen = false;
        },
        onSaveCurrentProject: (name?: string) =>
          void this.fileController.saveCurrentProjectToDb(name),
        onResetAutosave: () => {
          clearWorkspaceSession();
          void this.handleSelectPreset('club-cardioid-pa');
          this.projectsModalOpen = false;
        },
        onLoadProject: (proj: SavedProjectRecord) => {
          this.fileController.loadSavedProject(proj);
          this.projectsModalOpen = false;
        },
        onDeleteProject: (projectId: string) => this.fileController.deleteProject(projectId),
        onCloseProjectsModal: () => {
          this.projectsModalOpen = false;
        },
        onApplyAppUpdate: () => this.shellWindow.applyServiceWorkerUpdate(),
        onCloseHelpModal: () => {
          this.helpModalOpen = false;
        },
      })}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'web-speaker-sim-app': WebSpeakerSimApp;
  }
}
