// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Built-in and custom loudspeaker catalog list tab for `<wss-speaker-library-modal>`,
 * featuring an inline `<sbus-speaker-acoustics-card>` FR & H/V polar preview.
 */

import { html, nothing, type TemplateResult } from 'lit';
import 'stagebus/define/sbus-speaker-acoustics-card';
import { buildAcousticProfileSummary } from 'stagebus/contracts/wss';
import { toWssSpeakerJson } from '../../domain/speaker/speaker-json-codec.js';
import type { SpeakerDefinition } from '../../domain/speaker/speaker-schema.js';

const ORIGIN_LABELS: Record<string, string> = {
  builtin: 'Built-in',
  'spec-builder': 'Custom Spec',
  clf: 'CLF Import',
  gll: 'GLL Import',
  frd: 'FRD Import',
  json: 'JSON Import',
  'imported-clf': 'CLF Import',
  'imported-gll': 'GLL Import',
  'imported-frd': 'FRD Import',
  'imported-json': 'JSON Import',
};

const CATEGORY_LABELS: Record<string, string> = {
  'point-source': 'Point-Source',
  subwoofer: 'Subwoofer',
  'line-array-element': 'Line Array',
};

/** Renders the built-in and custom loudspeaker catalog tab inside the library modal. */
export function renderCatalogTab(params: {
  readonly allSpeakers: readonly SpeakerDefinition[];
  readonly expandedSpeakerId?: string | null;
  readonly pendingDeleteSpeakerId?: string | null;
  readonly onTogglePreview?: (speakerId: string) => void;
  readonly onExportJson: (spk: SpeakerDefinition) => void;
  readonly onRequestDeleteCustom?: (speakerId: string) => void;
  readonly onCancelDeleteCustom?: () => void;
  readonly onDeleteCustom: (speakerId: string) => void;
}): TemplateResult {
  const {
    allSpeakers,
    expandedSpeakerId,
    pendingDeleteSpeakerId,
    onTogglePreview,
    onExportJson,
    onRequestDeleteCustom,
    onCancelDeleteCustom,
    onDeleteCustom,
  } = params;
  // List custom/imported loudspeakers first so newly created/imported entries are immediately visible above the fold.
  const orderedSpeakers = [
    ...allSpeakers.filter((s) => s.origin !== 'builtin'),
    ...allSpeakers.filter((s) => s.origin === 'builtin'),
  ];
  return html`
    <div class="spk-list" data-testid="catalog-speaker-list">
      ${orderedSpeakers.map((spk) => {
        const isExpanded = expandedSpeakerId === spk.id;
        const isConfirmingDelete = pendingDeleteSpeakerId === spk.id;
        const originLabel = ORIGIN_LABELS[spk.origin] ?? spk.origin;
        const categoryLabel = CATEGORY_LABELS[spk.category] ?? spk.category;
        return html`
          <div class="spk-card-wrap" data-testid="catalog-item-${spk.id}">
            <div class="spk-card">
              <div class="spk-info">
                <div class="spk-title-row">
                  <strong class="spk-title-text" title=${spk.name}>${spk.name}</strong>
                  ${
                    spk.origin === 'builtin'
                      ? nothing
                      : html`<span class="spk-mfr">— ${spk.manufacturer}</span>`
                  }
                </div>
                <div class="spk-badges">
                  <span class="badge">${originLabel}</span>
                  <span class="badge">${categoryLabel}</span>
                </div>
                <div class="spk-meta">
                  ${spk.nominalDispersionDeg.horizontal}°×${spk.nominalDispersionDeg.vertical}° ·
                  ${spk.passbandHz.low3dB}–${spk.passbandHz.high3dB} Hz · Max 1m:
                  ${spk.maxContinuousSpl1mDb} dB SPL
                </div>
              </div>
              <div class="spk-actions ${isConfirmingDelete ? 'confirming' : ''}">
                ${
                  onTogglePreview
                    ? html`
                        <button
                          type="button"
                          class="sbus-btn spk-acoustics-btn"
                          aria-expanded=${String(isExpanded)}
                          @click=${() => onTogglePreview(spk.id)}
                        >
                          ${isExpanded ? 'Hide' : 'Acoustics'}
                        </button>
                      `
                    : html`<span></span>`
                }
                <button type="button" class="sbus-btn" @click=${() => onExportJson(spk)}>
                  JSON
                </button>
                ${
                  spk.origin !== 'builtin'
                    ? isConfirmingDelete
                      ? html`
                          <button
                            type="button"
                            class="sbus-btn sbus-btn-danger"
                            data-testid="btn-confirm-delete-speaker-${spk.id}"
                            @click=${() => onDeleteCustom(spk.id)}
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            class="sbus-btn"
                            @click=${() => onCancelDeleteCustom?.()}
                          >
                            Cancel
                          </button>
                        `
                      : html`
                          <button
                            type="button"
                            class="sbus-btn sbus-btn-danger"
                            data-testid="btn-delete-speaker-${spk.id}"
                            @click=${() =>
                              onRequestDeleteCustom
                                ? onRequestDeleteCustom(spk.id)
                                : onDeleteCustom(spk.id)}
                          >
                            Delete
                          </button>
                        `
                    : html`<span aria-hidden="true"></span>`
                }
              </div>
            </div>
            ${
              isExpanded
                ? html`
                    <div class="spk-acoustics-preview">
                      <sbus-speaker-acoustics-card
                        .summary=${buildAcousticProfileSummary(toWssSpeakerJson(spk))}
                        .compact=${true}
                      ></sbus-speaker-acoustics-card>
                    </div>
                  `
                : nothing
            }
          </div>
        `;
      })}
    </div>
  `;
}
