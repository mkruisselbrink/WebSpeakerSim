// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * `DocumentCodec<WssSessionDocument, WssDraftMeta, string>` bridging `DocumentSessionManager`
 * with `.wss-project.json` v1 bundles and `wss-session-db` drafts.
 */

import type { DocumentCodec } from 'stagebus/session';
import { createId } from 'stagebus/utils';
import { DEFAULT_COLORMAP_CONFIG, type ColormapConfig } from '../domain/acoustics/colormap.js';
import { pointSourceCabinetCount } from '../domain/acoustics/radiator-expander.js';
import { clampSubArrayBoxCount } from '../domain/acoustics/sub-array-designer.js';
import { createEmptyProjectScene } from '../domain/scene/default-scene.js';
import type { ProjectScene, ViewportLayoutMode } from '../domain/scene/project-types.js';
import type { SpeakerDefinition } from '../domain/speaker/speaker-schema.js';
import { deserializeProjectBundle, serializeProjectBundle } from './project-bundle-codec.js';

/** Complete session document stored per draft in `wss-session-db`. */
export interface WssSessionDocument {
  readonly scene: ProjectScene;
  readonly colormap: ColormapConfig;
  readonly customSpeakers: readonly SpeakerDefinition[];
}

/** Summary counts projected onto `DraftSummary.metadata` for `<wss-start-picker>`. */
export interface WssDraftMeta {
  readonly cabinetCount: number;
  readonly subCount: number;
  readonly surfaceCount: number;
  readonly micCount: number;
}

/** Optional UI layout preferences persisted alongside a draft in `wss-session-db`. */
export interface WssDraftExtras {
  readonly layoutMode?: ViewportLayoutMode;
  readonly chartDrawerExpanded?: boolean;
}

const VALID_PALETTES = new Set(['turbo', 'inferno', 'viridis']);

/**
 * Canonical `DocumentCodec` for WebSpeakerSim session drafts and `.wss-project.json` files.
 *
 * Intentionally omits `extractAssetIds` / `remapAssetIds` so draft deletion and expired-draft
 * pruning never delete shared catalog speaker binaries cached in `'assets'`.
 */
export const wssProjectCodec: DocumentCodec<WssSessionDocument, WssDraftMeta, string> = {
  serialize(doc: WssSessionDocument): string {
    return serializeProjectBundle(doc.scene, doc.colormap, doc.customSpeakers);
  },

  async deserialize(raw: string): Promise<WssSessionDocument> {
    const bundle = await deserializeProjectBundle(raw);
    return {
      scene: bundle.scene,
      colormap: bundle.colormap,
      customSpeakers: bundle.customSpeakers,
    };
  },

  validateDocument(doc: WssSessionDocument): void {
    if (!doc || typeof doc !== 'object') {
      throw new Error('Invalid WSS session document: expected object.');
    }
    const scene = doc.scene as Partial<ProjectScene> | undefined;
    if (!scene || typeof scene !== 'object') {
      throw new Error('Invalid WSS session document: missing scene.');
    }
    if (typeof scene.id !== 'string' || scene.id.trim().length === 0) {
      throw new Error('Invalid WSS session document: scene.id must be a non-empty string.');
    }
    if (typeof scene.name !== 'string' || scene.name.trim().length === 0) {
      throw new Error('Invalid WSS session document: scene.name must be a non-empty string.');
    }
    for (const key of [
      'surfaces',
      'dspGroups',
      'pointSources',
      'subArrays',
      'virtualMics',
      'reflectors',
    ] as const) {
      if (!Array.isArray(scene[key])) {
        throw new Error(`Invalid WSS session document: scene.${key} must be an array.`);
      }
    }
    const colormap = doc.colormap as Partial<ColormapConfig> | undefined;
    if (
      !colormap ||
      typeof colormap !== 'object' ||
      typeof colormap.palette !== 'string' ||
      !VALID_PALETTES.has(colormap.palette) ||
      typeof colormap.minSplDb !== 'number' ||
      !Number.isFinite(colormap.minSplDb) ||
      typeof colormap.maxSplDb !== 'number' ||
      !Number.isFinite(colormap.maxSplDb)
    ) {
      throw new Error('Invalid WSS session document: invalid colormap configuration.');
    }
    if (!Array.isArray(doc.customSpeakers)) {
      throw new Error('Invalid WSS session document: customSpeakers must be an array.');
    }
  },

  getTitle(doc: WssSessionDocument): string {
    return doc.scene.name.trim() || 'Untitled Venue';
  },

  extractMetadata(doc: WssSessionDocument): WssDraftMeta {
    let cabinetCount = 0;
    for (const ps of doc.scene.pointSources) {
      cabinetCount += pointSourceCabinetCount(ps);
    }
    let subCount = 0;
    for (const sa of doc.scene.subArrays) {
      subCount += clampSubArrayBoxCount(sa.boxCount);
    }
    return {
      cabinetCount,
      subCount,
      surfaceCount: doc.scene.surfaces.length,
      micCount: doc.scene.virtualMics.length,
    };
  },

  createEmpty(title?: string): WssSessionDocument {
    const base = createEmptyProjectScene();
    const nextTitle = title?.trim() || base.name;
    return {
      scene: {
        ...base,
        id: createId('proj'),
        name: nextTitle,
      },
      colormap: { ...DEFAULT_COLORMAP_CONFIG },
      customSpeakers: [],
    };
  },

  prepareCopy(doc: WssSessionDocument, newDocId: string): WssSessionDocument {
    const baseTitle = doc.scene.name.trim() || 'Untitled Venue';
    const nextTitle = baseTitle.endsWith('(Copy)') ? baseTitle : `${baseTitle} (Copy)`;
    return {
      ...doc,
      scene: {
        ...doc.scene,
        id: newDocId,
        name: nextTitle,
      },
    };
  },
};
