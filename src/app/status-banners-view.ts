// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Lazy-loaded Lit render helper for read-only, embedded recovery, and SW/offline
 * `<sbus-status-banner>` bars above `<web-speaker-sim-app>`.
 */

import type { LazyElementController, ShellWindowController } from 'stagebus/ui/controllers';
import { html, nothing, type TemplateResult } from 'lit';
import type { WssLazyFeatureKey } from './lazy-features.js';
import type { WssSessionController } from './wss-session-controller.js';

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
                          Update now
                        </button>
                        <button
                          type="button"
                          class="sbus-btn wss-banner-btn"
                          data-testid="wss-embed-dismiss-update-btn"
                          aria-label="Dismiss update banner"
                          @click=${() => shellWindow.dismissServiceWorkerUpdate()}
                        >
                          Dismiss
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
