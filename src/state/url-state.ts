// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * URL query-string serialization and parsing for WebSpeakerSim session, embed, preset,
 * analysis band, and viewport layout state.
 */

import type { FrequencyWeighting } from 'stagebus/acoustics';
import { formatQueryString, parseSearchParams, syncBrowserQueryString } from 'stagebus/state';
import type { AnalysisBandSelection, ViewportLayoutMode } from '../domain/scene/project-types.js';

/** Subset of workspace view and session state synchronized with URL query parameters. */
export interface UrlViewState {
  readonly docId?: string;
  readonly presetId?: string;
  readonly embed?: boolean;
  readonly view?: string;
  readonly mode?: 'edit' | 'view';
  readonly bandSelection?: AnalysisBandSelection;
  readonly layoutMode?: ViewportLayoutMode;
}

const VALID_LAYOUTS = new Set<ViewportLayoutMode>(['split', 'plan', 'section']);
const VALID_WEIGHTINGS = new Set<FrequencyWeighting>(['A', 'C', 'Z']);

/** Parses session, embed, preset, analysis band, and layout mode parameters from a URL query string. */
export function parseUrlState(search: string): UrlViewState {
  const params = parseSearchParams(search);
  const docRaw = params.get('doc')?.trim();
  const presetRaw = params.get('preset')?.trim();
  const embedRaw = params.get('embed')?.trim();
  const viewRaw = params.get('view')?.trim();
  const modeRaw = params.get('mode')?.trim();
  const layoutRaw = params.get('layout')?.trim() as ViewportLayoutMode | undefined;
  const bandRaw = params.get('band')?.trim();
  const weightRaw = (params.get('weighting')?.trim().toUpperCase() ?? 'A') as FrequencyWeighting;
  const shapeRaw = params.get('shape')?.trim() === 'music' ? 'music' : 'pink';

  let bandSelection: AnalysisBandSelection | undefined;
  if (bandRaw) {
    if (bandRaw === 'broadband') {
      const weighting = VALID_WEIGHTINGS.has(weightRaw) ? weightRaw : 'A';
      bandSelection = {
        kind: 'band-average',
        label: `Broadband (${shapeRaw === 'music' ? 'Music' : 'Pink'} dB${weighting})`,
        minHz: 31.5,
        maxHz: 16000,
        weighting,
        spectrumShape: shapeRaw,
      };
    } else if (bandRaw === 'sub') {
      bandSelection = {
        kind: 'band-average',
        label: 'Subband (31.5–100 Hz dBC)',
        minHz: 31.5,
        maxHz: 100,
        weighting: 'C',
        spectrumShape: 'pink',
      };
    } else {
      const hz = Number(bandRaw);
      if (Number.isFinite(hz) && hz >= 20 && hz <= 20000) {
        bandSelection = {
          kind: 'single',
          frequencyHz: hz,
        };
      }
    }
  }

  return {
    docId: docRaw && docRaw.length > 0 ? docRaw : undefined,
    presetId: presetRaw && presetRaw.length > 0 ? presetRaw : undefined,
    embed: embedRaw === '1' ? true : undefined,
    view: viewRaw && viewRaw.length > 0 ? viewRaw : undefined,
    mode: modeRaw === 'view' ? 'view' : modeRaw === 'edit' ? 'edit' : undefined,
    layoutMode: layoutRaw && VALID_LAYOUTS.has(layoutRaw) ? layoutRaw : undefined,
    bandSelection,
  };
}

/**
 * Merges `state` with `doc`, `embed`, `view`, and `mode` query params from `currentSearch`,
 * suppressing `presetId` whenever a `doc` UUID is active.
 */
export function mergeUrlViewState(state: UrlViewState, currentSearch: string): UrlViewState {
  const existing = parseUrlState(currentSearch);
  const docId = state.docId ?? existing.docId;
  const embed = state.embed ?? existing.embed;
  const view = state.view ?? existing.view;
  const mode = state.mode ?? existing.mode;
  return {
    ...state,
    docId,
    presetId: docId || embed ? undefined : state.presetId,
    embed,
    view,
    mode,
  };
}

/** Serializes `UrlViewState` into a URL query string without leading `?` when empty. */
export function serializeUrlState(state: UrlViewState, currentSearch?: string): string {
  const resolved = currentSearch !== undefined ? mergeUrlViewState(state, currentSearch) : state;
  const params = new URLSearchParams();
  if (resolved.embed) {
    params.set('embed', '1');
  }
  if (resolved.view) {
    params.set('view', resolved.view);
  }
  if (resolved.mode) {
    params.set('mode', resolved.mode);
  }
  if (resolved.docId) {
    params.set('doc', resolved.docId);
  } else if (resolved.presetId && !resolved.embed) {
    params.set('preset', resolved.presetId);
  }
  if (resolved.bandSelection) {
    if (resolved.bandSelection.kind === 'single') {
      params.set('band', String(resolved.bandSelection.frequencyHz));
    } else if (resolved.bandSelection.maxHz <= 125) {
      params.set('band', 'sub');
    } else {
      params.set('band', 'broadband');
      params.set('weighting', resolved.bandSelection.weighting);
      if (resolved.bandSelection.spectrumShape === 'music') {
        params.set('shape', 'music');
      }
    }
  }
  if (resolved.layoutMode && resolved.layoutMode !== 'split') {
    params.set('layout', resolved.layoutMode);
  }
  return formatQueryString(params);
}

/** Replaces the current browser URL query string using `serializeUrlState(state, currentSearch)`. */
export function replaceBrowserUrlState(state: UrlViewState, currentSearch?: string): void {
  syncBrowserQueryString(serializeUrlState(state, currentSearch), 'replace');
}
