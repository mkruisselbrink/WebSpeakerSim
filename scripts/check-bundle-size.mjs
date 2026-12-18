// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Post-build bundle budget verifier.
 *
 * Parses the production entry script from `dist/index.html`, asserts it stays
 * within the 320 kB initial JS budget, verifies at least 6 lazy JS chunks are
 * emitted alongside the entry and worker bundles, and asserts lazy symbols do
 * not leak into the entry bundle.
 */

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

const MAX_ENTRY_BYTES = 320 * 1024;
const MIN_LAZY_CHUNKS = 6;
const FORBIDDEN_ENTRY_SYMBOLS = ['SimulationWorkerEngine', 'EASE_GLL', 'validateWssProjectV1'];

const distDir = resolve('dist');
const indexHtmlPath = join(distDir, 'index.html');
const indexHtml = readFileSync(indexHtmlPath, 'utf8');

const scriptMatch = indexHtml.match(/<script\b[^>]*type="module"[^>]*src="([^"]+)"[^>]*>/i);
if (!scriptMatch) {
  console.error(
    'check-bundle-size: failed to locate entry <script type="module" src="..."> in dist/index.html',
  );
  process.exit(1);
}

const rawSrc = scriptMatch[1].replace(/^\.\//, '').replace(/^\//, '');
const entryPath = join(distDir, rawSrc);
const entryBytes = statSync(entryPath).size;
const entryContent = readFileSync(entryPath, 'utf8');
const entryFilename = basename(entryPath);

const assetsDir = join(distDir, 'assets');
const assetJsFiles = readdirSync(assetsDir).filter((name) => name.endsWith('.js'));
const lazyChunks = assetJsFiles.filter(
  (name) => name !== entryFilename && !/^sim\.worker-.*\.js$/.test(name),
);

const errors = [];

if (entryBytes > MAX_ENTRY_BYTES) {
  errors.push(
    `Entry chunk ${entryFilename} is ${(entryBytes / 1024).toFixed(2)} kB (${entryBytes} B), exceeding budget ${(MAX_ENTRY_BYTES / 1024).toFixed(0)} kB (${MAX_ENTRY_BYTES} B).`,
  );
}

if (lazyChunks.length < MIN_LAZY_CHUNKS) {
  errors.push(
    `Expected at least ${MIN_LAZY_CHUNKS} lazy JS chunks in dist/assets/, found ${lazyChunks.length}: ${lazyChunks.join(', ')}`,
  );
}

for (const symbol of FORBIDDEN_ENTRY_SYMBOLS) {
  if (entryContent.includes(symbol)) {
    errors.push(
      `Forbidden lazy-chunk symbol "${symbol}" leaked into entry bundle ${entryFilename}.`,
    );
  }
}

console.log(
  `Entry chunk: ${entryFilename} (${(entryBytes / 1024).toFixed(2)} kB / ${entryBytes} B, budget ${(MAX_ENTRY_BYTES / 1024).toFixed(0)} kB)`,
);
console.log(`Lazy JS chunks (${lazyChunks.length}): ${lazyChunks.join(', ')}`);

if (errors.length > 0) {
  for (const err of errors) {
    console.error(`ERROR: ${err}`);
  }
  process.exit(1);
}
