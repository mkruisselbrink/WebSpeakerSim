// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import path from 'node:path';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');

const eslint = new ESLint({
  cwd: REPO_ROOT,
  overrideConfigFile: path.resolve(REPO_ROOT, 'eslint.config.js'),
});

const HEADER = [
  '// Copyright (C) 2026 WebSpeakerSim Contributors',
  '// SPDX-License-Identifier: MIT',
  '',
  '/** Boundary probe fixture. */',
  '',
].join('\n');

async function lintSnippet(relFilePath: string, body: string): Promise<readonly string[]> {
  const results = await eslint.lintText(`${HEADER}${body}\n`, {
    filePath: path.resolve(REPO_ROOT, relFilePath),
  });
  return results.flatMap((r) =>
    r.messages.filter((m) => m.severity === 2).map((m) => `${m.ruleId ?? 'unknown'}: ${m.message}`),
  );
}

describe('ESLint architectural boundary probes', () => {
  it('rejects features/charts importing sim/worker/summation-solver', async () => {
    const errors = await lintSnippet(
      'src/features/charts/probe.ts',
      `import { evaluatePlanGrid } from '../../sim/worker/summation-solver.js';\nexport const fn = evaluatePlanGrid;`,
    );
    expect(errors.some((e) => e.startsWith('sbus/import-boundaries:'))).toBe(true);
  });

  it('rejects features/topbar importing individual preset scene factories while allowing preset-index metadata', async () => {
    const badErrors = await lintSnippet(
      'src/features/topbar/probe.ts',
      `import { createFestivalEndfireDelaysScene } from '../../presets/festival-endfire-delays.js';\nexport const fn = createFestivalEndfireDelaysScene;`,
    );
    expect(badErrors.some((e) => e.startsWith('sbus/import-boundaries:'))).toBe(true);

    const goodErrors = await lintSnippet(
      'src/features/topbar/probe-ok.ts',
      `import { DEMO_VENUE_PRESETS } from '../../presets/preset-index.js';\n/** Valid probe export. */\nexport const list = DEMO_VENUE_PRESETS;`,
    );
    expect(goodErrors).toEqual([]);
  });

  it('rejects any src/sim/*.ts module importing state/', async () => {
    const errors = await lintSnippet(
      'src/sim/helper.ts',
      `import { ProjectStore } from '../state/project-store.js';\nexport const StoreRef = ProjectStore;`,
    );
    expect(errors.some((e) => e.startsWith('sbus/import-boundaries:'))).toBe(true);
  });

  it('rejects cross-feature imports and auto-isolates new unregistered feature folders', async () => {
    const crossFeatureErrors = await lintSnippet(
      'src/features/viewport/probe.ts',
      `import { renderSceneSidebar } from '../sidebar/scene-sidebar.js';\nexport const fn = renderSceneSidebar;`,
    );
    expect(crossFeatureErrors.some((e) => e.startsWith('sbus/import-boundaries:'))).toBe(true);

    const newFolderErrors = await lintSnippet(
      'src/features/probe-new/panel.ts',
      `import { renderSceneSidebar } from '../sidebar/scene-sidebar.js';\nexport const fn = renderSceneSidebar;`,
    );
    expect(newFolderErrors.some((e) => e.startsWith('sbus/import-boundaries:'))).toBe(true);
  });

  it('rejects static imports of lazy feature modules and sbus-help-modal outside lazy-features.ts', async () => {
    const appModalErrors = await lintSnippet(
      'src/app/probe.ts',
      `import '../features/speaker-library/speaker-library-modal.js';\nexport const x = 1;`,
    );
    expect(appModalErrors.some((e) => e.startsWith('sbus/import-boundaries:'))).toBe(true);

    const helpModalErrors = await lintSnippet(
      'src/features/topbar/probe-help.ts',
      `import 'stagebus/define/sbus-help-modal';\nexport const x = 1;`,
    );
    expect(helpModalErrors.some((e) => e.startsWith('sbus/import-boundaries:'))).toBe(true);
  });

  it('rejects dynamic import() outside approved lazy-loading entry points', async () => {
    const errors = await lintSnippet(
      'src/features/viewport/probe-dyn.ts',
      `export const loadChart = () => import('../charts/chart-panel.js');`,
    );
    expect(errors.some((e) => e.startsWith('no-restricted-syntax:'))).toBe(true);
  });

  it('rejects DOM/browser globals in domain/, sim/worker/, presets/, and state/', async () => {
    const filesAndSnippets: Array<[string, string]> = [
      ['src/domain/probe-dom.ts', `export const w = window.innerWidth;`],
      ['src/sim/worker/probe-dom.ts', `export const d = document.title;`],
      ['src/presets/probe-dom.ts', `export const s = localStorage.getItem('x');`],
      ['src/state/probe-dom.ts', `export const n = navigator.userAgent;`],
    ];
    for (const [filePath, body] of filesAndSnippets) {
      const errors = await lintSnippet(filePath, body);
      expect(
        errors.some((e) => e.startsWith('no-restricted-globals:') || e.startsWith('no-undef:')),
        `Expected DOM global lint error in ${filePath}, got: ${errors.join('; ')}`,
      ).toBe(true);
    }
  });

  it('rejects grab-bag *-helpers.ts and *-sections.ts filenames', async () => {
    const helperErrors = await lintSnippet(
      'src/domain/scene/probe-helpers.ts',
      `export const x = 1;`,
    );
    expect(helperErrors.some((e) => e.startsWith('sbus/no-grab-bag-filenames:'))).toBe(true);

    const sectionErrors = await lintSnippet(
      'src/features/inspectors/probe-sections.ts',
      `export const x = 1;`,
    );
    expect(sectionErrors.some((e) => e.startsWith('sbus/no-grab-bag-filenames:'))).toBe(true);
  });

  it('rejects stagebus barrel imports and allows type-only sim-controller imports in features', async () => {
    const barrelErrors = await lintSnippet(
      'src/features/topbar/probe-barrel.ts',
      `import 'stagebus/ui';\nexport const x = 1;`,
    );
    expect(barrelErrors.some((e) => e.startsWith('sbus/import-boundaries:'))).toBe(true);

    const validTypeErrors = await lintSnippet(
      'src/features/charts/probe-type-ok.ts',
      `import type { SimulationSnapshot } from '../../sim/sim-controller.js';\n/** Valid probe export. */\nexport type Snap = SimulationSnapshot;`,
    );
    expect(validTypeErrors).toEqual([]);
  });

  it('rejects sim/worker importing sim/*.ts, depth-3 cross-feature imports, runtime sim-controller in features, and cross-layer re-exports', async () => {
    const workerToSimErrors = await lintSnippet(
      'src/sim/worker/probe-up.ts',
      `import { SimulationController } from '../sim-controller.js';\nexport const C = SimulationController;`,
    );
    expect(workerToSimErrors.some((e) => e.startsWith('sbus/import-boundaries:'))).toBe(true);

    const depth3FeatureErrors = await lintSnippet(
      'src/features/inspectors/virtual-mic/probe-deep.ts',
      `import { renderSceneSidebar } from '../../sidebar/scene-sidebar.js';\nexport const fn = renderSceneSidebar;`,
    );
    expect(depth3FeatureErrors.some((e) => e.startsWith('sbus/import-boundaries:'))).toBe(true);

    const runtimeSimInFeatureErrors = await lintSnippet(
      'src/features/charts/probe-runtime-sim.ts',
      `import { SimulationController } from '../../sim/sim-controller.js';\nexport const C = SimulationController;`,
    );
    expect(runtimeSimInFeatureErrors.some((e) => e.startsWith('sbus/import-boundaries:'))).toBe(
      true,
    );

    const reexportErrors = await lintSnippet(
      'src/persistence/probe-reexport.ts',
      `export { renderSceneSidebar } from '../features/sidebar/scene-sidebar.js';`,
    );
    expect(reexportErrors.some((e) => e.startsWith('sbus/import-boundaries:'))).toBe(true);
  });

  it('enforces M5 main.ts lazy-feature/worker bans and root-absolute path resolution', async () => {
    const mainLazyModal = await lintSnippet(
      'main.ts',
      `import './src/features/speaker-library/speaker-library-modal.js';\nexport const x = 1;`,
    );
    expect(mainLazyModal.some((e) => e.startsWith('sbus/import-boundaries:'))).toBe(true);

    const mainHelpModal = await lintSnippet(
      'main.ts',
      `import 'stagebus/define/sbus-help-modal';\nexport const x = 1;`,
    );
    expect(mainHelpModal.some((e) => e.startsWith('sbus/import-boundaries:'))).toBe(true);

    const mainWorker = await lintSnippet(
      'main.ts',
      `import { SimulationWorkerEngine } from './src/sim/worker/sim-worker-core.js';\nexport const E = SimulationWorkerEngine;`,
    );
    expect(mainWorker.some((e) => e.startsWith('sbus/import-boundaries:'))).toBe(true);

    const rootAbsLazy = await lintSnippet(
      'src/app/probe-root-abs.ts',
      `import '/src/features/charts/chart-panel.js';\nexport const x = 1;`,
    );
    expect(rootAbsLazy.some((e) => e.startsWith('sbus/import-boundaries:'))).toBe(true);
  });

  it('bans stagebus/ui/all and stagebus/audio-ui/all across main.ts, src/, and tests/', async () => {
    const cases: Array<[string, string]> = [
      ['main.ts', `import 'stagebus/ui/all';\nexport const x = 1;`],
      ['src/app/probe-all.ts', `import 'stagebus/audio-ui/all';\nexport const x = 1;`],
      ['tests/probe-all.ts', `import 'stagebus/ui/all';\nexport const x = 1;`],
    ];
    for (const [filePath, body] of cases) {
      const errors = await lintSnippet(filePath, body);
      expect(
        errors.some((e) => e.startsWith('sbus/import-boundaries:')),
        `Expected stagebus/*/all ban in ${filePath}, got: ${errors.join('; ')}`,
      ).toBe(true);
    }
  });

  it('enforces M5 noDomGlobals property access and workerFiles (allowing navigator/location in worker/)', async () => {
    const domPropErrors = await lintSnippet(
      'src/domain/probe-global-prop.ts',
      `export const w = globalThis.window;\nexport const d = self.document;`,
    );
    expect(
      domPropErrors.some((e) => e.startsWith('no-restricted-properties:')),
      `Expected no-restricted-properties in domain/, got: ${domPropErrors.join('; ')}`,
    ).toBe(true);

    const workerBadProp = await lintSnippet(
      'src/sim/worker/probe-worker-dom-prop.ts',
      `export const d = globalThis.document;`,
    );
    expect(
      workerBadProp.some((e) => e.startsWith('no-restricted-properties:')),
      `Expected no-restricted-properties in sim/worker/, got: ${workerBadProp.join('; ')}`,
    ).toBe(true);

    const workerAllowedGlobals = await lintSnippet(
      'src/sim/worker/probe-worker-ok.ts',
      `/** Valid worker globals probe. */\nexport const cores = navigator.hardwareConcurrency;\n/** Valid worker location probe. */\nexport const origin = location.origin;`,
    );
    expect(workerAllowedGlobals).toEqual([]);
  });

  it('enforces allowMetaUrlFiles only on sim-controller.ts, bans import.meta.glob, and restricts preset-index stagebus/ui imports', async () => {
    const metaUrlDisallowed = await lintSnippet(
      'src/app/probe-meta-url.ts',
      `export const u = new URL('../sim/worker/sim.worker.ts', import.meta.url);`,
    );
    expect(metaUrlDisallowed.some((e) => e.startsWith('sbus/no-meta-url-imports:'))).toBe(true);
    expect(metaUrlDisallowed.some((e) => e.startsWith('sbus/import-boundaries:'))).toBe(true);

    const metaUrlAllowedInSimController = await lintSnippet(
      'src/sim/sim-controller.ts',
      `/** Valid worker URL probe. */\nexport const u = new URL('./worker/sim.worker.ts', import.meta.url);`,
    );
    expect(metaUrlAllowedInSimController).toEqual([]);

    const globDisallowed = await lintSnippet(
      'src/app/probe-glob.ts',
      `export const mods = import.meta.glob('./*.ts');`,
    );
    expect(globDisallowed.some((e) => e.startsWith('no-restricted-syntax:'))).toBe(true);

    const presetUiModal = await lintSnippet(
      'src/presets/preset-index.ts',
      `import { sbusModalCss } from 'stagebus/ui/modal';\nexport const css = sbusModalCss;`,
    );
    expect(presetUiModal.some((e) => e.startsWith('sbus/import-boundaries:'))).toBe(true);
  });
});
