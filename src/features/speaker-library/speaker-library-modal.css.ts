// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Styles for `<wss-speaker-library-modal>`.
 */

import { css } from 'lit';

/** Component-scoped stylesheet for `WssSpeakerLibraryModal`. */
export const speakerLibraryModalStyles = css`
  :where(button, select, input, a, [tabindex]):focus-visible {
    outline: 2px solid var(--_sbus-accent-bright);
    outline-offset: 2px;
  }

  .tabs {
    display: flex;
    gap: 6px;
    padding: 8px 14px;
    background: var(--_sbus-bg-input);
    border-bottom: 1px solid var(--_sbus-border-subtle);
  }

  .tab-btn {
    position: relative;
    font: inherit;
    background: var(--_sbus-bg-elevated);
    color: var(--_sbus-text-secondary);
    border: 1px solid var(--_sbus-border-card);
    border-radius: var(--_sbus-radius-sm, 3px);
    padding: 4px 10px;
    font-size: 11.5px;
    font-weight: 500;
    cursor: pointer;
  }

  .tab-btn:is([aria-selected='true'], [data-active='true']) {
    background: var(--_sbus-accent);
    border-color: var(--_sbus-accent-bright);
    color: var(--_sbus-text-on-accent);
  }

  .tab-btn:is([aria-selected='true'], [data-active='true'])::after {
    content: '';
    position: absolute;
    inset: auto 2px 0;
    border-block-end: 2px solid var(--_sbus-accent-bright);
  }

  .body {
    padding: 12px 14px;
    overflow-y: auto;
    scrollbar-width: thin;
    flex: 1;
  }

  .spk-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .spk-card-wrap {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .spk-card {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 8px 10px;
    background: var(--_sbus-bg-card);
    border: 1px solid var(--_sbus-border-subtle);
    border-radius: var(--_sbus-radius-md, 4px);
  }

  .spk-info {
    min-width: 0;
    flex: 1;
  }

  .spk-title-row {
    display: flex;
    align-items: baseline;
    gap: 6px;
    min-width: 0;
  }

  .spk-title-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .spk-mfr {
    color: var(--_sbus-text-muted);
    white-space: nowrap;
    flex-shrink: 0;
  }

  .spk-badges {
    display: flex;
    align-items: center;
    gap: 4px;
    margin-top: 3px;
  }

  .spk-acoustics-preview {
    padding: 0 2px 4px;
  }

  .spk-meta {
    font-size: 11px;
    color: var(--_sbus-text-muted);
    margin-top: 3px;
    font-family: var(--_sbus-font-mono);
  }

  .badge {
    display: inline-block;
    font-size: 9.5px;
    font-weight: 500;
    white-space: nowrap;
    padding: 1px 5px;
    border-radius: var(--_sbus-radius-sm, 3px);
    background: var(--_sbus-bg-elevated);
    border: 1px solid var(--_sbus-border-strong);
    color: var(--_sbus-accent-bright);
  }

  .spk-actions {
    display: grid;
    grid-template-columns: 74px 48px 60px;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }

  .spk-actions.confirming {
    display: flex;
    align-items: center;
  }

  .spk-acoustics-btn {
    min-width: 74px;
    justify-content: center;
  }

  .form-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .field label {
    font-size: 11px;
    color: var(--_sbus-text-secondary);
  }

  input,
  select {
    background-color: var(--_sbus-bg-input);
    color: var(--_sbus-text-primary);
    border: 1px solid var(--_sbus-border-strong);
    border-radius: var(--_sbus-radius-sm, 3px);
    padding: 5px 8px;
    font-size: 12px;
  }

  select {
    padding-inline-end: 26px;
  }

  .dropzone {
    border: 2px dashed var(--_sbus-border-strong);
    border-radius: var(--_sbus-radius-lg, 6px);
    padding: 26px 16px;
    text-align: center;
    background: var(--_sbus-bg-card);
    cursor: pointer;
    margin-bottom: 12px;
  }

  .dropzone:hover,
  .dropzone[data-drag='true'] {
    border-color: var(--_sbus-accent-bright);
    background: var(--_sbus-accent-bg);
  }

  .status {
    margin-bottom: 10px;
    padding: 7px 10px;
    border-radius: var(--_sbus-radius-md, 4px);
    background: var(--_sbus-bg-header);
    border: 1px solid var(--_sbus-accent-bright);
    font-size: 11.5px;
  }

  .status.success {
    border-color: var(--_sbus-success, #22c55e);
    background: var(--_sbus-success-bg, rgba(34, 197, 94, 0.12));
    color: var(--_sbus-success, #4ade80);
  }

  .status.error {
    border-color: var(--_sbus-danger, #ef4444);
    background: var(--_sbus-danger-bg, rgba(239, 68, 68, 0.14));
    color: var(--_sbus-danger-text, #fca5a5);
  }

  .dropzone-title {
    font-weight: 600;
    font-size: 13px;
    margin-bottom: 4px;
  }

  .dropzone-sub {
    color: var(--_sbus-text-muted);
    font-size: 11px;
  }

  .hidden-file-input {
    display: none;
  }

  .spec-actions-row {
    margin-top: 14px;
    display: flex;
    justify-content: flex-end;
  }
`;
