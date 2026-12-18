// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * `<wss-speaker-library-modal>` Lit 3 modal combining Catalog, Datasheet Spec Builder,
 * and client-side `.gll` / `.clf` / `.frd` / `.csv` / `.json` Loudspeaker File Importer.
 */

import 'stagebus/define/sbus-modal';
import { sbusControlsCss, sbusTokensCss } from 'stagebus/ui/styles';
import { downloadTextFile } from 'stagebus/utils';
import { LitElement, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { importSpeakerArrayBuffer } from './importers/import-dispatch.js';
import { serializeSpeakerToJson } from '../../domain/speaker/speaker-json-codec.js';
import type { SpeakerDefinition } from '../../domain/speaker/speaker-schema.js';
import { buildSpeakerFromSpec } from '../../domain/speaker/spec-builder.js';
import type { ProjectStore } from '../../state/project-store.js';
import { renderCatalogTab } from './catalog-tab.js';
import { renderImportTab } from './import-tab.js';
import { speakerLibraryModalStyles } from './speaker-library-modal.css.js';
import { renderSpecBuilderTab, type SpecBuilderDraft } from './spec-builder-tab.js';

type LibraryModalTab = 'catalog' | 'spec-builder' | 'import';

@customElement('wss-speaker-library-modal')
/**
 * Modal dialog for browsing, synthesizing, and importing loudspeaker definitions.
 *
 * @fires wss-save-custom-speaker - Fired when a custom speaker is created or imported (`detail: { speaker }`).
 * @fires wss-delete-custom-speaker - Fired when a custom speaker is deleted (`detail: { speakerId }`).
 * @fires close-modal - Fired when the modal closes.
 */
export class WssSpeakerLibraryModal extends LitElement {
  static styles = [sbusTokensCss, sbusControlsCss, speakerLibraryModalStyles];

  @property({ type: Boolean })
  public open = false;

  @property({ attribute: false })
  public store!: ProjectStore;

  @state()
  private activeTab: LibraryModalTab = 'catalog';

  @state()
  private statusMessage = '';

  @state()
  private statusTone: 'success' | 'error' = 'success';

  @state()
  private pendingDeleteSpeakerId: string | null = null;

  @state()
  private dragActive = false;

  @state()
  private expandedSpeakerId: string | null = null;

  @state()
  private specDraft: SpecBuilderDraft = {
    name: 'Custom 12" 90×50 Top',
    manufacturer: 'Custom Spec',
    category: 'point-source',
    hDeg: 90,
    vDeg: 50,
    lowHz: 55,
    highHz: 19000,
    maxSplDb: 132,
    lfPattern: 'omni',
  };

  @state() private frdHDeg = 90;
  @state() private frdVDeg = 60;
  @state() private frdMaxSplDb = 131;

  private close(): void {
    this.statusMessage = '';
    this.pendingDeleteSpeakerId = null;
    this.dispatchEvent(new CustomEvent('close-modal', { bubbles: true, composed: true }));
  }

  private selectTab(tab: LibraryModalTab): void {
    this.activeTab = tab;
    this.statusMessage = '';
    this.pendingDeleteSpeakerId = null;
  }

  private createFromSpecBuilder(): void {
    const d = this.specDraft;
    const spk = buildSpeakerFromSpec({
      name: d.name.trim() || 'Custom Spec Loudspeaker',
      manufacturer: d.manufacturer.trim() || 'Custom Spec',
      category: d.category,
      horizontalDispersionDeg: d.category === 'subwoofer' ? 360 : d.hDeg,
      verticalDispersionDeg: d.category === 'subwoofer' ? 360 : d.vDeg,
      low3dBHz: d.lowHz,
      high3dBHz: d.highHz,
      maxContinuousSpl1mDb: d.maxSplDb,
      lfPattern: d.lfPattern,
    });
    this.store.speakers.upsert(spk);
    this.dispatchEvent(
      new CustomEvent('wss-save-custom-speaker', {
        detail: { speaker: spk },
        bubbles: true,
        composed: true,
      }),
    );
    this.statusTone = 'success';
    this.statusMessage = `Added "${spk.name}" to Loudspeaker Library.`;
    this.expandedSpeakerId = null;
    this.activeTab = 'catalog';
  }

  private async handleFiles(files: FileList | null): Promise<void> {
    if (!files || files.length === 0) return;
    let importedCount = 0;
    const names: string[] = [];

    for (const file of Array.from(files)) {
      try {
        const buffer = await file.arrayBuffer();
        const parsedList = await importSpeakerArrayBuffer(file.name, buffer, {
          horizontalDispersionDeg: this.frdHDeg,
          verticalDispersionDeg: this.frdVDeg,
          maxContinuousSpl1mDb: this.frdMaxSplDb,
        });
        for (const spk of parsedList) {
          this.store.speakers.upsert(spk);
          this.dispatchEvent(
            new CustomEvent('wss-save-custom-speaker', {
              detail: { speaker: spk },
              bubbles: true,
              composed: true,
            }),
          );
          importedCount++;
          names.push(spk.name);
        }
      } catch (err) {
        this.statusTone = 'error';
        this.statusMessage = `Import error (${file.name}): ${
          err instanceof Error ? err.message : String(err)
        }`;
        return;
      }
    }

    if (importedCount > 0) {
      this.statusTone = 'success';
      this.statusMessage = `Imported ${importedCount} loudspeaker(s): ${names.join(', ')}`;
      this.expandedSpeakerId = null;
      this.activeTab = 'catalog';
    }
  }

  private exportSpeakerJson(spk: SpeakerDefinition): void {
    downloadTextFile(serializeSpeakerToJson(spk), `${spk.id}.wss-speaker.json`, 'application/json');
  }

  protected render() {
    if (!this.open || !this.store) return html``;
    const allSpeakers = this.store.speakers.getAll();

    return html`
      <sbus-modal
        .open=${this.open}
        modalTitle="Loudspeaker Library, Spec Builder & File Importer"
        maxWidth="700px"
        docRegion="speaker-library-modal"
        dialogTestId="speaker-library-modal"
        closeButtonTestId="btn-close-library-modal"
        focus-first-field
        @close-modal=${() => this.close()}
      >
        <div
          class="tabs"
          slot="subheader"
          role="tablist"
          focusgroup="tablist nomemory"
          aria-label="Loudspeaker library sections"
          @keydown=${(ev: KeyboardEvent) => {
            if (typeof HTMLElement !== 'undefined' && 'focusGroup' in HTMLElement.prototype) {
              return;
            }
            const order: readonly LibraryModalTab[] = ['catalog', 'spec-builder', 'import'];
            const idx = order.indexOf(this.activeTab);
            let next = -1;
            if (ev.key === 'ArrowRight') next = (idx + 1) % order.length;
            else if (ev.key === 'ArrowLeft') next = (idx - 1 + order.length) % order.length;
            else if (ev.key === 'Home') next = 0;
            else if (ev.key === 'End') next = order.length - 1;
            if (next < 0) return;
            ev.preventDefault();
            this.selectTab(order[next]);
            void this.updateComplete.then(() => {
              this.renderRoot.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
            });
          }}
        >
          <button
            type="button"
            role="tab"
            id="spk-lib-tab-catalog"
            class="tab-btn"
            data-testid="tab-catalog"
            aria-selected=${String(this.activeTab === 'catalog')}
            data-active=${String(this.activeTab === 'catalog')}
            ?focusgroupstart=${this.activeTab === 'catalog'}
            tabindex=${this.activeTab === 'catalog' ? '0' : '-1'}
            @click=${() => this.selectTab('catalog')}
          >
            Catalog (${allSpeakers.length})
          </button>
          <button
            type="button"
            role="tab"
            id="spk-lib-tab-spec-builder"
            class="tab-btn"
            data-testid="tab-spec-builder"
            aria-selected=${String(this.activeTab === 'spec-builder')}
            data-active=${String(this.activeTab === 'spec-builder')}
            ?focusgroupstart=${this.activeTab === 'spec-builder'}
            tabindex=${this.activeTab === 'spec-builder' ? '0' : '-1'}
            @click=${() => this.selectTab('spec-builder')}
          >
            Datasheet Spec Builder
          </button>
          <button
            type="button"
            role="tab"
            id="spk-lib-tab-import"
            class="tab-btn"
            data-testid="tab-import-file"
            aria-selected=${String(this.activeTab === 'import')}
            data-active=${String(this.activeTab === 'import')}
            ?focusgroupstart=${this.activeTab === 'import'}
            tabindex=${this.activeTab === 'import' ? '0' : '-1'}
            @click=${() => this.selectTab('import')}
          >
            Import .gll / .clf / .frd / .json
          </button>
        </div>

        <div class="body" role="tabpanel" aria-labelledby="spk-lib-tab-${this.activeTab}">
          ${
            this.statusMessage
              ? html`<div
                  class="status ${this.statusTone}"
                  role=${this.statusTone === 'error' ? 'alert' : 'status'}
                >
                  ${this.statusTone === 'error' ? '⚠ ' : '✓ '}${this.statusMessage}
                </div>`
              : ''
          }
          ${
            this.activeTab === 'catalog'
              ? renderCatalogTab({
                  allSpeakers,
                  expandedSpeakerId: this.expandedSpeakerId,
                  pendingDeleteSpeakerId: this.pendingDeleteSpeakerId,
                  onTogglePreview: (speakerId) => {
                    this.expandedSpeakerId =
                      this.expandedSpeakerId === speakerId ? null : speakerId;
                  },
                  onExportJson: (spk) => this.exportSpeakerJson(spk),
                  onRequestDeleteCustom: (speakerId) => {
                    this.pendingDeleteSpeakerId = speakerId;
                  },
                  onCancelDeleteCustom: () => {
                    this.pendingDeleteSpeakerId = null;
                  },
                  onDeleteCustom: (speakerId) => {
                    this.pendingDeleteSpeakerId = null;
                    this.store.speakers.remove(speakerId);
                    this.dispatchEvent(
                      new CustomEvent('wss-delete-custom-speaker', {
                        detail: { speakerId },
                        bubbles: true,
                        composed: true,
                      }),
                    );
                  },
                })
              : this.activeTab === 'spec-builder'
                ? renderSpecBuilderTab({
                    draft: this.specDraft,
                    onPatchDraft: (patch) => {
                      this.statusMessage = '';
                      this.specDraft = { ...this.specDraft, ...patch };
                    },
                    onCreate: () => this.createFromSpecBuilder(),
                  })
                : renderImportTab({
                    dragActive: this.dragActive,
                    frdHDeg: this.frdHDeg,
                    frdVDeg: this.frdVDeg,
                    onSetDragActive: (active) => {
                      this.dragActive = active;
                    },
                    onBrowseClick: () => {
                      const input = this.renderRoot.querySelector(
                        '#speaker-file-input',
                      ) as HTMLInputElement | null;
                      input?.click();
                    },
                    onFilesSelected: (files) => {
                      void this.handleFiles(files);
                    },
                    onPatchFallbackDispersion: (patch) => {
                      if (patch.frdHDeg !== undefined) this.frdHDeg = patch.frdHDeg;
                      if (patch.frdVDeg !== undefined) this.frdVDeg = patch.frdVDeg;
                    },
                  })
          }
        </div>
      </sbus-modal>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wss-speaker-library-modal': WssSpeakerLibraryModal;
  }
}
