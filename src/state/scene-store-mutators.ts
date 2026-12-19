// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Stateful `ProjectStore` sub-API classes (`SceneVenueMutator` for `store.venue` and
 * `SceneEntityMutator` for `store.entities`) bridging undoable scene transactions,
 * ID allocation, and `WorkspaceViewState` selection updates over pure helpers in
 * `scene-transforms.ts`.
 */

import type { AtmosphericConditions } from 'stagebus/acoustics';
import type {
  AnalysisBandSelection,
  AudienceSurface,
  DspGroup,
  PointSourceInstance,
  ProjectScene,
  SubArrayInstance,
  VirtualMicInstance,
} from '../domain/scene/project-types.js';
import {
  createAudienceSurface,
  createDspGroup,
  createPointSource,
  createSubArray,
  createVirtualMic,
  mutateDspGroup,
  mutateGroundReflection,
  mutateRemoveDspGroup,
  mutateVenueBounds,
  type DspGroupPatch,
  type VenueBoundsPatch,
} from './scene-transforms.js';
import type { WorkspaceViewState } from './workspace-view-state.js';

/** Atomic inter-group DSP alignment patch applied as a single undoable transaction. */
export interface DspAlignmentApplyPatch {
  readonly refGroupId: string;
  readonly refDelayPatchMs: number | null;
  readonly targetGroupId: string;
  readonly targetDelayMs: number;
  readonly targetInvertPolarity: boolean;
}

/** Host adapter exposing scene read/update primitives to `SceneVenueMutator` and `SceneEntityMutator`. */
export interface SceneMutatorHost {
  readonly scene: ProjectScene;
  readonly view: WorkspaceViewState;
  nextId(prefix: string): string;
  updateScene(updater: (prev: ProjectScene) => ProjectScene, transactionKey?: string): void;
}

/** Venue-wide environment, band selection, ground reflection, slice plane, and bounds mutator. */
export class SceneVenueMutator {
  constructor(private readonly host: SceneMutatorHost) {}

  public setProjectName(name: string): void {
    this.host.updateScene((s) => ({ ...s, name }));
  }

  public setBandSelection(bandSelection: AnalysisBandSelection): void {
    this.host.updateScene((s) => ({ ...s, bandSelection }));
  }

  public setAtmosphere(patch: Partial<AtmosphericConditions>, txKey?: string): void {
    this.host.updateScene((s) => ({ ...s, atmosphere: { ...s.atmosphere, ...patch } }), txKey);
  }

  public setDriveOffsetDb(driveOffsetDb: number, txKey?: string): void {
    this.host.updateScene((s) => ({ ...s, driveOffsetDb }), txKey);
  }

  public setGroundReflection(enabled: boolean, reflectionFactor?: number, txKey?: string): void {
    this.host.updateScene((s) => mutateGroundReflection(s, enabled, reflectionFactor), txKey);
  }

  public setSliceYM(sliceYM: number, txKey?: string): void {
    this.host.updateScene(
      (s) => ({
        ...s,
        sectionBounds: { ...s.sectionBounds, sliceYM },
      }),
      txKey,
    );
  }

  public setVenueBounds(patch: VenueBoundsPatch, txKey?: string): void {
    this.host.updateScene((s) => mutateVenueBounds(s, patch), txKey);
  }
}

/** Entity collection CRUD mutator for DSP groups, point sources, sub arrays, surfaces, and virtual mics. */
export class SceneEntityMutator {
  constructor(private readonly host: SceneMutatorHost) {}

  public addDspGroup(partial?: Partial<DspGroup>): DspGroup {
    const group = createDspGroup(this.host.scene, this.host.nextId('grp'), partial);
    this.host.updateScene((s) => ({ ...s, dspGroups: [...s.dspGroups, group] }));
    this.host.view.setSelection({ kind: 'dsp-group', id: group.id });
    return group;
  }

  public updateDspGroup(groupId: string, patch: DspGroupPatch, txKey?: string): void {
    this.host.updateScene((s) => mutateDspGroup(s, groupId, patch), txKey);
  }

  /** Atomically updates both reference (if positive-delta fallback) and target DSP groups in one undo step. */
  public applyDspAlignment(patch: DspAlignmentApplyPatch): void {
    this.host.updateScene((s) => {
      let next = s;
      if (patch.refDelayPatchMs !== null) {
        next = mutateDspGroup(next, patch.refGroupId, {
          dsp: { delayMs: patch.refDelayPatchMs },
        });
      }
      return mutateDspGroup(next, patch.targetGroupId, {
        dsp: {
          delayMs: patch.targetDelayMs,
          invertPolarity: patch.targetInvertPolarity,
        },
      });
    });
  }

  public removeDspGroup(groupId: string): void {
    if (this.host.scene.dspGroups.length <= 1) return;
    const fallbackGroupId = this.host.scene.dspGroups.find((g) => g.id !== groupId)?.id ?? groupId;
    this.host.updateScene((s) => mutateRemoveDspGroup(s, groupId, fallbackGroupId));
    const sel = this.host.view.selectedEntity;
    if (sel?.kind === 'dsp-group' && sel.id === groupId) {
      this.host.view.setSelection({ kind: 'dsp-group', id: fallbackGroupId });
    }
  }

  public addPointSource(partial?: Partial<PointSourceInstance>): PointSourceInstance {
    const defaultGroup = this.host.scene.dspGroups[0]?.id ?? this.addDspGroup().id;
    const ps = createPointSource(this.host.scene, this.host.nextId('ps'), defaultGroup, partial);
    this.host.updateScene((s) => ({ ...s, pointSources: [...s.pointSources, ps] }));
    this.host.view.setSelection({ kind: 'point-source', id: ps.id });
    return ps;
  }

  public updatePointSource(
    id: string,
    patch: Partial<Omit<PointSourceInstance, 'id'>>,
    txKey?: string,
  ): void {
    this.host.updateScene(
      (s) => ({
        ...s,
        pointSources: s.pointSources.map((ps) => (ps.id === id ? { ...ps, ...patch } : ps)),
      }),
      txKey,
    );
  }

  public removePointSource(id: string): void {
    this.host.updateScene((s) => ({
      ...s,
      pointSources: s.pointSources.filter((ps) => ps.id !== id),
    }));
    const sel = this.host.view.selectedEntity;
    if (sel?.kind === 'point-source' && sel.id === id) {
      this.host.view.setSelection(null);
    }
  }

  public addSubArray(partial?: Partial<SubArrayInstance>): SubArrayInstance {
    const defaultGroup =
      this.host.scene.dspGroups.find((g) => g.dsp.lowPass.topology !== 'off')?.id ??
      this.host.scene.dspGroups[0]?.id ??
      this.addDspGroup().id;
    const sa = createSubArray(this.host.scene, this.host.nextId('sa'), defaultGroup, partial);
    this.host.updateScene((s) => ({ ...s, subArrays: [...s.subArrays, sa] }));
    this.host.view.setSelection({ kind: 'sub-array', id: sa.id });
    return sa;
  }

  public updateSubArray(
    id: string,
    patch: Partial<Omit<SubArrayInstance, 'id'>>,
    txKey?: string,
  ): void {
    this.host.updateScene(
      (s) => ({
        ...s,
        subArrays: s.subArrays.map((sa) => (sa.id === id ? { ...sa, ...patch } : sa)),
      }),
      txKey,
    );
  }

  public removeSubArray(id: string): void {
    this.host.updateScene((s) => ({
      ...s,
      subArrays: s.subArrays.filter((sa) => sa.id !== id),
    }));
    const sel = this.host.view.selectedEntity;
    if (sel?.kind === 'sub-array' && sel.id === id) {
      this.host.view.setSelection(null);
    }
  }

  public addSurface(partial?: Partial<AudienceSurface>): AudienceSurface {
    const surf = createAudienceSurface(this.host.scene, this.host.nextId('surf'), partial);
    this.host.updateScene((s) => ({ ...s, surfaces: [...s.surfaces, surf] }));
    this.host.view.setSelection({ kind: 'surface', id: surf.id });
    return surf;
  }

  public updateSurface(
    id: string,
    patch: Partial<Omit<AudienceSurface, 'id'>>,
    txKey?: string,
  ): void {
    this.host.updateScene(
      (s) => ({
        ...s,
        surfaces: s.surfaces.map((sf) => (sf.id === id ? { ...sf, ...patch } : sf)),
      }),
      txKey,
    );
  }

  public removeSurface(id: string): void {
    this.host.updateScene((s) => ({
      ...s,
      surfaces: s.surfaces.filter((sf) => sf.id !== id),
    }));
    const sel = this.host.view.selectedEntity;
    if (sel?.kind === 'surface' && sel.id === id) {
      this.host.view.setSelection(null);
    }
  }

  public addVirtualMic(partial?: Partial<VirtualMicInstance>): VirtualMicInstance {
    const mic = createVirtualMic(this.host.scene, this.host.nextId('mic'), partial);
    this.host.updateScene((s) => ({ ...s, virtualMics: [...s.virtualMics, mic] }));
    this.host.view.setSelection({ kind: 'virtual-mic', id: mic.id });
    return mic;
  }

  public updateVirtualMic(
    id: string,
    patch: Partial<Omit<VirtualMicInstance, 'id'>>,
    txKey?: string,
  ): void {
    this.host.updateScene(
      (s) => ({
        ...s,
        virtualMics: s.virtualMics.map((m) => (m.id === id ? { ...m, ...patch } : m)),
      }),
      txKey,
    );
  }

  public removeVirtualMic(id: string): void {
    this.host.updateScene((s) => ({
      ...s,
      virtualMics: s.virtualMics.filter((m) => m.id !== id),
    }));
    const sel = this.host.view.selectedEntity;
    if (sel?.kind === 'virtual-mic' && sel.id === id) {
      this.host.view.setSelection(null);
    }
  }
}
