// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import js from '@eslint/js';
import prettierConfig from 'eslint-config-prettier';
import globals from 'globals';
import { createSbusEslintConfig } from 'stagebus/eslint';
import tseslint from 'typescript-eslint';

const GLOBAL_BARREL_BANS = [
  {
    pattern: 'stagebus/ui',
    message:
      'Import leaf subpaths (stagebus/ui/*, stagebus/define/*, stagebus/utils) instead of stagebus/ui.',
  },
  {
    pattern: 'stagebus/ui/all',
    message: 'Import leaf subpaths (stagebus/ui/*, stagebus/define/*) instead of stagebus/ui/all.',
  },
  {
    pattern: 'stagebus/audio-ui',
    message:
      'Import leaf subpaths (stagebus/audio-ui/*, stagebus/define/*) instead of stagebus/audio-ui.',
  },
  {
    pattern: 'stagebus/audio-ui/all',
    message:
      'Import leaf subpaths (stagebus/audio-ui/*, stagebus/define/*) instead of stagebus/audio-ui/all.',
  },
  {
    pattern: 'stagebus/contracts',
    message: 'Import leaf subpaths (stagebus/contracts/wss*) instead of stagebus/contracts.',
  },
];

const PURE_UI_PACKAGE_BANS = [
  ...GLOBAL_BARREL_BANS,
  {
    pattern: 'lit',
    message: 'Pure domain/sim/state/persistence modules must not import lit.',
  },
  {
    pattern: 'lit/*',
    message: 'Pure domain/sim/state/persistence modules must not import lit.',
  },
  {
    pattern: 'stagebus/define*',
    message:
      'Pure domain/sim/state/persistence modules must not import UI, chart, or canvas subpaths.',
  },
  {
    pattern: 'stagebus/ui*',
    message:
      'Pure domain/sim/state/persistence modules must not import UI, chart, or canvas subpaths.',
  },
  {
    pattern: 'stagebus/audio-ui*',
    message:
      'Pure domain/sim/state/persistence modules must not import UI, chart, or canvas subpaths.',
  },
  {
    pattern: 'stagebus/charts*',
    message:
      'Pure domain/sim/state/persistence modules must not import UI, chart, or canvas subpaths.',
  },
  {
    pattern: 'stagebus/canvas*',
    message:
      'Pure domain/sim/state/persistence modules must not import UI, chart, or canvas subpaths.',
  },
];

const WORKER_AND_DOMAIN_NON_UI_BANS = [
  ...GLOBAL_BARREL_BANS,
  {
    pattern: 'lit',
    message: 'Pure domain/sim/state/persistence modules must not import lit.',
  },
  {
    pattern: 'lit/*',
    message: 'Pure domain/sim/state/persistence modules must not import lit.',
  },
  {
    pattern: 'stagebus/define*',
    message:
      'Pure domain/sim/state/persistence modules must not import UI, chart, or canvas subpaths.',
  },
  {
    pattern: 'stagebus/audio-ui*',
    message:
      'Pure domain/sim/state/persistence modules must not import UI, chart, or canvas subpaths.',
  },
  {
    pattern: 'stagebus/charts*',
    message:
      'Pure domain/sim/state/persistence modules must not import UI, chart, or canvas subpaths.',
  },
  {
    pattern: 'stagebus/canvas*',
    message:
      'Pure domain/sim/state/persistence modules must not import UI, chart, or canvas subpaths.',
  },
  {
    pattern: 'stagebus/pwa*',
    message: 'Domain/sim/preset modules must not import PWA, reactive state, or doc-tools.',
  },
  {
    pattern: 'stagebus/state*',
    message: 'Domain/sim/preset modules must not import PWA, reactive state, or doc-tools.',
  },
  {
    pattern: 'stagebus/doc-tools*',
    message: 'Domain/sim/preset modules must not import PWA, reactive state, or doc-tools.',
  },
];

const WORKER_AND_DOMAIN_PACKAGE_BANS = [
  ...PURE_UI_PACKAGE_BANS,
  {
    pattern: 'stagebus/pwa*',
    message: 'Domain/sim/preset modules must not import PWA, reactive state, or doc-tools.',
  },
  {
    pattern: 'stagebus/state*',
    message: 'Domain/sim/preset modules must not import PWA, reactive state, or doc-tools.',
  },
  {
    pattern: 'stagebus/doc-tools*',
    message: 'Domain/sim/preset modules must not import PWA, reactive state, or doc-tools.',
  },
];

const LAZY_FEATURE_RESOLVED_BANS = [
  {
    prefix: 'src/app/wss-session-runtime',
    allowTypeImports: true,
    message: 'Lazy features must only be loaded dynamically via app/lazy-features.ts.',
  },
  {
    prefix: 'src/embed/wss-embed-controller',
    allowTypeImports: true,
    message: 'Lazy features must only be loaded dynamically via app/lazy-features.ts.',
  },
  {
    prefix: 'src/features/start/wss-start-picker',
    allowTypeImports: true,
    message: 'Lazy features must only be loaded dynamically via app/lazy-features.ts.',
  },
  {
    prefix: 'src/features/event-speakers/event-speakers-panel',
    allowTypeImports: true,
    message: 'Lazy features must only be loaded dynamically via app/lazy-features.ts.',
  },
  {
    prefix: 'src/features/speaker-card/wss-speaker-card-view',
    allowTypeImports: true,
    message: 'Lazy features must only be loaded dynamically via app/lazy-features.ts.',
  },
  {
    prefix: 'src/features/inspectors/dsp-group/dsp-group-inspector',
    message: 'Lazy features must only be loaded dynamically via app/lazy-features.ts.',
  },
  {
    prefix: 'src/features/inspectors/virtual-mic/virtual-mic-inspector',
    message: 'Lazy features must only be loaded dynamically via app/lazy-features.ts.',
  },
  {
    prefix: 'src/features/speaker-library/speaker-library-modal',
    message: 'Lazy features must only be loaded dynamically via app/lazy-features.ts.',
  },
  {
    prefix: 'src/features/charts/chart-panel',
    message: 'Lazy features must only be loaded dynamically via app/lazy-features.ts.',
  },
];

const LAZY_FEATURE_PACKAGE_BANS = [
  {
    pattern: 'stagebus/define/sbus-help-modal',
    message: 'sbus-help-modal must only be loaded dynamically via app/lazy-features.ts.',
  },
  {
    pattern: 'stagebus/define/sbus-session-conflict-dialog',
    message:
      'sbus-session-conflict-dialog must only be loaded dynamically via app/lazy-features.ts.',
  },
];

export default createSbusEslintConfig({
  js,
  tseslint,
  globals,
  prettierConfig,
  rootDir: import.meta.dirname,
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
  boundaries: [
    // Global barrel bans across all source and test files
    {
      from: ['main.ts', 'src/', 'tests/'],
      disallowPackages: GLOBAL_BARREL_BANS,
    },
    // DAG: domain/ (pure, zero-DOM, worker-safe)
    {
      from: ['src/domain/'],
      exceptFrom: ['**/*.test.ts'],
      disallowPackages: WORKER_AND_DOMAIN_PACKAGE_BANS,
      disallowResolved: [
        {
          prefix: 'src/sim/',
          message:
            'domain/ must not depend on sim/, state/, persistence/, presets/, features/, app/, embed/, or shared/.',
        },
        {
          prefix: 'src/state/',
          message:
            'domain/ must not depend on sim/, state/, persistence/, presets/, features/, app/, embed/, or shared/.',
        },
        {
          prefix: 'src/persistence/',
          message:
            'domain/ must not depend on sim/, state/, persistence/, presets/, features/, app/, embed/, or shared/.',
        },
        {
          prefix: 'src/presets/',
          message:
            'domain/ must not depend on sim/, state/, persistence/, presets/, features/, app/, embed/, or shared/.',
        },
        {
          prefix: 'src/features/',
          message:
            'domain/ must not depend on sim/, state/, persistence/, presets/, features/, app/, embed/, or shared/.',
        },
        {
          prefix: 'src/app/',
          message:
            'domain/ must not depend on sim/, state/, persistence/, presets/, features/, app/, embed/, or shared/.',
        },
        {
          prefix: 'src/embed/',
          message:
            'domain/ must not depend on sim/, state/, persistence/, presets/, features/, app/, embed/, or shared/.',
        },
        {
          prefix: 'src/shared/',
          message:
            'domain/ must not depend on sim/, state/, persistence/, presets/, features/, app/, embed/, or shared/.',
        },
      ],
    },
    // DAG: presets/ (pure scene factories; preset-index.ts may use stagebus/ui/lazy-load for loadOnce)
    {
      from: ['src/presets/'],
      exceptFrom: ['**/*.test.ts'],
      disallowPackages: WORKER_AND_DOMAIN_NON_UI_BANS,
      disallowResolved: [
        {
          prefix: 'src/sim/',
          message: 'presets/ must only depend on domain/ and stagebus acoustic/dsp defaults.',
        },
        {
          prefix: 'src/state/',
          message: 'presets/ must only depend on domain/ and stagebus acoustic/dsp defaults.',
        },
        {
          prefix: 'src/persistence/',
          message: 'presets/ must only depend on domain/ and stagebus acoustic/dsp defaults.',
        },
        {
          prefix: 'src/features/',
          message: 'presets/ must only depend on domain/ and stagebus acoustic/dsp defaults.',
        },
        {
          prefix: 'src/app/',
          message: 'presets/ must only depend on domain/ and stagebus acoustic/dsp defaults.',
        },
        {
          prefix: 'src/shared/',
          message: 'presets/ must only depend on domain/ and stagebus acoustic/dsp defaults.',
        },
      ],
    },
    {
      from: ['src/presets/'],
      exceptFrom: ['src/presets/preset-index.ts', '**/*.test.ts'],
      disallowPackages: [
        {
          pattern: 'stagebus/ui*',
          message: 'Preset scene modules must not import stagebus/ui* subpaths.',
        },
      ],
    },
    {
      from: ['src/presets/preset-index.ts'],
      disallowPackages: [
        {
          pattern: 'stagebus/ui/styles*',
          message: 'preset-index.ts may only import stagebus/ui/lazy-load.',
        },
        {
          pattern: 'stagebus/ui/controllers*',
          message: 'preset-index.ts may only import stagebus/ui/lazy-load.',
        },
        {
          pattern: 'stagebus/ui/modal*',
          message: 'preset-index.ts may only import stagebus/ui/lazy-load.',
        },
        {
          pattern: 'stagebus/ui/toast*',
          message: 'preset-index.ts may only import stagebus/ui/lazy-load.',
        },
        {
          pattern: 'stagebus/ui/popover*',
          message: 'preset-index.ts may only import stagebus/ui/lazy-load.',
        },
        {
          pattern: 'stagebus/ui/entity-tree*',
          message: 'preset-index.ts may only import stagebus/ui/lazy-load.',
        },
        {
          pattern: 'stagebus/ui/icons*',
          message: 'preset-index.ts may only import stagebus/ui/lazy-load.',
        },
        {
          pattern: 'stagebus/ui/inspector*',
          message: 'preset-index.ts may only import stagebus/ui/lazy-load.',
        },
        {
          pattern: 'stagebus/ui/keyboard*',
          message: 'preset-index.ts may only import stagebus/ui/lazy-load.',
        },
        {
          pattern: 'stagebus/ui/combobox*',
          message: 'preset-index.ts may only import stagebus/ui/lazy-load.',
        },
        {
          pattern: 'stagebus/ui/confirm-dialog*',
          message: 'preset-index.ts may only import stagebus/ui/lazy-load.',
        },
        {
          pattern: 'stagebus/ui/help-modal*',
          message: 'preset-index.ts may only import stagebus/ui/lazy-load.',
        },
        {
          pattern: 'stagebus/ui/status-banner*',
          message: 'preset-index.ts may only import stagebus/ui/lazy-load.',
        },
        {
          pattern: 'stagebus/ui/announce*',
          message: 'preset-index.ts may only import stagebus/ui/lazy-load.',
        },
      ],
    },
    // DAG: sim/worker/ (pure worker solvers)
    {
      from: ['src/sim/worker/'],
      exceptFrom: ['**/*.test.ts'],
      disallowPackages: WORKER_AND_DOMAIN_PACKAGE_BANS,
      disallowResolved: [
        {
          prefix: 'src/sim/*.{ts,js,mjs}',
          message: 'sim/worker/ must only depend on domain/ and stagebus dsp/acoustics.',
        },
        {
          prefix: 'src/state/',
          message: 'sim/worker/ must only depend on domain/ and stagebus dsp/acoustics.',
        },
        {
          prefix: 'src/persistence/',
          message: 'sim/worker/ must only depend on domain/ and stagebus dsp/acoustics.',
        },
        {
          prefix: 'src/presets/',
          message: 'sim/worker/ must only depend on domain/ and stagebus dsp/acoustics.',
        },
        {
          prefix: 'src/features/',
          message: 'sim/worker/ must only depend on domain/ and stagebus dsp/acoustics.',
        },
        {
          prefix: 'src/app/',
          message: 'sim/worker/ must only depend on domain/ and stagebus dsp/acoustics.',
        },
        {
          prefix: 'src/shared/',
          message: 'sim/worker/ must only depend on domain/ and stagebus dsp/acoustics.',
        },
      ],
    },
    // DAG: sim/*.ts (main-thread simulation orchestration)
    {
      from: ['src/sim/'],
      exceptFrom: ['src/sim/worker/', '**/*.test.ts'],
      disallowPackages: WORKER_AND_DOMAIN_PACKAGE_BANS,
      disallowResolved: [
        {
          prefix: 'src/state/',
          message:
            'sim/ must not depend on state/, persistence/, presets/, features/, app/, or shared/.',
        },
        {
          prefix: 'src/persistence/',
          message:
            'sim/ must not depend on state/, persistence/, presets/, features/, app/, or shared/.',
        },
        {
          prefix: 'src/presets/',
          message:
            'sim/ must not depend on state/, persistence/, presets/, features/, app/, or shared/.',
        },
        {
          prefix: 'src/features/',
          message:
            'sim/ must not depend on state/, persistence/, presets/, features/, app/, or shared/.',
        },
        {
          prefix: 'src/app/',
          message:
            'sim/ must not depend on state/, persistence/, presets/, features/, app/, or shared/.',
        },
        {
          prefix: 'src/shared/',
          message:
            'sim/ must not depend on state/, persistence/, presets/, features/, app/, or shared/.',
        },
        {
          prefix: 'src/sim/worker/summation-solver',
          message: 'sim/ must not import worker solver internals directly.',
        },
        {
          prefix: 'src/sim/worker/virtual-mic-solver',
          message: 'sim/ must not import worker solver internals directly.',
        },
      ],
    },
    {
      from: ['src/sim/'],
      exceptFrom: ['src/sim/worker/', 'src/sim/sim-controller.ts', '**/*.test.ts'],
      disallowResolved: [
        {
          prefix: 'src/sim/worker/',
          message:
            'Only sim-controller.ts may dynamically load sim/worker/sim-worker-core or sim.worker.',
        },
      ],
    },
    // DAG: state/
    {
      from: ['src/state/'],
      exceptFrom: ['**/*.test.ts'],
      disallowPackages: PURE_UI_PACKAGE_BANS,
      disallowResolved: [
        { prefix: 'src/sim/', message: 'state/ must only depend on domain/ and stagebus/state.' },
        {
          prefix: 'src/persistence/',
          message: 'state/ must only depend on domain/ and stagebus/state.',
        },
        {
          prefix: 'src/presets/',
          message: 'state/ must only depend on domain/ and stagebus/state.',
        },
        {
          prefix: 'src/features/',
          message: 'state/ must only depend on domain/ and stagebus/state.',
        },
        { prefix: 'src/app/', message: 'state/ must only depend on domain/ and stagebus/state.' },
        {
          prefix: 'src/shared/',
          message: 'state/ must only depend on domain/ and stagebus/state.',
        },
      ],
    },
    // DAG: persistence/
    {
      from: ['src/persistence/'],
      exceptFrom: ['**/*.test.ts'],
      disallowPackages: PURE_UI_PACKAGE_BANS,
      disallowResolved: [
        { prefix: 'src/sim/', message: 'persistence/ must only depend on domain/ and state/.' },
        { prefix: 'src/presets/', message: 'persistence/ must only depend on domain/ and state/.' },
        {
          prefix: 'src/features/',
          message: 'persistence/ must only depend on domain/ and state/.',
        },
        { prefix: 'src/app/', message: 'persistence/ must only depend on domain/ and state/.' },
        { prefix: 'src/shared/', message: 'persistence/ must only depend on domain/ and state/.' },
      ],
    },
    // DAG: shared/
    {
      from: ['src/shared/'],
      exceptFrom: ['**/*.test.ts'],
      disallowPackages: [
        ...GLOBAL_BARREL_BANS,
        {
          pattern: 'lit',
          message: 'shared/ must not import Lit or heavy UI/chart/canvas modules.',
        },
        {
          pattern: 'lit/*',
          message: 'shared/ must not import Lit or heavy UI/chart/canvas modules.',
        },
        {
          pattern: 'stagebus/define*',
          message: 'shared/ must not import Lit or heavy UI/chart/canvas modules.',
        },
        {
          pattern: 'stagebus/audio-ui*',
          message: 'shared/ must not import Lit or heavy UI/chart/canvas modules.',
        },
        {
          pattern: 'stagebus/charts*',
          message: 'shared/ must not import Lit or heavy UI/chart/canvas modules.',
        },
        {
          pattern: 'stagebus/canvas*',
          message: 'shared/ must not import Lit or heavy UI/chart/canvas modules.',
        },
      ],
      disallowResolved: [
        {
          prefix: 'src/sim/',
          message:
            'shared/ must not depend on sim/, state/, persistence/, presets/, features/, or app/.',
        },
        {
          prefix: 'src/state/',
          message:
            'shared/ must not depend on sim/, state/, persistence/, presets/, features/, or app/.',
        },
        {
          prefix: 'src/persistence/',
          message:
            'shared/ must not depend on sim/, state/, persistence/, presets/, features/, or app/.',
        },
        {
          prefix: 'src/presets/',
          message:
            'shared/ must not depend on sim/, state/, persistence/, presets/, features/, or app/.',
        },
        {
          prefix: 'src/features/',
          message:
            'shared/ must not depend on sim/, state/, persistence/, presets/, features/, or app/.',
        },
        {
          prefix: 'src/app/',
          message:
            'shared/ must not depend on sim/, state/, persistence/, presets/, features/, or app/.',
        },
      ],
    },
    // DAG: embed/ (pure StageManifest embed helpers, asset cache, demand summary, vector SVGs)
    {
      from: ['src/embed/'],
      exceptFrom: ['**/*.test.ts'],
      disallowPackages: [
        ...GLOBAL_BARREL_BANS,
        {
          pattern: 'lit',
          allowTypeImports: true,
          message: 'embed/ modules must not import Lit runtime.',
        },
        {
          pattern: 'lit/*',
          message: 'embed/ modules must not import lit/* subpaths.',
        },
        {
          pattern: 'stagebus/define*',
          message: 'embed/ modules must not import UI, chart, or canvas subpaths.',
        },
        {
          pattern: 'stagebus/ui*',
          message: 'embed/ modules must not import UI, chart, or canvas subpaths.',
        },
        {
          pattern: 'stagebus/audio-ui*',
          message: 'embed/ modules must not import UI, chart, or canvas subpaths.',
        },
        {
          pattern: 'stagebus/charts*',
          message: 'embed/ modules must not import UI, chart, or canvas subpaths.',
        },
        {
          pattern: 'stagebus/canvas*',
          message: 'embed/ modules must not import UI, chart, or canvas subpaths.',
        },
      ],
      disallowResolved: [
        { prefix: 'src/app/', message: 'embed/ must not depend on app/.' },
        { prefix: 'src/sim/', message: 'embed/ must not depend on sim/.' },
        { prefix: 'src/presets/', message: 'embed/ must not depend on presets/.' },
      ],
    },
    {
      from: ['src/embed/'],
      exceptFrom: ['src/embed/wss-catalog-assets.ts', '**/*.test.ts'],
      disallowResolved: [
        {
          prefix: 'src/features/',
          message:
            'embed/ modules must not depend on features/ (only wss-catalog-assets.ts may dynamically import gll-importer.ts).',
        },
      ],
    },
    {
      from: ['src/embed/wss-catalog-assets.ts'],
      disallowResolved: [
        {
          prefix: 'src/features/speaker-library/speaker-library-modal',
          message:
            'wss-catalog-assets.ts may only import importers/gll-importer.ts from features/.',
        },
        {
          prefix: 'src/features/topbar/',
          message:
            'wss-catalog-assets.ts may only import importers/gll-importer.ts from features/.',
        },
        {
          prefix: 'src/features/sidebar/',
          message:
            'wss-catalog-assets.ts may only import importers/gll-importer.ts from features/.',
        },
        {
          prefix: 'src/features/viewport/',
          message:
            'wss-catalog-assets.ts may only import importers/gll-importer.ts from features/.',
        },
        {
          prefix: 'src/features/charts/',
          message:
            'wss-catalog-assets.ts may only import importers/gll-importer.ts from features/.',
        },
        {
          prefix: 'src/features/inspectors/',
          message:
            'wss-catalog-assets.ts may only import importers/gll-importer.ts from features/.',
        },
        {
          prefix: 'src/features/projects/',
          message:
            'wss-catalog-assets.ts may only import importers/gll-importer.ts from features/.',
        },
        {
          prefix: 'src/features/start/',
          message:
            'wss-catalog-assets.ts may only import importers/gll-importer.ts from features/.',
        },
        {
          prefix: 'src/features/event-speakers/',
          message:
            'wss-catalog-assets.ts may only import importers/gll-importer.ts from features/.',
        },
        {
          prefix: 'src/features/speaker-card/',
          message:
            'wss-catalog-assets.ts may only import importers/gll-importer.ts from features/.',
        },
      ],
    },
    // App shell lazy-feature isolation (must go through app/lazy-features.ts)
    {
      from: ['main.ts', 'src/app/'],
      exceptFrom: ['src/app/lazy-features.ts', '**/*.test.ts'],
      disallowPackages: LAZY_FEATURE_PACKAGE_BANS,
      disallowResolved: [
        ...LAZY_FEATURE_RESOLVED_BANS,
        {
          prefix: 'src/sim/worker/',
          message: 'app/ must not import simulation worker internals.',
        },
      ],
    },
    // Features: auto sibling isolation + disallow app/, sim/, lazy targets, and lazy define packages
    {
      from: ['src/features/'],
      exceptFrom: ['**/*.test.ts'],
      isolateSiblings: {
        root: 'src/features',
        message: 'Features under src/features/ must not import across sibling feature boundaries.',
      },
      disallowPackages: LAZY_FEATURE_PACKAGE_BANS,
      disallowResolved: [
        ...LAZY_FEATURE_RESOLVED_BANS,
        { prefix: 'src/app/', message: 'Features must not import from app/.' },
        {
          prefix: 'src/sim/worker/',
          message: 'Features must not import simulation worker solvers directly.',
        },
        {
          prefix: 'src/sim/*.{ts,js,mjs}',
          allowTypeImports: true,
          message: 'Features may only import types from sim/ (use domain/ for runtime logic).',
        },
      ],
    },
    // Features other than topbar must not import presets/
    {
      from: ['src/features/'],
      exceptFrom: ['src/features/topbar/', '**/*.test.ts'],
      disallowResolved: [
        {
          prefix: 'src/presets/',
          message: 'Features must not import presets/ directly (only app/ and topbar/ metadata).',
        },
      ],
    },
    // Topbar may import presets/preset-index.ts metadata only, never individual preset scene modules
    {
      from: ['src/features/topbar/'],
      exceptFrom: ['**/*.test.ts'],
      disallowResolved: [
        {
          prefix: 'src/presets/club-cardioid-pa',
          message:
            'features/topbar/ must only import presets/preset-index.ts metadata, not preset scene factories.',
        },
        {
          prefix: 'src/presets/festival-endfire-delays',
          message:
            'features/topbar/ must only import presets/preset-index.ts metadata, not preset scene factories.',
        },
        {
          prefix: 'src/presets/theater-raked-balcony',
          message:
            'features/topbar/ must only import presets/preset-index.ts metadata, not preset scene factories.',
        },
      ],
    },
  ],
  disallowDynamicImports: {
    files: ['main.ts', 'src/**/*.ts'],
    allowFiles: [
      'src/app/lazy-features.ts',
      'src/presets/preset-index.ts',
      'src/sim/sim-controller.ts',
      'src/features/speaker-library/importers/import-dispatch.ts',
      'src/persistence/project-file-io.ts',
      'src/persistence/project-bundle-codec.ts',
      'src/embed/wss-catalog-assets.ts',
    ],
    allowMetaUrlFiles: ['src/sim/sim-controller.ts'],
    ignores: ['**/*.test.ts', '**/*.spec.ts', '**/*.d.ts'],
  },
  noDomGlobals: {
    files: [
      'src/domain/**/*.ts',
      'src/presets/**/*.ts',
      'src/state/**/*.ts',
      'src/embed/wss-embed-summary.ts',
      'src/embed/wss-summary-svg.ts',
    ],
    workerFiles: ['src/sim/worker/**/*.ts'],
    ignores: ['**/*.test.ts'],
  },
  bannedFilenamePatterns: true,
  extraConfigs: [
    // Keep static value-import ban on sim-worker-core and sim.worker in sim-controller.ts (dynamic import() / new URL is allowed)
    {
      files: ['src/sim/sim-controller.ts'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: [
              {
                group: ['**/sim-worker-core*'],
                allowTypeImports: true,
                message:
                  'sim-controller.ts must dynamically import sim-worker-core only in fallback mode (type-only static imports are allowed).',
              },
              {
                group: ['**/sim.worker*'],
                message:
                  'sim-controller.ts must spawn sim.worker via new URL(..., import.meta.url), not static import.',
              },
            ],
          },
        ],
      },
    },
  ],
});
