// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Reactive `ProjectStore` with transaction-coalesced Undo/Redo history,
 * selection state, colormap settings, and merged speaker library.
 */

import type { AtmosphericConditions } from 'stagebus/acoustics';
import { ReactiveUndoStore } from 'stagebus/state';
import { getBuiltinSpeakerMap } from '../domain/speaker/builtin-speakers.js';
import type { SpeakerDefinition } from '../domain/speaker/speaker-schema.js';
import { DEFAULT_COLORMAP_CONFIG, type ColormapConfig } from '../domain/acoustics/colormap.js';
import { createEmptyProjectScene } from '../domain/scene/default-scene.js';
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
} from './scene-mutators.js';

/** Discriminated union identifying the currently selected scene entity or environment panel. */
export type SelectedEntity =
  | { readonly kind: 'surface'; readonly id: string }
  | { readonly kind: 'point-source'; readonly id: string }
  | { readonly kind: 'sub-array'; readonly id: string }
  | { readonly kind: 'dsp-group'; readonly id: string }
  | { readonly kind: 'virtual-mic'; readonly id: string }
  | { readonly kind: 'environment' };

/** Category of state mutation emitted by `ProjectStore`. */
export type StoreChangeKind = 'scene' | 'selection' | 'colormap' | 'speakers';

/** Subscriber callback invoked whenever scene, selection, colormap, or speaker library state changes. */
export type ProjectStoreListener = (changeKind: StoreChangeKind, isInteractive: boolean) => void;

/** Persistent Virtual Mic inter-group alignment UI selection preserved across entity switches. */
export interface AlignmentUiState {
  readonly refGroupId: string;
  readonly targetGroupId: string;
  readonly freqHz: number;
}

const DEFAULT_ALIGNMENT_UI_STATE: AlignmentUiState = {
  refGroupId: '',
  targetGroupId: '',
  freqHz: 80,
};

/** Reactive store managing the active `ProjectScene`, undo/redo history, selection, colormap, and custom speakers. */
export class ProjectStore {
  private readonly sceneStore: ReactiveUndoStore<ProjectScene>;

  private selected: SelectedEntity | null = null;
  private colormapState: ColormapConfig = { ...DEFAULT_COLORMAP_CONFIG };
  private alignmentUiState: AlignmentUiState = { ...DEFAULT_ALIGNMENT_UI_STATE };
  private readonly customSpeakers = new Map<string, SpeakerDefinition>();
  private readonly listeners = new Set<ProjectStoreListener>();
  private idCounter = 1;

  constructor(initialScene?: ProjectScene, maxHistory: number = 60) {
    const startScene = initialScene ?? createEmptyProjectScene();
    this.sceneStore = new ReactiveUndoStore<ProjectScene>(startScene, { maxHistory });
    this.sceneStore.subscribe((_state, isInteractive) => {
      this.emit('scene', isInteractive);
    });
    if (startScene.pointSources.length > 0) {
      this.selected = { kind: 'point-source', id: startScene.pointSources[0].id };
    }
  }

  public get scene(): ProjectScene {
    return this.sceneStore.state;
  }

  public get selectedEntity(): SelectedEntity | null {
    return this.selected;
  }

  public get colormap(): ColormapConfig {
    return this.colormapState;
  }

  public get alignmentUi(): AlignmentUiState {
    return this.alignmentUiState;
  }

  public get canUndo(): boolean {
    return this.sceneStore.canUndo;
  }

  public get canRedo(): boolean {
    return this.sceneStore.canRedo;
  }

  public subscribe(listener: ProjectStoreListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(kind: StoreChangeKind, isInteractive: boolean = false): void {
    for (const fn of this.listeners) {
      fn(kind, isInteractive);
    }
  }

  private nextId(prefix: string): string {
    return `${prefix}-${Date.now().toString(36)}-${this.idCounter++}`;
  }

  public getSpeakerMap(): Map<string, SpeakerDefinition> {
    const merged = new Map<string, SpeakerDefinition>(getBuiltinSpeakerMap());
    for (const [id, spk] of this.customSpeakers) {
      merged.set(id, spk);
    }
    return merged;
  }

  public getAllSpeakers(): SpeakerDefinition[] {
    return Array.from(this.getSpeakerMap().values());
  }

  public getCustomSpeakers(): SpeakerDefinition[] {
    return Array.from(this.customSpeakers.values());
  }

  public getSpeakerById(id: string): SpeakerDefinition | undefined {
    return this.customSpeakers.get(id) ?? getBuiltinSpeakerMap().get(id);
  }

  public upsertCustomSpeaker(speaker: SpeakerDefinition): void {
    this.customSpeakers.set(speaker.id, speaker);
    this.emit('speakers', false);
  }

  public setCustomSpeakers(speakers: readonly SpeakerDefinition[]): void {
    this.customSpeakers.clear();
    for (const spk of speakers) {
      this.customSpeakers.set(spk.id, spk);
    }
    this.emit('speakers', false);
  }

  public removeCustomSpeaker(speakerId: string): void {
    if (this.customSpeakers.delete(speakerId)) {
      this.emit('speakers', false);
    }
  }

  public setSelection(selection: SelectedEntity | null): void {
    this.selected = selection;
    this.emit('selection', false);
  }

  public setAlignmentUi(patch: Partial<AlignmentUiState>): void {
    this.alignmentUiState = {
      ...this.alignmentUiState,
      ...patch,
    };
    this.emit('selection', false);
  }

  public setColormap(patch: Partial<ColormapConfig>): void {
    const switchToManual =
      patch.rangeMode === undefined &&
      (patch.minSplDb !== undefined || patch.maxSplDb !== undefined);
    this.colormapState = {
      ...this.colormapState,
      ...(switchToManual ? { rangeMode: 'manual' as const } : {}),
      ...patch,
    };
    this.emit('colormap', false);
  }

  public endTransaction(): void {
    this.sceneStore.endTransaction();
  }

  /**
   * Applies an immutable scene update. Consecutive updates sharing a non-empty `transactionKey`
   * within 800 ms coalesce into a single Undo snapshot while firing live interactive updates.
   */
  public updateScene(updater: (prev: ProjectScene) => ProjectScene, transactionKey?: string): void {
    this.sceneStore.update(updater, transactionKey);
  }

  /** Replaces the entire active project (e.g. preset load or file open) and clears undo history. */
  public replaceProject(scene: ProjectScene, recordUndo: boolean = false): void {
    this.alignmentUiState = { ...DEFAULT_ALIGNMENT_UI_STATE };
    if (scene.pointSources.length > 0) {
      this.selected = { kind: 'point-source', id: scene.pointSources[0].id };
    } else if (scene.subArrays.length > 0) {
      this.selected = { kind: 'sub-array', id: scene.subArrays[0].id };
    } else {
      this.selected = null;
    }
    this.sceneStore.replace(scene, recordUndo);
  }

  public undo(): boolean {
    return this.sceneStore.undo();
  }

  public redo(): boolean {
    return this.sceneStore.redo();
  }

  // --- Domain Convenience Mutators ---

  public setBandSelection(bandSelection: AnalysisBandSelection): void {
    this.updateScene((s) => ({ ...s, bandSelection }));
  }

  public setAtmosphere(patch: Partial<AtmosphericConditions>, txKey?: string): void {
    this.updateScene((s) => ({ ...s, atmosphere: { ...s.atmosphere, ...patch } }), txKey);
  }

  public setDriveOffsetDb(driveOffsetDb: number, txKey?: string): void {
    this.updateScene((s) => ({ ...s, driveOffsetDb }), txKey);
  }

  public setGroundReflection(enabled: boolean, reflectionFactor?: number, txKey?: string): void {
    this.updateScene((s) => mutateGroundReflection(s, enabled, reflectionFactor), txKey);
  }

  public setSliceYM(sliceYM: number, txKey?: string): void {
    this.updateScene(
      (s) => ({
        ...s,
        sectionBounds: { ...s.sectionBounds, sliceYM },
      }),
      txKey,
    );
  }

  public setVenueBounds(patch: VenueBoundsPatch, txKey?: string): void {
    this.updateScene((s) => mutateVenueBounds(s, patch), txKey);
  }

  public addDspGroup(partial?: Partial<DspGroup>): DspGroup {
    const group = createDspGroup(this.scene, this.nextId('grp'), partial);
    this.updateScene((s) => ({ ...s, dspGroups: [...s.dspGroups, group] }));
    this.selected = { kind: 'dsp-group', id: group.id };
    this.emit('selection', false);
    return group;
  }

  public updateDspGroup(groupId: string, patch: DspGroupPatch, txKey?: string): void {
    this.updateScene((s) => mutateDspGroup(s, groupId, patch), txKey);
  }

  public removeDspGroup(groupId: string): void {
    if (this.scene.dspGroups.length <= 1) return;
    const fallbackGroupId = this.scene.dspGroups.find((g) => g.id !== groupId)?.id ?? groupId;
    this.updateScene((s) => mutateRemoveDspGroup(s, groupId, fallbackGroupId));
    if (this.selected?.kind === 'dsp-group' && this.selected.id === groupId) {
      this.selected = { kind: 'dsp-group', id: fallbackGroupId };
      this.emit('selection', false);
    }
  }

  public addPointSource(partial?: Partial<PointSourceInstance>): PointSourceInstance {
    const defaultGroup = this.scene.dspGroups[0]?.id ?? this.addDspGroup().id;
    const ps = createPointSource(this.scene, this.nextId('ps'), defaultGroup, partial);
    this.updateScene((s) => ({ ...s, pointSources: [...s.pointSources, ps] }));
    this.selected = { kind: 'point-source', id: ps.id };
    this.emit('selection', false);
    return ps;
  }

  public updatePointSource(
    id: string,
    patch: Partial<Omit<PointSourceInstance, 'id'>>,
    txKey?: string,
  ): void {
    this.updateScene(
      (s) => ({
        ...s,
        pointSources: s.pointSources.map((ps) => (ps.id === id ? { ...ps, ...patch } : ps)),
      }),
      txKey,
    );
  }

  public removePointSource(id: string): void {
    this.updateScene((s) => ({
      ...s,
      pointSources: s.pointSources.filter((ps) => ps.id !== id),
    }));
    if (this.selected?.kind === 'point-source' && this.selected.id === id) {
      this.selected = null;
      this.emit('selection', false);
    }
  }

  public addSubArray(partial?: Partial<SubArrayInstance>): SubArrayInstance {
    const defaultGroup =
      this.scene.dspGroups.find((g) => g.dsp.lowPass.topology !== 'off')?.id ??
      this.scene.dspGroups[0]?.id ??
      this.addDspGroup().id;
    const sa = createSubArray(this.scene, this.nextId('sa'), defaultGroup, partial);
    this.updateScene((s) => ({ ...s, subArrays: [...s.subArrays, sa] }));
    this.selected = { kind: 'sub-array', id: sa.id };
    this.emit('selection', false);
    return sa;
  }

  public updateSubArray(
    id: string,
    patch: Partial<Omit<SubArrayInstance, 'id'>>,
    txKey?: string,
  ): void {
    this.updateScene(
      (s) => ({
        ...s,
        subArrays: s.subArrays.map((sa) => (sa.id === id ? { ...sa, ...patch } : sa)),
      }),
      txKey,
    );
  }

  public removeSubArray(id: string): void {
    this.updateScene((s) => ({
      ...s,
      subArrays: s.subArrays.filter((sa) => sa.id !== id),
    }));
    if (this.selected?.kind === 'sub-array' && this.selected.id === id) {
      this.selected = null;
      this.emit('selection', false);
    }
  }

  public addSurface(partial?: Partial<AudienceSurface>): AudienceSurface {
    const surf = createAudienceSurface(this.scene, this.nextId('surf'), partial);
    this.updateScene((s) => ({ ...s, surfaces: [...s.surfaces, surf] }));
    this.selected = { kind: 'surface', id: surf.id };
    this.emit('selection', false);
    return surf;
  }

  public updateSurface(
    id: string,
    patch: Partial<Omit<AudienceSurface, 'id'>>,
    txKey?: string,
  ): void {
    this.updateScene(
      (s) => ({
        ...s,
        surfaces: s.surfaces.map((sf) => (sf.id === id ? { ...sf, ...patch } : sf)),
      }),
      txKey,
    );
  }

  public removeSurface(id: string): void {
    this.updateScene((s) => ({
      ...s,
      surfaces: s.surfaces.filter((sf) => sf.id !== id),
    }));
    if (this.selected?.kind === 'surface' && this.selected.id === id) {
      this.selected = null;
      this.emit('selection', false);
    }
  }

  public addVirtualMic(partial?: Partial<VirtualMicInstance>): VirtualMicInstance {
    const mic = createVirtualMic(this.scene, this.nextId('mic'), partial);
    this.updateScene((s) => ({ ...s, virtualMics: [...s.virtualMics, mic] }));
    this.selected = { kind: 'virtual-mic', id: mic.id };
    this.emit('selection', false);
    return mic;
  }

  public updateVirtualMic(
    id: string,
    patch: Partial<Omit<VirtualMicInstance, 'id'>>,
    txKey?: string,
  ): void {
    this.updateScene(
      (s) => ({
        ...s,
        virtualMics: s.virtualMics.map((m) => (m.id === id ? { ...m, ...patch } : m)),
      }),
      txKey,
    );
  }

  public removeVirtualMic(id: string): void {
    this.updateScene((s) => ({
      ...s,
      virtualMics: s.virtualMics.filter((m) => m.id !== id),
    }));
    if (this.selected?.kind === 'virtual-mic' && this.selected.id === id) {
      this.selected = null;
      this.emit('selection', false);
    }
  }
}
