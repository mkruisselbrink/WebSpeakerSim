// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Lazy-loaded embedded-mode (`?embed=1`) styles for `<wss-topbar>`, including
 * `stagebus/ui/embed-doc-switcher` sizing tokens and `@container topbar` compaction tiers.
 */

import { css } from 'lit';

/** Embedded-only stylesheet adopted by `WssTopbar` in `?embed=1` Event Sim sessions. */
export const wssEmbedTopbarStyles = css`
  .wss-embed-doc-slot {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    min-width: 0;
    flex: 0 1 auto;
  }

  .wss-embed-doc-slot .sbus-brand {
    min-width: 0;
    flex: 0 1 auto;
    padding-inline-end: 0;
  }

  .wss-embed-doc-title {
    font-size: 12px;
    font-weight: 600;
    color: var(--_sbus-text-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-inline-size: 82px;
  }

  .sbus-topbar[data-embedded='true'] .sbus-topbar-zone {
    gap: 4px;
  }

  .sbus-topbar[data-embedded='true'] .sbus-topbar-spacer {
    flex: 1 1 6px;
    min-inline-size: 6px;
  }

  .sbus-topbar[data-embedded='true'] .sbus-embed-doc-switcher {
    --sbus-doc-ctl-height: 26px;
    --sbus-doc-ctl-font-size: 11px;
    --sbus-doc-ctl-padding: 0 7px;
    --sbus-doc-title-max-width: 96px;
    gap: 3px;
  }

  @media (pointer: coarse) {
    .sbus-topbar[data-embedded='true'] .sbus-embed-doc-switcher {
      --sbus-doc-ctl-height: 36px;
    }
  }

  @media (max-width: 900px) {
    .sbus-topbar[data-embedded='true'] {
      padding-inline-start: calc(env(safe-area-inset-left, 0px) + 4px);
      padding-inline-end: calc(env(safe-area-inset-right, 0px) + 4px);
    }
  }

  .sbus-topbar[data-embedded='true'] .sbus-embed-doc-icon-btn {
    min-width: 24px;
    padding: 0 6px;
  }

  .sbus-topbar[data-embedded='true'] .sbus-tb-pill {
    padding: 0 6px;
  }

  .sbus-topbar[data-embedded='true'] .wss-band-select {
    inline-size: 108px;
  }

  .sbus-topbar[data-embedded='true'] .wss-bounce-btn {
    inline-size: 28px;
  }

  .sbus-topbar[data-embedded='true'] .wss-bounce-btn span {
    display: none;
  }

  .sbus-topbar[data-embedded='true'] .wss-heatmap-btn {
    inline-size: 74px;
  }

  .sbus-topbar[data-embedded='true'] .sbus-lcd {
    gap: 5px;
    padding: 0 6px;
  }

  @container topbar (max-width: 1479px) {
    .sbus-topbar[data-embedded='true'] .sbus-embed-doc-switcher {
      --sbus-doc-title-max-width: 76px;
    }
    .sbus-topbar[data-embedded='true'] .sbus-topbar-zone {
      gap: 3px;
    }
    .sbus-topbar[data-embedded='true'] .sbus-topbar-spacer {
      flex: 1 1 4px;
      min-inline-size: 4px;
    }
    .sbus-topbar[data-embedded='true'] .sbus-tb-pill {
      padding: 0 5px;
    }
    .sbus-topbar[data-embedded='true'] .sbus-seg-btn {
      padding: 2px 4.5px;
    }
    .sbus-topbar[data-embedded='true'] .wss-band-select {
      inline-size: 94px;
    }
    .sbus-topbar[data-embedded='true'] .wss-heatmap-btn {
      inline-size: 64px;
    }
  }

  @container topbar (max-width: 1279px) {
    .sbus-topbar[data-embedded='true'] .sbus-embed-doc-switcher {
      --sbus-doc-title-max-width: 80px;
    }
    .sbus-topbar[data-embedded='true'] .wss-embed-doc-title {
      max-inline-size: 68px;
    }
    .sbus-topbar[data-embedded='true'] .sbus-hide-below-narrow {
      display: none;
    }
    .sbus-topbar[data-embedded='true'] [data-testid='btn-speaker-library'] span {
      display: none;
    }
  }

  @container topbar (max-width: 1159px) {
    .sbus-topbar[data-embedded='true'] .wss-embed-save-btn .wss-lbl-full {
      display: none;
    }
    .sbus-topbar[data-embedded='true'] .wss-embed-save-btn[data-short-label]::after {
      content: attr(data-short-label);
    }
  }

  @container topbar (max-width: 1079px) {
    .sbus-topbar[data-embedded='true'] .sbus-embed-doc-switcher {
      --sbus-doc-title-max-width: 80px;
    }
    .sbus-topbar[data-embedded='true'] .sbus-topbar-zone:first-child .sbus-segmented {
      display: none;
    }
    .sbus-topbar[data-embedded='true'] .wss-heatmap-btn {
      inline-size: 40px;
    }
    .sbus-topbar[data-embedded='true'] .wss-heatmap-btn .sbus-hide-below-medium {
      display: none;
    }
  }

  @container topbar (max-width: 1019px) {
    .sbus-topbar[data-embedded='true'] .sbus-embed-doc-switcher {
      --sbus-doc-title-max-width: 72px;
      --sbus-doc-ctl-padding: 0 5px;
    }
    .sbus-topbar[data-embedded='true'] .sbus-topbar-track,
    .sbus-topbar[data-embedded='true'] .sbus-topbar-zone {
      gap: 2px;
    }
    .sbus-topbar[data-embedded='true'] .sbus-topbar-spacer {
      flex: 1 1 2px;
      min-inline-size: 2px;
    }
    .sbus-topbar[data-embedded='true'] .wss-band-select {
      inline-size: 84px;
      min-inline-size: 72px;
      padding-inline-start: 6px;
      padding-inline-end: 18px;
      background-position: right 5px center;
      font-size: 10.5px;
    }
    .sbus-topbar[data-embedded='true'] .wss-lcd-mean {
      inline-size: 6.4ch;
      font-size: 10.5px;
    }
    .sbus-topbar[data-embedded='true'] .wss-embed-dirty-pill {
      display: none;
    }
  }

  @container topbar (max-width: 899px) {
    .sbus-topbar[data-embedded='true'] .sbus-embed-doc-switcher {
      --sbus-doc-title-max-width: 72px;
      --sbus-doc-ctl-padding: 0 5px;
    }
    .sbus-topbar[data-embedded='true'] .sbus-topbar-track,
    .sbus-topbar[data-embedded='true'] .sbus-topbar-zone {
      gap: 2px;
    }
    .sbus-topbar[data-embedded='true'] .sbus-topbar-spacer {
      flex: 1 1 2px;
      min-inline-size: 2px;
    }
    .sbus-topbar[data-embedded='true'] .sbus-topbar-zone:first-child .sbus-segmented {
      display: none;
    }
    .sbus-topbar[data-embedded='true'] .wss-embed-save-btn .wss-lbl-full {
      display: none;
    }
    .sbus-topbar[data-embedded='true'] .wss-embed-save-btn[data-short-label]::after {
      content: attr(data-short-label);
    }
    .sbus-topbar[data-embedded='true'] .sbus-tb-pill {
      padding: 0 5px;
      font-size: 10.5px;
    }
    .sbus-topbar[data-embedded='true'] .sbus-seg-btn {
      padding: 2px 4px;
      font-size: 10.5px;
    }
    .sbus-topbar[data-embedded='true'] .wss-band-select {
      inline-size: 84px;
      min-inline-size: 72px;
      padding-inline-start: 6px;
      padding-inline-end: 18px;
      background-position: right 5px center;
      font-size: 10.5px;
    }
    .sbus-topbar[data-embedded='true'] .sbus-lcd {
      padding: 0 5px;
      gap: 4px;
    }
    .sbus-topbar[data-embedded='true'] .wss-lcd-mean {
      inline-size: 6.4ch;
      font-size: 10.5px;
    }
  }

  @container topbar (max-width: 779px) {
    .sbus-topbar[data-embedded='true'] .sbus-topbar-track,
    .sbus-topbar[data-embedded='true'] .sbus-topbar-zone {
      gap: 1.5px;
    }
    .sbus-topbar[data-embedded='true'] .sbus-topbar-spacer {
      flex: 1 1 1px;
      min-inline-size: 1px;
    }
    .sbus-topbar[data-embedded='true'] .sbus-embed-doc-switcher {
      --sbus-doc-title-max-width: 56px;
      --sbus-doc-ctl-padding: 0 4px;
      --sbus-doc-ctl-font-size: 10px;
      gap: 1.5px;
    }
    .sbus-topbar[data-embedded='true'] .sbus-embed-doc-trigger {
      gap: 3px;
    }
    .sbus-topbar[data-embedded='true'] .sbus-embed-doc-icon-btn {
      min-width: 20px;
      padding: 0 4px;
    }
    .sbus-topbar[data-embedded='true'] .sbus-embed-doc-ro {
      padding: 0 3px;
      font-size: 9px;
    }
    .sbus-topbar[data-embedded='true'] .wss-embed-doc-slot {
      gap: 2px;
    }
    .sbus-topbar[data-embedded='true'] .sbus-tb-pill {
      padding: 0 3.5px;
      font-size: 10px;
      min-inline-size: 22px;
    }
    .sbus-topbar[data-embedded='true'] [data-testid='btn-export-project'],
    .sbus-topbar[data-embedded='true'] [data-testid='btn-import-project'] {
      padding: 0 3px;
    }
    .sbus-topbar[data-embedded='true'] .sbus-tb-icon-btn {
      padding: 0 3px;
    }
    .sbus-topbar[data-embedded='true'] .sbus-seg-btn {
      padding: 1px 2.5px;
      min-inline-size: 18px;
      font-size: 10px;
    }
    .sbus-topbar[data-embedded='true'] .wss-band-select {
      inline-size: 62px;
      min-inline-size: 56px;
      padding-inline-start: 4px;
      padding-inline-end: 14px;
      background-position: right 4px center;
      font-size: 10px;
    }
    .sbus-topbar[data-embedded='true'] .wss-bounce-btn {
      inline-size: 22px;
      padding: 0 3px;
    }
    .sbus-topbar[data-embedded='true'] .wss-heatmap-btn {
      inline-size: 29px;
      padding: 0 3px;
    }
    .sbus-topbar[data-embedded='true'] .sbus-lcd {
      padding: 0 3px;
      gap: 3px;
    }
    .sbus-topbar[data-embedded='true'] .sbus-lcd-k {
      font-size: 8.5px;
    }
    .sbus-topbar[data-embedded='true'] .wss-lcd-mean {
      inline-size: 5.2ch;
      font-size: 10px;
    }
    .sbus-topbar[data-embedded='true'] .wss-embed-dirty-pill {
      display: none;
    }
  }
`;
