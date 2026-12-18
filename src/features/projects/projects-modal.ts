// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * `<wss-projects-modal>` dialog managing saved IndexedDB venue projects and
 * local workspace autosave resets.
 */

import 'stagebus/define/sbus-modal';
import { sbusControlsCss, sbusTokensCss } from 'stagebus/ui/styles';
import { LitElement, html, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { SavedProjectRecord } from '../../persistence/idb-repository.js';
import { projectsModalStyles } from './projects-modal.css.js';

@customElement('wss-projects-modal')
/** Modal dialog for managing saved local projects and workspace session resets. */
export class WssProjectsModal extends LitElement {
  static styles = [sbusTokensCss, sbusControlsCss, projectsModalStyles];

  @property({ type: Boolean }) public open = false;
  @property({ type: String }) public sceneName = '';
  @property({ attribute: false }) public savedProjects: readonly SavedProjectRecord[] = [];
  @property({ attribute: false }) public onSaveCurrent: (name?: string) => void = () => {};
  @property({ attribute: false }) public onResetAutosave: () => void = () => {};
  @property({ attribute: false }) public onLoadProject: (proj: SavedProjectRecord) => void =
    () => {};
  @property({ attribute: false }) public onDeleteProject: (projectId: string) => void = () => {};

  @state() private draftName = '';
  @state() private confirmingReset = false;
  @state() private pendingDeleteProjectId: string | null = null;

  protected willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('open') && this.open) {
      this.draftName = this.sceneName;
      this.confirmingReset = false;
      this.pendingDeleteProjectId = null;
    } else if (changed.has('sceneName') && !this.open) {
      this.draftName = this.sceneName;
    }
  }

  private close(): void {
    this.confirmingReset = false;
    this.pendingDeleteProjectId = null;
    this.dispatchEvent(new CustomEvent('close-modal', { bubbles: true, composed: true }));
  }

  protected render() {
    return html`
      <sbus-modal
        .open=${this.open}
        modalTitle="Saved Local Projects"
        maxWidth="580px"
        docRegion="projects-modal"
        dialogTestId="projects-modal"
        focus-first-field
        @close-modal=${() => this.close()}
      >
        <div class="save-row">
          <input
            type="text"
            id="project-snapshot-name"
            name="project-snapshot-name"
            class="save-name-input"
            aria-label="Snapshot name"
            placeholder="Snapshot name…"
            .value=${this.draftName}
            @input=${(ev: Event) => {
              this.draftName = (ev.target as HTMLInputElement).value;
            }}
          />
          <button
            type="button"
            class="sbus-btn sbus-btn-primary"
            data-testid="btn-save-project-db"
            @click=${() => this.onSaveCurrent(this.draftName)}
          >
            Save Snapshot
          </button>
        </div>

        ${
          this.savedProjects.length === 0
            ? html`<div class="empty-note">No local snapshots saved yet.</div>`
            : html`
                <div class="proj-list">
                  ${this.savedProjects.map((proj) => {
                    const isConfirming = this.pendingDeleteProjectId === proj.id;
                    return html`
                      <div class="proj-card">
                        <div>
                          <strong>${proj.name}</strong>
                          <div class="proj-meta">
                            Updated: ${proj.updatedAtIso.slice(0, 19).replace('T', ' ')}
                          </div>
                        </div>
                        <div class="proj-btns">
                          <button
                            type="button"
                            class="sbus-btn sbus-btn-primary"
                            data-testid="btn-load-proj-${proj.id}"
                            @click=${() => this.onLoadProject(proj)}
                          >
                            Load
                          </button>
                          ${
                            isConfirming
                              ? html`
                                  <button
                                    type="button"
                                    class="sbus-btn sbus-btn-danger"
                                    @click=${() => {
                                      this.pendingDeleteProjectId = null;
                                      this.onDeleteProject(proj.id);
                                    }}
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    class="sbus-btn"
                                    @click=${() => {
                                      this.pendingDeleteProjectId = null;
                                    }}
                                  >
                                    Cancel
                                  </button>
                                `
                              : html`
                                  <button
                                    type="button"
                                    class="sbus-btn sbus-btn-danger"
                                    @click=${() => {
                                      this.pendingDeleteProjectId = proj.id;
                                    }}
                                  >
                                    Delete
                                  </button>
                                `
                          }
                        </div>
                      </div>
                    `;
                  })}
                </div>
              `
        }

        <div class="danger-footer">
          <span>Workspace autosave is stored locally in this browser.</span>
          <div class="proj-btns">
            ${
              this.confirmingReset
                ? html`
                    <button
                      type="button"
                      class="sbus-btn sbus-btn-danger"
                      @click=${() => {
                        this.confirmingReset = false;
                        this.onResetAutosave();
                      }}
                    >
                      Confirm Reset
                    </button>
                    <button
                      type="button"
                      class="sbus-btn"
                      @click=${() => {
                        this.confirmingReset = false;
                      }}
                    >
                      Cancel
                    </button>
                  `
                : html`
                    <button
                      type="button"
                      class="sbus-btn sbus-btn-danger"
                      @click=${() => {
                        this.confirmingReset = true;
                      }}
                    >
                      Reset to Default Scene
                    </button>
                  `
            }
          </div>
        </div>
      </sbus-modal>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wss-projects-modal': WssProjectsModal;
  }
}
