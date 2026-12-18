// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Styles for `<wss-chart-panel>`.
 */

import { css } from 'lit';

/** Component-scoped stylesheet for `WssChartPanel`. */
export const chartPanelStyles = css`
  .chart-header {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 3px;
    min-height: 29px;
    height: auto;
    padding: 4px 10px 5px;
    font-size: 11px;
    overflow-x: visible;
  }

  .header-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    flex-wrap: wrap;
    min-width: 0;
  }

  .header-left {
    display: flex;
    align-items: center;
    gap: 4px;
    flex-wrap: wrap;
    flex: 1 1 auto;
    min-width: 0;
  }

  .span-group {
    display: inline-flex;
    align-items: center;
    flex-shrink: 0;
  }

  .tab-group {
    display: flex;
    align-items: center;
    gap: 4px;
    flex-shrink: 0;
    flex-wrap: wrap;
  }

  .tab-btn {
    padding: 2px 8px;
    font-size: 10.5px;
  }

  .span-select {
    padding: 1px 22px 1px 6px;
    background-position: right 6px center;
    font-size: 10.5px;
    margin-left: 4px;
  }

  .span-label {
    color: var(--sbus-text-muted, #94a3b8);
    font-size: 10px;
    margin-left: 6px;
  }

  .legend-bar {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 4px 12px;
    font-size: 10px;
    color: var(--sbus-text-secondary, #cbd5e1);
    font-family: var(--sbus-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
    min-width: 0;
    line-height: 1.35;
  }

  .legend-item {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    white-space: nowrap;
  }

  .legend-item-muted {
    color: var(--sbus-text-muted, #94a3b8);
  }

  .legend-swatch {
    display: inline-block;
    width: 9px;
    height: 9px;
    border-radius: 2px;
    flex-shrink: 0;
  }

  .legend-swatch-good {
    background: #22c55e;
  }

  .legend-swatch-accent {
    background: #38bdf8;
  }

  .dot-inverted {
    background: #ef4444;
  }

  .legend-dash {
    display: inline-block;
    width: 12px;
    height: 0;
    border-top: 2px dashed #facc15;
    flex-shrink: 0;
  }

  .legend-line-solid {
    display: inline-block;
    width: 12px;
    height: 0;
    border-top: 2px solid var(--sbus-text-secondary, #cbd5e1);
    flex-shrink: 0;
  }

  .legend-line-dashed {
    display: inline-block;
    width: 12px;
    height: 0;
    border-top: 1.5px dashed var(--sbus-text-muted, #94a3b8);
    flex-shrink: 0;
  }

  .legend-sep {
    color: var(--sbus-border-strong, #334155);
  }
`;
