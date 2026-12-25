// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Property inspector for Audience Listening Planes and Stage Rejection Surfaces.
 */

import { numVal } from 'stagebus/ui/inspector';
import { html, type TemplateResult } from 'lit';
import type { ProjectStore } from '../../../state/project-store.js';
import type { AudienceSurface } from '../../../domain/scene/project-types.js';

/** Optional configuration for {@link renderSurfaceInspector}. */
export interface SurfaceInspectorOptions {
  readonly readOnly?: boolean;
}

/** Renders the property inspector for an audience listening plane or stage zone. */
export function renderSurfaceInspector(
  store: ProjectStore,
  surf: AudienceSurface,
  options: SurfaceInspectorOptions = {},
): TemplateResult {
  const readOnly = Boolean(options.readOnly);
  return html`
    <div data-testid="inspector-surface">
      <div class="sbus-insp-header">
        <span class="sbus-insp-title">Audience / Stage Surface</span>
        <button
          class="sbus-btn sbus-btn-xs sbus-btn-danger"
          data-testid="btn-delete-entity"
          ?disabled=${readOnly}
          @click=${() => {
            if (!readOnly) store.entities.removeSurface(surf.id);
          }}
        >
          Delete
        </button>
      </div>

      <div class="sbus-form-section">
        <div class="sbus-form-section-title">Classification</div>
        <div class="field-row">
          <label class="field-label" for="surf-name-input">Name</label>
          <input
            type="text"
            id="surf-name-input"
            name="surf-name"
            ?disabled=${readOnly}
            .value=${surf.name}
            @change=${(ev: Event) =>
              store.entities.updateSurface(surf.id, {
                name: (ev.target as HTMLInputElement).value,
              })}
          />
        </div>
        <div class="field-row">
          <label class="field-label" for="surf-role-select">Surface Role</label>
          <select
            id="surf-role-select"
            name="surf-role"
            ?disabled=${readOnly}
            .value=${surf.role}
            @change=${(ev: Event) =>
              store.entities.updateSurface(surf.id, {
                role: (ev.target as HTMLSelectElement).value as AudienceSurface['role'],
              })}
          >
            <option value="audience" ?selected=${surf.role === 'audience'}>
              Audience Listening Plane
            </option>
            <option value="stage" ?selected=${surf.role === 'stage'}>Stage / Rejection Zone</option>
          </select>
        </div>
      </div>

      <div class="sbus-form-section">
        <div class="sbus-form-section-title">Plan & Section Geometry (m)</div>
        <div class="sbus-xy-grid insp-mb-6">
          <label class="sbus-mini-field">
            <span>X Start</span>
            <input
              type="number"
              name="surf-x-start"
              step="0.5"
              ?disabled=${readOnly}
              .value=${String(surf.xStart)}
              @input=${(ev: Event) =>
                store.entities.updateSurface(
                  surf.id,
                  { xStart: numVal(ev, surf.xStart) },
                  `sf-x-${surf.id}`,
                )}
            />
          </label>
          <label class="sbus-mini-field">
            <span>X End</span>
            <input
              type="number"
              name="surf-x-end"
              step="0.5"
              ?disabled=${readOnly}
              .value=${String(surf.xEnd)}
              @input=${(ev: Event) =>
                store.entities.updateSurface(
                  surf.id,
                  { xEnd: numVal(ev, surf.xEnd) },
                  `sf-x-${surf.id}`,
                )}
            />
          </label>
        </div>

        <div class="sbus-xyz-grid insp-mb-6">
          <label class="sbus-mini-field">
            <span>Y Center</span>
            <input
              type="number"
              name="surf-y-center"
              step="0.5"
              ?disabled=${readOnly}
              .value=${String(surf.yCenter)}
              @input=${(ev: Event) =>
                store.entities.updateSurface(
                  surf.id,
                  { yCenter: numVal(ev, surf.yCenter) },
                  `sf-w-${surf.id}`,
                )}
            />
          </label>
          <label class="sbus-mini-field">
            <span>Width Start</span>
            <input
              type="number"
              name="surf-width-start"
              step="0.5"
              min="1"
              ?disabled=${readOnly}
              .value=${String(surf.widthStart)}
              @input=${(ev: Event) =>
                store.entities.updateSurface(
                  surf.id,
                  { widthStart: Math.max(1, numVal(ev, surf.widthStart)) },
                  `sf-w-${surf.id}`,
                )}
            />
          </label>
          <label class="sbus-mini-field">
            <span>Width End</span>
            <input
              type="number"
              name="surf-width-end"
              step="0.5"
              min="1"
              ?disabled=${readOnly}
              .value=${String(surf.widthEnd)}
              @input=${(ev: Event) =>
                store.entities.updateSurface(
                  surf.id,
                  { widthEnd: Math.max(1, numVal(ev, surf.widthEnd)) },
                  `sf-w-${surf.id}`,
                )}
            />
          </label>
        </div>

        <div class="sbus-xyz-grid">
          <label class="sbus-mini-field">
            <span>Deck Z Start</span>
            <input
              type="number"
              name="surf-z-start"
              step="0.2"
              ?disabled=${readOnly}
              .value=${String(surf.zStart)}
              @input=${(ev: Event) =>
                store.entities.updateSurface(
                  surf.id,
                  { zStart: numVal(ev, surf.zStart) },
                  `sf-z-${surf.id}`,
                )}
            />
          </label>
          <label class="sbus-mini-field">
            <span>Deck Z End</span>
            <input
              type="number"
              name="surf-z-end"
              step="0.2"
              ?disabled=${readOnly}
              .value=${String(surf.zEnd)}
              @input=${(ev: Event) =>
                store.entities.updateSurface(
                  surf.id,
                  { zEnd: numVal(ev, surf.zEnd) },
                  `sf-z-${surf.id}`,
                )}
            />
          </label>
          <label class="sbus-mini-field">
            <span>Ear Height</span>
            <input
              type="number"
              name="surf-ear-height"
              step="0.05"
              min="0"
              ?disabled=${readOnly}
              .value=${String(surf.earHeightM)}
              @input=${(ev: Event) =>
                store.entities.updateSurface(
                  surf.id,
                  { earHeightM: Math.max(0, numVal(ev, surf.earHeightM)) },
                  `sf-z-${surf.id}`,
                )}
            />
          </label>
        </div>
      </div>
    </div>
  `;
}
