// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Non-undoable workspace view state (`WorkspaceViewState`): active entity selection,
 * SPL heatmap colormap settings, and persistent Virtual Mic alignment selections.
 */

import { DEFAULT_COLORMAP_CONFIG, type ColormapConfig } from '../domain/acoustics/colormap.js';
import type { ProjectScene } from '../domain/scene/project-types.js';

/** Discriminated union identifying the currently selected scene entity or environment panel. */
export type SelectedEntity =
  | { readonly kind: 'surface'; readonly id: string }
  | { readonly kind: 'point-source'; readonly id: string }
  | { readonly kind: 'sub-array'; readonly id: string }
  | { readonly kind: 'dsp-group'; readonly id: string }
  | { readonly kind: 'virtual-mic'; readonly id: string }
  | { readonly kind: 'environment' };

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

/** Manages non-undoable UI selection, heatmap colormap, and alignment picker state. */
export class WorkspaceViewState {
  private selected: SelectedEntity | null = null;
  private colormapState: ColormapConfig = { ...DEFAULT_COLORMAP_CONFIG };
  private alignmentUiState: AlignmentUiState = { ...DEFAULT_ALIGNMENT_UI_STATE };
  private readonly onChange: (kind: 'selection' | 'colormap' | 'alignment') => void;

  constructor(
    initialScene: ProjectScene,
    onChange: (kind: 'selection' | 'colormap' | 'alignment') => void,
  ) {
    this.onChange = onChange;
    this.selected = WorkspaceViewState.pickInitialSelection(initialScene);
  }

  private static pickInitialSelection(scene: ProjectScene): SelectedEntity | null {
    if (scene.pointSources.length > 0) {
      return { kind: 'point-source', id: scene.pointSources[0].id };
    }
    if (scene.subArrays.length > 0) {
      return { kind: 'sub-array', id: scene.subArrays[0].id };
    }
    return null;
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

  public setSelection(selection: SelectedEntity | null): void {
    this.selected = selection;
    this.onChange('selection');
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
    this.onChange('colormap');
  }

  public setAlignmentUi(patch: Partial<AlignmentUiState>): void {
    this.alignmentUiState = {
      ...this.alignmentUiState,
      ...patch,
    };
    this.onChange('alignment');
  }

  /** Resets selection and alignment UI state silently when replacing the entire project. */
  public resetForProject(scene: ProjectScene): void {
    this.alignmentUiState = { ...DEFAULT_ALIGNMENT_UI_STATE };
    this.selected = WorkspaceViewState.pickInitialSelection(scene);
  }
}
