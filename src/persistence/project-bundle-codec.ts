// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Portable `.wss-project.json` v1 bundle serializer and validator.
 */

import type { WssProjectBundle, WssSpeakerJson } from 'stagebus/contracts/wss';
import { DEFAULT_COLORMAP_CONFIG, type ColormapConfig } from '../domain/acoustics/colormap.js';
import type { ProjectScene } from '../domain/scene/project-types.js';
import {
  deserializeSpeakerFromJson,
  serializeSpeakerToJson,
} from '../domain/speaker/speaker-json-codec.js';
import type { SpeakerDefinition } from '../domain/speaker/speaker-schema.js';

/** Portable `.wss-project.json` v1 bundle payload including scene, colormap, and custom speakers. */
export interface ProjectFileBundle {
  readonly format: 'wss-project-v1';
  readonly exportedAtIso: string;
  readonly scene: ProjectScene;
  readonly colormap: ColormapConfig;
  readonly customSpeakers: readonly SpeakerDefinition[];
}

/** Serializes a `ProjectScene`, `ColormapConfig`, and custom speaker list into formatted `.wss-project.json` text. */
export function serializeProjectBundle(
  scene: ProjectScene,
  colormap: ColormapConfig,
  customSpeakers: readonly SpeakerDefinition[],
): string {
  const speakerJsonObjects: WssSpeakerJson[] = customSpeakers.map(
    (s) => JSON.parse(serializeSpeakerToJson(s)) as WssSpeakerJson,
  );
  const bundle: WssProjectBundle = {
    format: 'wss-project-v1',
    exportedAtIso: new Date().toISOString(),
    scene,
    colormap,
    customSpeakers: speakerJsonObjects,
  };
  return JSON.stringify(bundle, null, 2);
}

/** Parses and validates a `.wss-project.json` string into a `ProjectFileBundle`. */
export async function deserializeProjectBundle(jsonText: string): Promise<ProjectFileBundle> {
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(jsonText) as Record<string, unknown>;
  } catch (err) {
    if (err instanceof SyntaxError) {
      throw new Error('File is not valid JSON.');
    }
    throw err;
  }
  const { validateWssProjectV1 } = await import('stagebus/contracts/wss/validate-project');
  const validation = validateWssProjectV1(raw);
  if (!validation.valid) {
    const first = validation.issues[0];
    throw new Error(
      first
        ? `Invalid .wss-project.json project bundle (${first.path}: ${first.message})`
        : 'Invalid .wss-project.json project bundle.',
    );
  }
  const scene = raw.scene as ProjectScene;
  const colormap: ColormapConfig = raw.colormap
    ? { ...DEFAULT_COLORMAP_CONFIG, ...(raw.colormap as Partial<ColormapConfig>) }
    : DEFAULT_COLORMAP_CONFIG;

  const rawSpeakers = Array.isArray(raw.customSpeakers) ? raw.customSpeakers : [];
  const customSpeakers: SpeakerDefinition[] = rawSpeakers.map((item) =>
    deserializeSpeakerFromJson(JSON.stringify(item), true),
  );

  return {
    format: 'wss-project-v1',
    exportedAtIso: typeof raw.exportedAtIso === 'string' ? raw.exportedAtIso : '',
    scene,
    colormap,
    customSpeakers,
  };
}
