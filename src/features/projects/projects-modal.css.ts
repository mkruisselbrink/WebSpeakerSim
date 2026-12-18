// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Styles for `<wss-projects-modal>`.
 */

import { css } from 'lit';

/** Component-scoped stylesheet for `WssProjectsModal`. */
export const projectsModalStyles = css`
  *,
  *::before,
  *::after {
    box-sizing: border-box;
  }

  .save-row {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 12px;
  }

  .save-name-input {
    flex: 1;
    min-width: 0;
    background-color: var(--_sbus-bg-input);
    color: var(--_sbus-text-primary);
    border: 1px solid var(--_sbus-border-strong);
    border-radius: var(--_sbus-radius-sm, 4px);
    padding: 5px 8px;
    font-size: 12px;
  }

  .empty-note {
    color: var(--_sbus-text-muted, #94a3b8);
    font-size: 12px;
  }

  .proj-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .proj-card {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 7px 9px;
    background: var(--_sbus-bg-card, #080d19);
    border: 1px solid var(--_sbus-border-subtle, #1e293b);
    border-radius: 5px;
  }

  .proj-meta {
    font-size: 10.5px;
    color: var(--_sbus-text-muted, #94a3b8);
    margin-top: 2px;
  }

  .proj-btns {
    display: flex;
    gap: 6px;
    flex-shrink: 0;
  }

  .danger-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-top: 14px;
    padding-top: 10px;
    border-top: 1px solid var(--_sbus-border-subtle, #1e293b);
    font-size: 11px;
    color: var(--_sbus-text-muted, #94a3b8);
  }
`;
