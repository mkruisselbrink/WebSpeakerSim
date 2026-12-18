// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import js from '@eslint/js';
import prettierConfig from 'eslint-config-prettier';
import globals from 'globals';
import { createSbusEslintConfig } from 'stagebus/eslint';
import tseslint from 'typescript-eslint';

const GLOBAL_BARREL_PATHS = [
  {
    name: 'stagebus/ui',
    message:
      'Import leaf subpaths (stagebus/ui/*, stagebus/define/*, stagebus/utils) instead of stagebus/ui.',
  },
  {
    name: 'stagebus/audio-ui',
    message:
      'Import leaf subpaths (stagebus/audio-ui/*, stagebus/define/*) instead of stagebus/audio-ui.',
  },
  {
    name: 'stagebus/contracts',
    message: 'Import leaf subpaths (stagebus/contracts/wss*) instead of stagebus/contracts.',
  },
];

const PURE_DOMAIN_UI_BANS = [
  {
    group: ['lit', 'lit/*'],
    message: 'Pure domain/sim/state/persistence modules must not import lit.',
  },
  {
    group: [
      'stagebus/define*',
      'stagebus/ui*',
      'stagebus/audio-ui*',
      'stagebus/charts',
      'stagebus/canvas',
    ],
    message:
      'Pure domain/sim/state/persistence modules must not import UI, chart, or canvas subpaths.',
  },
];

const WORKER_AND_DOMAIN_RUNTIME_BANS = [
  ...PURE_DOMAIN_UI_BANS,
  {
    group: ['stagebus/pwa*', 'stagebus/state', 'stagebus/doc-tools'],
    message: 'Domain/sim/preset modules must not import PWA, reactive state, or doc-tools.',
  },
];

const FEATURE_NAMES = [
  'topbar',
  'viewport',
  'charts',
  'sidebar',
  'inspectors',
  'speaker-library',
  'projects',
];

const LAZY_FEATURE_STATIC_BANS = [
  {
    group: [
      '**/dsp-group-inspector',
      '**/dsp-group-inspector.js',
      '**/speaker-library-modal',
      '**/speaker-library-modal.js',
      '**/projects-modal',
      '**/projects-modal.js',
      '**/chart-panel',
      '**/chart-panel.js',
    ],
    message: 'Lazy features must only be loaded dynamically via app/lazy-features.ts.',
  },
];

function makeFeatureIsolationConfig(feature) {
  const siblingGroups = FEATURE_NAMES.filter((f) => f !== feature).flatMap((other) => [
    `../${other}/**`,
    `../../${other}/**`,
    `../../../${other}/**`,
    `**/${other}/**`,
  ]);
  const patterns = [
    ...LAZY_FEATURE_STATIC_BANS,
    { group: ['**/app/**'], message: `Feature '${feature}' must not import from app/.` },
    {
      group: siblingGroups,
      message: `Feature '${feature}' must not import across sibling features/* boundaries.`,
    },
  ];
  if (feature !== 'topbar') {
    patterns.push({
      group: ['**/presets/**'],
      message: `Feature '${feature}' must not import presets/ directly (only app/ and topbar/ metadata).`,
    });
  }
  return {
    files: [`src/features/${feature}/**/*.ts`],
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            ...GLOBAL_BARREL_PATHS,
            {
              name: 'stagebus/define/sbus-help-modal',
              message: 'sbus-help-modal must only be loaded dynamically via app/lazy-features.ts.',
            },
          ],
          patterns,
        },
      ],
    },
  };
}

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
    'scripts/**/*.{ts,js,mjs}',
    '*.config.{ts,js}',
  ],
  spdxHolder: 'WebSpeakerSim Contributors',
  docCommentFiles: ['main.ts', 'src/**/*.ts'],
  consistentTypeImports: 'error',
  maxLines: 'error',
  extraConfigs: [
    // Global non-test fallback: prevent barrel imports from stagebus/ui, stagebus/audio-ui, stagebus/contracts
    {
      files: ['src/**/*.ts'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            paths: GLOBAL_BARREL_PATHS,
          },
        ],
      },
    },
    // DAG: domain/ (pure, zero-DOM, worker-safe)
    {
      files: ['src/domain/**/*.ts'],
      ignores: ['**/*.test.ts'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            paths: GLOBAL_BARREL_PATHS,
            patterns: [
              ...WORKER_AND_DOMAIN_RUNTIME_BANS,
              {
                group: [
                  '**/sim/**',
                  '**/state/**',
                  '**/persistence/**',
                  '**/presets/**',
                  '**/features/**',
                  '**/app/**',
                  '**/shared/**',
                ],
                message:
                  'domain/ must not depend on sim/, state/, persistence/, presets/, features/, app/, or shared/.',
              },
            ],
          },
        ],
      },
    },
    // DAG: presets/ (pure scene factories)
    {
      files: ['src/presets/**/*.ts'],
      ignores: ['**/*.test.ts'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            paths: GLOBAL_BARREL_PATHS,
            patterns: [
              ...WORKER_AND_DOMAIN_RUNTIME_BANS,
              {
                group: [
                  '**/sim/**',
                  '**/state/**',
                  '**/persistence/**',
                  '**/features/**',
                  '**/app/**',
                  '**/shared/**',
                ],
                message: 'presets/ must only depend on domain/ and stagebus acoustic/dsp defaults.',
              },
            ],
          },
        ],
      },
    },
    // DAG: sim/worker/ (pure worker solvers)
    {
      files: ['src/sim/worker/**/*.ts'],
      ignores: ['**/*.test.ts'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            paths: GLOBAL_BARREL_PATHS,
            patterns: [
              ...WORKER_AND_DOMAIN_RUNTIME_BANS,
              {
                group: [
                  '**/sim-controller*',
                  '**/state/**',
                  '**/persistence/**',
                  '**/presets/**',
                  '**/features/**',
                  '**/app/**',
                  '**/shared/**',
                ],
                message: 'sim/worker/ must only depend on domain/ and stagebus dsp/acoustics.',
              },
            ],
          },
        ],
      },
    },
    // DAG: sim/sim-controller.ts
    {
      files: ['src/sim/sim-controller.ts'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            paths: GLOBAL_BARREL_PATHS,
            patterns: [
              ...WORKER_AND_DOMAIN_RUNTIME_BANS,
              {
                group: ['**/sim-worker-core*'],
                allowTypeImports: true,
                message:
                  'sim-controller.ts must dynamically import sim-worker-core only in fallback mode (type-only static imports are allowed).',
              },
              {
                group: [
                  '**/state/**',
                  '**/persistence/**',
                  '**/presets/**',
                  '**/features/**',
                  '**/app/**',
                  '**/shared/**',
                ],
                message:
                  'sim-controller.ts must not depend on state/, persistence/, presets/, features/, app/, or shared/.',
              },
            ],
          },
        ],
      },
    },
    // DAG: state/
    {
      files: ['src/state/**/*.ts'],
      ignores: ['**/*.test.ts'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            paths: GLOBAL_BARREL_PATHS,
            patterns: [
              ...PURE_DOMAIN_UI_BANS,
              {
                group: [
                  '**/sim/**',
                  '**/persistence/**',
                  '**/presets/**',
                  '**/features/**',
                  '**/app/**',
                  '**/shared/**',
                ],
                message: 'state/ must only depend on domain/ and stagebus/state.',
              },
            ],
          },
        ],
      },
    },
    // DAG: persistence/
    {
      files: ['src/persistence/**/*.ts'],
      ignores: ['**/*.test.ts'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            paths: GLOBAL_BARREL_PATHS,
            patterns: [
              ...PURE_DOMAIN_UI_BANS,
              {
                group: [
                  '**/sim/**',
                  '**/presets/**',
                  '**/features/**',
                  '**/app/**',
                  '**/shared/**',
                ],
                message: 'persistence/ must only depend on domain/ and state/.',
              },
            ],
          },
        ],
      },
    },
    // DAG: shared/
    {
      files: ['src/shared/**/*.ts'],
      ignores: ['**/*.test.ts'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            paths: GLOBAL_BARREL_PATHS,
            patterns: [
              {
                group: [
                  'lit',
                  'lit/*',
                  'stagebus/define*',
                  'stagebus/audio-ui*',
                  'stagebus/charts',
                  'stagebus/canvas',
                ],
                message: 'shared/ must not import Lit or heavy UI/chart/canvas modules.',
              },
              {
                group: [
                  '**/sim/**',
                  '**/state/**',
                  '**/persistence/**',
                  '**/presets/**',
                  '**/features/**',
                  '**/app/**',
                ],
                message:
                  'shared/ must not depend on sim/, state/, persistence/, presets/, features/, or app/.',
              },
            ],
          },
        ],
      },
    },
    // App shell lazy-feature isolation (must go through app/lazy-features.ts)
    {
      files: ['src/app/**/*.ts'],
      ignores: ['src/app/lazy-features.ts', '**/*.test.ts'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            paths: [
              ...GLOBAL_BARREL_PATHS,
              {
                name: 'stagebus/define/sbus-help-modal',
                message:
                  'sbus-help-modal must only be loaded dynamically via app/lazy-features.ts.',
              },
            ],
            patterns: LAZY_FEATURE_STATIC_BANS,
          },
        ],
      },
    },
    // Feature isolation rules
    ...FEATURE_NAMES.map(makeFeatureIsolationConfig),
  ],
});
