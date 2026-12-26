// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Single source of truth registering all WebSpeakerSim domain CUJ suites and
 * shared Markdown rendering options for `stagebus/doc-tools`.
 */

import type { CujDomainSuiteDoc, CujSession, RenderCujDocsOptions } from 'stagebus/doc-tools';
import {
  CUJ_SUITE_DOC as DSP_SUITE_DOC,
  runDspAndAlignmentJourneys,
} from './cuj-dsp-and-alignment.ts';
import {
  CUJ_SUITE_DOC as EMBED_SUITE_DOC,
  runEmbedAndSpeakerCardJourneys,
} from './cuj-embed-and-speaker-card.ts';
import {
  CUJ_SUITE_DOC as LIBRARY_SUITE_DOC,
  runLibraryAndPersistenceJourneys,
} from './cuj-library-and-persistence.ts';
import {
  CUJ_SUITE_DOC as SUB_ARRAYS_SUITE_DOC,
  runSubwooferArrayJourneys,
} from './cuj-subwoofer-arrays.ts';
import {
  CUJ_SUITE_DOC as VENUE_SUITE_DOC,
  runVenueAndCoverageJourneys,
} from './cuj-venue-and-coverage.ts';

export interface RegisteredCujSuite {
  readonly doc: CujDomainSuiteDoc;
  readonly run: (session: CujSession) => Promise<void>;
}

export const WSS_REGISTERED_CUJ_SUITES: readonly RegisteredCujSuite[] = [
  { doc: VENUE_SUITE_DOC, run: runVenueAndCoverageJourneys },
  { doc: SUB_ARRAYS_SUITE_DOC, run: runSubwooferArrayJourneys },
  { doc: DSP_SUITE_DOC, run: runDspAndAlignmentJourneys },
  { doc: LIBRARY_SUITE_DOC, run: runLibraryAndPersistenceJourneys },
  { doc: EMBED_SUITE_DOC, run: runEmbedAndSpeakerCardJourneys },
];

export const WSS_CUJ_SUITES: readonly CujDomainSuiteDoc[] = WSS_REGISTERED_CUJ_SUITES.map(
  (entry) => entry.doc,
);

export const WSS_CUJ_DOCS_OPTIONS: RenderCujDocsOptions = {
  appName: 'WebSpeakerSim',
  runCommand: 'npm run build && npm run docs:cujs',
  renderCommand: 'npm run docs:cujs:render',
  nonVisualCoverageNote:
    'Non-visual acoustic solver math, 3D balloon interpolation, GLL/CLF/FRD parsers, subwoofer array synthesis, and project serialization are verified by `npm test` (Vitest unit & integration suites) and `npm run test:e2e`.',
};
