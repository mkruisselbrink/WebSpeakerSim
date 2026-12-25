// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Portable `.wss-project.json` bundle serialization and import helpers.
 */

import { slugifyFilename } from 'stagebus/utils';
import type { ProjectScene } from '../domain/scene/project-types.js';
import type { SpeakerDefinition } from '../domain/speaker/speaker-schema.js';
import type { ProjectStore } from '../state/project-store.js';

/** Repository subset required when importing custom speakers from a project bundle. */
export interface SpeakerPersistenceLike {
  saveSpeaker(speaker: SpeakerDefinition): Promise<void>;
}

/** Filename and serialized JSON text prepared for a `.wss-project.json` download. */
export interface SerializedProjectDownload {
  readonly filename: string;
  readonly json: string;
}

/** File picker filter definitions for `.wss-project.json` open/save dialogs. */
export const WSS_PROJECT_PICKER_TYPES = [
  {
    description: 'WebSpeakerSim Project Bundle (.wss-project.json, .json)',
    accept: {
      'application/json': ['.wss-project.json', '.json'],
    },
  },
];

/**
 * Serializes the active project scene, colormap, and custom speaker definitions
 * into a downloadable `.wss-project.json` payload.
 */
export async function buildProjectBundleDownload(
  store: ProjectStore,
): Promise<SerializedProjectDownload> {
  const { serializeProjectBundle } = await import('./project-bundle-codec.js');
  const json = serializeProjectBundle(store.scene, store.view.colormap, store.speakers.getCustom());
  const slug = slugifyFilename(store.scene.name, 'project');
  return {
    filename: `${slug}.wss-project.json`,
    json,
  };
}

/**
 * Parses a `.wss-project.json` text payload, upserts embedded custom speakers into
 * both `ProjectStore` and optional speaker repository, and replaces the active scene + colormap.
 */
export async function importProjectBundleText(
  jsonText: string,
  store: ProjectStore,
  repository?: SpeakerPersistenceLike,
): Promise<ProjectScene> {
  const { deserializeProjectBundle } = await import('./project-bundle-codec.js');
  const bundle = await deserializeProjectBundle(jsonText);
  for (const spk of bundle.customSpeakers) {
    store.speakers.upsert(spk);
    await repository?.saveSpeaker(spk);
  }
  store.view.setColormap(bundle.colormap);
  store.replaceProject(bundle.scene, store.scene.id !== 'empty-scene');
  return bundle.scene;
}
