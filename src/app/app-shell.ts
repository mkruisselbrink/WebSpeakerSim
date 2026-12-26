// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Root application shell `<web-speaker-sim-app>` (`src/app/app-shell.ts`),
 * composing `WssSessionController`, `SimulationRunner`, `WorkspaceSyncController`,
 * `PresetBootController`, `ProjectFileController`, `<wss-topbar>`, and pure template
 * views from `app-workspace.ts` and `app-overlays.ts`.
 */

import 'stagebus/define/sbus-toast';
import type { EmbedDocumentActionType } from 'stagebus/embed/contracts';
import { observeServiceWorkerUpdate, observeWindowControlsOverlay } from 'stagebus/pwa/client';
import {
  LazyElementController,
  PRELOAD_OFFLINE_MESSAGE,
  ShellWindowController,
  ToastController,
  type LazyFallbackRenderOptions,
} from 'stagebus/ui/controllers';
import { LitElement, html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import type { ViewportLayoutMode } from '../domain/scene/project-types.js';
import '../features/topbar/wss-topbar.js';
import '../features/viewport/viewport-panel.js';
import type * as HelpContentModule from '../shared/help-content.js';
import type { SimulationController } from '../sim/sim-controller.js';
import type { ProjectStore } from '../state/project-store.js';
import { resolveInitialShellBootState, scheduleIdleTask } from './app-boot.js';
import type * as StatusBannersViewModule from './status-banners-view.js';
import {
  renderAppOverlaysAndModals,
  renderEmbeddedPendingView,
  renderSpeakerCardView,
  renderStartPickerView,
  type AppOverlaysRenderContext,
} from './app-overlays.js';
import { appShellStyles } from './app-shell.css.js';
import { handleAppShortcutKeyDown } from './app-shortcuts.js';
import {
  applyCompanionStageDimensions,
  renderAppWorkspace,
  type RightDockTab,
} from './app-workspace.js';
import {
  WSS_LAZY_LOADERS,
  WSS_LAZY_TAGS,
  getLazyFeatureRetryOptions,
  loadLazyFeatureModule,
  type WssLazyFeatureKey,
} from './lazy-features.js';
import { PresetBootController } from './preset-boot-controller.js';
import { SimulationRunner } from './simulation-runner.js';
import { WorkspaceSyncController } from './workspace-sync-controller.js';
import { WssSessionController } from './wss-session-controller.js';

@customElement('web-speaker-sim-app')
/** Root `<web-speaker-sim-app>` application shell custom element. */
export class WebSpeakerSimApp extends LitElement {
  static styles = appShellStyles;

  public readonly store: ProjectStore;
  public readonly toast = new ToastController(this);
  public readonly sessionCtrl: WssSessionController;
  private readonly simRunner: SimulationRunner;
  private readonly workspaceSync: WorkspaceSyncController;
  private readonly presetBoot: PresetBootController;

  @state() private speakerLibraryOpen = false;
  @state() private helpModalOpen = false;
  @state() private helpContent: typeof HelpContentModule | null = null;
  @state() private statusBannersView: typeof StatusBannersViewModule | null = null;
  @state() private rightDockTab: RightDockTab = 'scene';

  private cancelChartPrefetch: (() => void) | null = null;
  private readonly lazy = new LazyElementController<WssLazyFeatureKey>(this, {
    loaders: WSS_LAZY_LOADERS,
    tags: WSS_LAZY_TAGS,
    retry: getLazyFeatureRetryOptions(),
  });

  private readonly shellWindow = new ShellWindowController(this, {
    observeWco: observeWindowControlsOverlay,
    observeSwUpdate: observeServiceWorkerUpdate,
    onFlushPersistence: () => this.sessionCtrl.flushPersistence(),
    onKeyDown: (ev) => this.handleKeyDown(ev),
  });

  constructor() {
    super();
    const boot = resolveInitialShellBootState();
    this.store = boot.store;
    const deferSim =
      boot.bootMode === 'start-picker' ||
      boot.bootMode === 'doc' ||
      boot.bootMode === 'embed-event' ||
      boot.bootMode === 'embed-speaker-card' ||
      Boolean(boot.pendingInitialPresetId);

    this.simRunner = new SimulationRunner(this, {
      store: this.store,
      deferInitialStart: deferSim,
    });

    this.sessionCtrl = new WssSessionController(this, {
      boot,
      getCoverageStats: () => this.simRunner.snapshot?.planGrid?.stats ?? null,
      whenPresetBootSettled: () => this.presetBoot.whenBootSettled(),
      onEnsureSimulation: () => {
        if (!this.sessionCtrl.isSpeakerCardView) this.simRunner.start();
      },
      onCancelPresetBoot: () => this.presetBoot.cancelPendingBoot(),
      onDocumentLoaded: (doc, reason) => {
        if (reason !== 'template') {
          this.workspaceSync.setSceneModified(reason !== 'new');
        }
        if (doc.scene.id && this.sessionCtrl.hasActiveDocument) {
          this.workspaceSync.syncUrlBar();
        }
        if (this.workspaceSync.chartDrawerExpanded && !this.sessionCtrl.isSpeakerCardView) {
          void this.lazy.ensure('chart-panel');
        }
      },
      onReturnToPicker: () => {
        this.speakerLibraryOpen = false;
        this.rightDockTab = 'scene';
        void this.lazy.ensure('start-picker');
      },
      onHydrateAppState: (appState) => this.workspaceSync.hydrateViewState(appState),
      onThemeChanged: (theme) => {
        if (typeof document !== 'undefined') {
          document.documentElement.dataset.theme = theme;
        }
      },
      onToast: (message, variant = 'info', durationMs = 3200) => {
        this.toast.show(message, variant, durationMs);
      },
    });

    this.workspaceSync = new WorkspaceSyncController(this, {
      boot,
      getActivePresetId: () => this.presetBoot.activePresetId,
      isBulkLoading: () => this.presetBoot.isLoadingPreset,
      isSyncSuspended: () => this.sessionCtrl.syncingFromSession,
      isReadOnly: () => this.sessionCtrl.isReadOnly,
      hasActiveDocument: () => this.sessionCtrl.hasActiveDocument,
      onDocumentEdited: () => this.sessionCtrl.notifyDocumentEdited(),
      onAppStateChanged: (appState) => this.sessionCtrl.notifyAppStateChanged(appState),
      onFlushPersistence: () => this.sessionCtrl.flushPersistence(),
    });

    this.presetBoot = new PresetBootController(this, {
      boot,
      onEnsureSimulation: () => this.simRunner.start(),
      onSyncAfterPreset: (modified) => {
        this.workspaceSync.setSceneModified(modified);
        this.workspaceSync.syncUrlBar();
      },
      onClearActiveFileHandle: () => {},
      onShowToast: (message) => this.toast.show(message),
    });
  }

  /** Active simulation controller instance while connected, or `null` when disconnected. */
  public get simController(): SimulationController | null {
    return this.simRunner.simController;
  }

  private openSpeakerLibrary(): void {
    this.toast.clear();
    this.speakerLibraryOpen = true;
    void this.lazy.ensure('speaker-library');
  }

  private openHelpModal(): void {
    this.toast.clear();
    this.helpModalOpen = true;
    void this.lazy.ensure('help-modal').then(() => {
      if (this.lazy.isReady('help-modal') && !this.helpContent) {
        void loadLazyFeatureModule<typeof HelpContentModule>('help-modal')
          .then((mod) => {
            if (mod && 'WSS_HELP_SUMMARY' in mod) {
              this.helpContent = mod;
            }
          })
          .catch(() => undefined);
      }
    });
  }

  protected willUpdate(): void {
    const selKind = this.store.view.selectedEntity?.kind;
    if (selKind === 'dsp-group') {
      void this.lazy.ensure('dsp-group');
    } else if (selKind === 'virtual-mic') {
      void this.lazy.ensure('virtual-mic');
    }
    if (!this.sessionCtrl.isEmbedded && this.sessionCtrl.snapshot.status === 'conflict') {
      void this.lazy.ensure('conflict-dialog');
    }
    const sc = this.sessionCtrl;
    const needsBanner =
      (sc.hasActiveDocument && sc.isReadOnly && !sc.isSpeakerCardView) ||
      (sc.isEmbedded &&
        !sc.isSpeakerCardView &&
        (Boolean(sc.embedCtrl?.hasRecoveryDraft) ||
          Boolean(this.shellWindow.updateOrOfflineMessage)));
    if (needsBanner) {
      void this.lazy.ensure('status-banner').then(() => {
        if (this.lazy.isReady('status-banner') && !this.statusBannersView) {
          void loadLazyFeatureModule<typeof StatusBannersViewModule>('status-banner')
            .then((mod) => {
              if (mod && 'renderStatusBanners' in mod) {
                this.statusBannersView = mod;
              }
            })
            .catch(() => undefined);
        }
      });
    }
  }

  /** Resolves once the acoustic chart drawer chunk (if expanded) is loaded and rendered. */
  public async whenChartsReady(): Promise<void> {
    if (!this.workspaceSync.chartDrawerExpanded || !this.sessionCtrl.hasActiveDocument) return;
    await this.lazy.ensure('chart-panel');
    await this.updateComplete;
  }

  public connectedCallback(): void {
    super.connectedCallback();
    if (this.sessionCtrl.isSpeakerCardView) return;
    if (this.workspaceSync.chartDrawerExpanded && this.sessionCtrl.hasActiveDocument) {
      this.cancelChartPrefetch = scheduleIdleTask(() => {
        this.cancelChartPrefetch = null;
        if (this.isConnected && this.workspaceSync.chartDrawerExpanded) {
          void this.lazy.ensure('chart-panel');
        }
      });
    } else {
      this.lazy.prefetchIdle('chart-panel', undefined, 150);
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
      isReadOnly: () => this.sessionCtrl.isReadOnly,
      isWorkspaceActive: () =>
        this.sessionCtrl.hasActiveDocument && !this.sessionCtrl.isSpeakerCardView,
      onSave: () => void this.sessionCtrl.saveToDisk(),
      onSetLayoutMode: (m: ViewportLayoutMode) => this.workspaceSync.setLayoutMode(m),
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
        return false;
      },
    });
  }

  private async handleSelectPreset(presetId: string): Promise<void> {
    if (this.sessionCtrl.isReadOnly) return;
    await this.presetBoot.selectPreset(presetId);
    this.sessionCtrl.notifyDocumentEdited();
  }

  private readonly buildFallbackOptions = (
    key: WssLazyFeatureKey,
    testId: string,
  ): LazyFallbackRenderOptions => {
    const message = this.shellWindow.preloadErrorOffline
      ? PRELOAD_OFFLINE_MESSAGE
      : key === 'help-modal' && this.shellWindow.swUpdateReady
        ? 'New version available — Apply update & reload.'
        : undefined;
    return {
      testId,
      ...(message !== undefined ? { message } : {}),
      onReload: () => this.shellWindow.applyServiceWorkerUpdate(),
    };
  };

  protected render() {
    const sync = this.workspaceSync;
    const snap = this.simRunner.snapshot;
    const sc = this.sessionCtrl;

    const overlaysCtx: AppOverlaysRenderContext = {
      sessionCtrl: sc,
      lazy: this.lazy,
      shellWindow: this.shellWindow,
      toast: this.toast,
      speakerLibraryOpen: this.speakerLibraryOpen,
      helpModalOpen: this.helpModalOpen,
      helpContent: this.helpContent,
      onOpenHelp: () => this.openHelpModal(),
      onCloseSpeakerLibrary: () => {
        this.speakerLibraryOpen = false;
      },
      onCloseHelp: () => {
        this.helpModalOpen = false;
      },
      buildFallbackOptions: this.buildFallbackOptions,
    };

    if (sc.isSpeakerCardView) {
      return html`
        ${renderSpeakerCardView(overlaysCtx)} ${renderAppOverlaysAndModals(overlaysCtx)}
      `;
    }

    const showEmbeddedPending = sc.isEmbedded && !sc.hasActiveDocument;
    const showStartPicker = sc.showStartPicker;
    const showWorkspace = !showStartPicker && !showEmbeddedPending;
    const embedCtrl = sc.isEmbedded ? sc.embedCtrl : null;

    return html`
      ${
        showWorkspace
          ? html`
              <wss-topbar
                .store=${this.store}
                .snapshot=${snap}
                .activePresetId=${this.presetBoot.activePresetId}
                .docTitle=${sc.docTitle}
                .dirty=${sc.dirty}
                .readOnly=${sc.isReadOnly}
                .embedded=${sc.isEmbedded}
                .embeddedCanFullscreen=${sc.isEmbedded}
                .embedDocSwitcher=${sc.embedDocSwitcher}
                .siblingDocuments=${embedCtrl?.siblingDocuments ?? null}
                .activeDocumentId=${embedCtrl?.documentId ?? ''}
                .activeDocumentRevision=${embedCtrl?.revision ?? null}
                .canManageDocuments=${Boolean(embedCtrl?.canManageDocuments)}
                .saving=${sc.saving}
                .layoutMode=${sync.layoutMode}
                .chartDrawerExpanded=${sync.chartDrawerExpanded}
                .wcoVisible=${this.shellWindow.wcoVisible}
                .wcoInsets=${this.shellWindow.wcoInsets}
                .updateReady=${this.shellWindow.swUpdateReady}
                .isSceneModified=${sync.isSceneModified}
                .activeFileName=${sc.fileName}
                .hasUnsavedFileChanges=${sc.dirty && Boolean(sc.fileName)}
                .isOffline=${this.shellWindow.isOffline || sync.isOffline}
                @open-start=${() => void sc.returnToPicker()}
                @select-preset=${(ev: CustomEvent<{ readonly presetId: string }>) =>
                  void this.handleSelectPreset(ev.detail.presetId)}
                @save-project-file=${() => void sc.saveToDisk()}
                @save-as-copy=${() => void sc.openAsCopy()}
                @export-project-json=${() => void sc.saveAsToDisk()}
                @import-project-json=${() => void sc.openFile()}
                @embed-save=${() => void sc.saveToDisk()}
                @embed-document-action=${(
                  ev: CustomEvent<{
                    readonly action: EmbedDocumentActionType;
                    readonly documentId?: string;
                  }>,
                ) => sc.embedCtrl?.requestDocumentAction(ev.detail.action, ev.detail.documentId)}
                @toggle-fullscreen=${() => sc.embedCtrl?.toggleFullscreen()}
                @open-speaker-library=${() => this.openSpeakerLibrary()}
                @prefetch-speaker-library=${() => this.lazy.prefetchHover('speaker-library')}
                @set-layout-mode=${(ev: CustomEvent<{ readonly mode: ViewportLayoutMode }>) =>
                  sync.setLayoutMode(ev.detail.mode)}
                @toggle-chart-drawer=${() => {
                  if (sync.toggleChartDrawer()) void this.lazy.ensure('chart-panel');
                }}
                @prefetch-charts=${() => this.lazy.prefetchHover('chart-panel')}
                @open-help=${() => this.openHelpModal()}
              ></wss-topbar>
            `
          : nothing
      }
      ${
        this.statusBannersView
          ? this.statusBannersView.renderStatusBanners(sc, this.shellWindow, this.lazy)
          : nothing
      }
      ${
        showStartPicker
          ? renderStartPickerView(overlaysCtx)
          : showEmbeddedPending
            ? renderEmbeddedPendingView(sc)
            : renderAppWorkspace({
                renderRoot: this.renderRoot,
                store: this.store,
                snapshot: snap,
                sync,
                sessionCtrl: sc,
                lazy: this.lazy,
                isBootingInitialPreset: this.presetBoot.isBootingInitialPreset,
                rightDockTab: this.rightDockTab,
                onSelectRightDockTab: (tab) => {
                  this.rightDockTab = tab;
                },
                onRetrySim: () => this.simRunner.retry(),
                onToast: (message, variant) => this.toast.show(message, variant),
                onMatchStageDimensions: (dims) => {
                  applyCompanionStageDimensions(this.store, dims);
                  this.toast.show(
                    `Matched stage deck to ${dims.widthM.toFixed(1)}m × ${dims.depthM.toFixed(1)}m.`,
                    'success',
                  );
                },
                buildFallbackOptions: this.buildFallbackOptions,
              })
      }
      ${renderAppOverlaysAndModals(overlaysCtx)}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'web-speaker-sim-app': WebSpeakerSimApp;
  }
}
