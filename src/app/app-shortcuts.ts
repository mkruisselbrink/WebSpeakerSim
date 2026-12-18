// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Keyboard shortcut handler adapter mapping global shell key events to
 * store mutations, layout changes, and modal toggles.
 */

import { hasOpenPopover } from 'stagebus/ui/popover';
import { findGroundReflector } from '../domain/scene/ground-reflector.js';
import type { ViewportLayoutMode } from '../domain/scene/project-types.js';
import { dispatchAppShortcut } from '../shared/keyboard-shortcuts.js';
import type { ProjectStore } from '../state/project-store.js';

/** Actions wired by `<web-speaker-sim-app>` into `dispatchAppShortcut`. */
export interface AppShortcutTargets {
  readonly store: ProjectStore;
  readonly renderRoot: HTMLElement | DocumentFragment;
  readonly onSave: () => void;
  readonly onSetLayoutMode: (mode: ViewportLayoutMode) => void;
  readonly onOpenSpeakerLibrary: () => void;
  readonly onToggleHelp: () => void;
  readonly onCloseTopModal: () => boolean;
}

/** Dispatches global keyboard shortcuts for `<web-speaker-sim-app>`. */
export function handleAppShortcutKeyDown(ev: KeyboardEvent, targets: AppShortcutTargets): void {
  dispatchAppShortcut(ev, {
    undo: () => targets.store.undo(),
    redo: () => targets.store.redo(),
    save: targets.onSave,
    addPointSource: () => targets.store.entities.addPointSource(),
    addSubArray: () => targets.store.entities.addSubArray(),
    addVirtualMic: () => targets.store.entities.addVirtualMic(),
    toggleGroundReflection: () => {
      const g = findGroundReflector(targets.store.scene);
      targets.store.venue.setGroundReflection(!(g?.enabled ?? false));
    },
    setLayoutMode: targets.onSetLayoutMode,
    openSpeakerLibrary: targets.onOpenSpeakerLibrary,
    openHelp: targets.onToggleHelp,
    onEscape: () => {
      if (hasOpenPopover(targets.renderRoot)) return;
      if (!targets.onCloseTopModal()) {
        targets.store.view.setSelection(null);
      }
    },
  });
}
