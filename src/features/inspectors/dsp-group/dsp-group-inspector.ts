// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * `<wss-dsp-group-inspector>` lazy custom element for DSP Processor Groups
 * backed by `<sbus-dsp-chain-editor>`.
 */

import 'stagebus/define/sbus-dsp-chain-editor';
import type {
  DspPatchEventDetail,
  EqBandPatchEventDetail,
  EqBandRemoveEventDetail,
} from 'stagebus/audio-ui/dsp-chain-editor';
import type { ParametricEqBand } from 'stagebus/dsp';
import { sbusControlsCss, sbusPanelsCss, sbusTokensCss } from 'stagebus/ui/styles';
import { createId } from 'stagebus/utils';
import { LitElement, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { DspGroup } from '../../../domain/scene/project-types.js';
import type { ProjectStore } from '../../../state/project-store.js';
import { inspectorFieldsCss } from '../inspector-fields.css.js';

const DEFAULT_EQ_FREQUENCIES_HZ = [63, 125, 250, 500, 1000, 2000, 4000, 8000] as const;

function pickNextEqFrequencyHz(existingBands: readonly ParametricEqBand[]): number {
  for (const freq of DEFAULT_EQ_FREQUENCIES_HZ) {
    const occupied = existingBands.some(
      (b) => Math.abs(Math.log2(Math.max(20, b.frequencyHz) / freq)) < 0.2,
    );
    if (!occupied) return freq;
  }
  return DEFAULT_EQ_FREQUENCIES_HZ[existingBands.length % DEFAULT_EQ_FREQUENCIES_HZ.length];
}

@customElement('wss-dsp-group-inspector')
/** Lazy Shadow DOM inspector for editing DSP Processor Group identity, gain/delay, crossover, and EQ. */
export class WssDspGroupInspector extends LitElement {
  static styles = [sbusTokensCss, sbusControlsCss, sbusPanelsCss, inspectorFieldsCss];

  @property({ attribute: false }) public store!: ProjectStore;
  @property({ attribute: false }) public group!: DspGroup;
  @property({ type: Boolean }) public canDelete = true;
  @property({ type: Boolean }) public readOnly = false;

  private syncChildEditorReadOnly(): void {
    const editor = this.renderRoot.querySelector('sbus-dsp-chain-editor') as
      (LitElement & { renderRoot?: ShadowRoot | HTMLElement }) | null;
    if (!editor) return;
    void (editor.updateComplete ?? Promise.resolve()).then(() => {
      const root = editor.renderRoot ?? editor;
      for (const el of root.querySelectorAll<
        HTMLInputElement | HTMLSelectElement | HTMLButtonElement
      >('input, select, button')) {
        if (this.readOnly) {
          if (!el.disabled) {
            el.setAttribute('data-wss-ro-disabled', 'true');
            el.disabled = true;
          }
        } else if (el.hasAttribute('data-wss-ro-disabled')) {
          el.removeAttribute('data-wss-ro-disabled');
          el.disabled = false;
        }
      }
    });
  }

  protected override updated(): void {
    this.syncChildEditorReadOnly();
  }

  private addEqBand(): void {
    if (this.readOnly) return;
    const dsp = this.group.dsp;
    if (dsp.eqBands.length >= 8) return;
    const nextBand: ParametricEqBand = {
      id: createId('eq'),
      enabled: true,
      type: 'peaking',
      frequencyHz: pickNextEqFrequencyHz(dsp.eqBands),
      gainDb: -3,
      q: 2.0,
    };
    this.store.entities.updateDspGroup(this.group.id, {
      dsp: { eqBands: [...dsp.eqBands, nextBand] },
    });
  }

  private patchEqBand(
    _bandIndex: number,
    bandId: string,
    patch: Partial<ParametricEqBand>,
    txKey?: string,
  ): void {
    if (this.readOnly) return;
    const dsp = this.group.dsp;
    this.store.entities.updateDspGroup(
      this.group.id,
      {
        dsp: {
          eqBands: dsp.eqBands.map((b) => (b.id === bandId ? { ...b, ...patch } : b)),
        },
      },
      txKey,
    );
  }

  protected render() {
    if (!this.store || !this.group) return nothing;
    const grp = this.group;
    const dsp = grp.dsp;
    const canDelete = this.canDelete && !this.readOnly;

    return html`
      <div data-testid="inspector-dsp-group">
        <div class="sbus-insp-header">
          <span class="sbus-insp-title">DSP Processor Group</span>
          <button
            type="button"
            class="sbus-btn sbus-btn-xs sbus-btn-danger"
            ?disabled=${!canDelete}
            title=${
              this.readOnly
                ? 'Read-only session'
                : this.canDelete
                  ? 'Delete DSP group'
                  : 'At least one DSP group is required'
            }
            @click=${() => {
              if (!this.readOnly && this.canDelete) {
                this.store.entities.removeDspGroup(grp.id);
              }
            }}
          >
            Delete
          </button>
        </div>
        ${
          !this.canDelete
            ? html`<div class="sbus-insp-subtitle inspector-subtitle-tight">
                At least one DSP group is required.
              </div>`
            : nothing
        }

        <div class="sbus-form-section">
          <div class="sbus-form-section-title">Group Identity</div>
          <div class="field-row">
            <label class="field-label" for="dsp-group-name-input">Group Name</label>
            <input
              type="text"
              id="dsp-group-name-input"
              name="dsp-group-name"
              ?disabled=${this.readOnly}
              .value=${grp.name}
              @change=${(ev: Event) => {
                if (!this.readOnly) {
                  this.store.entities.updateDspGroup(grp.id, {
                    name: (ev.target as HTMLInputElement).value,
                  });
                }
              }}
            />
          </div>
        </div>

        <sbus-dsp-chain-editor
          .entityId=${grp.id}
          .dsp=${dsp}
          .maxEqBands=${8}
          .canAddEqBand=${!this.readOnly}
          .canRemoveEqBand=${!this.readOnly}
          .muteLabel=${'Mute Group'}
          .tipText=${
            this.readOnly
              ? 'Read-only session: DSP parameters cannot be modified.'
              : 'Tip: Drag EQ handles on Magnitude chart; Shift + Drag or Wheel for Q.'
          }
          .testIds=${{
            gainDb: 'grp-gain-db',
            delayMs: 'grp-delay-ms',
            invertPolarity: 'grp-polarity-checkbox',
            hpfTopology: 'grp-hpf-topology',
            lpfTopology: 'grp-lpf-topology',
            addEqBand: 'btn-add-eq-band',
            eqBandCardPrefix: 'eq-band-',
          }}
          @dsp-patch=${(ev: CustomEvent<DspPatchEventDetail>) => {
            if (!this.readOnly) {
              this.store.entities.updateDspGroup(
                grp.id,
                { dsp: ev.detail.patch },
                ev.detail.transactionKey,
              );
            }
          }}
          @eq-band-patch=${(ev: CustomEvent<EqBandPatchEventDetail>) =>
            this.patchEqBand(
              ev.detail.bandIndex,
              ev.detail.bandId,
              ev.detail.patch,
              ev.detail.transactionKey,
            )}
          @eq-band-add=${() => this.addEqBand()}
          @eq-band-remove=${(ev: CustomEvent<EqBandRemoveEventDetail>) => {
            if (!this.readOnly) {
              this.store.entities.updateDspGroup(grp.id, {
                dsp: { eqBands: dsp.eqBands.filter((b) => b.id !== ev.detail.bandId) },
              });
            }
          }}
        ></sbus-dsp-chain-editor>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wss-dsp-group-inspector': WssDspGroupInspector;
  }
}
