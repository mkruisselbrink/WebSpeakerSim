// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * `<wss-topbar>` custom element encapsulating the single-row 3-zone toolbar,
 * `@container topbar` responsive geometry, and `#wss-scene-popover` /
 * `#wss-heatmap-popover` native popovers within a dedicated Shadow Root.
 */

import type { HostDocumentDescriptor } from 'stagebus/embed/contracts';
import { StoreSubscriptionController, type WcoSafeInsets } from 'stagebus/ui/controllers';
import { toggleAnchoredPopover } from 'stagebus/ui/popover';
import { sbusControlsCss, sbusPanelsCss, sbusTokensCss, sbusTopbarCss } from 'stagebus/ui/styles';
import { LitElement, html, nothing, type PropertyValues } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { ViewportLayoutMode } from '../../domain/scene/project-types.js';
import { DEFAULT_PRESET_ID } from '../../presets/preset-index.js';
import type { SimulationSnapshot } from '../../sim/sim-controller.js';
import type { ProjectStore } from '../../state/project-store.js';
import type { EmbedDocSwitcherModule, WssTopbarEventMap } from './topbar-events.js';
import { renderTopbarZone1, renderTopbarZone2, renderTopbarZone3 } from './topbar-view.js';
import { wssTopbarStyles } from './wss-topbar.css.js';

/**
 * Top application toolbar custom element with responsive controls and anchored popovers.
 *
 * @fires open-start - Fired when returning to the Start / Recent Projects picker.
 * @fires select-preset - Fired when the user picks a venue preset (`detail: { presetId }`).
 * @fires save-project-file - Fired when the user saves directly to an open `.wss-project.json` handle.
 * @fires save-as-copy - Fired when the user duplicates the current project into a fresh local draft.
 * @fires export-project-json - Fired when the user exports / saves a project JSON file copy.
 * @fires import-project-json - Fired when the user opens/imports a project JSON file.
 * @fires embed-save - Fired when saving an embedded Event Sim document to StageManifest.
 * @fires embed-document-action - Fired when selecting, creating, renaming, or deleting a sibling embedded document.
 * @fires toggle-fullscreen - Fired when toggling fullscreen in embedded mode.
 * @fires open-speaker-library - Fired when the user opens the Speaker Library modal.
 * @fires prefetch-speaker-library - Fired on pointer/focus intent over the Speaker Library button.
 * @fires set-layout-mode - Fired when switching viewport layout (`detail: { mode }`).
 * @fires toggle-chart-drawer - Fired when toggling the bottom chart drawer.
 * @fires prefetch-charts - Fired on pointer/focus intent over the Charts button.
 * @fires open-help - Fired when opening the Help & Shortcuts modal.
 */
@customElement('wss-topbar')
export class WssTopbar extends LitElement {
  static styles = [sbusTokensCss, sbusControlsCss, sbusPanelsCss, sbusTopbarCss, wssTopbarStyles];

  @property({ attribute: false }) public store!: ProjectStore;
  @property({ attribute: false }) public snapshot: SimulationSnapshot | null = null;
  @property({ type: String }) public activePresetId: string = DEFAULT_PRESET_ID;
  @property({ type: String }) public docTitle = '';
  @property({ type: Boolean }) public dirty = false;
  @property({ type: Boolean }) public readOnly = false;
  @property({ type: Boolean }) public embedded = false;
  @property({ type: Boolean }) public embeddedCanFullscreen = false;
  @property({ attribute: false }) public embedDocSwitcher: EmbedDocSwitcherModule | null = null;
  @property({ attribute: false }) public siblingDocuments:
    readonly HostDocumentDescriptor[] | null = null;
  @property({ type: String }) public activeDocumentId = '';
  @property({ attribute: false }) public activeDocumentRevision: number | null = null;
  @property({ type: Boolean }) public canManageDocuments = false;
  @property({ type: Boolean }) public saving = false;
  @property({ type: String }) public layoutMode: ViewportLayoutMode = 'split';
  @property({ type: Boolean }) public chartDrawerExpanded = true;
  @property({ type: Boolean }) public wcoVisible = false;
  @property({ attribute: false }) public wcoInsets?: WcoSafeInsets;
  @property({ type: Boolean }) public updateReady = false;
  @property({ type: Boolean }) public isSceneModified = false;
  @property({ type: String }) public activeFileName = '';
  @property({ type: Boolean }) public hasUnsavedFileChanges = false;
  @property({ type: Boolean }) public isOffline = false;

  protected readonly storeSub = new StoreSubscriptionController(this, null, {
    select: () =>
      this.store
        ? {
            sceneName: this.store.scene.name,
            bandSelection: this.store.scene.bandSelection,
            reflectors: this.store.scene.reflectors,
            colormap: this.store.view.colormap,
            canUndo: this.store.canUndo,
            canRedo: this.store.canRedo,
          }
        : null,
  });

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

  protected updated(): void {
    this.embedDocSwitcher?.adoptEmbedTopbarStyles(this.shadowRoot);
    if (this.wcoVisible && this.wcoInsets) {
      this.style.setProperty('--sbus-wco-left', `${this.wcoInsets.left}px`);
      this.style.setProperty('--sbus-wco-right', `${this.wcoInsets.right}px`);
      this.style.setProperty('--sbus-wco-top', `${this.wcoInsets.top}px`);
      this.style.setProperty('--sbus-wco-height', `${this.wcoInsets.height}px`);
    } else {
      this.style.removeProperty('--sbus-wco-left');
      this.style.removeProperty('--sbus-wco-right');
      this.style.removeProperty('--sbus-wco-top');
      this.style.removeProperty('--sbus-wco-height');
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
    return html`
      <header
        class="sbus-topbar"
        role="toolbar"
        aria-label="WebSpeakerSim Workspace Toolbar"
        data-testid="app-topbar"
        data-doc-region="topbar"
        data-embedded=${String(this.embedded)}
        data-wco-visible=${String(this.wcoVisible)}
      >
        <div class="sbus-topbar-track">
          ${renderTopbarZone1({
            store: this.store,
            activePresetId: this.activePresetId,
            docTitle: this.docTitle || undefined,
            dirty: this.dirty,
            readOnly: this.readOnly,
            embedded: this.embedded,
            embedDocSwitcher: this.embedDocSwitcher,
            siblingDocuments: this.siblingDocuments,
            activeDocumentId: this.activeDocumentId,
            activeDocumentRevision: this.activeDocumentRevision,
            canManageDocuments: this.canManageDocuments,
            saving: this.saving,
            isSceneModified: this.isSceneModified,
            activeFileName: this.activeFileName || undefined,
            hasUnsavedFileChanges: this.hasUnsavedFileChanges,
            isOffline: this.isOffline,
            popoverRoot: this.renderRoot,
            onEmit: this.emitEvent,
          })}
          <div class="sbus-topbar-spacer" aria-hidden="true"></div>
          ${renderTopbarZone2(this.store, this.snapshot, this.renderRoot, this.readOnly)}
          <div class="sbus-topbar-spacer" aria-hidden="true"></div>
          ${renderTopbarZone3({
            layoutMode: this.layoutMode,
            chartDrawerExpanded: this.chartDrawerExpanded,
            updateReady: this.updateReady,
            embedded: this.embedded,
            embeddedCanFullscreen: this.embeddedCanFullscreen,
            onEmit: this.emitEvent,
          })}
        </div>
      </header>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wss-topbar': WssTopbar;
  }
}
