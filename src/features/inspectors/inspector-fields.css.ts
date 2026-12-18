// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared inspector field, sticky header, and cabinet table styles usable inside
 * both the light-root inspector pane and Shadow DOM lazy inspector elements.
 */

import { css } from 'lit';

/** Shared field-row, number-spinner, sticky header, and table CSS for property inspectors. */
export const inspectorFieldsCss = css`
  .sbus-insp-header {
    position: sticky;
    top: -8px;
    z-index: 2;
    background: var(--_sbus-bg-panel);
    border-bottom: 1px solid var(--_sbus-border-subtle);
    padding-top: 6px;
    padding-bottom: 6px;
    margin-top: -6px;
  }

  .inspector-subtitle-tight {
    margin-top: -4px;
    margin-bottom: 6px;
  }

  .sbus-mini-field {
    gap: 4px;
  }

  input[type='number']::-webkit-inner-spin-button,
  input[type='number']::-webkit-outer-spin-button {
    -webkit-appearance: none;
    margin: 0;
  }

  input[type='number'] {
    appearance: textfield;
    -moz-appearance: textfield;
  }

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

  select {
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

  .insp-mt-6 {
    margin-top: 6px;
  }

  .insp-mb-6 {
    margin-bottom: 6px;
  }

  .insp-subtitle-csa {
    margin-top: -2px;
    margin-bottom: 5px;
  }

  .insp-readout-grid {
    font-family: var(--_sbus-font-mono);
    font-size: 11px;
  }

  .insp-align-summary {
    margin: 6px 0;
    font-family: var(--_sbus-font-mono);
    font-size: 10.5px;
    color: var(--_sbus-text-secondary);
  }

  .insp-btn-full {
    width: 100%;
  }

  .insp-btn-full-mt {
    width: 100%;
    margin-top: 8px;
  }

  .insp-accent {
    color: var(--_sbus-accent-bright);
  }

  .insp-success {
    color: var(--_sbus-success, #22c55e);
  }

  .insp-unit-normal {
    text-transform: none;
  }
`;
