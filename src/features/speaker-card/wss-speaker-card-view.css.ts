// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Styles for `<wss-speaker-card-view>`.
 */

import { css } from 'lit';

/** Component-scoped stylesheet for `WssSpeakerCardView`. */
export const speakerCardViewStyles = css`
  :host {
    display: block;
    width: 100%;
    min-height: 100%;
    background: var(--_sbus-bg-app);
    color: var(--_sbus-text-primary);
    font-family: var(--_sbus-font-sans);
    font-size: 12px;
    box-sizing: border-box;
    padding: 10px;
  }

  *,
  *::before,
  *::after {
    box-sizing: border-box;
  }

  .card {
    background: var(--_sbus-bg-card);
    border: 1px solid var(--_sbus-border-card);
    border-radius: var(--_sbus-radius-lg, 6px);
    padding: 12px;
    box-shadow: var(--_sbus-shadow);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
  }

  .title-block {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }

  .title-row {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }

  .model-name {
    margin: 0;
    font-size: 14px;
    font-weight: 700;
    color: var(--_sbus-text-primary);
  }

  .manufacturer {
    font-size: 11.5px;
    color: var(--_sbus-text-muted);
  }

  .header-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .controls-row {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }

  .control-field {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 11px;
    color: var(--_sbus-text-secondary);
  }

  .metrics-row {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    font-variant-numeric: tabular-nums;
  }

  .plots-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
    gap: 10px;
  }

  .plot-box {
    background: var(--_sbus-bg-panel);
    border: 1px solid var(--_sbus-border-subtle);
    border-radius: var(--_sbus-radius-md, 4px);
    padding: 8px 10px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .plot-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }

  .plot-title {
    font-size: 11px;
    font-weight: 600;
    color: var(--_sbus-text-muted);
    margin: 0;
  }

  .fr-readout {
    font-family: var(--_sbus-font-mono, monospace);
    font-size: 10.5px;
    color: var(--_sbus-accent-bright);
    font-variant-numeric: tabular-nums;
  }

  .polar-legend {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    align-items: center;
    font-size: 10.5px;
    color: var(--_sbus-text-muted);
  }

  .legend-item {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }

  .legend-swatch {
    width: 16px;
    height: 2px;
    display: inline-block;
  }

  .legend-swatch-h {
    background: var(--_sbus-accent-bright);
  }

  .legend-swatch-v {
    border-top: 2px dashed var(--_sbus-warning);
    height: 0;
  }

  svg {
    width: 100%;
    max-height: 210px;
    height: auto;
    display: block;
    margin: 0 auto;
  }

  .fr-svg {
    cursor: crosshair;
  }

  .status-msg {
    padding: 7px 10px;
    border-radius: var(--_sbus-radius-md, 4px);
    font-size: 11.5px;
    border: 1px solid var(--_sbus-border-strong);
    background: var(--_sbus-bg-panel);
  }

  .status-msg.success {
    border-color: var(--_sbus-success);
    background: var(--_sbus-success-bg);
    color: var(--_sbus-success);
  }

  .status-msg.error {
    border-color: var(--_sbus-danger);
    background: var(--_sbus-danger-bg);
    color: var(--_sbus-danger-text);
  }

  .empty-state {
    padding: 18px 12px;
    text-align: center;
    color: var(--_sbus-text-muted);
    background: var(--_sbus-bg-panel);
    border: 1px dashed var(--_sbus-border-strong);
    border-radius: var(--_sbus-radius-md, 4px);
  }
`;
