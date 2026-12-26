// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Lazy-loaded embedded topbar document slot template and stylesheets
 * (`src/features/topbar/embed-topbar-view.ts`), bundling `stagebus/ui/embed-doc-switcher`
 * and `embed-topbar.css.ts` outside the standalone entry chunk.
 */

import {
  renderSbusEmbedDocSwitcher,
  sbusEmbedDocSwitcherCss,
} from 'stagebus/ui/embed-doc-switcher';
import { html, nothing, type TemplateResult } from 'lit';
import { wssEmbedTopbarStyles } from './embed-topbar.css.js';
import type { EmbeddedDocSlotProps } from './topbar-events.js';
import { renderWssAppMarkSvg } from './wss-icons.js';

/** Adopts embedded switcher and `@container topbar` stylesheets onto `shadowRoot` when supported. */
export function adoptEmbedTopbarStyles(root: ShadowRoot | null): void {
  if (!root || !Array.isArray(root.adoptedStyleSheets)) return;
  const sheets = [sbusEmbedDocSwitcherCss.styleSheet, wssEmbedTopbarStyles.styleSheet].filter(
    (sheet): sheet is CSSStyleSheet => Boolean(sheet),
  );
  const missing = sheets.filter((sheet) => !root.adoptedStyleSheets.includes(sheet));
  if (missing.length > 0) {
    root.adoptedStyleSheets = [...root.adoptedStyleSheets, ...missing];
  }
}

/** Renders the `?embed=1` left-hand document switcher or legacy brand+title pill. */
export function renderEmbeddedDocSlot(props: EmbeddedDocSlotProps): TemplateResult {
  if (props.siblingDocuments !== null && props.siblingDocuments !== undefined) {
    return html`
      <div class="wss-embed-doc-slot" data-embed-doc-slot="true">
        ${renderSbusEmbedDocSwitcher({
          documents: props.siblingDocuments,
          activeDocumentId: props.activeDocumentId ?? '',
          activeRevision: props.activeDocumentRevision ?? null,
          fallbackLabel: props.docTitle,
          canManageDocuments: Boolean(props.canManageDocuments),
          readOnly: props.readOnly,
          dirty: props.dirty,
          docNoun: 'Acoustic Sim',
          testIdPrefix: 'wss-embed-doc',
          popoverRoot: props.popoverRoot,
          onAction: (action, documentId) => props.onDocumentAction?.(action, documentId),
        })}
        ${
          !props.readOnly && props.dirty
            ? html`<span class="wss-edited-badge wss-embed-dirty-pill" title="Unsaved edits"
                >Unsaved</span
              >`
            : nothing
        }
      </div>
    `;
  }

  return html`
    <div class="wss-embed-doc-slot" data-embed-doc-slot="true">
      <div class="sbus-brand">
        <span class="sbus-brand-mark">${renderWssAppMarkSvg()}</span>
        <span class="wss-embed-doc-title" title=${props.docTitle}>${props.docTitle}</span>
      </div>
      ${
        props.readOnly
          ? html`<span class="wss-readonly-badge">View-Only</span>`
          : props.dirty
            ? html`<span class="wss-edited-badge" title="Unsaved edits">Unsaved</span>`
            : nothing
      }
    </div>
  `;
}
