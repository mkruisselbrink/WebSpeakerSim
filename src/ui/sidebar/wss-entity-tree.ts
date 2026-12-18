// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * `<wss-entity-tree>` custom element extending `SbusEntityTree` with WebSpeakerSim
 * toggle-button width and un-uppercased badge styling inside Shadow DOM.
 */

import { css } from 'lit';
import { SbusEntityTree } from 'stagebus/ui/entity-tree';

/** Scene entity tree section component preserving WebSpeakerSim badge and toggle styling. */
export class WssEntityTree extends SbusEntityTree {
  static override styles = [
    ...SbusEntityTree.styles,
    css`
      .sbus-btn.sbus-tree-toggle-btn {
        min-inline-size: 64px;
        justify-content: center;
      }

      .sbus-badge {
        text-transform: none;
      }
    `,
  ];
}

if (typeof customElements !== 'undefined' && !customElements.get('wss-entity-tree')) {
  customElements.define('wss-entity-tree', WssEntityTree);
}

declare global {
  interface HTMLElementTagNameMap {
    'wss-entity-tree': WssEntityTree;
  }
}
