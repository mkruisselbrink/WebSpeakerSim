// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Context-sensitive property inspector router for Point Sources, Subwoofer Arrays,
 * DSP Groups, Audience/Stage Surfaces, Virtual Microphones, and Venue Environment.
 */

import { html, type TemplateResult } from 'lit';
import type { SimulationSnapshot } from '../../sim/sim-controller.js';
import type { ProjectStore } from '../../state/project-store.js';
import { renderEnvironmentInspector } from './environment/environment-inspector.js';
import { renderPointSourceInspector } from './point-source/point-source-inspector.js';
import { renderSubArrayInspector } from './sub-array/sub-array-inspector.js';
import { renderSurfaceInspector } from './surface/surface-inspector.js';
import './virtual-mic/virtual-mic-inspector.js';

/** Lazy DSP Group inspector state passed into `renderEntityInspector`. */
export interface InspectorLazyState {
  readonly dspGroupInspectorLoaded: boolean;
  readonly dspGroupInspectorFallback?: TemplateResult | null;
}

/** Dispatches to the property inspector matching the currently selected scene entity. */
export function renderEntityInspector(
  store: ProjectStore,
  snapshot: SimulationSnapshot | null,
  lazyState: InspectorLazyState,
): TemplateResult {
  const sel = store.view.selectedEntity;
  const scene = store.scene;

  if (!sel) {
    return renderEnvironmentInspector(store);
  }

  switch (sel.kind) {
    case 'point-source': {
      const ps = scene.pointSources.find((p) => p.id === sel.id);
      return ps ? renderPointSourceInspector(store, ps) : renderEnvironmentInspector(store);
    }
    case 'sub-array': {
      const sa = scene.subArrays.find((s) => s.id === sel.id);
      return sa ? renderSubArrayInspector(store, sa) : renderEnvironmentInspector(store);
    }
    case 'dsp-group': {
      const grp = scene.dspGroups.find((g) => g.id === sel.id);
      if (!grp) return renderEnvironmentInspector(store);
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
        ></wss-dsp-group-inspector>
      `;
    }
    case 'surface': {
      const surf = scene.surfaces.find((s) => s.id === sel.id);
      return surf ? renderSurfaceInspector(store, surf) : renderEnvironmentInspector(store);
    }
    case 'virtual-mic': {
      const mic = scene.virtualMics.find((m) => m.id === sel.id);
      return mic
        ? html`
            <wss-virtual-mic-inspector
              .store=${store}
              .snapshot=${snapshot}
              .mic=${mic}
            ></wss-virtual-mic-inspector>
          `
        : renderEnvironmentInspector(store);
    }
    case 'environment':
      return renderEnvironmentInspector(store);
  }
}
