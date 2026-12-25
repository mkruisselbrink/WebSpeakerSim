// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure Lit render functions for `<web-speaker-sim-app>`'s active workspace split
 * (viewports, chart drawer, right-dock `Scene | Event Speakers` tabs, and entity inspector).
 */

import { html, nothing, type TemplateResult } from 'lit';
import type {
  LazyElementController,
  LazyFallbackRenderOptions,
  SbusToastVariant,
} from 'stagebus/ui/controllers';
import type { CompanionStageDimensions } from '../embed/wss-embed-environment.js';
import { renderEntityInspector } from '../features/inspectors/inspector-router.js';
import { renderSceneSidebar } from '../features/sidebar/scene-sidebar.js';
import type { WssTopbar } from '../features/topbar/wss-topbar.js';
import type { SimulationSnapshot } from '../sim/sim-controller.js';
import type { ProjectStore } from '../state/project-store.js';
import type { WssLazyFeatureKey } from './lazy-features.js';
import type { WssSessionController } from './wss-session-controller.js';
import type { WorkspaceSyncController } from './workspace-sync-controller.js';

/** Active tab displayed in the top portion of `.right-dock` in `?embed=1` Event Sim mode. */
export type RightDockTab = 'scene' | 'event-speakers';

/** Inputs required by {@link renderAppWorkspace}. */
export interface AppWorkspaceRenderContext {
  readonly renderRoot: HTMLElement | DocumentFragment;
  readonly store: ProjectStore;
  readonly snapshot: SimulationSnapshot | null;
  readonly sync: WorkspaceSyncController;
  readonly sessionCtrl: WssSessionController;
  readonly lazy: LazyElementController<WssLazyFeatureKey>;
  readonly isBootingInitialPreset: boolean;
  readonly rightDockTab: RightDockTab;
  readonly onSelectRightDockTab: (tab: RightDockTab) => void;
  readonly onRetrySim: () => void;
  readonly onToast: (message: string, variant?: SbusToastVariant) => void;
  readonly onMatchStageDimensions: (dims: CompanionStageDimensions) => void;
  readonly buildFallbackOptions: (
    key: WssLazyFeatureKey,
    testId: string,
  ) => LazyFallbackRenderOptions;
}

/** Applies extracted Stage Plot dimensions onto the scene's Stage Deck surface. */
export function applyCompanionStageDimensions(
  store: ProjectStore,
  dims: CompanionStageDimensions,
): void {
  const existingStage = store.scene.surfaces.find((sf) => sf.role === 'stage');
  if (existingStage) {
    store.entities.updateSurface(existingStage.id, {
      xStart: -dims.depthM,
      xEnd: 0,
      yCenter: 0,
      widthStart: dims.widthM,
      widthEnd: dims.widthM,
    });
  } else {
    store.entities.addSurface({
      name: 'Stage Deck',
      role: 'stage',
      enabled: true,
      xStart: -dims.depthM,
      xEnd: 0,
      yCenter: 0,
      widthStart: dims.widthM,
      widthEnd: dims.widthM,
      zStart: 0.9,
      zEnd: 0.9,
      earHeightM: 1.55,
    });
  }
  const halfWidth = dims.widthM * 0.5 + 1.5;
  store.venue.setVenueBounds({
    xMin: Math.min(store.scene.planBounds.xMin, Math.floor(-dims.depthM - 1)),
    yMin: Math.min(store.scene.planBounds.yMin, -Math.ceil(halfWidth)),
    yMax: Math.max(store.scene.planBounds.yMax, Math.ceil(halfWidth)),
  });
}

/** Renders the main workspace split: Plan/Section viewports, chart drawer, and right dock. */
export function renderAppWorkspace(ctx: AppWorkspaceRenderContext): TemplateResult {
  const {
    store,
    snapshot,
    sync,
    sessionCtrl,
    lazy,
    isBootingInitialPreset,
    rightDockTab,
    onSelectRightDockTab,
  } = ctx;
  const readOnly = sessionCtrl.isReadOnly;
  const embeddedEvent = sessionCtrl.isEmbedded && !sessionCtrl.isSpeakerCardView;
  const companionDims = sessionCtrl.companionStageDimensions;
  const handleMatchStage = companionDims
    ? () => ctx.onMatchStageDimensions(companionDims)
    : undefined;

  return html`
    <main
      class="workspace"
      @wss-notify=${(
        ev: CustomEvent<{ readonly message: string; readonly variant?: SbusToastVariant }>,
      ) => ctx.onToast(ev.detail.message, ev.detail.variant)}
    >
      <div class="center-column">
        ${
          snapshot?.error && !isBootingInitialPreset
            ? html`
                <div class="sim-error-banner" role="alert" data-testid="sim-error-banner">
                  <span class="sim-error-message">
                    Acoustic simulation engine unavailable: ${snapshot.error}
                  </span>
                  <button
                    type="button"
                    class="sbus-btn sbus-btn-primary"
                    data-testid="sim-retry-btn"
                    @click=${ctx.onRetrySim}
                  >
                    Retry
                  </button>
                </div>
              `
            : nothing
        }
        <div
          class="viewports-grid"
          data-layout=${sync.layoutMode}
          @open-heatmap-popover=${() => {
            (ctx.renderRoot.querySelector('wss-topbar') as WssTopbar | null)?.openHeatmapPopover();
          }}
        >
          ${
            isBootingInitialPreset
              ? html`
                  <div
                    class="preset-boot-loading"
                    data-testid="preset-boot-loading"
                    role="status"
                    aria-live="polite"
                  >
                    Loading venue preset…
                  </div>
                `
              : html`
                  ${
                    sync.layoutMode !== 'section'
                      ? html`
                          <wss-viewport-panel
                            data-testid="viewport-plan"
                            data-doc-region="viewport-plan"
                            mode="plan"
                            .store=${store}
                            .snapshot=${snapshot}
                            .readOnly=${readOnly}
                          ></wss-viewport-panel>
                        `
                      : nothing
                  }
                  ${
                    sync.layoutMode !== 'plan'
                      ? html`
                          <wss-viewport-panel
                            data-testid="viewport-section"
                            data-doc-region="viewport-section"
                            mode="section"
                            .store=${store}
                            .snapshot=${snapshot}
                            .readOnly=${readOnly}
                          ></wss-viewport-panel>
                        `
                      : nothing
                  }
                `
          }
        </div>

        ${
          sync.chartDrawerExpanded
            ? html`
                <div class="chart-drawer" data-testid="chart-drawer" data-doc-region="chart-drawer">
                  ${
                    lazy.isReady('chart-panel')
                      ? html`
                          <wss-chart-panel
                            .store=${store}
                            .snapshot=${snapshot}
                            .readOnly=${readOnly}
                          ></wss-chart-panel>
                        `
                      : lazy.hasError('chart-panel')
                        ? lazy.renderFallback(
                            'chart-panel',
                            ctx.buildFallbackOptions('chart-panel', 'chart-panel-error'),
                          )
                        : nothing
                  }
                </div>
              `
            : nothing
        }
      </div>

      <aside class="right-dock" data-doc-region="right-dock">
        ${
          embeddedEvent
            ? html`
                <div class="right-dock-tabs" role="tablist" aria-label="Right Dock Mode">
                  <button
                    type="button"
                    role="tab"
                    class="right-dock-tab"
                    data-testid="tab-scene"
                    aria-selected=${String(rightDockTab === 'scene')}
                    data-active=${String(rightDockTab === 'scene')}
                    @click=${() => onSelectRightDockTab('scene')}
                  >
                    Scene
                  </button>
                  <button
                    type="button"
                    role="tab"
                    class="right-dock-tab"
                    data-testid="tab-event-speakers"
                    aria-selected=${String(rightDockTab === 'event-speakers')}
                    data-active=${String(rightDockTab === 'event-speakers')}
                    @click=${() => {
                      void lazy.ensure('event-speakers');
                      onSelectRightDockTab('event-speakers');
                    }}
                  >
                    Event Speakers
                  </button>
                </div>
              `
            : nothing
        }
        ${
          embeddedEvent && rightDockTab === 'event-speakers'
            ? html`
                <div class="event-speakers-dock">
                  ${
                    lazy.isReady('event-speakers')
                      ? html`
                          <wss-event-speakers-panel
                            .store=${store}
                            .catalogContext=${sessionCtrl.embedCtrl?.catalogContext ?? null}
                            .assetCache=${sessionCtrl.embedCtrl?.assetCache ?? null}
                            .requestAsset=${
                              sessionCtrl.embedCtrl
                                ? (assetId: string) => sessionCtrl.embedCtrl!.requestAsset(assetId)
                                : null
                            }
                            .companionStageDimensions=${companionDims}
                            .readOnly=${readOnly}
                            .onMatchStageDimensions=${handleMatchStage}
                          ></wss-event-speakers-panel>
                        `
                      : lazy.hasError('event-speakers')
                        ? lazy.renderFallback(
                            'event-speakers',
                            ctx.buildFallbackOptions('event-speakers', 'event-speakers-error'),
                          )
                        : html`<div class="sbus-insp-subtitle">Loading Event Speakers…</div>`
                  }
                </div>
              `
            : renderSceneSidebar(store, { readOnly })
        }
        <div class="inspector-pane" data-testid="inspector-pane" data-doc-region="inspector-pane">
          ${renderEntityInspector(store, snapshot, {
            dspGroupInspectorLoaded: lazy.isReady('dsp-group'),
            dspGroupInspectorFallback: lazy.hasError('dsp-group')
              ? lazy.renderFallback(
                  'dsp-group',
                  ctx.buildFallbackOptions('dsp-group', 'inspector-dsp-group-error'),
                )
              : null,
            virtualMicInspectorLoaded: lazy.isReady('virtual-mic'),
            virtualMicInspectorFallback: lazy.hasError('virtual-mic')
              ? lazy.renderFallback(
                  'virtual-mic',
                  ctx.buildFallbackOptions('virtual-mic', 'inspector-virtual-mic-error'),
                )
              : null,
            readOnly,
            companionStageDimensions: companionDims,
            onMatchStageDimensions: handleMatchStage,
          })}
        </div>
      </aside>
    </main>
  `;
}
