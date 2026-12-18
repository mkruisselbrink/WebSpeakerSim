// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { parseUrlState, serializeUrlState } from './url-state.js';

describe('url-state', () => {
  it('parses and serializes Tier-1 URL query parameters cleanly', () => {
    const query = serializeUrlState({
      presetId: 'festival-endfire-delays',
      bandSelection: {
        kind: 'band-average',
        label: 'Broadband (Music dBC)',
        minHz: 31.5,
        maxHz: 16000,
        weighting: 'C',
        spectrumShape: 'music',
      },
      layoutMode: 'plan',
    });

    expect(query).toContain('preset=festival-endfire-delays');
    expect(query).toContain('weighting=C');
    expect(query).toContain('shape=music');
    expect(query).toContain('layout=plan');

    const parsed = parseUrlState(query);
    expect(parsed.presetId).toBe('festival-endfire-delays');
    expect(parsed.layoutMode).toBe('plan');
    expect(parsed.bandSelection?.kind).toBe('band-average');
    if (parsed.bandSelection?.kind === 'band-average') {
      expect(parsed.bandSelection.weighting).toBe('C');
      expect(parsed.bandSelection.spectrumShape).toBe('music');
    }

    const singleParsed = parseUrlState('?band=63');
    expect(singleParsed.bandSelection).toEqual({ kind: 'single', frequencyHz: 63 });
  });
});
