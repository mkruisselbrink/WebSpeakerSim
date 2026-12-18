# AGENTS.md — `WebSpeakerSim`

Operational rules and architectural invariants for coding agents modifying the standalone `WebSpeakerSim` repository. Shared DSP, acoustics, charting, state, PWA, UI, ESLint, contracts, and doc-tools primitives live in the `stagebus` dependency (`github:mkruisselbrink/stagebus`).

## Commands

- **Dev server (with `COOP`/`COEP` headers on port `5174`):** `npm run dev`
- **Dev server linked against a local `stagebus` checkout (instant HMR):** `LOCAL_STAGEBUS=../stagebus npm run dev`
- **Typecheck:** `npm run typecheck`
- **Lint:** `npm run lint`
- **Format / Check:** `npm run format` / `npm run format:check`
- **Unit & integration tests:** `npm test` (`stagebus/vitest` dual `node` + `happy-dom` projects; watch: `npm run test:watch`)
- **Production build & bundle budget:** `npm run build` && `npm run check:bundle` (`dist/index.html` entry `<= 320 kB` minified, `>= 6` lazy chunks)
- **Playwright E2E tests (port `5174`):** `npm run test:e2e`
- **Regenerate Retina documentation screenshots:** `npm run docs:screenshots`
- **Run full Critical User Journey (CUJ) suite & capture screenshots:** `npm run build && npm run docs:cujs`
- **Re-render CUJ Markdown guides without Playwright:** `npm run docs:cujs:render`

## Critical User Journeys (CUJ) & Visual Review

- **Domain-Grouped CUJ Runners (`docs/scripts/cuj-*.ts` → `docs/cujs/*.md`):**
  - Name CUJ runner scripts and generated Markdown guides strictly by functional domain (e.g. `cuj-venue-and-coverage.ts`, `cuj-subwoofer-arrays.ts`, `cuj-dsp-and-alignment.ts`, `cuj-library-and-persistence.ts`) — **never** by milestone, phase, or ticket labels.
  - Keep each runner's co-located `CUJ_SUITE_DOC` (`CujDomainSuiteDoc`) registered in `docs/scripts/cuj-registry.ts`. Tracked `docs/cujs/*.md` guides are generated from `CUJ_SUITE_DOC`; local Retina screenshots in `docs/cujs/images/` are gitignored.
- **Required Verification & Visual/Ergonomics Review on Every User-Facing Change:**
  - Whenever adding or modifying user-facing workflows, inspectors, modals, viewports, or charts, update the relevant domain CUJ runner(s), run `npm run build && npm run docs:cujs` (or `npm run docs:cujs:render` for doc-only updates), and run the shared **CUJ Visual, Ergonomics & Workflow Review Protocol** at `node_modules/stagebus/skills/cuj-visual-review/SKILL.md` (or `../stagebus/skills/cuj-visual-review/SKILL.md` in the SoundTools workspace) before committing.
  - The fresh-context review loop must evaluate both **pixel-level visual craft** (clipping, alignment, contrast, overlapping pills/labels, canvas rendering) **and higher-level user ergonomics / workflow coherence** (clear affordances, progressive disclosure, feedback/guards, responsive ergonomics), and must surface any remaining **MINOR** findings to the user rather than silently dismissing them.
  - Ensure `npm test` (including `tests/docs-integrity.test.ts` validating `docs/cujs/*.md` images with zero orphans locally) passes before concluding.

## Coordinate System & Acoustic Physics Invariants

- **Right-Handed Metric Venue Coordinates (`meters`):**
  - **`+X` (Throw):** Stage (`X = 0 m`) toward audience / FOH (`-X` is upstage).
  - **`+Y` (Lateral):** Stage Left (`+Y`, top of Plan View); Stage Right is `-Y` (bottom of Plan View); centerline is `Y = 0 m`.
  - **`+Z` (Elevation):** Floor (`Z = 0 m`) upward toward ceiling.
  - **Euler Aiming Sign Conventions:** Negative `tiltDeg` (`-10°`) tilts a flown enclosure downward toward the floor. On a Stage-Left (`+Y`) cabinet, negative `azimuthDeg` (`-12°`) toes inward toward centerline (`Y = 0 m`). Mirror L/R pairs invert `y` and `azimuthDeg`.
- **Dedicated Simulation Worker (`src/sim/worker/sim.worker.ts`):**
  - Pure TypeScript + `stagebus/dsp` + `stagebus/acoustics` over contiguous `Float32Array` buffers (zero DOM / Lit imports). `SimulationController` (`src/sim/sim-controller.ts`) loads `./worker/sim-worker-core.js` dynamically only when `Worker` is unavailable.
  - Analytical DSP frequency-response evaluation defaults to `DSP_REFERENCE_SAMPLE_RATE_HZ = 192000` so high-frequency EQ and crossovers suffer zero bilinear Nyquist cramping near `16–20 kHz`.

## Browser Persistence Invariants (Do Not Rename)

Renaming any of these constants will break saved venue projects, imported `.gll`/`.clf`/`.frd` speaker libraries, or crash recovery:

- **`localStorage` Workspace Key:** `'wss.workspace.v1'` (`src/state/workspace-session.ts`)
- **`IndexedDB` Database:** `IDB_DATABASE_NAME = 'web-speaker-sim-db'`, `IDB_DATABASE_VERSION = 2` (`src/persistence/idb-repository.ts`, `fallbackMode: 'memory'`)
  - `'projects'` — Named saved venue scenes & colormap configs (`SavedProjectRecord`)
  - `'speakers'` — Custom spec-built & imported `.gll` / `.clf` / `.frd` loudspeaker definitions (`SpeakerDefinition`)
  - `'file-handles'` — Active `FileSystemFileHandle` for direct `Cmd/Ctrl + S` `.wss-project.json` save-in-place
- **Portable Project Bundle Format:** `format: 'wss-project-v1'` (`.wss-project.json`, bundling scene + colormap + custom speakers via `src/persistence/project-bundle-codec.ts` and `src/persistence/project-file-io.ts`)
- **Service Worker Cache Prefix:** `'wss-precache-'`, version `'v3'` (`vite.config.ts`)

## Viewport, Chart & UI Guardrails

- **Dual-Canvas Viewports (`src/features/viewport/`):** `<wss-viewport-panel>` uses `stagebus/canvas`'s `DualCanvasController` (`gl-heatmap-renderer.ts` for WebGL2 SPL LUTs & isoline contours + `canvas-cad-painter.ts` coordinating `cad-grid-ruler.ts`, `cad-zone-painter.ts`, `cad-entity-painter.ts`, and `cad-mic-painter.ts` with shared `occupiedPills` label collision avoidance and `drawColormapLegendBar`).
- **Module Size & Component Splitting (`max-lines: 500` enforced as ESLint error):** Keep modules focused and extract Shadow DOM CSS into `*.css.ts` with zero inline `style="..."` attributes across `src/`. When a UI component approaches the 500-LOC cap, split by extracting a child custom element (owning its own state) or a Lit `ReactiveController` (such as `ProjectFileController` or `StoreSubscriptionController`)—never a render function with a `>10`-field props bag or a grab-bag `*-helpers.ts` / `*-sections.ts` file.
- **Virtual Mic Charts & On-Chart EQ (`src/features/charts/wss-chart-adapter.ts`):** Maps `VirtualMicResponse[]`, `PlanGridResult` audience histograms, and selected `DspGroup` EQ bands into `<wss-chart-panel>` (subclassing `stagebus/charts`'s `SbusChartPanelBase`). When a `DspGroup` is selected on the `Magnitude` tab, `InteractiveEqOverlay` anchors `referenceZeroDbY` to the passband mean SPL so 0 dB filter handles sit directly over the acoustic SPL traces (`txKey` coalesces pointer drags into a single Undo step).
- **Predict-to-Measure `.FRD` Export:** `<wss-virtual-mic-inspector>` (`src/features/inspectors/virtual-mic/virtual-mic-inspector.ts`) exports predicted complex transfer functions (`FreqHz\tMagDb\tPhaseDeg`) via `stagebus/acoustics`'s `serializeFrdCurve`, directly importable into `WebSoundMeter`, and dispatches `'wss-notify'` custom events.
- **Test Layout & Selectors:** Co-locate unit tests alongside source files (`src/**/*.test.ts`, split cleanly across `node` and `happy-dom` projects in `vitest.config.ts`). Keep `tests/integration/` and the 4 domain E2E specs in `tests/e2e/` (`venue-and-coverage.spec.ts`, `subwoofer-arrays.spec.ts`, `dsp-and-alignment.spec.ts`, `library-and-persistence.spec.ts`) intact, and preserve all `data-testid` attributes.
- **SPDX Header:** Start every `.ts` / `.js` / `.mjs` file with:
  ```ts
  // Copyright (C) 2026 WebSpeakerSim Contributors
  // SPDX-License-Identifier: MIT
  ```
  _(Files in `src/features/speaker-library/importers/gll/` also carry `// Ported from gll-tools (https://github.com/cwBudde/gll-tools), Copyright (c) Christian-W. Budde (MIT)` and `LICENSE.gll-tools.md`.)_

## Acoustic Solver, Subwoofer Array & Alignment Invariants

- **3D Orientation, L/R Mirroring & Householder Image-Source Reflection (`src/domain/acoustics/`):**
  - `buildOrientationMatrix()` computes $R = R_z(\text{azimuth}) \cdot R_y(-\text{tilt}) \cdot R_x(\text{roll})$ where negative `tiltDeg` aims downward (`-Z`) and spherical balloon lookup angles (`polarDeg` $\in [0^\circ, 180^\circ]$, `meridianDeg` $\in [0^\circ, 360^\circ)$: `0° = +y_L` left, `90° = +z_L` top, `180° = -y_L` right, `270° = -z_L` bottom) are projected via $R^T(\mathbf{r} - \mathbf{s})$ with `MIN_PROPAGATION_DISTANCE_M = 0.25 m`.
  - When `ps.mirrorLeftRight === true` and `|ps.position.y| > 1e-3`, `expandSceneRadiators()` mirrors the twin (`${ps.id}:mirror`) across `Y = 0` by negating **`y`**, **`azimuthDeg`**, and **`rollDeg`** while keeping **`x`**, **`z`**, and **`tiltDeg`** unchanged (suppressing the twin when `|y| <= 1e-3` to prevent `+6 dB` self-stacking; only the primary cabinet draws a draggable CAD aim handle).
  - `reflectPoseAcrossPlane()` must apply the Householder reflection $M = I - 2\mathbf{n}\mathbf{n}^T$ to **both** the source position $\mathbf{s}'$ and every column of the basis matrix $R' = M R$ so floor reflections sample the cabinet's bottom lobe rather than its top lobe.
- **Precomputed Radiator Tables & Zero-Backlog Progressive Worker Coalescing (`src/sim/worker/summation-solver.ts`, `src/sim/sim-controller.ts`):**
  - `precomputeRadiatorTables()` pre-evaluates complex on-axis drive and linear off-axis directivity gain once per radiator per band outside the `(row, col)` receptor loop (`Float64Array` complex accumulators prevent precision loss across multi-band sums).
  - `SimulationController` allows at most one `EVALUATE_SCENE` request in flight (`inFlight`), coalescing intermediate edits into `pendingQuality`. Interactive drags evaluate a `'coarse'` grid (`~46 × 46`) immediately and schedule a `95 ms` trailing `'fine'` grid (`~96 × 96`).
  - Send custom/imported speaker 3D balloons to `sim.worker.ts` only via `UPSERT_SPEAKERS` when `changeKind === 'speakers'`—never embed `SpeakerDefinition` balloon arrays inside `EVALUATE_SCENE`.
- **Audience Surface Mask (`CELL_MASK_AUDIENCE`) & `-120 dB` Sentinel (`src/domain/acoustics/coverage-stats.ts`):**
  - When multiple enabled audience zones overlap at `(x, y)` (e.g. balcony overhanging orchestra), `resolvePlanPointSurface()` picks the highest-elevation (`z >= highestAudienceZ`) audience surface and prioritizes `'audience'` (`CELL_MASK_AUDIENCE = 1`) over `'stage'` (`CELL_MASK_STAGE = 2`) over background (`0`).
  - Any coverage statistic, SPL histogram (`computeAudienceSplHistogram`), or auto-scale range resolver (`resolveEffectiveSplRange`) must filter strictly by `surfaceMask[i] === CELL_MASK_AUDIENCE && splDb[i] > -110` (ignoring background cells and the `-120 dB` silence sentinel).
- **Virtual Mic Earliest-Arrival Phase Sync & Conjugate-Phasor Group Delay (`src/sim/worker/virtual-mic-solver.ts`):**
  - `evaluateCompiledDspAtFrequency()` already includes electronic delay phase $e^{-j 2\pi f \cdot \text{delaySeconds}}$. When phase-syncing Virtual Mic responses to earliest arrival `refSec`, apply `relFlightPhase = -2 * Math.PI * freq * (path.flightSec - refSec)`—never subtract `refSec` from `totalArrivalSec`, which double-counts electronic delay phase! Compute group delay via unit-phasor conjugate product $\operatorname{atan2}(\operatorname{Im}(H_k H_{k-1}^_), \operatorname{Re}(H_k H\_{k-1}^_))$ to avoid $\pm 180^\circ$ branch-cut spikes.
- **Subwoofer Array Synthesis & Inter-Group Alignment (`src/domain/acoustics/sub-array-designer.ts`, `src/domain/acoustics/group-alignment.ts`):**
  - In `'cardioid-csa'` mode, rear cabinets at $-d/2$ are physically rotated $180^\circ$ (`azimuthDeg + 180`), polarity-inverted, and delayed by $d / c$ (`Set λ/4` updates both `spacingM` and `cardioidDepthOffsetM`). When `boxCount % 3 === 0`, synthesize 3-box CSA triplets (1 rear inverted box at `0 dB` + 2 front boxes at `-4.5 dB` trim each); otherwise synthesize 2-box front/rear pairs (`-1.0 dB` rear trim).
  - In `computeGroupAlignmentPreview()`, always subtract `targetGroup.dsp.delayMs` from each target radiator's total electronic delay (`Math.max(0, r.dspChain.delaySeconds * 1000 - tgtBaseDelayMs)`) so `planAlignmentPatch()` computes an idempotent absolute group delay rather than accumulating delays.

## Importer, Viewport & URL State Guardrails

- **Loudspeaker Importers, GLL Meridian Mapping & `Float32Array` Serialization (`src/features/speaker-library/importers/`):**
  - `gll/` (`gll-binary-reader.ts`, `gll-spectrum-parser.ts`, `gll-container-parser.ts`, `gll-container-types.ts`, `gll-filter-parser.ts`, `gll-filter-evaluator.ts`, `gll-balloon-synthesizer.ts`, `gll-speaker-builder.ts`) decodes structured `EASE_GLL` v3–v6 containers (`BoxTypes`, `CaseGeometry`, `BoxInputConfig`, `SourceDefinitions`, 8-sample `BitCompression` delta spectra, `FilterGroups`) with a `32 MB` `DecompressionStream('deflate')` cap and metadata-based parametric fallback. Preserve the GLL-to-WSS meridian mapping `gllMer = (wssMer + 270) % 360` and North/South pole-deduplicated `gllResponseIndex()` so horizontal and vertical horn planes never swap. `import-dispatch.ts` dynamically imports `gll-importer.js` only when `.gll` / `EGLL` magic is detected.
  - `parseClfText()` reconstructs quadrant-symmetric 3D balloons from 2D H/V tables, `buildSpeakerFromFrdText()` normalizes on-axis passband peaks to `0 dB`, and `DatasheetSpecInput` uses `low3dBHz` / `high3dBHz` mapped to `lowCutHz` / `highCutHz`.
  - `serializeSpeakerToJson()` / `deserializeSpeakerFromJson()` (`format: 'wss-speaker-v1'`) must explicitly convert all `DirectivityBalloon` `Float32Array` fields to/from plain JS `number[]` arrays (`JSON.stringify` on raw `Float32Array` produces `{ "0": ... }` objects and breaks IndexedDB hydration).
- **Viewport `StoreSubscriptionController`, Plan-Anchored Colormap & `occupiedPills` (`src/features/viewport/`):**
  - `<wss-viewport-panel>`, `<wss-chart-panel>`, `<wss-virtual-mic-inspector>`, and `<wss-topbar>` use `stagebus/ui/controllers`'s `StoreSubscriptionController` with `select` slice selectors in `willUpdate()` when `store` changes so colormap, contour, and selection mutations trigger `requestUpdate()`/`requestRepaint()` only for relevant state slices.
  - Both Plan and Section viewports resolve `effectiveRange = resolveEffectiveSplRange(store.view.colormap, snapshot?.planGrid?.stats)` against **`planGrid.stats`** (rounded to `0.5 dB` anchors to prevent coarse-to-fine color flicker) so colors match across views. Direct edits to `minSplDb`/`maxSplDb` without an explicit `rangeMode` automatically switch `rangeMode` to `'manual'`.
  - In `gl-heatmap-renderer.ts`, keep `gl.NEAREST` (`UNPACK_ALIGNMENT = 1`) + manual 4-texel `sampleSplBilinear()` in GLSL for `R32F` textures (`OES_texture_float_linear` is optional), `u_stepped` quantization, and luminance-adaptive `fwidth` contour ink.
  - In `canvas-cad-painter.ts`, pass the shared `occupiedPills` array through `drawSlicePlaneOrGroundLine()` and `drawVirtualMics()` so Virtual Mic badges and the `Section Y = ...` pill never overlap or clip off viewport borders.
- **URL `?preset=` vs. `localStorage` Reload Precedence (`src/app/workspace-sync-controller.ts`):**
  - Track `isSceneModified = true` whenever the user mutates the scene (or when hydrating from `localStorage`), and omit `presetId` in `syncUrlBar()` (`presetId: this.isSceneModified ? undefined : this.opts.getActivePresetId()`). Keeping `?preset=` in the URL after scene edits causes browser reloads to re-initialize a fresh preset and overwrite the user's `localStorage` autosave.
