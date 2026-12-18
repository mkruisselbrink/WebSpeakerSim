// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import js from '@eslint/js';
import prettierConfig from 'eslint-config-prettier';
import globals from 'globals';
import { createSbusEslintConfig } from 'stagebus/eslint';
import tseslint from 'typescript-eslint';

export default createSbusEslintConfig({
  js,
  tseslint,
  globals,
  prettierConfig,
  spdxFiles: [
    'main.ts',
    'src/**/*.{ts,js,mjs}',
    'tests/**/*.{ts,js,mjs}',
    'docs/scripts/**/*.{ts,js,mjs}',
    '*.config.{ts,js}',
  ],
  spdxHolder: 'WebSpeakerSim Contributors',
  docCommentFiles: ['main.ts', 'src/**/*.ts'],
  consistentTypeImports: 'error',
  maxLines: 'warn',
  extraConfigs: [
    // Prevent barrel imports from stagebus/ui and stagebus/audio-ui
    {
      files: ['src/**/*.ts'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            paths: [
              {
                name: 'stagebus/ui',
                message: 'Import leaf subpaths (stagebus/ui/*, stagebus/define/*, stagebus/utils) instead of stagebus/ui.',
              },
              {
                name: 'stagebus/audio-ui',
                message: 'Import leaf subpaths (stagebus/audio-ui/*, stagebus/define/*) instead of stagebus/audio-ui.',
              },
            ],
          },
        ],
      },
    },
    // Architectural DAG: Zero-DOM physics & worker layers must never import lit or UI
    {
      files: ['src/physics/**/*.ts'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            paths: [
              {
                name: 'stagebus/ui',
                message: 'Import leaf subpaths instead of stagebus/ui.',
              },
              {
                name: 'stagebus/audio-ui',
                message: 'Import leaf subpaths instead of stagebus/audio-ui.',
              },
            ],
            patterns: [
              { group: ['lit', 'lit/*'], message: 'Physics worker code must not import lit.' },
              {
                group: ['stagebus/ui*', 'stagebus/audio-ui*', 'stagebus/define*', 'stagebus/charts', 'stagebus/canvas'],
                message: 'Physics worker code must not import UI, chart, or canvas subpaths.',
              },
            ],
          },
        ],
      },
    },
  ],
});
