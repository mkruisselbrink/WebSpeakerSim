// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Built-in and custom loudspeaker catalog sub-store (`SpeakerCatalog`).
 */

import { getBuiltinSpeakerMap } from '../domain/speaker/builtin-speakers.js';
import type { SpeakerDefinition } from '../domain/speaker/speaker-schema.js';

/** Manages custom imported/synthesized loudspeakers merged over the built-in catalog. */
export class SpeakerCatalog {
  private readonly customSpeakers = new Map<string, SpeakerDefinition>();
  private readonly onChange: () => void;

  constructor(onChange: () => void) {
    this.onChange = onChange;
  }

  public getMap(): Map<string, SpeakerDefinition> {
    const merged = new Map<string, SpeakerDefinition>(getBuiltinSpeakerMap());
    for (const [id, spk] of this.customSpeakers) {
      merged.set(id, spk);
    }
    return merged;
  }

  public getAll(): SpeakerDefinition[] {
    return Array.from(this.getMap().values());
  }

  public getCustom(): SpeakerDefinition[] {
    return Array.from(this.customSpeakers.values());
  }

  public getById(id: string): SpeakerDefinition | undefined {
    return this.customSpeakers.get(id) ?? getBuiltinSpeakerMap().get(id);
  }

  public upsert(speaker: SpeakerDefinition): void {
    this.customSpeakers.set(speaker.id, speaker);
    this.onChange();
  }

  public setAll(speakers: readonly SpeakerDefinition[]): void {
    this.customSpeakers.clear();
    for (const spk of speakers) {
      this.customSpeakers.set(spk.id, spk);
    }
    this.onChange();
  }

  public remove(speakerId: string): void {
    if (this.customSpeakers.delete(speakerId)) {
      this.onChange();
    }
  }
}
