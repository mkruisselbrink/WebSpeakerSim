// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Re-renders `docs/cujs/README.md` and `docs/cujs/<slug>.md` directly from the
 * co-located `CUJ_SUITE_DOC` specs without launching Playwright.
 *
 * Usage:
 *   npm run docs:cujs:render
 */

import path from 'node:path';
import { collectDeclaredCujShots, writeCujDocs } from 'stagebus/doc-tools';
import { WSS_CUJ_DOCS_OPTIONS, WSS_CUJ_SUITES } from './cuj-registry.ts';

const REPO_ROOT = path.resolve(import.meta.dirname, '../..');
const DOCS_DIR = path.join(REPO_ROOT, 'docs/cujs');

writeCujDocs(WSS_CUJ_SUITES, DOCS_DIR, WSS_CUJ_DOCS_OPTIONS);

const totalJourneys = WSS_CUJ_SUITES.reduce((sum, s) => sum + s.journeys.length, 0);
const totalShots = collectDeclaredCujShots(WSS_CUJ_SUITES).size;
console.log(
  `Rendered ${WSS_CUJ_SUITES.length} domain CUJ guide(s) (${totalJourneys} journeys, ${totalShots} declared shots) into ${path.relative(REPO_ROOT, DOCS_DIR)}.`,
);
