// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Application shell layout styles composing `stagebus/ui` design tokens, controls, and panels.
 */

import { sbusControlsCss, sbusPanelsCss, sbusTokensCss } from 'stagebus/ui';
import { css } from 'lit';

/** Lit CSS stylesheet array for `<web-speaker-sim-app>` workspace and inspector layout. */
export const appShellStyles = [
  sbusTokensCss,
  sbusControlsCss,
  sbusPanelsCss,
  css`
    :host {
      display: flex;
      flex-direction: column;
      width: 100%;
      height: 100vh;
      height: 100dvh;
      overflow: hidden;
      background: var(--_sbus-bg-app);
      color: var(--_sbus-text-primary);
      font-family: var(--_sbus-font-sans);
      font-size: 12px;
      box-sizing: border-box;
      --sbus-toast-right: 356px;
    }

    sbus-toast {
      inset: 88px var(--sbus-toast-right, 356px) auto auto;
      --sbus-bg-header: #0f172a;
      --sbus-danger-bg: #2a1215;
      --sbus-success-bg: #0c261a;
    }

    *,
    *::before,
    *::after {
      box-sizing: border-box;
    }

    /* --- Main Workspace Split --- */
    .workspace {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 340px;
      flex: 1;
      min-height: 0;
      overflow: hidden;
    }

    @media (max-width: 980px) {
      .workspace {
        grid-template-columns: minmax(0, 1fr) 290px;
      }
    }

    .center-column {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 6px;
      min-width: 0;
      min-height: 0;
      overflow: hidden;
    }

    .viewports-grid {
      display: grid;
      gap: 6px;
      flex: 1;
      min-height: 0;
    }

    .viewports-grid[data-layout='split'] {
      grid-template-columns: 1fr 1fr;
    }

    .viewports-grid[data-layout='plan'],
    .viewports-grid[data-layout='section'] {
      grid-template-columns: 1fr;
    }

    .chart-drawer {
      height: 225px;
      min-height: 170px;
      flex-shrink: 0;
    }

    /* --- Right Dock (Scene Tree + Inspector) --- */
    .right-dock {
      display: flex;
      flex-direction: column;
      background: var(--_sbus-bg-panel);
      border-left: 1px solid var(--_sbus-border-subtle);
      min-height: 0;
      overflow: hidden;
    }

    .scene-sidebar {
      flex: 0 0 42%;
      min-height: 180px;
      max-height: 46%;
      overflow-y: auto;
      scrollbar-width: thin;
      border-bottom: 1px solid var(--_sbus-border-subtle);
      padding: 6px 8px;
    }

    .scene-sidebar .sbus-btn.sbus-tree-toggle-btn {
      min-inline-size: 64px;
      justify-content: center;
    }

    .scene-sidebar .sbus-badge {
      text-transform: none;
    }

    .inspector-pane {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      scrollbar-width: thin;
      scroll-padding-top: 38px;
      scroll-padding-bottom: 24px;
      padding: 8px 10px 24px;
    }

    .inspector-pane .sbus-insp-header {
      position: sticky;
      top: -8px;
      z-index: 2;
      background: var(--_sbus-bg-panel);
      border-bottom: 1px solid var(--_sbus-border-subtle);
      padding-top: 6px;
      padding-bottom: 6px;
      margin-top: -6px;
    }

    .inspector-pane .sbus-mini-field {
      gap: 4px;
    }

    .inspector-pane input[type='number']::-webkit-inner-spin-button,
    .inspector-pane input[type='number']::-webkit-outer-spin-button {
      -webkit-appearance: none;
      margin: 0;
    }

    .inspector-pane input[type='number'] {
      appearance: textfield;
      -moz-appearance: textfield;
    }

    /* --- Compact 2-Column Horizontal Inspector Field Rows & Schedule Table --- */
    .field-row {
      display: grid;
      grid-template-columns: 96px minmax(0, 1fr);
      align-items: center;
      gap: 6px;
      margin-bottom: 5px;
    }

    .field-row:last-child {
      margin-bottom: 0;
    }

    .field-row input,
    .field-row select {
      min-width: 0;
      width: 100%;
    }

    .inspector-pane select {
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
      padding-inline-end: 24px;
    }

    .field-label {
      font-size: 11px;
      color: var(--_sbus-text-secondary);
    }

    .cabinet-table {
      width: 100%;
      border-collapse: collapse;
      font-family: var(--_sbus-font-mono);
      font-size: 10px;
      color: var(--_sbus-text-secondary);
    }

    .cabinet-table th,
    .cabinet-table td {
      padding: 2px 4px;
      text-align: left;
      border-bottom: 1px solid var(--_sbus-border-subtle);
    }

    .cabinet-table-scroll {
      max-height: 220px;
      overflow-y: auto;
      scrollbar-width: thin;
      border: 1px solid var(--_sbus-border-subtle);
      border-radius: 4px;
    }

    .cabinet-table-scroll thead th {
      position: sticky;
      top: 0;
      background: var(--_sbus-bg-panel);
      z-index: 1;
    }

    .cabinet-table th {
      color: var(--_sbus-text-muted);
      font-weight: 600;
    }
  `,
];
