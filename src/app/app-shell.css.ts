// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Application shell layout styles composing `stagebus/ui` design tokens, controls,
 * panels, and shared inspector field rules.
 */

import { sbusControlsCss, sbusPanelsCss, sbusTokensCss } from 'stagebus/ui/styles';
import { css } from 'lit';
import { inspectorFieldsCss } from '../features/inspectors/inspector-fields.css.js';

/** Lit CSS stylesheet array for `<web-speaker-sim-app>` workspace and inspector layout. */
export const appShellStyles = [
  sbusTokensCss,
  sbusControlsCss,
  sbusPanelsCss,
  inspectorFieldsCss,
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

    .wss-start-host,
    .wss-speaker-card-host {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
    }

    .wss-embed-pending {
      flex: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
    }

    .wss-embed-pending-card {
      padding: 18px 22px;
      border-radius: var(--_sbus-radius-lg);
      background: var(--_sbus-bg-panel);
      border: 1px solid var(--_sbus-border-card);
      color: var(--_sbus-text-secondary);
      font-size: 13px;
    }

    .wss-banner-actions {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }

    .wss-banner-btn {
      font-size: 11px;
      padding: 3px 8px;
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

    /* --- Right Dock (Scene Tree / Event Speakers + Inspector) --- */
    .right-dock {
      display: flex;
      flex-direction: column;
      background: var(--_sbus-bg-panel);
      border-left: 1px solid var(--_sbus-border-subtle);
      min-height: 0;
      overflow: hidden;
    }

    .right-dock-tabs {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 4px;
      padding: 6px 8px;
      border-bottom: 1px solid var(--_sbus-border-subtle);
      background: var(--_sbus-bg-header);
      flex-shrink: 0;
    }

    .right-dock-tab {
      font: inherit;
      font-size: 11px;
      font-weight: 600;
      padding: 5px 8px;
      border-radius: var(--_sbus-radius-sm);
      border: 1px solid transparent;
      background: transparent;
      color: var(--_sbus-text-muted);
      cursor: pointer;
    }

    .right-dock-tab[data-active='true'] {
      background: var(--_sbus-bg-elevated);
      border-color: var(--_sbus-border-strong);
      color: var(--_sbus-text-primary);
    }

    .scene-sidebar,
    .event-speakers-dock {
      display: flex;
      flex-direction: column;
      gap: 8px;
      flex: 0 0 42%;
      min-height: 180px;
      max-height: 46%;
      overflow-y: auto;
      scrollbar-width: thin;
      border-bottom: 1px solid var(--_sbus-border-subtle);
      padding: 6px 8px;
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

    .lazy-modal-fallback-backdrop {
      position: fixed;
      inset: 0;
      z-index: 1000;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
      background: rgba(2, 6, 23, 0.72);
    }

    .lazy-modal-fallback-card {
      display: flex;
      flex-direction: column;
      gap: 10px;
      max-width: 440px;
      width: 100%;
      padding: 14px;
      border-radius: 10px;
      background: var(--_sbus-bg-panel);
      border: 1px solid var(--_sbus-border-subtle);
      box-shadow: 0 20px 44px rgba(0, 0, 0, 0.45);
    }

    .lazy-modal-fallback-actions {
      display: flex;
      justify-content: flex-end;
    }

    .sim-error-banner {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 12px;
      flex-shrink: 0;
      border-radius: var(--_sbus-radius-md);
      border: 1px solid var(--_sbus-danger, #ef4444);
      background: var(--_sbus-danger-bg, rgba(239, 68, 68, 0.12));
      color: var(--_sbus-danger-text, #fecaca);
      font-size: 12px;
    }

    .sim-error-message {
      flex: 1 1 auto;
      min-width: 0;
    }

    .preset-boot-loading {
      grid-column: 1 / -1;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 180px;
      border-radius: var(--_sbus-radius-md);
      border: 1px solid var(--_sbus-border-subtle);
      background: var(--_sbus-bg-panel);
      color: var(--_sbus-text-muted);
      font-size: 13px;
    }
  `,
];
