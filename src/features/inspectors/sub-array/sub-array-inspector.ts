// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Property inspector and enclosure schedule for Subwoofer Arrays.
 */

import { computeSpeedOfSoundMpS } from 'stagebus/acoustics';
import { numVal } from 'stagebus/ui/inspector';
import { html, nothing, type TemplateResult } from 'lit';
import { keyed } from 'lit/directives/keyed.js';
import { live } from 'lit/directives/live.js';
import type { ProjectStore } from '../../../state/project-store.js';
import type { SubArrayInstance, SubArrayMode } from '../../../domain/scene/project-types.js';
import {
  computeQuarterWaveSpacingM,
  expandSubwooferArray,
} from '../../../domain/acoustics/sub-array-designer.js';

const SUB_ARRAY_MODES: readonly { readonly value: SubArrayMode; readonly label: string }[] = [
  { value: 'broadside', label: 'Broadside Line' },
  { value: 'cardioid-csa', label: 'Cardioid Stack (CSA)' },
  { value: 'end-fire', label: 'End-Fire Gradient' },
  { value: 'delay-arc', label: 'Electronic Delay Arc' },
];

/** Optional configuration for {@link renderSubArrayInspector}. */
export interface SubArrayInspectorOptions {
  readonly readOnly?: boolean;
}

/** Renders the property inspector and enclosure schedule for a subwoofer array. */
export function renderSubArrayInspector(
  store: ProjectStore,
  sa: SubArrayInstance,
  options: SubArrayInspectorOptions = {},
): TemplateResult {
  const readOnly = Boolean(options.readOnly);
  const scene = store.scene;
  const speedOfSound = computeSpeedOfSoundMpS(scene.atmosphere);
  const subSpeakers = store.speakers.getAll().filter((s) => s.category === 'subwoofer');
  const allSpeakers = subSpeakers.length > 0 ? subSpeakers : store.speakers.getAll();
  const expanded = expandSubwooferArray(sa, speedOfSound);
  const usesQuarterWaveTuning = sa.mode === 'cardioid-csa' || sa.mode === 'end-fire';
  const quarterWaveM = computeQuarterWaveSpacingM(sa.tuningFrequencyHz, speedOfSound);
  const speakerOptionsKey = allSpeakers.map((s) => s.id).join(',');
  const groupOptionsKey = scene.dspGroups.map((g) => g.id).join(',');
  const hasElevationVariance = expanded.some(
    (cab) => Math.abs(cab.position.z - expanded[0].position.z) > 1e-3,
  );
  const csaTopologyNote =
    sa.mode === 'cardioid-csa' && sa.boxCount > 1
      ? sa.boxCount % 3 === 0
        ? `${sa.boxCount / 3} stack${sa.boxCount / 3 > 1 ? 's' : ''} × (2 fwd + 1 rev)`
        : `${Math.floor(sa.boxCount / 2)} pair${Math.floor(sa.boxCount / 2) > 1 ? 's' : ''} × (1 fwd + 1 rev)${
            sa.boxCount % 2 === 1 ? ' + 1 fwd' : ''
          }`
      : '';

  return html`
    <div data-testid="inspector-sub-array">
      <div class="sbus-insp-header">
        <span class="sbus-insp-title">Subwoofer Array Designer</span>
        <button
          class="sbus-btn sbus-btn-xs sbus-btn-danger"
          data-testid="btn-delete-entity"
          ?disabled=${readOnly}
          @click=${() => {
            if (!readOnly) store.entities.removeSubArray(sa.id);
          }}
        >
          Delete
        </button>
      </div>

      <div class="sbus-form-section">
        <div class="sbus-form-section-title">Topology & Model</div>
        <div class="field-row">
          <label class="field-label" for="sa-name-input">Name</label>
          <input
            type="text"
            id="sa-name-input"
            name="sa-name"
            ?disabled=${readOnly}
            .value=${sa.name}
            @change=${(ev: Event) =>
              store.entities.updateSubArray(sa.id, {
                name: (ev.target as HTMLInputElement).value,
              })}
          />
        </div>

        <div class="field-row">
          <label class="field-label" for="sa-mode-select">Array Mode</label>
          <select
            id="sa-mode-select"
            name="sa-mode"
            data-testid="sa-mode-select"
            ?disabled=${readOnly}
            .value=${sa.mode}
            @change=${(ev: Event) =>
              store.entities.updateSubArray(sa.id, {
                mode: (ev.target as HTMLSelectElement).value as SubArrayMode,
              })}
          >
            ${SUB_ARRAY_MODES.map(
              (m) =>
                html`<option value=${m.value} ?selected=${m.value === sa.mode}>${m.label}</option>`,
            )}
          </select>
        </div>

        <div class="field-row">
          <label class="field-label" for="sa-speaker-select">Sub Model</label>
          ${keyed(
            speakerOptionsKey,
            html`
              <select
                id="sa-speaker-select"
                name="sa-speaker"
                data-testid="sa-speaker-select"
                ?disabled=${readOnly}
                .value=${live(sa.speakerId)}
                @change=${(ev: Event) =>
                  store.entities.updateSubArray(sa.id, {
                    speakerId: (ev.target as HTMLSelectElement).value,
                  })}
              >
                ${allSpeakers.map(
                  (spk) => html`
                    <option value=${spk.id} ?selected=${spk.id === sa.speakerId}>
                      ${spk.name}
                    </option>
                  `,
                )}
              </select>
            `,
          )}
        </div>

        <div class="field-row">
          <label class="field-label" for="sa-group-select">DSP Group</label>
          ${keyed(
            groupOptionsKey,
            html`
              <select
                id="sa-group-select"
                name="sa-dsp-group"
                ?disabled=${readOnly}
                .value=${live(sa.dspGroupId)}
                @change=${(ev: Event) =>
                  store.entities.updateSubArray(sa.id, {
                    dspGroupId: (ev.target as HTMLSelectElement).value,
                  })}
              >
                ${scene.dspGroups.map(
                  (g) => html`
                    <option value=${g.id} ?selected=${g.id === sa.dspGroupId}>${g.name}</option>
                  `,
                )}
              </select>
            `,
          )}
        </div>

        <div class="sbus-xy-grid insp-mt-6">
          <label class="sbus-mini-field">
            <span>Enclosures (1–24)</span>
            <input
              type="number"
              name="sa-box-count"
              min="1"
              max="24"
              step="1"
              data-testid="sa-box-count"
              ?disabled=${readOnly}
              .value=${String(sa.boxCount)}
              @input=${(ev: Event) =>
                store.entities.updateSubArray(
                  sa.id,
                  { boxCount: Math.max(1, Math.min(24, Math.round(numVal(ev, sa.boxCount)))) },
                  `sa-cnt-${sa.id}`,
                )}
            />
          </label>
          ${
            usesQuarterWaveTuning
              ? html`
                  <label class="sbus-mini-field">
                    <span>Tune Freq (Hz)</span>
                    <input
                      type="number"
                      name="sa-tuning-hz"
                      min="25"
                      max="160"
                      step="1"
                      data-testid="sa-tuning-hz"
                      ?disabled=${readOnly}
                      .value=${String(sa.tuningFrequencyHz)}
                      @input=${(ev: Event) =>
                        store.entities.updateSubArray(
                          sa.id,
                          {
                            tuningFrequencyHz: Math.max(
                              25,
                              Math.min(160, numVal(ev, sa.tuningFrequencyHz)),
                            ),
                          },
                          `sa-tune-${sa.id}`,
                        )}
                    />
                  </label>
                `
              : nothing
          }
        </div>
      </div>

      <div class="sbus-form-section">
        <div class="sbus-form-section-title">
          <span>Geometry & Spacing</span>
          ${
            usesQuarterWaveTuning
              ? html`
                  <button
                    class="sbus-btn sbus-btn-xs"
                    data-testid="btn-sa-quarter-wave"
                    ?disabled=${readOnly}
                    title="Set spacing to quarter-wavelength at Tune Freq (${quarterWaveM.toFixed(2)} m)"
                    @click=${() => {
                      if (!readOnly) {
                        store.entities.updateSubArray(sa.id, {
                          spacingM: Number(quarterWaveM.toFixed(2)),
                          cardioidDepthOffsetM:
                            sa.mode === 'cardioid-csa'
                              ? Number(quarterWaveM.toFixed(2))
                              : sa.cardioidDepthOffsetM,
                        });
                      }
                    }}
                  >
                    Set λ/4 (${quarterWaveM.toFixed(2)}m)
                  </button>
                `
              : nothing
          }
        </div>

        <div class="sbus-xyz-grid insp-mb-6">
          <label class="sbus-mini-field">
            <span>Origin X (m)</span>
            <input
              type="number"
              name="sa-origin-x"
              step="0.1"
              ?disabled=${readOnly}
              .value=${String(Number(sa.origin.x.toFixed(2)))}
              @input=${(ev: Event) =>
                store.entities.updateSubArray(
                  sa.id,
                  { origin: { ...sa.origin, x: numVal(ev, sa.origin.x) } },
                  `sa-pos-${sa.id}`,
                )}
            />
          </label>
          <label class="sbus-mini-field">
            <span>Origin Y (m)</span>
            <input
              type="number"
              name="sa-origin-y"
              step="0.1"
              ?disabled=${readOnly}
              .value=${String(Number(sa.origin.y.toFixed(2)))}
              @input=${(ev: Event) =>
                store.entities.updateSubArray(
                  sa.id,
                  { origin: { ...sa.origin, y: numVal(ev, sa.origin.y) } },
                  `sa-pos-${sa.id}`,
                )}
            />
          </label>
          <label class="sbus-mini-field">
            <span>Origin Z (m)</span>
            <input
              type="number"
              name="sa-origin-z"
              step="0.05"
              ?disabled=${readOnly}
              .value=${String(Number(sa.origin.z.toFixed(2)))}
              @input=${(ev: Event) =>
                store.entities.updateSubArray(
                  sa.id,
                  { origin: { ...sa.origin, z: Math.max(0.05, numVal(ev, sa.origin.z)) } },
                  `sa-pos-${sa.id}`,
                )}
            />
          </label>
        </div>

        <div class="sbus-xyz-grid">
          <label class="sbus-mini-field">
            <span>Spacing (m)</span>
            <input
              type="number"
              name="sa-spacing-m"
              step="0.05"
              min="0.3"
              ?disabled=${readOnly}
              .value=${String(sa.spacingM)}
              @input=${(ev: Event) =>
                store.entities.updateSubArray(
                  sa.id,
                  { spacingM: Math.max(0.2, numVal(ev, sa.spacingM)) },
                  `sa-spc-${sa.id}`,
                )}
            />
          </label>
          <label class="sbus-mini-field">
            <span>Azimuth (°)</span>
            <input
              type="number"
              name="sa-azimuth-deg"
              step="1"
              ?disabled=${readOnly}
              .value=${String(sa.azimuthDeg)}
              @input=${(ev: Event) =>
                store.entities.updateSubArray(
                  sa.id,
                  { azimuthDeg: numVal(ev, sa.azimuthDeg) },
                  `sa-az-${sa.id}`,
                )}
            />
          </label>
          ${
            sa.mode === 'cardioid-csa'
              ? html`
                  <label class="sbus-mini-field">
                    <span>CSA Depth (m)</span>
                    <input
                      type="number"
                      name="sa-csa-depth-m"
                      step="0.05"
                      min="0.3"
                      ?disabled=${readOnly}
                      .value=${String(sa.cardioidDepthOffsetM)}
                      @input=${(ev: Event) =>
                        store.entities.updateSubArray(
                          sa.id,
                          {
                            cardioidDepthOffsetM: Math.max(
                              0.2,
                              numVal(ev, sa.cardioidDepthOffsetM),
                            ),
                          },
                          `sa-csa-${sa.id}`,
                        )}
                    />
                  </label>
                `
              : sa.mode === 'delay-arc'
                ? html`
                    <label class="sbus-mini-field">
                      <span>Arc Angle (°)</span>
                      <input
                        type="number"
                        name="sa-arc-angle-deg"
                        step="5"
                        min="0"
                        max="160"
                        ?disabled=${readOnly}
                        .value=${String(sa.arcAngleDeg)}
                        @input=${(ev: Event) =>
                          store.entities.updateSubArray(
                            sa.id,
                            { arcAngleDeg: Math.max(0, Math.min(160, numVal(ev, sa.arcAngleDeg))) },
                            `sa-arc-${sa.id}`,
                          )}
                      />
                    </label>
                  `
                : html`<div></div>`
          }
        </div>
      </div>

      <div class="sbus-form-section">
        <div class="sbus-form-section-title">
          <span>Generated Enclosure Schedule (${expanded.length})</span>
        </div>
        ${
          csaTopologyNote
            ? html`<div class="sbus-insp-subtitle insp-subtitle-csa">${csaTopologyNote}</div>`
            : nothing
        }
        <div class="cabinet-table-scroll">
          <table class="cabinet-table">
            <thead>
              <tr>
                <th>Box</th>
                <th>${hasElevationVariance ? 'X / Y / Z (m)' : 'X / Y (m)'}</th>
                <th>Delay</th>
                <th>Pol</th>
              </tr>
            </thead>
            <tbody>
              ${expanded.map(
                (cab, idx) => html`
                  <tr>
                    <td>#${idx + 1}</td>
                    <td>
                      ${cab.position.x.toFixed(2)},
                      ${cab.position.y.toFixed(2)}${
                        hasElevationVariance ? `, ${cab.position.z.toFixed(1)}` : ''
                      }
                    </td>
                    <td>${cab.trimDelayMs.toFixed(2)} ms</td>
                    <td>${cab.invertPolarity ? 'Ø Inv' : '+ Norm'}</td>
                  </tr>
                `,
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}
