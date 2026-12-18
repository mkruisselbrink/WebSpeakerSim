// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Scene hierarchy sidebar rendering Point Sources, Subwoofer Arrays, DSP Groups,
 * Audience/Stage Surfaces, Virtual Microphones, and Venue Environment.
 */

import type {
  EntitySelectEventDetail,
  EntityToggleEventDetail,
  EntityTreeItem,
} from 'stagebus/ui/entity-tree';
import { html, type TemplateResult } from 'lit';
import type { ProjectStore } from '../../state/project-store.js';
import type { SelectedEntity } from '../../state/workspace-view-state.js';
import type { SubArrayMode } from '../../domain/scene/project-types.js';
import './wss-entity-tree.js';

const SUB_MODE_BADGE: Record<SubArrayMode, string> = {
  broadside: 'Broadside',
  'cardioid-csa': 'CSA',
  'end-fire': 'End-Fire',
  'delay-arc': 'Delay Arc',
};

function isSel(sel: SelectedEntity | null, kind: SelectedEntity['kind'], id?: string): boolean {
  if (!sel || sel.kind !== kind) return false;
  if (sel.kind === 'environment') return true;
  return sel.id === id;
}

/** Renders the right-hand scene hierarchy tree for all venue entities. */
export function renderSceneSidebar(store: ProjectStore): TemplateResult {
  const scene = store.scene;
  const sel = store.view.selectedEntity;
  const groupColor = (groupId: string): string =>
    scene.dspGroups.find((g) => g.id === groupId)?.color ?? '#38bdf8';

  const pointSourceItems: EntityTreeItem[] = scene.pointSources.map((ps) => ({
    id: ps.id,
    title: ps.name,
    selected: isSel(sel, 'point-source', ps.id),
    color: groupColor(ps.dspGroupId),
    badge: ps.mirrorLeftRight ? 'L/R' : undefined,
    testId: `tree-ps-${ps.id}`,
    toggle: {
      kind: 'button',
      active: !ps.muted,
      activeLabel: 'On',
      inactiveLabel: 'Muted',
      dangerWhenInactive: true,
    },
  }));

  const subArrayItems: EntityTreeItem[] = scene.subArrays.map((sa) => ({
    id: sa.id,
    title: sa.name,
    selected: isSel(sel, 'sub-array', sa.id),
    color: groupColor(sa.dspGroupId),
    badge: `${sa.boxCount}× ${SUB_MODE_BADGE[sa.mode]}`,
    testId: `tree-sa-${sa.id}`,
    toggle: {
      kind: 'button',
      active: !sa.muted,
      activeLabel: 'On',
      inactiveLabel: 'Muted',
      dangerWhenInactive: true,
    },
  }));

  const dspGroupItems: EntityTreeItem[] = scene.dspGroups.map((grp) => ({
    id: grp.id,
    title: grp.name,
    selected: isSel(sel, 'dsp-group', grp.id),
    color: grp.color,
    badge: `${grp.dsp.delayMs.toFixed(1)} ms`,
    testId: `tree-grp-${grp.id}`,
    toggle: {
      kind: 'button',
      active: !grp.dsp.muted,
      activeLabel: 'On',
      inactiveLabel: 'Muted',
      dangerWhenInactive: true,
    },
  }));

  const surfaceItems: EntityTreeItem[] = scene.surfaces.map((sf) => ({
    id: sf.id,
    title: sf.name,
    selected: isSel(sel, 'surface', sf.id),
    color: sf.role === 'stage' ? '#f59e0b' : '#22c55e',
    badge: sf.role === 'stage' ? 'Stage' : 'Audience',
    testId: `tree-surf-${sf.id}`,
    toggle: {
      kind: 'button',
      active: sf.enabled,
      activeLabel: 'On',
      inactiveLabel: 'Off',
    },
  }));

  const virtualMicItems: EntityTreeItem[] = scene.virtualMics.map((mic) => ({
    id: mic.id,
    title: mic.name,
    selected: isSel(sel, 'virtual-mic', mic.id),
    color: mic.color,
    testId: `tree-mic-${mic.id}`,
    toggle: {
      kind: 'button',
      active: mic.enabled,
      activeLabel: 'On',
      inactiveLabel: 'Off',
    },
  }));

  const envItems: EntityTreeItem[] = [
    {
      id: 'environment',
      title: 'Atmosphere, Colormap & Venue Bounds',
      selected: isSel(sel, 'environment'),
      color: '#94a3b8',
      badge: `${scene.atmosphere.temperatureCelsius}°C`,
      testId: 'tree-environment',
    },
  ];

  return html`
    <div class="scene-sidebar" data-testid="scene-sidebar" data-doc-region="scene-sidebar">
      <wss-entity-tree
        .sectionTitle=${`Point Sources (${scene.pointSources.length})`}
        .items=${pointSourceItems}
        @entity-select=${(ev: CustomEvent<EntitySelectEventDetail>) =>
          store.view.setSelection({ kind: 'point-source', id: ev.detail.id })}
        @entity-toggle=${(ev: CustomEvent<EntityToggleEventDetail>) =>
          store.entities.updatePointSource(ev.detail.id, { muted: !ev.detail.active })}
      >
        <button
          slot="header-actions"
          class="sbus-btn sbus-btn-xs"
          data-testid="btn-add-point-source"
          title="Add Point Source (P)"
          @click=${() => store.entities.addPointSource()}
        >
          + Top
        </button>
      </wss-entity-tree>

      <wss-entity-tree
        .sectionTitle=${`Subwoofer Arrays (${scene.subArrays.length})`}
        .items=${subArrayItems}
        @entity-select=${(ev: CustomEvent<EntitySelectEventDetail>) =>
          store.view.setSelection({ kind: 'sub-array', id: ev.detail.id })}
        @entity-toggle=${(ev: CustomEvent<EntityToggleEventDetail>) =>
          store.entities.updateSubArray(ev.detail.id, { muted: !ev.detail.active })}
      >
        <button
          slot="header-actions"
          class="sbus-btn sbus-btn-xs"
          data-testid="btn-add-sub-array"
          title="Add Subwoofer Array (S)"
          @click=${() => store.entities.addSubArray()}
        >
          + Sub
        </button>
      </wss-entity-tree>

      <wss-entity-tree
        .sectionTitle=${`DSP Groups (${scene.dspGroups.length})`}
        .items=${dspGroupItems}
        @entity-select=${(ev: CustomEvent<EntitySelectEventDetail>) =>
          store.view.setSelection({ kind: 'dsp-group', id: ev.detail.id })}
        @entity-toggle=${(ev: CustomEvent<EntityToggleEventDetail>) =>
          store.entities.updateDspGroup(ev.detail.id, { dsp: { muted: !ev.detail.active } })}
      >
        <button
          slot="header-actions"
          class="sbus-btn sbus-btn-xs"
          data-testid="btn-add-dsp-group"
          @click=${() => store.entities.addDspGroup()}
        >
          + Group
        </button>
      </wss-entity-tree>

      <wss-entity-tree
        .sectionTitle=${`Audience & Stage Zones (${scene.surfaces.length})`}
        .items=${surfaceItems}
        @entity-select=${(ev: CustomEvent<EntitySelectEventDetail>) =>
          store.view.setSelection({ kind: 'surface', id: ev.detail.id })}
        @entity-toggle=${(ev: CustomEvent<EntityToggleEventDetail>) =>
          store.entities.updateSurface(ev.detail.id, { enabled: ev.detail.active })}
      >
        <button
          slot="header-actions"
          class="sbus-btn sbus-btn-xs"
          data-testid="btn-add-surface"
          @click=${() => store.entities.addSurface()}
        >
          + Zone
        </button>
      </wss-entity-tree>

      <wss-entity-tree
        .sectionTitle=${`Virtual Mics (${scene.virtualMics.length})`}
        .items=${virtualMicItems}
        @entity-select=${(ev: CustomEvent<EntitySelectEventDetail>) =>
          store.view.setSelection({ kind: 'virtual-mic', id: ev.detail.id })}
        @entity-toggle=${(ev: CustomEvent<EntityToggleEventDetail>) =>
          store.entities.updateVirtualMic(ev.detail.id, { enabled: ev.detail.active })}
      >
        <button
          slot="header-actions"
          class="sbus-btn sbus-btn-xs"
          data-testid="btn-add-virtual-mic"
          title="Add Virtual Measurement Mic (M)"
          @click=${() => store.entities.addVirtualMic()}
        >
          + Mic
        </button>
      </wss-entity-tree>

      <wss-entity-tree
        .sectionTitle=${'Environment & Venue'}
        .items=${envItems}
        @entity-select=${() => store.view.setSelection({ kind: 'environment' })}
      ></wss-entity-tree>
    </div>
  `;
}
