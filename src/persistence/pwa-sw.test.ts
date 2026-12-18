// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import {
  buildCacheName,
  selectObsoleteCaches,
  shouldInterceptSameOriginGet,
  withCrossOriginIsolationHeaders,
} from 'stagebus/pwa/sw';
import { describe, expect, it } from 'vitest';

describe('pwa-sw helpers', () => {
  it('prunes obsolete caches, filters same-origin GETs, and applies COOP/COEP headers', () => {
    const active = buildCacheName('web-speaker-sim-', 'abc12345');
    const obsolete = selectObsoleteCaches(
      ['web-speaker-sim-old1', 'web-speaker-sim-abc12345', 'other-app-cache'],
      active,
      'web-speaker-sim-',
    );
    expect(obsolete).toEqual(['web-speaker-sim-old1']);

    expect(
      shouldInterceptSameOriginGet(
        'GET',
        'https://example.com/assets/index.js',
        'https://example.com',
      ),
    ).toBe(true);
    expect(
      shouldInterceptSameOriginGet('POST', 'https://example.com/api', 'https://example.com'),
    ).toBe(false);

    const wrapped = withCrossOriginIsolationHeaders(
      new Response('hello', { status: 200, headers: { 'Content-Type': 'text/plain' } }),
    );
    expect(wrapped.headers.get('Cross-Origin-Opener-Policy')).toBe('same-origin');
    expect(wrapped.headers.get('Cross-Origin-Embedder-Policy')).toBe('require-corp');
  });
});
