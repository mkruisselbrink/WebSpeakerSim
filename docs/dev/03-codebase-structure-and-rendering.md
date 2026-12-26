# 03. Codebase Structure & Rendering Architecture

## 1. Technology Stack

| Layer                             | Technology                                                          | Role                                                                                                                                                                                                                                                             |
| :-------------------------------- | :------------------------------------------------------------------ | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Build & Dev Server**            | **Vite** + `stagebus/pwa/vite` + TypeScript (`strict: true`)        | Native ES module Web Worker bundling, fast HMR, lazy code-splitting (`<= 320 kB` entry budget), and hashed `sw.js` precaching (`crossOriginIsolation: false`).                                                                                                   |
| **UI Components**                 | **Lit 3** + `stagebus/ui/*` + `stagebus/audio-ui/*`                 | `<web-speaker-sim-app>`, shared FOH console CSS tokens, `<sbus-modal>`, `<sbus-toast>`, `<sbus-status-banner>`, `<sbus-session-conflict-dialog>`, `<wss-entity-tree>`, and `<sbus-dsp-chain-editor>`.                                                            |
| **Physics Engine**                | **Dedicated Web Worker + `stagebus/dsp` & `stagebus/acoustics`**    | Runs off the main UI thread (`src/sim/worker/sim.worker.ts`) over contiguous `Float32Array` buffers with zero DOM dependencies.                                                                                                                                  |
| **Spatial CAD & SPL Rendering**   | **`stagebus/canvas` (`DualCanvasController`) + WebGL2 + 2D Canvas** | `<wss-viewport-panel>` pairs `GlHeatmapRenderer` (SPL LUTs & isoline contours) with `canvas-cad-painter.ts` (`cad-grid-ruler.ts`, `cad-zone-painter.ts`, `cad-entity-painter.ts` with `occupiedPills` label collision avoidance).                                |
| **Frequency / Arrival Charts**    | **`stagebus/charts` (`<wss-chart-panel>`)**                         | WebGL2 + HiDPI 2D Canvas plotter driven by `wss-chart-adapter.ts` for Magnitude, Phase, Group Delay, Impulse Arrivals, SPL Histograms, and `referenceZeroDbY`-anchored draggable DSP Group EQ handles.                                                           |
| **Sessions, Persistence & Embed** | **`stagebus/session` + `stagebus/embed` + `stagebus/state`**        | `ProjectStore` (`ReactiveUndoStore` with `txKey` drag coalescing), lazy-loaded `DocumentSessionManager` over `wss-session-db` (`drafts`, `assets`, `speakers`), `.wss-project.json` codec, and `?embed=1` StageManifest `EmbedGuest` integration (`src/embed/`). |
| **Automated Testing**             | **Vitest** + **Playwright**                                         | Co-located unit tests (`src/**/*.test.ts` across `node` and `happy-dom` projects via `stagebus/vitest`), `tests/integration/simulation-worker-presets.test.ts`, and domain Playwright E2E specs (`tests/e2e/*.spec.ts` on port `5174`).                          |

---

## 2. Application Directory Structure (`WebSpeakerSim/`)

```text
WebSpeakerSim/
├── index.html
├── main.ts                                    # Application bootstrap & Service Worker registration
├── vite.config.ts                             # sbusPwaPlugin (wss-precache-v3) + LOCAL_STAGEBUS alias
├── playwright.config.ts                       # Headless Chromium E2E test configuration (port 5174)
├── package.json
├── tsconfig.json
├── AGENTS.md                                  # Operational rules & invariants for coding agents
├── README.md                                  # Overview, features, shortcuts & quickstart
├── public/
│   ├── manifest.webmanifest                   # PWA installability manifest
│   └── icons/                                 # Vector (SVG) app icons
├── docs/
│   ├── user-guide.md                          # Illustrated UI, Start Picker, Embed & Acoustic reference
│   ├── images/                                # Guide screenshots
│   ├── tutorials/                             # Illustrated step-by-step FOH walkthroughs
│   ├── cujs/                                  # Generated Critical User Journey guides
│   ├── scripts/                               # Playwright CUJ & Retina screenshot runners
│   └── dev/
│       ├── 01-overview-and-system-capabilities.md
│       ├── 02-acoustic-physics-and-summation-model.md
│       ├── 03-codebase-structure-and-rendering.md
│       └── 04-loudspeaker-models-and-importers.md
├── src/                                       # Layered domain, sim, state, persistence, embed & feature modules + *.test.ts
│   ├── app/                                   # Composition root (<web-speaker-sim-app>), lazy-features, session & boot controllers
│   ├── domain/                                # 100% Pure TypeScript (Zero DOM dependencies)
│   │   ├── scene/                             # ProjectScene types, default-scene & ground-reflector
│   │   ├── speaker/                           # SpeakerDefinition schema, spec-builder, builtins & json-codec
│   │   └── acoustics/                         # transform3d, directivity-balloon, colormap, coverage-stats, sim-types, frd-export, sub-array-designer, radiator-expander, group-alignment
│   ├── sim/                                   # Worker-backed simulation controller & pure worker solvers
│   │   ├── sim-controller.ts                  # Main-thread worker coordinator & balloon transfer cache
│   │   └── worker/                            # sim.worker.ts, sim-worker-core.ts, summation-solver.ts, virtual-mic-solver.ts
│   ├── state/                                 # ProjectStore (ReactiveUndoStore) & url-state
│   ├── persistence/                           # wss-session-db (drafts, assets, speakers), wss-project-codec, project-bundle-codec & file I/O
│   ├── embed/                                 # Pure StageManifest embed helpers, catalog asset cache, demand summary, vector SVGs & WssEmbedController
│   ├── presets/                               # Demo venue presets
│   ├── shared/                                # test-ids, keyboard-shortcuts & help-content
│   └── features/                              # Isolated vertical UI features (code-split where heavy/modal)
│       ├── start/                             # <wss-start-picker> (bare / landing + Reopen Last Project)
│       ├── topbar/                            # <wss-topbar>, topbar-view, scene/heatmap popovers, icons
│       ├── viewport/                          # <wss-viewport-panel>, GlHeatmapRenderer & 2D CAD painters
│       ├── charts/                            # <wss-chart-panel> & wss-chart-adapter
│       ├── sidebar/                           # scene-sidebar & <wss-entity-tree>
│       ├── event-speakers/                    # <wss-event-speakers-panel> (?embed=1 right-dock tab)
│       ├── speaker-card/                      # <wss-speaker-card-view> (?embed=1&view=speaker-card)
│       ├── inspectors/                        # inspector-router & entity inspectors
│       └── speaker-library/                   # <wss-speaker-library-modal>, tabs & .gll/.clf/.frd/.json importers
└── tests/
    ├── docs-integrity.test.ts                 # Markdown link/image & CUJ screenshot integrity suite
    ├── eslint-boundaries.test.ts              # Architectural boundary & dynamic-import probes
    ├── integration/                           # simulation-worker-presets.test.ts
    └── e2e/                                   # Domain & integration E2E specs (venue-and-coverage, subwoofer-arrays, dsp-and-alignment, library-and-persistence, storage-and-multitab, embed-mock-host, preview-lazy-recovery)
```

---

## 3. Simulation Worker Protocol (`sim.worker.ts`)

Main-thread edits never block frame rendering:

1. **`SET_SPEAKER_BALLOONS`:** Transfers serialized `BalloonData` `Float32Array` tables to the worker once whenever a speaker definition is loaded or modified, avoiding redundant balloon copies on position drags.
2. **`EVALUATE_SCENE`:** Sends a lightweight `SimulationRequest` containing flattened radiator poses (`x, y, z, azimuth, tilt, roll`), DSP parameters, atmospheric conditions, reflection planes, receptor grid bounds/resolution (`coarse` vs. `fine`), and virtual microphone coordinates, stamped with a monotonically increasing `requestId`.
3. **Request Coalescing & Progressive Refinement:** During continuous pointer drags, `sim.worker.ts` immediately computes and posts `GRID_RESULT` (`coarse` `0.8 m` step) + `MIC_RESULT` (`requestId`), and schedules a `fine` (`0.25 m` step) pass that cancels automatically if a newer `requestId` arrives first.

---

## 4. Two-Layer Viewport & Chart Rendering

Both `<wss-viewport-panel>` and `<wss-chart-panel>` stack two synchronized `<canvas>` elements managed by `stagebus/canvas`'s `DualCanvasController`:

1. **Bottom Layer (`WebGL2RenderingContext`, with automatic `Canvas2D` fallback):**
   - `<wss-viewport-panel>` uploads the worker's `Float32Array` SPL grid as an `R32F` floating-point texture, applies the active acoustic LUT (`Turbo` / `Rainbow`, `Inferno` / `Thermal`, or `Viridis`), masks out-of-bounds pixels, and draws anti-aliased `1`/`2`/`3`/`6 dB` isobar contours via screen-space derivatives (`fwidth`).
   - `<wss-chart-panel>` renders log-frequency Magnitude, Phase, and Group Delay curves directly from `Float32Array` buffers with $\pm 180^\circ$ phase-wrap break suppression.
2. **Top Layer (`CanvasRenderingContext2D`):**
   - `<wss-viewport-panel>` renders crisp metric grids, audience zones, speaker enclosures with $-6\text{ dB}$ dispersion cones, aim handles, virtual mic pins, label collision pills (`occupiedPills`), and the live SPL colorbar legend.
   - `<wss-chart-panel>` renders axes, arrival stems, SPL coverage histograms, `referenceZeroDbY`-anchored draggable DSP Group EQ handles, and the floating canvas cursor HUD.
