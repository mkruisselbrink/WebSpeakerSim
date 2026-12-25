// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Start / Recent Projects landing picker (`<wss-start-picker>`) rendered on bare `/`
 * when no `?doc=<uuid>` or `?preset=<id>` session is active.
 */

import { LitElement, html, nothing, type TemplateResult } from 'lit';
import { property, state } from 'lit/decorators.js';
import 'stagebus/define/sbus-confirm-dialog';
import 'stagebus/define/sbus-status-banner';
import type { DraftSource, DraftSummary } from 'stagebus/session';
import { renderHelpQuestionSvg } from 'stagebus/ui/icons';
import type { WssDraftMeta } from '../../persistence/wss-project-codec.js';
import { wssStartPickerCss } from './wss-start-picker.css.js';

/** Preset metadata descriptor displayed by `<wss-start-picker>`. */
export interface StartPickerPresetItem {
  readonly id: string;
  readonly name: string;
  readonly summary: string;
}

/** Detail payload emitted with `wss-open-preset`. */
export interface OpenPresetDetail {
  readonly presetId: string;
}

/** Detail payload emitted with `wss-open-draft`, `wss-clone-draft`, or `wss-delete-draft`. */
export interface DraftActionDetail {
  readonly docId: string;
}

function formatUpdatedAt(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  return new Date(ms).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatSourceLabel(source: DraftSource): string {
  if (source === 'file') return 'File';
  if (source === 'template') return 'Preset';
  return 'Local';
}

function formatDraftCounts(meta: WssDraftMeta | undefined): string {
  if (!meta) return '';
  return `${meta.cabinetCount} tops · ${meta.subCount} subs · ${meta.surfaceCount} zones · ${meta.micCount} mics`;
}

/**
 * Bare `/` Start & Recent Projects picker displaying a pinned `"Reopen last project"` card
 * when local standalone drafts exist, recent IndexedDB drafts with live `Open in another tab`
 * indicators, starter venue presets, New Blank Venue, and Open `.wss-project.json…`.
 *
 * @fires wss-new-blank
 * @fires wss-open-file
 * @fires wss-open-preset
 * @fires wss-open-draft
 * @fires wss-clone-draft
 * @fires wss-delete-draft
 * @fires wss-open-help
 */
export class WspWssStartPicker extends LitElement {
  public static override styles = wssStartPickerCss;

  @property({ attribute: false })
  public recentDrafts: readonly DraftSummary<WssDraftMeta>[] = [];

  @property({ attribute: false })
  public presets: readonly StartPickerPresetItem[] = [];

  @property({ type: Boolean })
  public busy = false;

  @property({ attribute: false })
  public errorMessage: string | null = null;

  @state()
  private pendingDeleteDraft: DraftSummary<WssDraftMeta> | null = null;

  private emitSimple(name: 'wss-new-blank' | 'wss-open-file' | 'wss-open-help'): void {
    this.dispatchEvent(new CustomEvent(name, { bubbles: true, composed: true }));
  }

  private emitOpenPreset(presetId: string): void {
    this.dispatchEvent(
      new CustomEvent<OpenPresetDetail>('wss-open-preset', {
        detail: { presetId },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private emitDraftEvent(
    name: 'wss-open-draft' | 'wss-clone-draft' | 'wss-delete-draft',
    docId: string,
  ): void {
    this.dispatchEvent(
      new CustomEvent<DraftActionDetail>(name, {
        detail: { docId },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private renderStatusPills(draft: DraftSummary<WssDraftMeta>): TemplateResult {
    return html`
      <div class="wss-badge-row">
        ${
          draft.dirty
            ? html`<span
                class="wss-pill wss-pill-unsaved"
                title=${
                  draft.fileName
                    ? 'Autosaved locally in this browser; edits not yet saved back to file'
                    : 'Autosaved locally in this browser; export .wss-project.json to save a file'
                }
                >${draft.fileName ? 'Unsaved to File' : 'Local Draft'}</span
              >`
            : draft.fileName
              ? html`<span class="wss-pill wss-pill-saved">Saved</span>`
              : html`<span class="wss-pill">Local Draft</span>`
        }
        ${
          draft.openInOtherTab
            ? html`<span class="wss-pill wss-pill-live">Open in another tab</span>`
            : nothing
        }
      </div>
    `;
  }

  private renderReopenBanner(latestDraft: DraftSummary<WssDraftMeta>): TemplateResult {
    const counts = formatDraftCounts(latestDraft.metadata);
    return html`
      <section
        class="wss-reopen-card"
        data-testid="reopen-last-project-card"
        aria-label="Reopen last project"
      >
        <div class="wss-reopen-info">
          <span class="wss-reopen-eyebrow">Reopen last project</span>
          <h2 class="wss-reopen-title">${latestDraft.title || 'Untitled Venue'}</h2>
          ${this.renderStatusPills(latestDraft)}
          ${latestDraft.fileName ? html`<p class="wss-card-file">${latestDraft.fileName}</p>` : nothing}
          <p class="wss-card-meta">
            ${counts ? `${counts} · ` : ''}Updated ${formatUpdatedAt(latestDraft.updatedAt)}
          </p>
        </div>
        <button
          type="button"
          class="sbus-btn sbus-btn-primary wss-action-btn"
          data-testid="btn-reopen-last-project"
          ?disabled=${this.busy}
          @click=${() => this.emitDraftEvent('wss-open-draft', latestDraft.docId)}
        >
          Reopen Last Project
        </button>
      </section>
    `;
  }

  private renderDraftCard(draft: DraftSummary<WssDraftMeta>): TemplateResult {
    const deleteBlocked = Boolean(draft.openInOtherTab);
    const counts = formatDraftCounts(draft.metadata);
    const title = draft.title || 'Untitled Venue';

    return html`
      <article class="wss-card" data-draft-id=${draft.docId}>
        <div>
          <div class="wss-card-head">
            <h3 class="wss-card-title">${title}</h3>
            <span class="wss-pill wss-pill-spec">${formatSourceLabel(draft.source)}</span>
          </div>
          ${this.renderStatusPills(draft)}
          ${draft.fileName ? html`<p class="wss-card-file">${draft.fileName}</p>` : nothing}
          ${counts ? html`<p class="wss-card-meta">${counts}</p>` : nothing}
          <p class="wss-card-meta">Autosaved in browser · ${formatUpdatedAt(draft.updatedAt)}</p>
        </div>
        <div class="wss-card-footer">
          <div class="wss-card-footer-group">
            <button
              type="button"
              class="sbus-btn sbus-btn-primary wss-card-footer-btn"
              data-testid="btn-open-draft-${draft.docId}"
              ?disabled=${this.busy}
              @click=${() => this.emitDraftEvent('wss-open-draft', draft.docId)}
            >
              Open
            </button>
            <button
              type="button"
              class="sbus-btn wss-card-footer-btn"
              data-testid="btn-clone-draft-${draft.docId}"
              aria-label=${`Clone draft ${title}`}
              ?disabled=${this.busy}
              @click=${() => this.emitDraftEvent('wss-clone-draft', draft.docId)}
            >
              Clone
            </button>
          </div>
          <button
            type="button"
            class="sbus-btn sbus-btn-danger wss-card-footer-btn"
            data-testid="btn-delete-draft-${draft.docId}"
            aria-label=${`Delete draft ${title}`}
            title=${
              deleteBlocked
                ? 'Close the other tab before deleting this local draft'
                : 'Delete local browser draft'
            }
            ?disabled=${this.busy || deleteBlocked}
            @click=${() => {
              if (!deleteBlocked) this.pendingDeleteDraft = draft;
            }}
          >
            Delete
          </button>
        </div>
      </article>
    `;
  }

  private renderPresetCard(preset: StartPickerPresetItem, isDefault: boolean): TemplateResult {
    return html`
      <article class="wss-card" data-preset-id=${preset.id}>
        <div>
          <div class="wss-card-head">
            <h3 class="wss-card-title">${preset.name}</h3>
            <span class="wss-pill wss-pill-spec">${isDefault ? 'Default' : 'Preset'}</span>
          </div>
          <p class="wss-card-summary">${preset.summary}</p>
        </div>
        <div class="wss-card-footer">
          <button
            type="button"
            class="sbus-btn sbus-btn-primary wss-card-footer-btn"
            data-testid="btn-start-preset-${preset.id}"
            ?disabled=${this.busy}
            @click=${() => this.emitOpenPreset(preset.id)}
          >
            Start from Preset
          </button>
        </div>
      </article>
    `;
  }

  protected override render(): TemplateResult {
    const sortedDrafts = [...this.recentDrafts].sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt),
    );
    const latestDraft = sortedDrafts[0] ?? null;

    return html`
      <div class="wss-start-shell" data-testid="wss-start-picker">
        <header class="wss-start-hero">
          <div class="wss-start-brand">
            <div class="wss-start-mark" aria-hidden="true">WSS</div>
            <div>
              <h1 class="wss-start-title">WebSpeakerSim</h1>
              <p class="wss-start-subtitle">
                Offline-first 3D loudspeaker coverage prediction, subwoofer array design &amp; DSP
                time-alignment.
              </p>
            </div>
          </div>
          <div class="wss-start-actions">
            <button
              type="button"
              class="sbus-btn sbus-btn-primary wss-action-btn"
              data-testid="btn-start-new-blank"
              ?disabled=${this.busy}
              @click=${() => this.emitSimple('wss-new-blank')}
            >
              + New Blank Venue
            </button>
            <button
              type="button"
              class="sbus-btn wss-action-btn"
              data-testid="btn-start-open-file"
              ?disabled=${this.busy}
              @click=${() => this.emitSimple('wss-open-file')}
            >
              Open .wss-project.json…
            </button>
            <button
              type="button"
              class="sbus-btn wss-icon-action-btn"
              data-testid="btn-start-help"
              aria-label="Help and keyboard shortcuts"
              title="Help & Shortcuts"
              @click=${() => this.emitSimple('wss-open-help')}
            >
              ${renderHelpQuestionSvg()}
            </button>
          </div>
        </header>

        ${
          this.errorMessage
            ? html`<sbus-status-banner
                tone="danger"
                .message=${this.errorMessage}
              ></sbus-status-banner>`
            : nothing
        }
        ${latestDraft ? this.renderReopenBanner(latestDraft) : nothing}

        <section aria-labelledby="wss-recent-heading">
          <div class="wss-section-header">
            <h2 id="wss-recent-heading" class="wss-section-title">
              Recent Projects (${sortedDrafts.length})
            </h2>
            <span class="wss-section-hint">
              Edits autosave locally offline · Export .wss-project.json to share or back up
            </span>
          </div>
          ${
            sortedDrafts.length === 0
              ? html`
                  <div class="wss-empty-state">
                    No local drafts yet. Start from a demo venue preset below, create a blank venue,
                    or open a <code>.wss-project.json</code> file.
                  </div>
                `
              : html`
                  <div class="wss-card-grid" data-testid="recent-drafts-list">
                    ${sortedDrafts.map((d) => this.renderDraftCard(d))}
                  </div>
                `
          }
        </section>

        <section aria-labelledby="wss-presets-heading">
          <div class="wss-section-header">
            <h2 id="wss-presets-heading" class="wss-section-title">Demo Venue Presets</h2>
          </div>
          <div class="wss-card-grid" data-testid="demo-presets-list">
            ${this.presets.map((p, idx) => this.renderPresetCard(p, idx === 0))}
          </div>
        </section>

        <sbus-confirm-dialog
          .open=${this.pendingDeleteDraft !== null}
          .modalTitle=${'Delete Local Project Draft?'}
          .message=${
            this.pendingDeleteDraft
              ? `Permanently delete "${this.pendingDeleteDraft.title || 'Untitled Venue'}" from this browser?${this.pendingDeleteDraft.dirty ? ' This draft has unsaved local edits.' : ''}`
              : ''
          }
          confirm-label="Delete Draft"
          tone="danger"
          dialogTestId="wss-confirm-delete-draft"
          @sbus-confirm=${() => {
            const target = this.pendingDeleteDraft;
            this.pendingDeleteDraft = null;
            if (target) this.emitDraftEvent('wss-delete-draft', target.docId);
          }}
          @sbus-cancel=${() => {
            this.pendingDeleteDraft = null;
          }}
        ></sbus-confirm-dialog>
      </div>
    `;
  }
}

export { WspWssStartPicker as WssStartPicker };

if (typeof customElements !== 'undefined' && !customElements.get('wss-start-picker')) {
  customElements.define('wss-start-picker', WspWssStartPicker);
}

declare global {
  interface HTMLElementTagNameMap {
    'wss-start-picker': WspWssStartPicker;
  }
}
