// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * `<wss-topbar>` custom element encapsulating the single-row 3-zone toolbar,
 * `@container topbar` responsive geometry, and `#wss-scene-popover` /
 * `#wss-heatmap-popover` native popovers within a dedicated Shadow Root.
 */

import { StoreSubscriptionController, type WcoSafeInsets } from 'stagebus/ui/controllers';
import { toggleAnchoredPopover } from 'stagebus/ui/popover';
import { sbusControlsCss, sbusPanelsCss, sbusTokensCss, sbusTopbarCss } from 'stagebus/ui/styles';
import { LitElement, css, nothing, type PropertyValues } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { SimulationSnapshot } from '../../sim/sim-controller.js';
import type { ProjectStore } from '../../state/project-store.js';
import type { ViewportLayoutMode } from '../../state/url-state.js';
import { renderTopbar, type WssTopbarEventMap } from './topbar-view.js';

/**
 * Top application toolbar custom element with responsive controls and anchored popovers.
 *
 * @fires select-preset - Fired when the user picks a venue preset (`detail: { presetId }`).
 * @fires open-projects - Fired when the user opens the saved-projects modal.
 * @fires save-snapshot - Fired when the user saves a local snapshot.
 * @fires save-project-file - Fired when the user saves directly to an open `.wss-project.json` handle.
 * @fires export-project-json - Fired when the user exports / saves a project JSON file copy.
 * @fires import-project-json - Fired when the user opens/imports a project JSON file.
 * @fires open-speaker-library - Fired when the user opens the Speaker Library modal.
 * @fires prefetch-speaker-library - Fired on pointer/focus intent over the Speaker Library button.
 * @fires prefetch-projects - Fired on pointer/focus intent over the Saved Projects button.
 * @fires set-layout-mode - Fired when switching viewport layout (`detail: { mode }`).
 * @fires toggle-chart-drawer - Fired when toggling the bottom chart drawer.
 * @fires prefetch-charts - Fired on pointer/focus intent over the Charts button.
 * @fires open-help - Fired when opening the Help & Shortcuts modal.
 */
@customElement('wss-topbar')
export class WssTopbar extends LitElement {
  static styles = [
    sbusTokensCss,
    sbusControlsCss,
    sbusPanelsCss,
    sbusTopbarCss,
    css`
      :host {
        display: block;
        width: 100%;
        min-width: 0;
        flex-shrink: 0;
      }

      *,
      *::before,
      *::after {
        box-sizing: border-box;
      }

      .wss-scene-pill {
        flex: 0 1 auto;
        min-inline-size: 76px;
        max-inline-size: 192px;
        overflow: hidden;
      }

      .wss-edited-badge {
        font-size: 9.5px;
        font-weight: 600;
        color: var(--_sbus-warning, #fbbf24);
        background: rgba(245, 158, 11, 0.14);
        border: 1px solid rgba(245, 158, 11, 0.35);
        border-radius: 3px;
        padding: 0 4px;
        line-height: 1.4;
        flex-shrink: 0;
      }

      .wss-band-select {
        flex: 0 1 auto;
        min-inline-size: 84px;
        inline-size: 156px;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
        padding-inline-end: 24px;
      }

      .wss-bounce-btn {
        inline-size: 62px;
      }

      .wss-heatmap-btn {
        inline-size: 102px;
      }

      .wss-popover-section-label {
        font-size: 10px;
        font-weight: 600;
        letter-spacing: 0.03em;
        color: var(--_sbus-text-muted, #94a3b8);
        margin-top: 2px;
      }

      .wss-lcd-unit-preserve {
        text-transform: none;
      }

      .sbus-lcd-v.warn {
        color: var(--_sbus-danger-text, #f87171);
      }

      .wss-palette-swatch {
        inline-size: 11px;
        block-size: 11px;
        border-radius: 2.5px;
        border: 1px solid rgba(255, 255, 255, 0.22);
        flex-shrink: 0;
      }

      .wss-popover-footer {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding-top: 6px;
        border-top: 1px solid var(--_sbus-border-subtle, #1e293b);
      }

      .wss-sim-time {
        font-family: var(--_sbus-font-mono, monospace);
        font-variant-numeric: tabular-nums;
        font-size: 10.5px;
        color: var(--_sbus-text-muted, #94a3b8);
      }

      .wss-session-line {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
      }

      .wss-offline-pill {
        font-family: var(--_sbus-font-sans, system-ui, sans-serif);
        font-size: 9.5px;
        font-weight: 600;
        color: var(--_sbus-warning, #fbbf24);
        background: rgba(245, 158, 11, 0.14);
        border: 1px solid rgba(245, 158, 11, 0.38);
        border-radius: 3px;
        padding: 0 5px;
        line-height: 1.45;
        white-space: nowrap;
        flex-shrink: 0;
      }

      .sbus-tb-pill.sbus-tb-primary {
        background: rgba(208, 140, 84, 0.22);
        border-color: var(--_sbus-accent-bright, #d08c54);
        color: var(--_sbus-text-on-accent, #f2d3b6);
      }

      @media (hover: hover) {
        .sbus-tb-pill.sbus-tb-primary:hover:not(:disabled) {
          background: rgba(208, 140, 84, 0.34);
        }
      }

      @container topbar (max-width: 1379px) {
        .wss-scene-pill {
          max-inline-size: 144px;
        }
        .wss-band-select {
          inline-size: 138px;
        }
      }

      @container topbar (max-width: 1219px) {
        .wss-scene-pill {
          max-inline-size: 136px;
        }
        .wss-band-select {
          inline-size: 128px;
        }
      }

      @container topbar (max-width: 1019px) {
        .wss-scene-pill {
          max-inline-size: 118px;
        }
        .wss-band-select {
          inline-size: 136px;
        }
        .wss-bounce-btn {
          inline-size: 30px;
        }
        .wss-heatmap-btn {
          inline-size: 40px;
        }
      }

      @container topbar (max-width: 779px) {
        .wss-scene-pill {
          max-inline-size: 92px;
        }
        .wss-band-select {
          inline-size: 96px;
        }
      }
    `,
  ];

  @property({ attribute: false }) public store!: ProjectStore;
  @property({ attribute: false }) public snapshot: SimulationSnapshot | null = null;
  @property({ type: String }) public activePresetId = 'club-cardioid-pa';
  @property({ type: String }) public layoutMode: ViewportLayoutMode = 'split';
  @property({ type: Boolean }) public chartDrawerExpanded = true;
  @property({ type: Boolean }) public wcoVisible = false;
  @property({ attribute: false }) public wcoInsets?: WcoSafeInsets;
  @property({ type: Boolean }) public updateReady = false;
  @property({ type: Boolean }) public isSceneModified = false;
  @property({ type: String }) public activeFileName = '';
  @property({ type: Boolean }) public hasUnsavedFileChanges = false;
  @property({ type: Boolean }) public isOffline = false;

  protected readonly storeSub = new StoreSubscriptionController(this, null);

  private readonly emitEvent = <K extends keyof WssTopbarEventMap>(
    name: K,
    ...args: WssTopbarEventMap[K] extends undefined ? [] : [detail: WssTopbarEventMap[K]]
  ): void => {
    this.dispatchEvent(
      new CustomEvent(name, {
        detail: args[0],
        bubbles: true,
        composed: true,
      }),
    );
  };

  protected willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('store')) {
      this.storeSub.setSource(this.store ?? null);
    }
  }

  /**
   * Programmatically opens `#wss-heatmap-popover` anchored to its trigger button
   * (invoked when the user clicks the SPL legend bar on `<wss-viewport-panel>`).
   */
  public openHeatmapPopover(): void {
    const trigger = this.renderRoot.querySelector(
      '[data-popover-trigger="wss-heatmap-popover"]',
    ) as HTMLElement | null;
    const pop = this.renderRoot.querySelector('#wss-heatmap-popover') as HTMLElement | null;
    toggleAnchoredPopover(trigger, pop, true);
  }

  protected render() {
    if (!this.store) return nothing;
    return renderTopbar({
      store: this.store,
      snapshot: this.snapshot,
      activePresetId: this.activePresetId,
      layoutMode: this.layoutMode,
      chartDrawerExpanded: this.chartDrawerExpanded,
      wcoVisible: this.wcoVisible,
      wcoInsets: this.wcoInsets,
      updateReady: this.updateReady,
      isSceneModified: this.isSceneModified,
      activeFileName: this.activeFileName || undefined,
      hasUnsavedFileChanges: this.hasUnsavedFileChanges,
      isOffline: this.isOffline,
      popoverRoot: this.renderRoot,
      onEmit: this.emitEvent,
    });
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wss-topbar': WssTopbar;
  }
}
