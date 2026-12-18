// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * `<wss-virtual-mic-inspector>` Lit 3 property inspector for Virtual Measurement
 * Microphones, predicted `.frd` export, and interactive inter-group Auto Time-Alignment.
 */

import type { SbusToastVariant } from 'stagebus/ui/controllers';
import { numVal } from 'stagebus/ui/inspector';
import { sbusControlsCss, sbusPanelsCss, sbusTokensCss } from 'stagebus/ui/styles';
import { downloadTextFile, slugifyFilename } from 'stagebus/utils';
import { LitElement, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { keyed } from 'lit/directives/keyed.js';
import { live } from 'lit/directives/live.js';
import { exportVirtualMicToFrd } from '../../../domain/acoustics/frd-export.js';
import {
  computeGroupAlignmentPreview,
  planAlignmentPatch,
  type GroupAlignmentPreview,
} from '../../../domain/acoustics/group-alignment.js';
import type { ProjectScene, VirtualMicInstance } from '../../../domain/scene/project-types.js';
import type { SimulationSnapshot } from '../../../sim/sim-controller.js';
import type { ProjectStore } from '../../../state/project-store.js';
import { inspectorFieldsCss } from '../inspector-fields.css.js';

interface AlignmentPreviewCache {
  readonly scene: ProjectScene;
  readonly speakersKey: string;
  readonly refGroupId: string;
  readonly targetGroupId: string;
  readonly alignFreqHz: number;
  readonly micX: number;
  readonly micY: number;
  readonly micZ: number;
  readonly preview: GroupAlignmentPreview;
}

/**
 * Property inspector for a virtual measurement microphone with memoized inter-group alignment preview.
 *
 * @fires wss-notify - Fired when a predicted `.frd` curve is exported or alignment delay/polarity is applied.
 */
@customElement('wss-virtual-mic-inspector')
export class WssVirtualMicInspector extends LitElement {
  static styles = [sbusTokensCss, sbusControlsCss, sbusPanelsCss, inspectorFieldsCss];

  @property({ attribute: false }) public store!: ProjectStore;
  @property({ attribute: false }) public snapshot: SimulationSnapshot | null = null;
  @property({ attribute: false }) public mic!: VirtualMicInstance;

  @state() private alignRefGroupId = '';
  @state() private alignTargetGroupId = '';
  @state() private alignFreqHz = 80;

  private previewCache: AlignmentPreviewCache | null = null;

  private emitNotify(message: string, variant: SbusToastVariant = 'success'): void {
    this.dispatchEvent(
      new CustomEvent('wss-notify', {
        detail: { message, variant },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private getAlignmentPreview(): GroupAlignmentPreview {
    const scene = this.store.scene;
    const mic = this.mic;
    const speakersKey = this.store
      .getCustomSpeakers()
      .map((s) => s.id)
      .join(',');

    const cached = this.previewCache;
    if (
      cached &&
      cached.scene === scene &&
      cached.speakersKey === speakersKey &&
      cached.refGroupId === this.alignRefGroupId &&
      cached.targetGroupId === this.alignTargetGroupId &&
      cached.alignFreqHz === this.alignFreqHz &&
      cached.micX === mic.position.x &&
      cached.micY === mic.position.y &&
      cached.micZ === mic.position.z
    ) {
      return cached.preview;
    }

    const preview = computeGroupAlignmentPreview(
      scene,
      this.store.getSpeakerMap(),
      this.alignRefGroupId,
      this.alignTargetGroupId,
      mic.position,
      this.alignFreqHz,
    );
    this.previewCache = {
      scene,
      speakersKey,
      refGroupId: this.alignRefGroupId,
      targetGroupId: this.alignTargetGroupId,
      alignFreqHz: this.alignFreqHz,
      micX: mic.position.x,
      micY: mic.position.y,
      micZ: mic.position.z,
      preview,
    };
    return preview;
  }

  private applyAutoAlignment(preview: GroupAlignmentPreview): void {
    const plan = planAlignmentPatch(preview, this.mic.name);
    if (!plan) return;
    if (plan.refDelayPatchMs !== null) {
      this.store.updateDspGroup(plan.refGroupId, { dsp: { delayMs: plan.refDelayPatchMs } });
    }
    this.store.updateDspGroup(plan.targetGroupId, {
      dsp: { delayMs: plan.targetDelayMs, invertPolarity: plan.targetInvertPolarity },
    });
    this.emitNotify(plan.summaryMessage, 'success');
  }

  protected render() {
    if (!this.store || !this.mic) return nothing;
    const scene = this.store.scene;
    const mic = this.mic;
    const micRes = this.snapshot?.virtualMics.find((m) => m.micId === mic.id);
    const groups = scene.dspGroups;

    const preview = this.getAlignmentPreview();
    const {
      refGroup,
      targetGroup: tgtGroup,
      refGroupId,
      targetGroupId,
      status: alignStatus,
      recommendation: rec,
    } = preview;
    const plan = planAlignmentPatch(preview, mic.name);
    const groupOptionsKey = groups.map((g) => g.id).join(',');

    const guardMessage =
      alignStatus === 'same-group'
        ? 'Reference and target groups are identical — select two distinct DSP groups to align.'
        : alignStatus === 'ref-inactive'
          ? `"${refGroup?.name ?? 'Reference'}" is muted or has no active speakers — unmute or assign speakers to align.`
          : `"${tgtGroup?.name ?? 'Target'}" is muted or has no active speakers — unmute or assign speakers to align.`;

    return html`
      <div data-testid="inspector-virtual-mic">
        <div class="sbus-insp-header">
          <span class="sbus-insp-title">Virtual Measurement Mic</span>
          <button
            type="button"
            class="sbus-btn sbus-btn-xs sbus-btn-danger"
            data-testid="btn-delete-entity"
            @click=${() => this.store.removeVirtualMic(mic.id)}
          >
            Delete
          </button>
        </div>

        <div class="sbus-form-section">
          <div class="sbus-form-section-title">Microphone Coordinates</div>
          <div class="field-row">
            <label class="field-label" for="mic-name-input">Name</label>
            <input
              type="text"
              id="mic-name-input"
              name="mic-name"
              .value=${mic.name}
              @change=${(ev: Event) =>
                this.store.updateVirtualMic(mic.id, {
                  name: (ev.target as HTMLInputElement).value,
                })}
            />
          </div>

          <div class="sbus-xyz-grid" style="margin-top:6px">
            <label class="sbus-mini-field">
              <span>X (m)</span>
              <input
                type="number"
                name="mic-pos-x"
                step="0.2"
                data-testid="mic-pos-x"
                .value=${String(Number(mic.position.x.toFixed(2)))}
                @input=${(ev: Event) =>
                  this.store.updateVirtualMic(
                    mic.id,
                    { position: { ...mic.position, x: numVal(ev, mic.position.x) } },
                    `mic-pos-${mic.id}`,
                  )}
              />
            </label>
            <label class="sbus-mini-field">
              <span>Y (m)</span>
              <input
                type="number"
                name="mic-pos-y"
                step="0.2"
                data-testid="mic-pos-y"
                .value=${String(Number(mic.position.y.toFixed(2)))}
                @input=${(ev: Event) =>
                  this.store.updateVirtualMic(
                    mic.id,
                    { position: { ...mic.position, y: numVal(ev, mic.position.y) } },
                    `mic-pos-${mic.id}`,
                  )}
              />
            </label>
            <label class="sbus-mini-field">
              <span>Z Ear (m)</span>
              <input
                type="number"
                name="mic-pos-z"
                step="0.05"
                data-testid="mic-pos-z"
                .value=${String(Number(mic.position.z.toFixed(2)))}
                @input=${(ev: Event) =>
                  this.store.updateVirtualMic(
                    mic.id,
                    {
                      position: { ...mic.position, z: Math.max(0.05, numVal(ev, mic.position.z)) },
                    },
                    `mic-pos-${mic.id}`,
                  )}
              />
            </label>
          </div>
        </div>

        ${
          micRes
            ? html`
                <div class="sbus-form-section" data-testid="mic-predicted-readout">
                  <div class="sbus-form-section-title">Predicted Level & Arrival</div>
                  <div
                    class="sbus-xyz-grid"
                    style="font-family:var(--_sbus-font-mono);font-size:11px"
                  >
                    <div><strong>${micRes.broadbandSplADb.toFixed(1)}</strong> dBA</div>
                    <div><strong>${micRes.broadbandSplCDb.toFixed(1)}</strong> dBC</div>
                    <div><strong>${micRes.referenceDelayMs.toFixed(2)}</strong> ms</div>
                  </div>
                  <button
                    type="button"
                    class="sbus-btn sbus-btn-xs"
                    style="width:100%;margin-top:8px"
                    data-testid="btn-export-mic-frd"
                    title="Export predicted Magnitude + Phase curve as .frd for WebSoundMeter comparison"
                    @click=${() => {
                      const frdText = exportVirtualMicToFrd(micRes);
                      const slug = slugifyFilename(mic.name, 'virtual-mic');
                      downloadTextFile(
                        frdText,
                        `${slug}-predicted.frd`,
                        'text/plain;charset=utf-8',
                      );
                      this.emitNotify(
                        `Exported "${mic.name}" predicted response (.frd)`,
                        'success',
                      );
                    }}
                  >
                    Export Predicted .FRD
                  </button>
                </div>
              `
            : ''
        }

        <div class="sbus-form-section" data-testid="auto-time-align-panel">
          <div class="sbus-form-section-title">Auto Time-Alignment @ ${mic.name}</div>
          <div class="field-row">
            <label class="field-label" for="align-ref-select">Reference</label>
            ${keyed(
              groupOptionsKey,
              html`
                <select
                  id="align-ref-select"
                  name="align-ref-group"
                  data-testid="align-ref-select"
                  .value=${live(refGroupId)}
                  @change=${(ev: Event) => {
                    this.alignRefGroupId = (ev.target as HTMLSelectElement).value;
                  }}
                >
                  ${groups.map(
                    (g) =>
                      html`<option value=${g.id} ?selected=${g.id === refGroupId}>
                        ${g.name}
                      </option>`,
                  )}
                </select>
              `,
            )}
          </div>

          <div class="field-row">
            <label class="field-label" for="align-target-select">Target</label>
            ${keyed(
              groupOptionsKey,
              html`
                <select
                  id="align-target-select"
                  name="align-target-group"
                  data-testid="align-target-select"
                  .value=${live(targetGroupId)}
                  @change=${(ev: Event) => {
                    this.alignTargetGroupId = (ev.target as HTMLSelectElement).value;
                  }}
                >
                  ${groups.map(
                    (g) =>
                      html`<option value=${g.id} ?selected=${g.id === targetGroupId}>
                        ${g.name}
                      </option>`,
                  )}
                </select>
              `,
            )}
          </div>

          <div class="field-row">
            <label class="field-label" for="align-freq-hz">Align Freq (Hz)</label>
            <input
              type="number"
              id="align-freq-hz"
              name="align-freq-hz"
              min="30"
              max="4000"
              step="5"
              .value=${String(this.alignFreqHz)}
              @input=${(ev: Event) => {
                this.alignFreqHz = Math.max(30, numVal(ev, this.alignFreqHz));
              }}
            />
          </div>

          ${
            rec && plan
              ? html`
                  <div
                    style="margin:6px 0;font-family:var(--_sbus-font-mono);font-size:10.5px;color:var(--_sbus-text-secondary)"
                  >
                    Ref arrival: ${rec.referenceMeanArrivalMs.toFixed(2)} ms · Target raw:
                    ${rec.targetMeanArrivalMs.toFixed(2)} ms<br />
                    ${
                      rec.recommendedDeltaDelayMs >= 0
                        ? html`
                            Target Delay:
                            <strong style="color:var(--_sbus-accent-bright)">
                              ${plan.recommendedTargetDelayMs.toFixed(2)} ms
                            </strong>
                            ${
                              Math.abs(plan.delayAdjustmentMs) >= 0.05
                                ? html` (Δ
                                  ${plan.delayAdjustmentMs >= 0 ? '+' : ''}${plan.delayAdjustmentMs.toFixed(2)}
                                  ms)`
                                : html` <span style="color:var(--_sbus-success,#22c55e)"
                                    >(Aligned)</span
                                  >`
                            }
                          `
                        : html`
                            Delay Ref by:
                            <strong style="color:var(--_sbus-accent-bright)">
                              +${Math.abs(rec.recommendedDeltaDelayMs).toFixed(2)} ms
                            </strong>
                          `
                    }
                    · Polarity:
                    <strong>${rec.recommendedInvertPolarity ? 'Invert (Ø)' : 'Normal (+)'}</strong>
                  </div>
                  <button
                    type="button"
                    class="sbus-btn ${plan.alreadyAligned ? '' : 'sbus-btn-primary'}"
                    style="width:100%"
                    data-testid="btn-apply-alignment"
                    ?disabled=${plan.alreadyAligned}
                    @click=${() => this.applyAutoAlignment(preview)}
                  >
                    ${plan.alreadyAligned ? 'Aligned (No Change Needed)' : 'Apply Delay & Polarity'}
                  </button>
                `
              : html` <div class="sbus-insp-subtitle">${guardMessage}</div> `
          }
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wss-virtual-mic-inspector': WssVirtualMicInspector;
  }
}
