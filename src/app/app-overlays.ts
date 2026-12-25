// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Pure Lit render functions for `<web-speaker-sim-app>` overlays, banners,
 * `<wss-start-picker>`, `<wss-speaker-card-view>`, `<sbus-session-conflict-dialog>`,
 * lazy modals, and `<sbus-toast>`.
 */

import type {
  LazyElementController,
  LazyFallbackRenderOptions,
  ShellWindowController,
  ToastController,
} from 'stagebus/ui/controllers';
import type { SessionConflictResolveDetail } from 'stagebus/ui/session-conflict-dialog';
import { html, nothing, type TemplateResult } from 'lit';
import type { SpeakerDefinition } from '../domain/speaker/speaker-schema.js';
import type { DraftActionDetail, OpenPresetDetail } from '../features/start/wss-start-picker.js';
import { DEMO_VENUE_PRESETS } from '../presets/preset-index.js';
import type * as HelpContentModule from '../shared/help-content.js';
import type { WssLazyFeatureKey } from './lazy-features.js';
import type { WssSessionController } from './wss-session-controller.js';

/** Inputs required by {@link renderAppOverlaysAndModals}. */
export interface AppOverlaysRenderContext {
  readonly sessionCtrl: WssSessionController;
  readonly lazy: LazyElementController<WssLazyFeatureKey>;
  readonly shellWindow: ShellWindowController;
  readonly toast: ToastController;
  readonly speakerLibraryOpen: boolean;
  readonly helpModalOpen: boolean;
  readonly helpContent: typeof HelpContentModule | null;
  readonly onOpenHelp: () => void;
  readonly onCloseSpeakerLibrary: () => void;
  readonly onCloseHelp: () => void;
  readonly buildFallbackOptions: (
    key: WssLazyFeatureKey,
    testId: string,
  ) => LazyFallbackRenderOptions;
}

function formatRecoveryTimestamp(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function renderLazyModalFallback(
  lazy: LazyElementController<WssLazyFeatureKey>,
  key: WssLazyFeatureKey,
  testId: string,
  options: LazyFallbackRenderOptions,
  onClose: () => void,
): TemplateResult {
  return html`
    <div class="lazy-modal-fallback-backdrop">
      <div class="lazy-modal-fallback-card">
        ${lazy.renderFallback(key, options)}
        <div class="lazy-modal-fallback-actions">
          <button type="button" class="sbus-btn" @click=${onClose}>Close</button>
        </div>
      </div>
    </div>
  `;
}

/** Renders the connecting/error card while `?embed=1` Event Sim awaits host `init`. */
export function renderEmbeddedPendingView(sessionCtrl: WssSessionController): TemplateResult {
  const embed = sessionCtrl.embedCtrl;
  const message = sessionCtrl.runtimeError
    ? `Unable to initialize acoustic simulation: ${sessionCtrl.runtimeError}`
    : embed?.originRejected
      ? `Embedding rejected for untrusted host origin: ${embed.originRejected}`
      : embed?.initError
        ? `Unable to load acoustic simulation: ${embed.initError}`
        : 'Connecting to StageManifest…';

  return html`
    <main class="wss-embed-pending" data-testid="wss-embed-pending">
      <div class="wss-embed-pending-card" data-testid="wss-embed-pending-card">
        <span>${message}</span>
      </div>
    </main>
  `;
}

/** Renders read-only, embedded recovery, and SW/offline status banners above the workspace. */
export function renderStatusBanners(
  sessionCtrl: WssSessionController,
  shellWindow: ShellWindowController,
  lazy: LazyElementController<WssLazyFeatureKey>,
): TemplateResult | typeof nothing {
  const snap = sessionCtrl.snapshot;
  const embedded = sessionCtrl.isEmbedded;
  const embed = sessionCtrl.embedCtrl;
  const readOnly = sessionCtrl.hasActiveDocument && sessionCtrl.isReadOnly;
  const showReadOnly = readOnly && !sessionCtrl.isSpeakerCardView;
  const showRecovery =
    embedded && !sessionCtrl.isSpeakerCardView && Boolean(embed?.hasRecoveryDraft);
  const updateMsg = embedded ? shellWindow.updateOrOfflineMessage : null;
  if ((!showReadOnly && !showRecovery && !updateMsg) || !lazy.isReady('status-banner')) {
    return nothing;
  }

  const recTime = formatRecoveryTimestamp(embed?.recoveryDraftTimestamp ?? null);
  const recTitle = embed?.recoveryDraftTitle?.trim();
  const recDetails = [recTime ? `from ${recTime}` : '', recTitle ? `· "${recTitle}"` : '']
    .filter(Boolean)
    .join(' ');
  const recoveryMessage = recDetails
    ? `Unsaved local draft ${recDetails}. Saved revision is currently displayed.`
    : 'Unsaved local draft found. Saved revision is currently displayed.';

  const swTone = shellWindow.preloadErrorOffline ? 'danger' : 'info';

  return html`
    <sbus-status-banner
      data-testid="wss-readonly-banner"
      .open=${showReadOnly}
      .tone=${'warning'}
      .message=${
        embedded
          ? 'View-only mode: edits are disabled for this acoustic simulation.'
          : snap.readOnlyReason === 'taken_over'
            ? 'Editing moved to another tab (your latest edits were autosaved first). This tab is now Read-Only.'
            : 'Read-only session: edits and autosave are disabled in this tab.'
      }
    >
      ${
        embedded
          ? nothing
          : html`
              <div slot="actions" class="wss-banner-actions">
                <button
                  type="button"
                  class="sbus-btn sbus-btn-warning wss-banner-btn"
                  data-testid="btn-readonly-takeover"
                  @click=${() => void sessionCtrl.takeOver()}
                >
                  Take Over Here
                </button>
                <button
                  type="button"
                  class="sbus-btn wss-banner-btn"
                  data-testid="btn-readonly-copy"
                  @click=${() => void sessionCtrl.openAsCopy()}
                >
                  Open as Copy
                </button>
              </div>
            `
      }
    </sbus-status-banner>

    <sbus-status-banner
      data-testid="wss-embed-recovery-banner"
      .open=${showRecovery}
      .tone=${'warning'}
      .message=${recoveryMessage}
    >
      <div slot="actions" class="wss-banner-actions">
        <button
          type="button"
          class="sbus-btn sbus-btn-warning wss-banner-btn"
          data-testid="wss-restore-recovery-btn"
          @click=${() => void embed?.restoreRecoveryDraft()}
        >
          Restore Unsaved Draft
        </button>
        <button
          type="button"
          class="sbus-btn wss-banner-btn"
          data-testid="wss-discard-recovery-btn"
          @click=${() => void embed?.discardRecoveryDraft()}
        >
          Discard Draft
        </button>
      </div>
    </sbus-status-banner>

    ${
      updateMsg
        ? html`
            <sbus-status-banner
              data-testid="wss-embed-sw-banner"
              .open=${true}
              .tone=${swTone}
              .message=${updateMsg}
            >
              ${
                shellWindow.swUpdateReady
                  ? html`
                      <div slot="actions" class="wss-banner-actions">
                        <button
                          type="button"
                          class="sbus-btn wss-banner-btn"
                          @click=${() => shellWindow.applyServiceWorkerUpdate()}
                        >
                          Reload to Update
                        </button>
                      </div>
                    `
                  : nothing
              }
            </sbus-status-banner>
          `
        : nothing
    }
  `;
}

/** Renders the bare `/` `<wss-start-picker>` view with lazy load/fallback handling. */
export function renderStartPickerView(ctx: AppOverlaysRenderContext): TemplateResult {
  const { sessionCtrl, lazy, onOpenHelp } = ctx;
  return html`
    <main class="wss-start-host">
      ${
        lazy.isReady('start-picker')
          ? html`
              <wss-start-picker
                .recentDrafts=${sessionCtrl.recentDrafts}
                .presets=${DEMO_VENUE_PRESETS}
                .busy=${sessionCtrl.busy}
                .errorMessage=${sessionCtrl.errorMessage}
                @wss-new-blank=${() => void sessionCtrl.newBlank()}
                @wss-open-file=${() => void sessionCtrl.openFile()}
                @wss-open-preset=${(ev: CustomEvent<OpenPresetDetail>) =>
                  void sessionCtrl.openPreset(ev.detail.presetId)}
                @wss-open-draft=${(ev: CustomEvent<DraftActionDetail>) =>
                  void sessionCtrl.openDraft(ev.detail.docId)}
                @wss-clone-draft=${(ev: CustomEvent<DraftActionDetail>) =>
                  void sessionCtrl.cloneDraft(ev.detail.docId)}
                @wss-delete-draft=${(ev: CustomEvent<DraftActionDetail>) =>
                  void sessionCtrl.deleteDraft(ev.detail.docId)}
                @wss-open-help=${() => onOpenHelp()}
              ></wss-start-picker>
            `
          : lazy.hasError('start-picker')
            ? lazy.renderFallback(
                'start-picker',
                ctx.buildFallbackOptions('start-picker', 'start-picker-error'),
              )
            : html`<div class="wss-embed-pending" data-testid="start-picker-loading">
                Loading Start Picker…
              </div>`
      }
    </main>
  `;
}

/** Renders the `?embed=1&view=speaker-card` model acoustics view. */
export function renderSpeakerCardView(ctx: AppOverlaysRenderContext): TemplateResult {
  const { sessionCtrl, lazy } = ctx;
  const embed = sessionCtrl.embedCtrl;
  return html`
    <main class="wss-speaker-card-host">
      ${
        lazy.isReady('speaker-card')
          ? html`
              <wss-speaker-card-view
                .embedCtrl=${embed}
                .modelContext=${embed?.modelContext ?? null}
                .theme=${embed?.theme ?? 'dark'}
                .initError=${sessionCtrl.runtimeError ?? embed?.initError ?? null}
                .originRejected=${embed?.originRejected ?? null}
              ></wss-speaker-card-view>
            `
          : lazy.hasError('speaker-card')
            ? lazy.renderFallback(
                'speaker-card',
                ctx.buildFallbackOptions('speaker-card', 'speaker-card-error'),
              )
            : html`<div class="wss-embed-pending" data-testid="speaker-card-loading">
                Loading Speaker Card…
              </div>`
      }
    </main>
  `;
}

/** Renders global conflict dialog, speaker library, help modal, and toast banner. */
export function renderAppOverlaysAndModals(ctx: AppOverlaysRenderContext): TemplateResult {
  const { sessionCtrl, lazy, shellWindow, toast } = ctx;
  const snap = sessionCtrl.snapshot;
  const hasConflict =
    !sessionCtrl.isEmbedded && snap.status === 'conflict' && snap.conflict !== null;
  const help = ctx.helpContent;

  return html`
    ${
      hasConflict && lazy.hasError('conflict-dialog')
        ? renderLazyModalFallback(
            lazy,
            'conflict-dialog',
            'conflict-dialog-error',
            ctx.buildFallbackOptions('conflict-dialog', 'conflict-dialog-error'),
            () => void sessionCtrl.resolveConflict('back_to_start'),
          )
        : lazy.isReady('conflict-dialog')
          ? html`
              <sbus-session-conflict-dialog
                entity-label="speaker project"
                dialogTestId="wss-conflict-dialog"
                .open=${hasConflict}
                .conflict=${snap.conflict}
                @sbus-conflict-resolve=${(ev: CustomEvent<SessionConflictResolveDetail>) =>
                  void sessionCtrl.resolveConflict(ev.detail.action)}
              ></sbus-session-conflict-dialog>
            `
          : nothing
    }
    ${
      ctx.speakerLibraryOpen && lazy.hasError('speaker-library')
        ? renderLazyModalFallback(
            lazy,
            'speaker-library',
            'speaker-library-error',
            ctx.buildFallbackOptions('speaker-library', 'speaker-library-error'),
            ctx.onCloseSpeakerLibrary,
          )
        : lazy.isReady('speaker-library')
          ? html`
              <wss-speaker-library-modal
                .open=${ctx.speakerLibraryOpen}
                .store=${sessionCtrl.store}
                @wss-save-custom-speaker=${(
                  ev: CustomEvent<{ readonly speaker: SpeakerDefinition }>,
                ) => sessionCtrl.saveCustomSpeaker(ev.detail.speaker)}
                @wss-delete-custom-speaker=${(ev: CustomEvent<{ readonly speakerId: string }>) =>
                  sessionCtrl.deleteCustomSpeaker(ev.detail.speakerId)}
                @close-modal=${ctx.onCloseSpeakerLibrary}
              ></wss-speaker-library-modal>
            `
          : nothing
    }
    ${
      ctx.helpModalOpen && lazy.hasError('help-modal')
        ? renderLazyModalFallback(
            lazy,
            'help-modal',
            'help-modal-error',
            ctx.buildFallbackOptions('help-modal', 'help-modal-error'),
            ctx.onCloseHelp,
          )
        : lazy.isReady('help-modal')
          ? html`
              <sbus-help-modal
                .open=${ctx.helpModalOpen}
                .updateReady=${shellWindow.swUpdateReady}
                appName="WebSpeakerSim"
                .appSummary=${help?.WSS_HELP_SUMMARY ?? ''}
                .resources=${help?.WSS_HELP_RESOURCES ?? []}
                .shortcuts=${help?.WSS_HELP_SHORTCUTS ?? []}
                .footerNote=${help?.WSS_HELP_FOOTER_NOTE ?? ''}
                .attribution=${help?.WSS_HELP_ATTRIBUTION ?? ''}
                .repoUrl=${help?.WSS_GITHUB_REPO_URL ?? ''}
                dialogTestId="help-modal"
                @apply-app-update=${() => shellWindow.applyServiceWorkerUpdate()}
                @close-modal=${ctx.onCloseHelp}
              ></sbus-help-modal>
            `
          : nothing
    }

    <sbus-toast
      data-testid="toast-banner"
      .message=${toast.message}
      .variant=${toast.variant}
      .seq=${toast.seq}
      .durationMs=${3200}
      @dismiss-toast=${() => toast.clear()}
    ></sbus-toast>
  `;
}
