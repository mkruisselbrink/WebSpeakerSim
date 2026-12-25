// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Styles for `<wss-event-speakers-panel>`.
 */

import { css } from 'lit';

/** Component-scoped stylesheet for `WssEventSpeakersPanel`. */
export const eventSpeakersPanelStyles = css`
  :host {
    display: flex;
    flex-direction: column;
    min-height: 0;
    overflow: hidden;
  }

  .panel {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 8px;
    overflow-y: auto;
    scrollbar-width: thin;
    min-height: 0;
    flex: 1;
  }

  .companion-banner {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px;
    border-radius: var(--_sbus-radius-md, 4px);
    background: var(--_sbus-bg-card);
    border: 1px solid var(--_sbus-border-card);
  }

  .companion-meta {
    font-size: 11px;
    color: var(--_sbus-text-secondary);
  }

  .status-banner {
    padding: 6px 8px;
    border-radius: var(--_sbus-radius-sm, 3px);
    font-size: 11px;
    border: 1px solid var(--_sbus-border-strong);
    background: var(--_sbus-bg-header);
  }

  .status-banner.error {
    border-color: var(--_sbus-danger);
    background: var(--_sbus-danger-bg);
    color: var(--_sbus-danger-text);
  }

  .status-banner.info {
    border-color: var(--_sbus-accent-bright);
    background: var(--_sbus-accent-bg);
    color: var(--_sbus-text-primary);
  }

  .section {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .section-title {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 10.5px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--_sbus-text-muted);
    padding-bottom: 3px;
    border-bottom: 1px solid var(--_sbus-border-subtle);
  }

  .speaker-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .speaker-card {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 7px 8px;
    background: var(--_sbus-bg-card);
    border: 1px solid var(--_sbus-border-subtle);
    border-radius: var(--_sbus-radius-md, 4px);
  }

  .speaker-info {
    min-width: 0;
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .speaker-name {
    font-size: 11.5px;
    font-weight: 600;
    color: var(--_sbus-text-primary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .speaker-badges {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 4px;
  }

  .counter-badge {
    font-family: var(--_sbus-font-mono, monospace);
    font-size: 10px;
    font-weight: 600;
    padding: 1px 6px;
    border-radius: var(--_sbus-radius-sm, 3px);
    border: 1px solid var(--_sbus-border-strong);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .counter-badge[data-status='short'] {
    background: var(--_sbus-warning-bg);
    border-color: var(--_sbus-warning);
    color: var(--_sbus-warning);
  }

  .counter-badge[data-status='matched'] {
    background: var(--_sbus-success-bg);
    border-color: var(--_sbus-success);
    color: var(--_sbus-success);
  }

  .counter-badge[data-status='over'] {
    background: var(--_sbus-danger-bg);
    border-color: var(--_sbus-danger);
    color: var(--_sbus-danger-text);
  }

  .empty-note {
    font-size: 11px;
    color: var(--_sbus-text-muted);
    padding: 8px 4px;
  }

  .boxtype-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .boxtype-option {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 8px 10px;
    border-radius: var(--_sbus-radius-md, 4px);
    border: 1px solid var(--_sbus-border-subtle);
    background: var(--_sbus-bg-card);
    cursor: pointer;
  }

  .boxtype-option[data-selected='true'] {
    border-color: var(--_sbus-accent-bright);
    background: var(--_sbus-accent-bg);
  }

  .boxtype-meta {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .boxtype-name {
    font-weight: 600;
    font-size: 12px;
    color: var(--_sbus-text-primary);
  }

  .boxtype-specs {
    font-size: 11px;
    color: var(--_sbus-text-muted);
    font-family: var(--_sbus-font-mono, monospace);
  }
`;
