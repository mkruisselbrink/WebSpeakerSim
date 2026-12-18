// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Property inspector for DSP Processor Groups using `<sbus-dsp-chain-editor>`.
 */

import 'stagebus/define/sbus-dsp-chain-editor';
import type {
  DspPatchEventDetail,
  EqBandPatchEventDetail,
  EqBandRemoveEventDetail,
} from 'stagebus/audio-ui/dsp-chain-editor';
import type { ParametricEqBand } from 'stagebus/dsp';
import { createId } from 'stagebus/utils';
import { html, nothing, type TemplateResult } from 'lit';
import type { ProjectStore } from '../../../state/project-store.js';
import type { DspGroup } from '../../../domain/scene/project-types.js';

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

/** Renders the property inspector for a DSP processor group. */
export function renderDspGroupInspector(store: ProjectStore, grp: DspGroup): TemplateResult {
  const dsp = grp.dsp;
  const canDelete = store.scene.dspGroups.length > 1;

  const addEqBand = () => {
    if (dsp.eqBands.length >= 8) return;
    const nextBand: ParametricEqBand = {
      id: createId('eq'),
      enabled: true,
      type: 'peaking',
      frequencyHz: pickNextEqFrequencyHz(dsp.eqBands),
      gainDb: -3,
      q: 2.0,
    };
    store.updateDspGroup(grp.id, { dsp: { eqBands: [...dsp.eqBands, nextBand] } });
  };

  const patchEqBand = (
    _bandIndex: number,
    bandId: string,
    patch: Partial<ParametricEqBand>,
    txKey?: string,
  ) => {
    store.updateDspGroup(
      grp.id,
      {
        dsp: {
          eqBands: dsp.eqBands.map((b) => (b.id === bandId ? { ...b, ...patch } : b)),
        },
      },
      txKey,
    );
  };

  return html`
    <div data-testid="inspector-dsp-group">
      <div class="sbus-insp-header">
        <span class="sbus-insp-title">DSP Processor Group</span>
        <button
          type="button"
          class="sbus-btn sbus-btn-xs sbus-btn-danger"
          ?disabled=${!canDelete}
          title=${canDelete ? 'Delete DSP group' : 'At least one DSP group is required'}
          @click=${() => store.removeDspGroup(grp.id)}
        >
          Delete
        </button>
      </div>
      ${
        !canDelete
          ? html`<div class="sbus-insp-subtitle" style="margin-top:-4px;margin-bottom:6px">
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
            .value=${grp.name}
            @change=${(ev: Event) =>
              store.updateDspGroup(grp.id, { name: (ev.target as HTMLInputElement).value })}
          />
        </div>
      </div>

      <sbus-dsp-chain-editor
        .entityId=${grp.id}
        .dsp=${dsp}
        .maxEqBands=${8}
        .muteLabel=${'Mute Group'}
        .tipText=${'Tip: Drag EQ handles on Magnitude chart; Shift + Drag or Wheel for Q.'}
        .testIds=${{
          gainDb: 'grp-gain-db',
          delayMs: 'grp-delay-ms',
          invertPolarity: 'grp-polarity-checkbox',
          hpfTopology: 'grp-hpf-topology',
          lpfTopology: 'grp-lpf-topology',
          addEqBand: 'btn-add-eq-band',
          eqBandCardPrefix: 'eq-band-',
        }}
        @dsp-patch=${(ev: CustomEvent<DspPatchEventDetail>) =>
          store.updateDspGroup(grp.id, { dsp: ev.detail.patch }, ev.detail.transactionKey)}
        @eq-band-patch=${(ev: CustomEvent<EqBandPatchEventDetail>) =>
          patchEqBand(
            ev.detail.bandIndex,
            ev.detail.bandId,
            ev.detail.patch,
            ev.detail.transactionKey,
          )}
        @eq-band-add=${() => addEqBand()}
        @eq-band-remove=${(ev: CustomEvent<EqBandRemoveEventDetail>) =>
          store.updateDspGroup(grp.id, {
            dsp: { eqBands: dsp.eqBands.filter((b) => b.id !== ev.detail.bandId) },
          })}
      ></sbus-dsp-chain-editor>
    </div>
  `;
}
