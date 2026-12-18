// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Mount-gated modal overlays (`<wss-speaker-library-modal>`, `<wss-projects-modal>`,
 * `<sbus-help-modal>`) and `<sbus-toast>` banner template helpers for `<web-speaker-sim-app>`.
 */

import 'stagebus/define/sbus-toast';
import type { ToastController } from 'stagebus/ui/toast-controller';
import { html, nothing, type TemplateResult } from 'lit';
import type { SpeakerDefinition } from '../domain/speaker/speaker-schema.js';
import type { SavedProjectRecord } from '../persistence/idb-repository.js';
import {
  WSS_GITHUB_REPO_URL,
  WSS_HELP_ATTRIBUTION,
  WSS_HELP_FOOTER_NOTE,
  WSS_HELP_RESOURCES,
  WSS_HELP_SHORTCUTS,
  WSS_HELP_SUMMARY,
} from '../shared/help-content.js';
import type { ProjectStore } from '../state/project-store.js';

/** Props supplied by `WebSpeakerSimApp` to `renderAppModals`. */
export interface AppModalsProps {
  readonly store: ProjectStore;
  readonly toast: ToastController;
  readonly speakerLibraryLoaded: boolean;
  readonly speakerLibraryOpen: boolean;
  readonly projectsModalLoaded: boolean;
  readonly projectsModalOpen: boolean;
  readonly helpModalLoaded: boolean;
  readonly helpModalOpen: boolean;
  readonly updateReady: boolean;
  readonly savedProjects: SavedProjectRecord[];
  readonly onSaveCustomSpeaker: (spk: SpeakerDefinition) => void;
  readonly onDeleteCustomSpeaker: (speakerId: string) => void;
  readonly onCloseSpeakerLibrary: () => void;
  readonly onSaveCurrentProject: (name?: string) => void;
  readonly onResetAutosave: () => void;
  readonly onLoadProject: (proj: SavedProjectRecord) => void;
  readonly onDeleteProject: (projectId: string) => Promise<void>;
  readonly onCloseProjectsModal: () => void;
  readonly onApplyAppUpdate: () => void;
  readonly onCloseHelpModal: () => void;
}

/** Renders lazy mount-gated modals and the persistent `<sbus-toast>` banner. */
export function renderAppModals(props: AppModalsProps): TemplateResult {
  return html`
    ${
      props.speakerLibraryLoaded
        ? html`
            <wss-speaker-library-modal
              .open=${props.speakerLibraryOpen}
              .store=${props.store}
              .onSaveCustomSpeaker=${props.onSaveCustomSpeaker}
              .onDeleteCustomSpeaker=${props.onDeleteCustomSpeaker}
              @close-modal=${props.onCloseSpeakerLibrary}
            ></wss-speaker-library-modal>
          `
        : nothing
    }
    ${
      props.projectsModalLoaded
        ? html`
            <wss-projects-modal
              .open=${props.projectsModalOpen}
              .sceneName=${props.store.scene.name}
              .savedProjects=${props.savedProjects}
              .onSaveCurrent=${props.onSaveCurrentProject}
              .onResetAutosave=${props.onResetAutosave}
              .onLoadProject=${props.onLoadProject}
              .onDeleteProject=${props.onDeleteProject}
              @close-modal=${props.onCloseProjectsModal}
            ></wss-projects-modal>
          `
        : nothing
    }
    ${
      props.helpModalLoaded
        ? html`
            <sbus-help-modal
              .open=${props.helpModalOpen}
              .updateReady=${props.updateReady}
              appName="WebSpeakerSim"
              .appSummary=${WSS_HELP_SUMMARY}
              .resources=${WSS_HELP_RESOURCES}
              .shortcuts=${WSS_HELP_SHORTCUTS}
              .footerNote=${WSS_HELP_FOOTER_NOTE}
              .attribution=${WSS_HELP_ATTRIBUTION}
              .repoUrl=${WSS_GITHUB_REPO_URL}
              dialogTestId="help-modal"
              @apply-app-update=${props.onApplyAppUpdate}
              @close-modal=${props.onCloseHelpModal}
            ></sbus-help-modal>
          `
        : nothing
    }

    <sbus-toast
      data-testid="toast-banner"
      .message=${props.toast.message}
      .variant=${props.toast.variant}
      .seq=${props.toast.seq}
      .durationMs=${3200}
      @dismiss-toast=${() => {
        props.toast.clear();
      }}
    ></sbus-toast>
  `;
}
