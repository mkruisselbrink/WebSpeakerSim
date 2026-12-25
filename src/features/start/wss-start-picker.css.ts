// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Lit stylesheet for `<wss-start-picker>`.
 */

import { css } from 'lit';
import { sbusControlsCss, sbusTokensCss } from 'stagebus/ui/styles';

/** Styles for the Start / Recent Projects picker. */
export const wssStartPickerCss = [
  sbusTokensCss,
  sbusControlsCss,
  css`
    :host {
      display: block;
      height: 100%;
      overflow-y: auto;
      background: var(--_sbus-bg-app);
      color: var(--_sbus-text-primary);
      font-family: var(--_sbus-font-sans);
    }

    *,
    *::before,
    *::after {
      box-sizing: border-box;
    }

    .wss-start-shell {
      max-width: 1120px;
      margin: 0 auto;
      padding: 24px 20px 40px;
      display: flex;
      flex-direction: column;
      gap: 22px;
    }

    .wss-start-hero {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding: 18px 20px;
      border-radius: var(--_sbus-radius-lg);
      background: var(--_sbus-bg-panel);
      border: 1px solid var(--_sbus-border-card);
      box-shadow: var(--_sbus-shadow);
    }

    .wss-start-brand {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
    }

    .wss-start-mark {
      width: 44px;
      height: 44px;
      border-radius: var(--_sbus-radius-md);
      background: var(--_sbus-accent);
      border: 1px solid var(--_sbus-accent-bright);
      color: var(--_sbus-text-on-accent);
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 800;
      font-size: 14px;
      letter-spacing: 0.03em;
      flex-shrink: 0;
    }

    .wss-start-title {
      margin: 0;
      font-size: 20px;
      font-weight: 700;
      color: var(--_sbus-text-primary);
    }

    .wss-start-subtitle {
      margin: 3px 0 0;
      font-size: 13px;
      color: var(--_sbus-text-muted);
    }

    .wss-start-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
    }

    .wss-action-btn {
      min-height: 40px;
      padding: 8px 14px;
      font-size: 13px;
      font-weight: 600;
    }

    .wss-icon-action-btn {
      min-height: 40px;
      min-width: 40px;
      padding: 0 10px;
    }

    .wss-reopen-card {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      padding: 16px 20px;
      border-radius: var(--_sbus-radius-lg);
      background: var(--_sbus-bg-panel);
      border: 1px solid var(--_sbus-accent-bright);
      box-shadow: var(--_sbus-shadow);
    }

    .wss-reopen-info {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
      flex: 1 1 280px;
    }

    .wss-reopen-eyebrow {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--_sbus-accent-bright);
    }

    .wss-reopen-title {
      margin: 0;
      font-size: 16px;
      font-weight: 700;
      color: var(--_sbus-text-primary);
      word-break: break-word;
    }

    .wss-section-header {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: space-between;
      gap: 6px 12px;
      margin-bottom: 10px;
    }

    .wss-section-title {
      margin: 0;
      font-size: 13px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--_sbus-text-muted);
    }

    .wss-section-hint {
      font-size: 11.5px;
      color: var(--_sbus-text-muted);
    }

    .wss-card-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
      gap: 12px;
    }

    .wss-card {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 12px;
      padding: 14px;
      border-radius: var(--_sbus-radius-lg);
      background: var(--_sbus-bg-panel);
      border: 1px solid var(--_sbus-border-card);
      box-shadow: var(--_sbus-shadow);
    }

    .wss-card-head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
    }

    .wss-card-title {
      margin: 0;
      font-size: 14px;
      font-weight: 700;
      color: var(--_sbus-text-primary);
      word-break: break-word;
    }

    .wss-card-summary {
      margin: 6px 0 0;
      font-size: 12.5px;
      line-height: 1.45;
      color: var(--_sbus-text-secondary);
    }

    .wss-badge-row {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 8px;
    }

    .wss-pill {
      display: inline-flex;
      align-items: center;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 600;
      white-space: nowrap;
      flex-shrink: 0;
      border: 1px solid var(--_sbus-border-subtle);
      background: var(--_sbus-bg-header);
      color: var(--_sbus-text-secondary);
    }

    .wss-pill-unsaved {
      border-color: var(--_sbus-warning);
      background: var(--_sbus-warning-bg);
      color: var(--_sbus-warning);
    }

    .wss-pill-saved {
      border-color: var(--_sbus-success);
      background: var(--_sbus-success-bg);
      color: var(--_sbus-success);
    }

    .wss-pill-spec {
      font-family: var(--_sbus-font-mono);
      font-size: 10.5px;
    }

    .wss-pill-live {
      gap: 6px;
      border-color: var(--_sbus-info);
      background: var(--_sbus-info-bg);
      color: var(--_sbus-info);
      font-weight: 700;
    }

    .wss-pill-live::before {
      content: '';
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--_sbus-info);
      box-shadow: 0 0 6px var(--_sbus-info);
      flex-shrink: 0;
    }

    .wss-card-file {
      margin: 8px 0 0;
      font-size: 11.5px;
      font-family: var(--_sbus-font-mono);
      color: var(--_sbus-text-secondary);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .wss-card-meta {
      margin: 6px 0 0;
      font-size: 11.5px;
      color: var(--_sbus-text-muted);
      font-family: var(--_sbus-font-mono);
    }

    .wss-card-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding-top: 10px;
      border-top: 1px solid var(--_sbus-border-subtle);
    }

    .wss-card-footer-group {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }

    .wss-card-footer-btn {
      min-height: 40px;
      padding: 6px 12px;
      font-size: 12.5px;
    }

    .wss-empty-state {
      padding: 20px;
      border-radius: var(--_sbus-radius-lg);
      border: 1px dashed var(--_sbus-border-card);
      background: var(--_sbus-bg-card);
      color: var(--_sbus-text-muted);
      font-size: 13px;
      text-align: center;
    }

    @media (pointer: coarse) {
      .wss-action-btn,
      .wss-icon-action-btn,
      .wss-card-footer-btn {
        min-height: 44px;
        min-width: 44px;
      }
    }
  `,
];
