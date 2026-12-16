// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import fs from 'node:fs';
import path from 'node:path';
import { validateDocImagesAcrossFiles, validateDocsIntegrity } from 'stagebus/doc-tools';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');

describe('Documentation & PWA manifest integrity', () => {
  it('resolves all tracked Markdown links/images and manifest.webmanifest assets', () => {
    const issues = validateDocsIntegrity({
      rootDir: REPO_ROOT,
      markdownDirs: ['docs'],
      markdownFiles: ['README.md', 'AGENTS.md'],
      ignoreDirs: ['node_modules', 'dist', '.git', 'coverage', 'cujs'],
      manifestPath: 'public/manifest.webmanifest',
      validateAnchors: true,
    });
    expect(issues).toEqual([]);
  });

  it('resolves all CUJ index links to domain guides and scripts', () => {
    const issues = validateDocsIntegrity({
      rootDir: REPO_ROOT,
      markdownFiles: ['docs/cujs/README.md'],
      validateAnchors: true,
    });
    expect(issues).toEqual([]);
  });

  it('validates all CUJ screenshots with zero orphans when generated locally', () => {
    const cujImagesDir = path.join(REPO_ROOT, 'docs/cujs/images');
    if (!fs.existsSync(cujImagesDir)) {
      return;
    }
    const cujDocsDir = path.join(REPO_ROOT, 'docs/cujs');
    const docFiles = fs
      .readdirSync(cujDocsDir)
      .filter((f) => f.endsWith('.md') && f !== 'README.md')
      .sort()
      .map((f) => path.join('docs/cujs', f));

    const issues = validateDocImagesAcrossFiles({
      rootDir: REPO_ROOT,
      docFiles,
      imagesDir: 'docs/cujs/images',
      minImages: 38,
      validatePngHeader: true,
      minWidth: 320,
      minHeight: 200,
    });
    expect(issues).toEqual([]);
  });
});
