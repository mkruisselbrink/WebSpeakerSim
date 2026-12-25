// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * `<wss-event-speakers-panel>` Lit component for `?embed=1` Event Sim, listing StageManifest
 * packed and catalog loudspeakers with live `placed / packed` counters, lazy `.gll` /
 * `.wss-speaker.json` placement, multi-box `.gll` BoxType modal selection, and companion
 * stage dimension matching.
 */

import 'stagebus/define/sbus-modal';
import type {
  EmbedRequestAssetResult,
  HostAssetDescriptor,
  HostCatalogContext,
} from 'stagebus/embed/contracts';
import { sbusControlsCss, sbusTokensCss } from 'stagebus/ui/styles';
import { LitElement, html, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { pointSourceCabinetCount } from '../../domain/acoustics/radiator-expander.js';
import { clampSubArrayBoxCount } from '../../domain/acoustics/sub-array-designer.js';
import type { WssSpeakerCatalogRef } from '../../domain/scene/project-types.js';
import { getBuiltinSpeakerById } from '../../domain/speaker/builtin-speakers.js';
import type { SpeakerDefinition } from '../../domain/speaker/speaker-schema.js';
import {
  isCatalogItemSpeakerModel,
  selectPrimarySpeakerAttachment,
  type WssCatalogAssetCache,
} from '../../embed/wss-catalog-assets.js';
import type { CompanionStageDimensions } from '../../embed/wss-embed-environment.js';
import type { ProjectStore } from '../../state/project-store.js';
import { eventSpeakersPanelStyles } from './event-speakers-panel.css.js';

interface CatalogSpeakerItem {
  readonly modelId: string;
  readonly modelName: string;
  readonly categoryName: string;
  readonly wssBuiltinSpeakerId?: string | null;
  readonly attachments?: readonly HostAssetDescriptor[];
  readonly packedQuantity?: number;
  readonly availableQuantity: number;
}

interface PendingBoxTypeSelection {
  readonly item: CatalogSpeakerItem;
  readonly speakers: readonly SpeakerDefinition[];
  readonly assetId?: string;
  readonly assetSha256?: string;
}

function formatProvenanceBadge(item: CatalogSpeakerItem): string {
  const att = selectPrimarySpeakerAttachment(item.attachments);
  if (att?.kind === 'gll_data') return '.gll';
  if (att?.kind === 'wss_speaker') return '.wss-speaker.json';
  return 'Built-in WSS';
}

function buildPlacedCountsByModel(store: ProjectStore): Map<string, number> {
  const counts = new Map<string, number>();
  for (const ps of store.scene.pointSources) {
    const modelId = ps.catalogRef?.modelId;
    if (!modelId) continue;
    counts.set(modelId, (counts.get(modelId) ?? 0) + pointSourceCabinetCount(ps));
  }
  for (const sa of store.scene.subArrays) {
    const modelId = sa.catalogRef?.modelId;
    if (!modelId) continue;
    counts.set(modelId, (counts.get(modelId) ?? 0) + clampSubArrayBoxCount(sa.boxCount));
  }
  return counts;
}

function applyCompanionStageDimensionsFallback(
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

@customElement('wss-event-speakers-panel')
/**
 * Right-dock panel displaying StageManifest packed and catalog speaker models for
 * embedded Event Sim placement and demand tracking.
 *
 * @fires wss-match-stage-dimensions - Fired when the user triggers stage dimension matching.
 */
export class WssEventSpeakersPanel extends LitElement {
  static styles = [sbusTokensCss, sbusControlsCss, eventSpeakersPanelStyles];

  @property({ attribute: false })
  public store!: ProjectStore;

  @property({ attribute: false })
  public catalogContext: HostCatalogContext | null = null;

  @property({ attribute: false })
  public assetCache: WssCatalogAssetCache | null = null;

  @property({ attribute: false })
  public requestAsset: ((assetId: string) => Promise<EmbedRequestAssetResult>) | null = null;

  @property({ attribute: false })
  public companionStageDimensions: CompanionStageDimensions | null = null;

  @property({ type: Boolean })
  public readOnly = false;

  @property({ attribute: false })
  public onMatchStageDimensions?: () => void;

  @state()
  private loadingModelId: string | null = null;

  @state()
  private statusMessage = '';

  @state()
  private statusTone: 'info' | 'error' = 'info';

  @state()
  private pendingBoxSelection: PendingBoxTypeSelection | null = null;

  @state()
  private selectedBoxTypeIndex = 0;

  private unsubscribeStore: (() => void) | null = null;

  public override connectedCallback(): void {
    super.connectedCallback();
    this.syncStoreSubscription();
  }

  public override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.unsubscribeStore?.();
    this.unsubscribeStore = null;
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    if (changed.has('store')) {
      this.syncStoreSubscription();
    }
  }

  private syncStoreSubscription(): void {
    this.unsubscribeStore?.();
    this.unsubscribeStore = null;
    if (this.store) {
      this.unsubscribeStore = this.store.subscribe(() => {
        this.requestUpdate();
      });
    }
  }

  private async handlePlaceClick(item: CatalogSpeakerItem): Promise<void> {
    if (this.readOnly || !this.store || this.loadingModelId) return;
    this.statusMessage = '';
    this.loadingModelId = item.modelId;

    try {
      const attachment = selectPrimarySpeakerAttachment(item.attachments);
      if (attachment) {
        if (!this.assetCache || !this.requestAsset) {
          throw new Error('Asset streaming is unavailable before embed handshake completes.');
        }
        const loaded = await this.assetCache.loadSpeakerFromAsset(attachment, this.requestAsset);
        const effectiveSha = loaded.sha256 ?? attachment.sha256;
        if (loaded.speakers.length > 1) {
          this.selectedBoxTypeIndex = 0;
          this.pendingBoxSelection = {
            item,
            speakers: loaded.speakers,
            assetId: attachment.assetId,
            assetSha256: effectiveSha,
          };
          return;
        }
        const single = loaded.speakers[0];
        if (!single) {
          throw new Error(`No speaker models decoded for "${item.modelName}".`);
        }
        this.commitPlacement(
          item,
          single,
          attachment.assetId,
          effectiveSha,
          attachment.kind === 'gll_data' ? 0 : undefined,
        );
        return;
      }

      if (item.wssBuiltinSpeakerId) {
        const builtin = getBuiltinSpeakerById(item.wssBuiltinSpeakerId);
        if (!builtin) {
          throw new Error(`Built-in speaker "${item.wssBuiltinSpeakerId}" was not found.`);
        }
        this.commitPlacement(item, builtin);
        return;
      }

      throw new Error(`"${item.modelName}" has no speaker data attachment or built-in mapping.`);
    } catch (err) {
      this.statusTone = 'error';
      this.statusMessage = err instanceof Error ? err.message : String(err);
    } finally {
      this.loadingModelId = null;
    }
  }

  private confirmBoxTypeSelection(): void {
    const pending = this.pendingBoxSelection;
    if (!pending) return;
    const idx = Math.max(0, Math.min(pending.speakers.length - 1, this.selectedBoxTypeIndex));
    const chosen = pending.speakers[idx];
    this.pendingBoxSelection = null;
    if (!chosen) return;
    this.commitPlacement(pending.item, chosen, pending.assetId, pending.assetSha256, idx);
  }

  private commitPlacement(
    item: CatalogSpeakerItem,
    speaker: SpeakerDefinition,
    assetId?: string,
    assetSha256?: string,
    boxTypeIndex?: number,
  ): void {
    let speakerId = speaker.id;
    if (assetId) {
      speakerId = `catalog-${item.modelId}-${assetId}${
        boxTypeIndex !== undefined ? `-box${boxTypeIndex}` : ''
      }`;
      this.store.speakers.upsert({ ...speaker, id: speakerId });
    }

    const catalogRef: WssSpeakerCatalogRef = {
      modelId: item.modelId,
      modelName: item.modelName,
      ...(assetId ? { assetId } : {}),
      ...(assetSha256 ? { assetSha256 } : {}),
      ...(boxTypeIndex !== undefined ? { boxTypeIndex } : {}),
    };

    if (speaker.category === 'subwoofer') {
      const sa = this.store.entities.addSubArray({
        name: item.modelName,
        speakerId,
        boxCount: 1,
        catalogRef,
      });
      this.store.entities.updateSubArray(sa.id, { catalogRef });
    } else {
      const ps = this.store.entities.addPointSource({
        name: item.modelName,
        speakerId,
        mirrorLeftRight: false,
        catalogRef,
      });
      this.store.entities.updatePointSource(ps.id, { catalogRef });
    }
  }

  private handleMatchStageDimensions(): void {
    if (this.readOnly || !this.companionStageDimensions) return;
    if (this.onMatchStageDimensions) {
      this.onMatchStageDimensions();
    } else {
      applyCompanionStageDimensionsFallback(this.store, this.companionStageDimensions);
    }
    this.dispatchEvent(
      new CustomEvent('wss-match-stage-dimensions', {
        detail: this.companionStageDimensions,
        bubbles: true,
        composed: true,
      }),
    );
    this.statusTone = 'info';
    this.statusMessage = `Matched stage deck to ${this.companionStageDimensions.widthM.toFixed(1)}m × ${this.companionStageDimensions.depthM.toFixed(1)}m.`;
  }

  private renderSpeakerRow(
    item: CatalogSpeakerItem,
    placedCounts: ReadonlyMap<string, number>,
    isPacked: boolean,
  ) {
    const placed = placedCounts.get(item.modelId) ?? 0;
    const packed = item.packedQuantity ?? 0;
    const status = placed < packed ? 'short' : placed === packed ? 'matched' : 'over';
    const busy = this.loadingModelId === item.modelId;

    return html`
      <div class="speaker-card" data-testid="event-speaker-item-${item.modelId}">
        <div class="speaker-info">
          <div class="speaker-name" title=${item.modelName}>${item.modelName}</div>
          <div class="speaker-badges">
            <span class="sbus-badge">${formatProvenanceBadge(item)}</span>
            ${item.categoryName ? html`<span class="sbus-badge">${item.categoryName}</span>` : nothing}
            ${
              isPacked
                ? html`
                    <span
                      class="counter-badge"
                      data-testid="packed-counter-${item.modelId}"
                      data-status=${status}
                      title="Placed cabinets / Packed quantity"
                    >
                      ${placed} / ${packed}
                    </span>
                  `
                : html` <span class="sbus-badge">Avail: ${item.availableQuantity}</span> `
            }
          </div>
        </div>
        <button
          type="button"
          class="sbus-btn sbus-btn-xs sbus-btn-primary"
          data-testid="btn-place-catalog-speaker-${item.modelId}"
          ?disabled=${this.readOnly || this.loadingModelId !== null}
          @click=${() => void this.handlePlaceClick(item)}
        >
          ${busy ? 'Loading…' : 'Place'}
        </button>
      </div>
    `;
  }

  private renderBoxTypeModal() {
    const pending = this.pendingBoxSelection;
    return html`
      <sbus-modal
        .open=${pending !== null}
        modalTitle=${pending ? `Select GLL BoxType — ${pending.item.modelName}` : 'Select BoxType'}
        maxWidth="460px"
        dialogTestId="wss-gll-boxtype-modal"
        closeButtonTestId="btn-close-boxtype-modal"
        @close-modal=${() => {
          this.pendingBoxSelection = null;
        }}
      >
        ${
          pending
            ? html`
                <div class="boxtype-list" role="radiogroup" aria-label="GLL BoxTypes">
                  ${pending.speakers.map(
                    (spk, idx) => html`
                      <label
                        class="boxtype-option"
                        data-selected=${String(this.selectedBoxTypeIndex === idx)}
                        data-testid="gll-boxtype-option-${idx}"
                      >
                        <input
                          type="radio"
                          name="wss-gll-boxtype"
                          .checked=${this.selectedBoxTypeIndex === idx}
                          @change=${() => {
                            this.selectedBoxTypeIndex = idx;
                          }}
                        />
                        <div class="boxtype-meta">
                          <span class="boxtype-name">${spk.name}</span>
                          <span class="boxtype-specs">
                            ${spk.category === 'subwoofer' ? 'Subwoofer' : 'Point Source'} ·
                            ${spk.nominalDispersionDeg.horizontal}°×${spk.nominalDispersionDeg.vertical}°
                            · ${spk.maxContinuousSpl1mDb} dB SPL
                          </span>
                        </div>
                      </label>
                    `,
                  )}
                </div>
                <button
                  slot="footer"
                  type="button"
                  class="sbus-btn"
                  @click=${() => {
                    this.pendingBoxSelection = null;
                  }}
                >
                  Cancel
                </button>
                <button
                  slot="footer"
                  type="button"
                  class="sbus-btn sbus-btn-primary"
                  data-testid="btn-confirm-gll-boxtype"
                  @click=${() => this.confirmBoxTypeSelection()}
                >
                  Place BoxType
                </button>
              `
            : nothing
        }
      </sbus-modal>
    `;
  }

  protected override render() {
    const packedSpeakers = (this.catalogContext?.packedItems ?? []).filter(
      isCatalogItemSpeakerModel,
    );
    const packedIds = new Set(packedSpeakers.map((item) => item.modelId));
    const catalogSpeakers = (this.catalogContext?.catalogModels ?? []).filter(
      (model) => isCatalogItemSpeakerModel(model) && !packedIds.has(model.modelId),
    );
    const placedCounts = this.store
      ? buildPlacedCountsByModel(this.store)
      : new Map<string, number>();

    return html`
      <div class="panel" data-testid="wss-event-speakers-panel">
        ${
          this.companionStageDimensions
            ? html`
                <div class="companion-banner">
                  <div class="companion-meta">
                    Stage Plot (${this.companionStageDimensions.label}):
                    ${this.companionStageDimensions.widthM.toFixed(1)} m wide ×
                    ${this.companionStageDimensions.depthM.toFixed(1)} m deep
                  </div>
                  <button
                    type="button"
                    class="sbus-btn sbus-btn-xs"
                    data-testid="btn-match-stage-dimensions"
                    ?disabled=${this.readOnly}
                    @click=${() => this.handleMatchStageDimensions()}
                  >
                    Match Stage Dimensions from Stage Plot
                  </button>
                </div>
              `
            : nothing
        }
        ${
          this.statusMessage
            ? html`
                <div
                  class="status-banner ${this.statusTone}"
                  role=${this.statusTone === 'error' ? 'alert' : 'status'}
                >
                  ${this.statusMessage}
                </div>
              `
            : nothing
        }

        <div class="section">
          <div class="section-title">
            <span>Packed for Event</span>
            <span>${packedSpeakers.length}</span>
          </div>
          ${
            packedSpeakers.length === 0
              ? html`<div class="empty-note">No packed speaker models for this event.</div>`
              : html`
                  <div class="speaker-list">
                    ${packedSpeakers.map((item) => this.renderSpeakerRow(item, placedCounts, true))}
                  </div>
                `
          }
        </div>

        <div class="section">
          <div class="section-title">
            <span>Catalog Speakers</span>
            <span>${catalogSpeakers.length}</span>
          </div>
          ${
            catalogSpeakers.length === 0
              ? html`<div class="empty-note">No additional speaker models in catalog.</div>`
              : html`
                  <div class="speaker-list">
                    ${catalogSpeakers.map((model) =>
                      this.renderSpeakerRow(model, placedCounts, false),
                    )}
                  </div>
                `
          }
        </div>
      </div>
      ${this.renderBoxTypeModal()}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wss-event-speakers-panel': WssEventSpeakersPanel;
  }
}
