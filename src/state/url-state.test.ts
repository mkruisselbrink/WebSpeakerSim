// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { mergeUrlViewState, parseUrlState, serializeUrlState } from './url-state.js';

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

  it('preserves doc, embed, view, and mode params and suppresses preset when ?doc= is active', () => {
    const embedParsed = parseUrlState('?embed=1&view=speaker-card&mode=view&doc=doc-123&band=100');
    expect(embedParsed).toEqual({
      docId: 'doc-123',
      presetId: undefined,
      embed: true,
      view: 'speaker-card',
      mode: 'view',
      layoutMode: undefined,
      bandSelection: { kind: 'single', frequencyHz: 100 },
    });

    const merged = mergeUrlViewState(
      {
        presetId: 'club-cardioid-pa',
        bandSelection: { kind: 'single', frequencyHz: 63 },
        layoutMode: 'section',
      },
      '?doc=uuid-456',
    );
    expect(merged.docId).toBe('uuid-456');
    expect(merged.presetId).toBeUndefined();

    const serializedDoc = serializeUrlState(
      {
        presetId: 'club-cardioid-pa',
        bandSelection: { kind: 'single', frequencyHz: 63 },
        layoutMode: 'section',
      },
      '?doc=uuid-456',
    );
    expect(serializedDoc).toContain('doc=uuid-456');
    expect(serializedDoc).toContain('band=63');
    expect(serializedDoc).toContain('layout=section');
    expect(serializedDoc).not.toContain('preset=');

    const serializedEmbed = serializeUrlState(
      {
        presetId: 'club-cardioid-pa',
        bandSelection: { kind: 'single', frequencyHz: 80 },
        layoutMode: 'plan',
      },
      '?embed=1&view=speaker-card&mode=view',
    );
    expect(serializedEmbed).toContain('embed=1');
    expect(serializedEmbed).toContain('view=speaker-card');
    expect(serializedEmbed).toContain('mode=view');
    expect(serializedEmbed).toContain('band=80');
    expect(serializedEmbed).toContain('layout=plan');
    expect(serializedEmbed).not.toContain('preset=');
  });
});
