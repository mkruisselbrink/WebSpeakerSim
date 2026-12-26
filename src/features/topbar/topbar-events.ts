// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Custom event map and typed dispatcher signatures emitted by `<wss-topbar>`.
 */

import type { EmbedDocumentActionType, HostDocumentDescriptor } from 'stagebus/embed/contracts';
import type { PopoverParentRootLike } from 'stagebus/ui/popover';
import type { TemplateResult } from 'lit';
import type { ViewportLayoutMode } from '../../domain/scene/project-types.js';

/** Props consumed by the lazy-loaded embedded document slot renderer. */
export interface EmbeddedDocSlotProps {
  readonly docTitle: string;
  readonly dirty: boolean;
  readonly readOnly: boolean;
  readonly siblingDocuments?: readonly HostDocumentDescriptor[] | null;
  readonly activeDocumentId?: string;
  readonly activeDocumentRevision?: number | null;
  readonly canManageDocuments?: boolean;
  readonly popoverRoot?: PopoverParentRootLike;
  readonly onDocumentAction?: (action: EmbedDocumentActionType, documentId?: string) => void;
}

/** Lazily loaded `stagebus/ui/embed-doc-switcher`, view template, and embedded topbar CSS module. */
export interface EmbedDocSwitcherModule {
  readonly adoptEmbedTopbarStyles: (root: ShadowRoot | null) => void;
  readonly renderEmbeddedDocSlot: (props: EmbeddedDocSlotProps) => TemplateResult;
}

/** Custom event payload map dispatched by `<wss-topbar>`. */
export interface WssTopbarEventMap {
  readonly 'open-start': undefined;
  readonly 'select-preset': { readonly presetId: string };
  readonly 'save-project-file': undefined;
  readonly 'save-as-copy': undefined;
  readonly 'export-project-json': undefined;
  readonly 'import-project-json': undefined;
  readonly 'embed-save': undefined;
  readonly 'embed-document-action': {
    readonly action: EmbedDocumentActionType;
    readonly documentId?: string;
  };
  readonly 'toggle-fullscreen': undefined;
  readonly 'open-speaker-library': undefined;
  readonly 'prefetch-speaker-library': undefined;
  readonly 'set-layout-mode': { readonly mode: ViewportLayoutMode };
  readonly 'toggle-chart-drawer': undefined;
  readonly 'prefetch-charts': undefined;
  readonly 'open-help': undefined;
}

/** Typed custom-event dispatcher passed from `<wss-topbar>` to view templates. */
export type TopbarEmitFn = <K extends keyof WssTopbarEventMap>(
  name: K,
  ...args: WssTopbarEventMap[K] extends undefined ? [] : [detail: WssTopbarEventMap[K]]
) => void;
