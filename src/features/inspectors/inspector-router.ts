// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Context-sensitive property inspector router for Point Sources, Subwoofer Arrays,
 * DSP Groups, Audience/Stage Surfaces, Virtual Microphones, and Venue Environment.
 */

import { html, type TemplateResult } from 'lit';
import type { CompanionStageDimensions } from '../../embed/wss-embed-environment.js';
import type { SimulationSnapshot } from '../../sim/sim-controller.js';
import type { ProjectStore } from '../../state/project-store.js';
import { renderEnvironmentInspector } from './environment/environment-inspector.js';
import { renderPointSourceInspector } from './point-source/point-source-inspector.js';
import { renderSubArrayInspector } from './sub-array/sub-array-inspector.js';
import { renderSurfaceInspector } from './surface/surface-inspector.js';

/** Lazy inspector state and read-only / embed options passed into `renderEntityInspector`. */
export interface InspectorLazyState {
  readonly dspGroupInspectorLoaded: boolean;
  readonly dspGroupInspectorFallback?: TemplateResult | null;
  readonly virtualMicInspectorLoaded?: boolean;
  readonly virtualMicInspectorFallback?: TemplateResult | null;
  readonly readOnly?: boolean;
  readonly companionStageDimensions?: CompanionStageDimensions | null;
  readonly onMatchStageDimensions?: () => void;
}

/** Dispatches to the property inspector matching the currently selected scene entity. */
export function renderEntityInspector(
  store: ProjectStore,
  snapshot: SimulationSnapshot | null,
  lazyState: InspectorLazyState,
): TemplateResult {
  const sel = store.view.selectedEntity;
  const scene = store.scene;
  const readOnly = Boolean(lazyState.readOnly);
  const envOpts = {
    readOnly,
    companionStageDimensions: lazyState.companionStageDimensions,
    onMatchStageDimensions: lazyState.onMatchStageDimensions,
  };

  if (!sel) {
    return renderEnvironmentInspector(store, envOpts);
  }

  switch (sel.kind) {
    case 'point-source': {
      const ps = scene.pointSources.find((p) => p.id === sel.id);
      return ps
        ? renderPointSourceInspector(store, ps, { readOnly })
        : renderEnvironmentInspector(store, envOpts);
    }
    case 'sub-array': {
      const sa = scene.subArrays.find((s) => s.id === sel.id);
      return sa
        ? renderSubArrayInspector(store, sa, { readOnly })
        : renderEnvironmentInspector(store, envOpts);
    }
    case 'dsp-group': {
      const grp = scene.dspGroups.find((g) => g.id === sel.id);
      if (!grp) return renderEnvironmentInspector(store, envOpts);
      if (!lazyState.dspGroupInspectorLoaded) {
        if (lazyState.dspGroupInspectorFallback) {
          return lazyState.dspGroupInspectorFallback;
        }
        return html`
          <div data-testid="inspector-dsp-group-loading" class="sbus-insp-subtitle">
            Loading DSP inspector…
          </div>
        `;
      }
      return html`
        <wss-dsp-group-inspector
          .store=${store}
          .group=${grp}
          .canDelete=${scene.dspGroups.length > 1}
          .readOnly=${readOnly}
        ></wss-dsp-group-inspector>
      `;
    }
    case 'surface': {
      const surf = scene.surfaces.find((s) => s.id === sel.id);
      return surf
        ? renderSurfaceInspector(store, surf, { readOnly })
        : renderEnvironmentInspector(store, envOpts);
    }
    case 'virtual-mic': {
      const mic = scene.virtualMics.find((m) => m.id === sel.id);
      if (!mic) return renderEnvironmentInspector(store, envOpts);
      const micLoaded =
        lazyState.virtualMicInspectorLoaded ??
        (typeof customElements !== 'undefined' &&
          Boolean(customElements.get('wss-virtual-mic-inspector')));
      if (!micLoaded) {
        if (lazyState.virtualMicInspectorFallback) {
          return lazyState.virtualMicInspectorFallback;
        }
        return html`
          <div data-testid="inspector-virtual-mic-loading" class="sbus-insp-subtitle">
            Loading virtual mic inspector…
          </div>
        `;
      }
      return html`
        <wss-virtual-mic-inspector
          .store=${store}
          .snapshot=${snapshot}
          .mic=${mic}
          .readOnly=${readOnly}
        ></wss-virtual-mic-inspector>
      `;
    }
    case 'environment':
      return renderEnvironmentInspector(store, envOpts);
  }
}
