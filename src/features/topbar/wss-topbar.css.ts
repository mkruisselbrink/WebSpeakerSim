// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Styles for `<wss-topbar>`.
 */

import { css } from 'lit';

/** Component-scoped stylesheet for `WssTopbar`. */
export const wssTopbarStyles = css`
  :host {
    display: block;
    width: 100%;
    min-width: 0;
    flex-shrink: 0;
  }

  *,
  *::before,
  *::after {
    box-sizing: border-box;
  }

  .sbus-topbar-zone {
    gap: 4px;
  }

  .sbus-topbar-spacer {
    flex: 1 1 6px;
    min-inline-size: 6px;
  }

  .sbus-seg-btn {
    padding: 2px 6px;
  }

  .wss-scene-pill {
    flex: 0 1 auto;
    min-inline-size: 72px;
    max-inline-size: 164px;
    overflow: hidden;
  }

  .wss-edited-badge {
    font-size: 9.5px;
    font-weight: 600;
    color: var(--_sbus-warning, #fbbf24);
    background: rgba(245, 158, 11, 0.14);
    border: 1px solid rgba(245, 158, 11, 0.35);
    border-radius: 3px;
    padding: 0 4px;
    line-height: 1.4;
    flex-shrink: 0;
  }

  .wss-readonly-badge {
    font-size: 9.5px;
    font-weight: 600;
    color: var(--_sbus-info, #38bdf8);
    background: rgba(56, 189, 248, 0.14);
    border: 1px solid rgba(56, 189, 248, 0.38);
    border-radius: 3px;
    padding: 0 4px;
    line-height: 1.4;
    flex-shrink: 0;
  }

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

  .sbus-topbar[data-embedded='true'] .sbus-tb-pill {
    padding: 0 6px;
  }

  .sbus-topbar[data-embedded='true'] .wss-band-select {
    inline-size: 118px;
  }

  .sbus-topbar[data-embedded='true'] .wss-bounce-btn {
    inline-size: 28px;
  }

  .sbus-topbar[data-embedded='true'] .wss-bounce-btn span {
    display: none;
  }

  .sbus-topbar[data-embedded='true'] .wss-heatmap-btn {
    inline-size: 80px;
  }

  .wss-band-select {
    flex: 0 1 auto;
    min-inline-size: 84px;
    inline-size: 140px;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    padding-inline-end: 22px;
  }

  .wss-bounce-btn {
    inline-size: 58px;
  }

  .wss-heatmap-btn {
    inline-size: 90px;
  }

  .wss-popover-section-label {
    font-size: 10px;
    font-weight: 600;
    letter-spacing: 0.03em;
    color: var(--_sbus-text-muted, #94a3b8);
    margin-top: 2px;
  }

  .wss-lcd-unit-preserve {
    text-transform: none;
  }

  .sbus-lcd {
    gap: 6px;
    padding: 0 7px;
  }

  .wss-lcd-mean {
    inline-size: 7.4ch;
    color: var(--_sbus-accent-bright, #38bdf8);
  }

  .wss-lcd-homog {
    inline-size: 3.6ch;
  }

  .wss-lcd-stagerej {
    inline-size: 7.4ch;
  }

  .sbus-lcd-v.warn {
    color: var(--_sbus-danger-text, #f87171);
  }

  .wss-palette-swatch {
    inline-size: 11px;
    block-size: 11px;
    border-radius: 2.5px;
    border: 1px solid rgba(255, 255, 255, 0.22);
    flex-shrink: 0;
  }

  .wss-palette-swatch[data-palette='turbo'] {
    background: linear-gradient(90deg, #3b82f6 0%, #10b981 48%, #ef4444 100%);
  }

  .wss-palette-swatch[data-palette='inferno'] {
    background: linear-gradient(90deg, #311068 0%, #dc2626 52%, #fde047 100%);
  }

  .wss-palette-swatch[data-palette='viridis'] {
    background: linear-gradient(90deg, #440154 0%, #21918c 50%, #fde725 100%);
  }

  .wss-popover-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding-top: 6px;
    border-top: 1px solid var(--_sbus-border-subtle, #1e293b);
  }

  .wss-sim-time {
    font-family: var(--_sbus-font-mono, monospace);
    font-variant-numeric: tabular-nums;
    font-size: 10.5px;
    color: var(--_sbus-text-muted, #94a3b8);
  }

  .wss-session-line {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
  }

  .wss-offline-pill {
    font-family: var(--_sbus-font-sans, system-ui, sans-serif);
    font-size: 9.5px;
    font-weight: 600;
    color: var(--_sbus-warning, #fbbf24);
    background: rgba(245, 158, 11, 0.14);
    border: 1px solid rgba(245, 158, 11, 0.38);
    border-radius: 3px;
    padding: 0 5px;
    line-height: 1.45;
    white-space: nowrap;
    flex-shrink: 0;
  }

  .sbus-tb-pill.sbus-tb-primary {
    background: rgba(208, 140, 84, 0.22);
    border-color: var(--_sbus-accent-bright, #d08c54);
    color: var(--_sbus-text-on-accent, #f2d3b6);
  }

  @media (hover: hover) {
    .sbus-tb-pill.sbus-tb-primary:hover:not(:disabled) {
      background: rgba(208, 140, 84, 0.34);
    }
  }

  @container topbar (max-width: 1379px) {
    .wss-scene-pill {
      max-inline-size: 144px;
    }
    .wss-band-select {
      inline-size: 138px;
    }
  }

  @container topbar (max-width: 1279px) {
    .sbus-topbar[data-embedded='true'] .sbus-topbar-zone {
      gap: 3px;
    }
    .sbus-topbar[data-embedded='true'] .sbus-seg-btn {
      padding: 2px 5px;
    }
    .sbus-topbar[data-embedded='true'] .wss-embed-doc-title {
      max-inline-size: 68px;
    }
    .sbus-topbar[data-embedded='true'] .wss-band-select {
      inline-size: 102px;
    }
    .sbus-topbar[data-embedded='true'] .sbus-hide-below-narrow {
      display: none;
    }
    .sbus-topbar[data-embedded='true'] [data-testid='btn-speaker-library'] span {
      display: none;
    }
  }

  @container topbar (max-width: 1219px) {
    .wss-scene-pill {
      max-inline-size: 136px;
    }
    .wss-band-select {
      inline-size: 128px;
    }
  }

  @container topbar (max-width: 1079px) {
    .sbus-topbar[data-embedded='true'] .wss-heatmap-btn {
      inline-size: 40px;
    }
    .sbus-topbar[data-embedded='true'] .wss-heatmap-btn .sbus-hide-below-medium {
      display: none;
    }
  }

  @container topbar (max-width: 1019px) {
    .wss-scene-pill {
      max-inline-size: 118px;
    }
    .wss-band-select {
      inline-size: 136px;
    }
    .wss-bounce-btn {
      inline-size: 30px;
    }
    .wss-heatmap-btn {
      inline-size: 40px;
    }
  }

  @container topbar (max-width: 779px) {
    .wss-scene-pill {
      max-inline-size: 92px;
    }
    .wss-band-select {
      inline-size: 96px;
    }
  }
`;
