// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Lit `ReactiveController` managing `.wss-project.json` bundle imports/exports and
 * custom speaker persistence delegation without pulling `stagebus/session` into the
 * initial entry bundle.
 */

import type { ReactiveController, ReactiveControllerHost } from 'lit';
import type { ToastController } from 'stagebus/ui/toast-controller';
import { downloadTextFile } from 'stagebus/utils';
import type { SpeakerDefinition } from '../domain/speaker/speaker-schema.js';
import {
  buildProjectBundleDownload,
  importProjectBundleText,
  type SpeakerPersistenceLike,
} from '../persistence/project-file-io.js';
import type { ProjectStore } from '../state/project-store.js';

/** Configuration hooks supplied by the host shell to `ProjectFileController`. */
export interface ProjectFileControllerOptions {
  readonly store: ProjectStore;
  readonly toast: ToastController;
  readonly speakerRepository?: SpeakerPersistenceLike & {
    deleteSpeaker(speakerId: string): Promise<void>;
  };
  readonly onSaveCustomSpeaker?: (speaker: SpeakerDefinition) => void;
  readonly onDeleteCustomSpeaker?: (speakerId: string) => void;
  readonly onScheduleAutosave?: () => void;
  readonly onDirtyChanged?: (modifiedScene: boolean) => void;
  readonly onProjectLoaded?: () => void;
}

/** Reactive controller coordinating custom speaker persistence and fallback `.wss-project.json` bundle I/O. */
export class ProjectFileController implements ReactiveController {
  private readonly host: ReactiveControllerHost;
  private readonly opts: ProjectFileControllerOptions;

  constructor(host: ReactiveControllerHost, opts: ProjectFileControllerOptions) {
    this.host = host;
    this.opts = opts;
    this.host.addController(this);
  }

  public hostConnected(): void {}

  public hostDisconnected(): void {}

  /** Exports the current scene, colormap, and custom speakers as a `.wss-project.json` download. */
  public async exportProjectDownload(): Promise<void> {
    try {
      const payload = await buildProjectBundleDownload(this.opts.store);
      downloadTextFile(payload.json, payload.filename, 'application/json');
      this.opts.toast.show(`Exported "${payload.filename}".`, 'success');
    } catch (err) {
      this.opts.toast.show(
        `Project export failed: ${err instanceof Error ? err.message : String(err)}`,
        'error',
      );
    }
  }

  /** Imports a `.wss-project.json` `File` selected via fallback `<input type="file">`. */
  public async importProjectFile(file: File | undefined): Promise<void> {
    if (!file) return;
    try {
      const text = await file.text();
      const importedScene = await importProjectBundleText(
        text,
        this.opts.store,
        this.opts.speakerRepository ?? {
          saveSpeaker: async (spk) => {
            this.opts.onSaveCustomSpeaker?.(spk);
          },
        },
      );
      this.opts.onProjectLoaded?.();
      this.opts.onDirtyChanged?.(true);
      this.opts.onScheduleAutosave?.();
      this.opts.toast.show(`Imported project "${importedScene.name}".`, 'success');
      this.host.requestUpdate();
    } catch (err) {
      this.opts.toast.show(
        `Project import failed: ${err instanceof Error ? err.message : String(err)}`,
        'error',
      );
    }
  }

  /** Persists a custom speaker definition to the session speaker repository. */
  public saveCustomSpeaker(speaker: SpeakerDefinition): void {
    if (this.opts.onSaveCustomSpeaker) {
      this.opts.onSaveCustomSpeaker(speaker);
      return;
    }
    void this.opts.speakerRepository?.saveSpeaker(speaker);
  }

  /** Deletes a custom speaker definition from the session speaker repository. */
  public deleteCustomSpeaker(speakerId: string): void {
    if (this.opts.onDeleteCustomSpeaker) {
      this.opts.onDeleteCustomSpeaker(speakerId);
      return;
    }
    void this.opts.speakerRepository?.deleteSpeaker(speakerId);
  }
}
