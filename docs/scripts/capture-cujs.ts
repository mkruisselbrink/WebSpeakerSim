// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Executes all WebSpeakerSim Critical User Journeys against a production Vite preview build,
 * captures all Retina screenshots into `docs/cujs/images/`, and renders `docs/cujs/*.md`.
 *
 * Usage:
 *   npm run build && npm run docs:cujs
 *   node docs/scripts/capture-cujs.ts --only=subwoofer-arrays
 */

import fs from 'node:fs';
import path from 'node:path';
import { createCujRunner, startVitePreviewServer } from 'stagebus/doc-tools';
import { WSS_CUJ_DOCS_OPTIONS, WSS_CUJ_SUITES, WSS_REGISTERED_CUJ_SUITES } from './cuj-registry.ts';

const REPO_ROOT = path.resolve(import.meta.dirname, '../..');
const DOCS_DIR = path.join(REPO_ROOT, 'docs/cujs');
const IMAGES_DIR = path.join(DOCS_DIR, 'images');
const CUJ_PORT = Number(process.env.WSS_CUJ_PORT || 5375);

function parseOnlyFilter(argv: readonly string[]): Set<string> | null {
  const arg = argv.find((a) => a.startsWith('--only='));
  if (!arg) return null;
  const slugs = arg
    .slice('--only='.length)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return slugs.length > 0 ? new Set(slugs) : null;
}

function cleanStaleImages(onlySlugs: Set<string> | null): void {
  if (onlySlugs || !fs.existsSync(IMAGES_DIR)) return;
  for (const file of fs.readdirSync(IMAGES_DIR)) {
    if (file.endsWith('.png')) {
      fs.unlinkSync(path.join(IMAGES_DIR, file));
    }
  }
}

export async function runAllCujs(argv: readonly string[] = process.argv.slice(2)): Promise<void> {
  const onlySlugs = parseOnlyFilter(argv);
  const selectedSuites = onlySlugs
    ? WSS_REGISTERED_CUJ_SUITES.filter((s) => onlySlugs.has(s.doc.slug))
    : WSS_REGISTERED_CUJ_SUITES;

  if (selectedSuites.length === 0) {
    throw new Error(
      `No CUJ suites matched --only filter. Available slugs: ${WSS_CUJ_SUITES.map((s) => s.slug).join(', ')}`,
    );
  }

  cleanStaleImages(onlySlugs);

  console.log('Starting Vite preview server for WebSpeakerSim CUJ suite...');
  const server = await startVitePreviewServer({
    cwd: REPO_ROOT,
    port: CUJ_PORT,
    label: 'WebSpeakerSim CUJ',
  });

  try {
    const runner = createCujRunner({
      outDir: IMAGES_DIR,
      baseUrl: server.url,
      viewport: 'desktop',
      colorScheme: 'dark',
      suites: WSS_CUJ_SUITES,
      docsDir: DOCS_DIR,
      docsOptions: WSS_CUJ_DOCS_OPTIONS,
    });

    const { shotCount } = await runner.run(async (session) => {
      for (const suite of selectedSuites) {
        console.log(
          `Running CUJ suite: ${suite.doc.slug} (${suite.doc.journeys.length} journeys)...`,
        );
        await suite.run(session);
      }
    });

    const totalJourneys = selectedSuites.reduce((sum, s) => sum + s.doc.journeys.length, 0);
    console.log(
      `Completed ${selectedSuites.length} CUJ suite(s), ${totalJourneys} journey(s), ${shotCount} Retina screenshot(s) in ${path.relative(REPO_ROOT, IMAGES_DIR)}.`,
    );
  } finally {
    server.stop();
  }
}

if (import.meta.main) {
  runAllCujs().catch((err: unknown) => {
    console.error(err);
    process.exit(1);
  });
}
