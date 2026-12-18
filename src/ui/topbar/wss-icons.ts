// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * WebSpeakerSim-specific decorative SVG icons and brand mark (`aria-hidden="true"`).
 */

import { svg, type SVGTemplateResult } from 'lit';

/** Renders the rounded-square WebSpeakerSim application mark icon. */
export function renderWssAppMarkSvg(): SVGTemplateResult {
  return svg`<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <rect x="1" y="1" width="22" height="22" rx="5" fill="#0f172a" stroke="#334155" stroke-width="1.5" />
    <polygon
      points="4.2,9.5 6.8,9.5 9.4,7.4 9.4,16.6 6.8,14.5 4.2,14.5"
      fill="#1e293b"
      stroke="#38bdf8"
      stroke-width="1.3"
      stroke-linejoin="round"
    />
    <path d="M12.4 8.6 A 5 5 0 0 1 12.4 15.4" fill="none" stroke="#ef4444" stroke-width="1.5" stroke-linecap="round" />
    <path d="M15.7 6.6 A 8 8 0 0 1 15.7 17.4" fill="none" stroke="#f59e0b" stroke-width="1.5" stroke-linecap="round" />
    <path d="M19 4.8 A 11 11 0 0 1 19 19.2" fill="none" stroke="#38bdf8" stroke-width="1.5" stroke-linecap="round" />
  </svg>`;
}

/** Renders a two-way loudspeaker cabinet icon. */
export function renderSpeakerCabinetIconSvg(): SVGTemplateResult {
  return svg`<svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false">
    <rect x="3" y="1.5" width="10" height="13" rx="1.6" stroke="currentColor" stroke-width="1.4" />
    <circle cx="8" cy="5.2" r="1.2" fill="currentColor" />
    <circle cx="8" cy="10.3" r="2.3" stroke="currentColor" stroke-width="1.3" />
  </svg>`;
}

/** Renders a ground-reflection bounce ray icon. */
export function renderGroundBounceIconSvg(): SVGTemplateResult {
  return svg`<svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false">
    <line x1="1.5" y1="13" x2="14.5" y2="13" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
    <path d="M2.5 4.5L8 11.5L13.5 4.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
    <polyline points="10.8,4.5 13.5,4.5 13.5,7.2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
  </svg>`;
}
