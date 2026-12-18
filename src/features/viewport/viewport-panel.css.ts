// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Styles for `<wss-viewport-panel>`.
 */

import { css } from 'lit';

/** Component-scoped stylesheet for `WssViewportPanel`. */
export const viewportPanelStyles = css`
  :host {
    display: flex;
    flex-direction: column;
    position: relative;
    width: 100%;
    height: 100%;
    min-height: 140px;
    background: var(--_sbus-bg-app);
    border: 1px solid var(--_sbus-border-subtle);
    border-radius: var(--_sbus-radius-md);
    overflow: hidden;
    user-select: none;
  }

  .vp-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 4px 10px;
    background: var(--_sbus-bg-header);
    border-bottom: 1px solid var(--_sbus-border-subtle);
    font-size: 11px;
    color: var(--_sbus-text-secondary);
    z-index: 3;
  }

  .vp-title {
    font-weight: 600;
    color: var(--_sbus-text-primary);
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .vp-controls {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .cursor-readout {
    font-family: var(--_sbus-font-mono);
    font-size: 10.5px;
    color: var(--_sbus-text-muted);
  }

  .cursor-spl {
    color: var(--_sbus-accent-bright);
    font-weight: 600;
  }

  .vp-btn {
    background: var(--_sbus-bg-elevated);
    color: var(--_sbus-text-primary);
    border: 1px solid var(--_sbus-border-strong);
    border-radius: var(--_sbus-radius-sm);
    padding: 2px 7px;
    font-size: 10.5px;
    cursor: pointer;
  }

  .vp-btn:hover {
    background: var(--_sbus-bg-panel);
  }

  .vp-btn[data-active='true'] {
    background: var(--_sbus-accent);
    border-color: var(--_sbus-accent-bright);
    color: var(--_sbus-text-on-accent, #ffffff);
  }

  .canvas-stage {
    position: relative;
    flex: 1;
    width: 100%;
    height: 100%;
    overflow: hidden;
    cursor: crosshair;
  }

  canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
  }

  .cad-canvas {
    z-index: 2;
  }
`;
