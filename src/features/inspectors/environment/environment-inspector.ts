// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Property inspector for ISO 9613-1 Atmosphere, Ground Reflection, SPL Colormap,
 * and Side Section Slice plane.
 */

import { computeSpeedOfSoundMpS } from 'stagebus/acoustics';
import { numVal } from 'stagebus/ui/inspector';
import { html, nothing, type TemplateResult } from 'lit';
import type {
  ColormapPaletteId,
  ColormapRangeMode,
  IsolineStepDb,
} from '../../../domain/acoustics/colormap.js';
import { findGroundReflector } from '../../../domain/scene/ground-reflector.js';
import type { CompanionStageDimensions } from '../../../embed/wss-embed-environment.js';
import type { ProjectStore } from '../../../state/project-store.js';

/** Optional configuration for {@link renderEnvironmentInspector}. */
export interface EnvironmentInspectorOptions {
  readonly readOnly?: boolean;
  readonly companionStageDimensions?: CompanionStageDimensions | null;
  readonly onMatchStageDimensions?: () => void;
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

/** Renders the atmosphere, ground reflection, colormap, and venue bounds inspector. */
export function renderEnvironmentInspector(
  store: ProjectStore,
  options: EnvironmentInspectorOptions = {},
): TemplateResult {
  const readOnly = Boolean(options.readOnly);
  const companionStage = options.companionStageDimensions ?? null;
  const scene = store.scene;
  const cmap = store.view.colormap;
  const speedOfSound = computeSpeedOfSoundMpS(scene.atmosphere);
  const ground = findGroundReflector(scene);

  return html`
    <div data-testid="inspector-environment">
      <div class="sbus-insp-header">
        <span class="sbus-insp-title">Atmosphere, Colormap & Venue Bounds</span>
      </div>

      <div class="sbus-form-section">
        <div class="sbus-form-section-title">Project & Drive Level</div>
        <div class="field-row">
          <label class="field-label" for="env-project-name">Project Name</label>
          <input
            type="text"
            id="env-project-name"
            name="project-name"
            ?disabled=${readOnly}
            .value=${scene.name}
            @change=${(ev: Event) =>
              store.venue.setProjectName((ev.target as HTMLInputElement).value)}
          />
        </div>
        <div class="field-row">
          <label class="field-label" for="env-drive-offset">Drive Offset (dB)</label>
          <input
            type="number"
            id="env-drive-offset"
            name="drive-offset-db"
            step="1"
            min="-40"
            max="6"
            ?disabled=${readOnly}
            .value=${String(scene.driveOffsetDb)}
            @input=${(ev: Event) =>
              store.venue.setDriveOffsetDb(numVal(ev, scene.driveOffsetDb), 'env-drive')}
          />
        </div>
      </div>

      <div class="sbus-form-section">
        <div class="sbus-form-section-title">
          <span>ISO 9613-1 Atmosphere</span>
          <span class="insp-unit-normal">c = ${speedOfSound.toFixed(1)} m/s</span>
        </div>
        <div class="sbus-xyz-grid">
          <label class="sbus-mini-field">
            <span>Temp (°C)</span>
            <input
              type="number"
              name="env-temp-c"
              step="1"
              min="-20"
              max="50"
              data-testid="env-temp-c"
              ?disabled=${readOnly}
              .value=${String(scene.atmosphere.temperatureCelsius)}
              @input=${(ev: Event) =>
                store.venue.setAtmosphere(
                  { temperatureCelsius: numVal(ev, scene.atmosphere.temperatureCelsius) },
                  'env-atm',
                )}
            />
          </label>
          <label class="sbus-mini-field">
            <span>Humidity (%)</span>
            <input
              type="number"
              name="env-rh-pct"
              step="5"
              min="5"
              max="100"
              data-testid="env-rh-pct"
              ?disabled=${readOnly}
              .value=${String(scene.atmosphere.relativeHumidityPercent)}
              @input=${(ev: Event) =>
                store.venue.setAtmosphere(
                  {
                    relativeHumidityPercent: Math.max(
                      5,
                      Math.min(100, numVal(ev, scene.atmosphere.relativeHumidityPercent)),
                    ),
                  },
                  'env-atm',
                )}
            />
          </label>
          <label class="sbus-mini-field">
            <span>Pressure (kPa)</span>
            <input
              type="number"
              name="env-pressure-kpa"
              step="0.5"
              ?disabled=${readOnly}
              .value=${String(scene.atmosphere.pressureKpa)}
              @input=${(ev: Event) =>
                store.venue.setAtmosphere(
                  { pressureKpa: Math.max(70, numVal(ev, scene.atmosphere.pressureKpa)) },
                  'env-atm',
                )}
            />
          </label>
        </div>
      </div>

      <div class="sbus-form-section">
        <div class="sbus-form-section-title">Ground-Plane Reflection (Z = 0)</div>
        <div class="field-row">
          <label class="field-label" for="env-ground-reflect">Reflection Factor</label>
          <input
            type="number"
            id="env-ground-reflect"
            name="ground-reflection-factor"
            step="0.05"
            min="0"
            max="1"
            ?disabled=${readOnly}
            .value=${String(ground?.reflectionFactor ?? 0.9)}
            @input=${(ev: Event) =>
              store.venue.setGroundReflection(
                ground?.enabled ?? true,
                Math.max(0, Math.min(1, numVal(ev, 0.9))),
                'env-gnd',
              )}
          />
        </div>
      </div>

      <div class="sbus-form-section">
        <div class="sbus-form-section-title">SPL Colormap & Contours</div>
        <div class="field-row">
          <label class="field-label" for="env-cmap-range">Range Mode</label>
          <select
            id="env-cmap-range"
            name="env-cmap-range"
            ?disabled=${readOnly}
            .value=${cmap.rangeMode}
            @change=${(ev: Event) =>
              store.view.setColormap({
                rangeMode: (ev.target as HTMLSelectElement).value as ColormapRangeMode,
              })}
          >
            <option value="auto-6" ?selected=${cmap.rangeMode === 'auto-6'}>
              Auto ±3 dB (Tight Coverage)
            </option>
            <option value="auto-12" ?selected=${cmap.rangeMode === 'auto-12'}>
              Auto ±6 dB (Fine Coverage)
            </option>
            <option value="auto-21" ?selected=${cmap.rangeMode === 'auto-21'}>
              Auto 21 dB (Standard)
            </option>
            <option value="auto-36" ?selected=${cmap.rangeMode === 'auto-36'}>
              Auto 36 dB (Wide / Sub Rejection)
            </option>
            <option value="manual" ?selected=${cmap.rangeMode === 'manual'}>
              Manual Min / Max
            </option>
          </select>
        </div>
        <div class="field-row">
          <label class="field-label" for="env-cmap-palette">Palette</label>
          <select
            id="env-cmap-palette"
            name="env-cmap-palette"
            ?disabled=${readOnly}
            .value=${cmap.palette}
            @change=${(ev: Event) =>
              store.view.setColormap({
                palette: (ev.target as HTMLSelectElement).value as ColormapPaletteId,
              })}
          >
            <option value="turbo" ?selected=${cmap.palette === 'turbo'}>
              Rainbow (High-Contrast)
            </option>
            <option value="inferno" ?selected=${cmap.palette === 'inferno'}>
              Thermal (Inferno)
            </option>
            <option value="viridis" ?selected=${cmap.palette === 'viridis'}>
              Viridis (Colorblind-Safe)
            </option>
          </select>
        </div>
        <div class="field-row">
          <label class="field-label" for="env-cmap-contours">Contours</label>
          <select
            id="env-cmap-contours"
            name="env-cmap-contours"
            ?disabled=${readOnly}
            .value=${String(cmap.isolineStepDb)}
            @change=${(ev: Event) =>
              store.view.setColormap({
                isolineStepDb: Number((ev.target as HTMLSelectElement).value) as IsolineStepDb,
              })}
          >
            <option value="1" ?selected=${cmap.isolineStepDb === 1}>1 dB (Ultra-Fine)</option>
            <option value="2" ?selected=${cmap.isolineStepDb === 2}>2 dB (Fine)</option>
            <option value="3" ?selected=${cmap.isolineStepDb === 3}>3 dB (Standard)</option>
            <option value="6" ?selected=${cmap.isolineStepDb === 6}>6 dB (Coarse)</option>
            <option value="0" ?selected=${cmap.isolineStepDb === 0}>Off</option>
          </select>
        </div>
        ${
          cmap.rangeMode === 'manual'
            ? html`
                <div class="sbus-xy-grid insp-mt-6">
                  <label class="sbus-mini-field">
                    <span>Manual Min (dB)</span>
                    <input
                      type="number"
                      name="env-cmap-min"
                      step="3"
                      ?disabled=${readOnly}
                      .value=${String(cmap.minSplDb)}
                      @input=${(ev: Event) =>
                        store.view.setColormap({ minSplDb: numVal(ev, cmap.minSplDb) })}
                    />
                  </label>
                  <label class="sbus-mini-field">
                    <span>Manual Max (dB)</span>
                    <input
                      type="number"
                      name="env-cmap-max"
                      step="3"
                      ?disabled=${readOnly}
                      .value=${String(cmap.maxSplDb)}
                      @input=${(ev: Event) =>
                        store.view.setColormap({ maxSplDb: numVal(ev, cmap.maxSplDb) })}
                    />
                  </label>
                </div>
              `
            : nothing
        }
        <div class="sbus-check-row">
          <label class="sbus-check-label">
            <input
              type="checkbox"
              name="env-cmap-stepped"
              ?disabled=${readOnly}
              .checked=${cmap.stepped}
              @change=${(ev: Event) =>
                store.view.setColormap({
                  stepped: (ev.target as HTMLInputElement).checked,
                })}
            />
            Stepped Isobar Color Bands
          </label>
        </div>
        <div class="sbus-check-row">
          <label class="sbus-check-label">
            <input
              type="checkbox"
              name="env-cmap-outside"
              ?disabled=${readOnly}
              .checked=${cmap.showOutsideSurfaces}
              @change=${(ev: Event) =>
                store.view.setColormap({
                  showOutsideSurfaces: (ev.target as HTMLInputElement).checked,
                })}
            />
            Show SPL Outside Audience Zones
          </label>
        </div>
      </div>

      <div class="sbus-form-section">
        <div class="sbus-form-section-title">Venue Grid Bounds & Section Slice (m)</div>
        ${
          companionStage
            ? html`
                <div class="field-row insp-mb-6">
                  <button
                    type="button"
                    class="sbus-btn sbus-btn-xs"
                    data-testid="btn-match-stage-dimensions"
                    ?disabled=${readOnly}
                    title="Match stage surface width & depth from ${companionStage.label} (${companionStage.widthM.toFixed(1)}m × ${companionStage.depthM.toFixed(1)}m)"
                    @click=${() => {
                      if (options.onMatchStageDimensions) {
                        options.onMatchStageDimensions();
                      } else {
                        applyCompanionStageDimensionsFallback(store, companionStage);
                      }
                    }}
                  >
                    Match Stage Dimensions from Stage Plot
                  </button>
                </div>
              `
            : nothing
        }
        <div class="sbus-xy-grid">
          <label class="sbus-mini-field">
            <span>X Min (m)</span>
            <input
              type="number"
              name="env-bounds-xmin"
              step="1"
              data-testid="env-bounds-xmin"
              ?disabled=${readOnly}
              .value=${String(scene.planBounds.xMin)}
              @change=${(ev: Event) =>
                store.venue.setVenueBounds(
                  { xMin: numVal(ev, scene.planBounds.xMin) },
                  'env-bounds',
                )}
            />
          </label>
          <label class="sbus-mini-field">
            <span>X Max (m)</span>
            <input
              type="number"
              name="env-bounds-xmax"
              step="1"
              data-testid="env-bounds-xmax"
              ?disabled=${readOnly}
              .value=${String(scene.planBounds.xMax)}
              @change=${(ev: Event) =>
                store.venue.setVenueBounds(
                  { xMax: numVal(ev, scene.planBounds.xMax) },
                  'env-bounds',
                )}
            />
          </label>
          <label class="sbus-mini-field">
            <span>Y Min (m)</span>
            <input
              type="number"
              name="env-bounds-ymin"
              step="1"
              data-testid="env-bounds-ymin"
              ?disabled=${readOnly}
              .value=${String(scene.planBounds.yMin)}
              @change=${(ev: Event) =>
                store.venue.setVenueBounds(
                  { yMin: numVal(ev, scene.planBounds.yMin) },
                  'env-bounds',
                )}
            />
          </label>
          <label class="sbus-mini-field">
            <span>Y Max (m)</span>
            <input
              type="number"
              name="env-bounds-ymax"
              step="1"
              data-testid="env-bounds-ymax"
              ?disabled=${readOnly}
              .value=${String(scene.planBounds.yMax)}
              @change=${(ev: Event) =>
                store.venue.setVenueBounds(
                  { yMax: numVal(ev, scene.planBounds.yMax) },
                  'env-bounds',
                )}
            />
          </label>
        </div>
        <div class="sbus-xy-grid insp-mt-6">
          <label class="sbus-mini-field">
            <span>Ceiling Z Max (m)</span>
            <input
              type="number"
              name="env-bounds-zmax"
              step="0.5"
              min="2"
              data-testid="env-bounds-zmax"
              ?disabled=${readOnly}
              .value=${String(scene.sectionBounds.zMax)}
              @change=${(ev: Event) =>
                store.venue.setVenueBounds(
                  { zMax: numVal(ev, scene.sectionBounds.zMax) },
                  'env-bounds',
                )}
            />
          </label>
          <label class="sbus-mini-field">
            <span>Slice Y (m)</span>
            <input
              type="number"
              name="env-slice-y"
              step="0.5"
              data-testid="env-slice-y"
              ?disabled=${readOnly}
              .value=${String(Number(scene.sectionBounds.sliceYM.toFixed(2)))}
              @input=${(ev: Event) =>
                store.venue.setSliceYM(numVal(ev, scene.sectionBounds.sliceYM), 'env-slice')}
            />
          </label>
        </div>
      </div>
    </div>
  `;
}
