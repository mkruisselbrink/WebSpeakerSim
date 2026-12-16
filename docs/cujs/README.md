<!-- Generated from co-located CUJ specs in docs/scripts/ via `npm run docs:cujs:render`. Do not edit by hand. -->

# WebSpeakerSim Critical User Journeys (CUJ-1 – CUJ-9)

Reproducible end-to-end **mutating** verification and visual walkthrough of all **9** Critical User Journeys (**40** Retina screenshots). Each domain guide below is generated directly from its co-located Playwright runner in `docs/scripts/` so descriptions, shot lists, and assertions stay 1:1 synchronized.

Regenerate all Retina screenshots and Markdown guides locally at any time (`docs/cujs/images/` is gitignored):

```bash
npm run build && npm run docs:cujs
```

To re-render only the Markdown guides after editing journey prose (without launching Playwright):

```bash
npm run docs:cujs:render
```

## Domain Suites (1:1 Guide ↔ Script Map)

| Domain Guide | Journeys | Screenshots | Executable Script |
| --- | --- | ---: | --- |
| [Venue Geometry, Coverage Diagnosis & Colormaps](venue-and-coverage.md) | CUJ-1 – CUJ-2 | 11 | [`docs/scripts/cuj-venue-and-coverage.ts`](../../docs/scripts/cuj-venue-and-coverage.ts) |
| [Subwoofer Array Synthesis & Acoustic Ruler](subwoofer-arrays.md) | CUJ-3 – CUJ-4 | 7 | [`docs/scripts/cuj-subwoofer-arrays.ts`](../../docs/scripts/cuj-subwoofer-arrays.ts) |
| [DSP Processor Groups, Virtual Microphones & Auto Time-Alignment](dsp-and-alignment.md) | CUJ-5 – CUJ-6 | 8 | [`docs/scripts/cuj-dsp-and-alignment.ts`](../../docs/scripts/cuj-dsp-and-alignment.ts) |
| [Loudspeaker Library, 3-Tier Persistence & Offline PWA](library-and-persistence.md) | CUJ-7 – CUJ-9 | 14 | [`docs/scripts/cuj-library-and-persistence.ts`](../../docs/scripts/cuj-library-and-persistence.ts) |

## Journey Directory

### [Venue Geometry, Coverage Diagnosis & Colormaps](venue-and-coverage.md)

- **CUJ-1** — Live Club Point-Source Coverage Diagnosis, Front-Fill Balancing, Ground Bounce & Colormaps (/?preset=club-cardioid-pa) · 6 shots
- **CUJ-2** — Multi-Tier Venue Geometry, Editable Bounds, Layout Cycling & Narrow Viewport (/?preset=theater-raked-balcony (1440×900 & 900×760)) · 5 shots

### [Subwoofer Array Synthesis & Acoustic Ruler](subwoofer-arrays.md)

- **CUJ-3** — Cardioid Stack (CSA) 2-Box & 3-Box Triplet Synthesis vs. Broadside Stage Spill (/?preset=club-cardioid-pa) · 3 shots
- **CUJ-4** — Outdoor Festival End-Fire Gradient vs. Electronic Delay Arc & Acoustic Ruler (/?preset=festival-endfire-delays) · 4 shots

### [DSP Processor Groups, Virtual Microphones & Auto Time-Alignment](dsp-and-alignment.md)

- **CUJ-5** — DSP Processor Group Crossovers, 8-Band Parametric EQ, Magnitude Spans & Last-Group Guard (/?preset=club-cardioid-pa) · 3 shots
- **CUJ-6** — Virtual Microphone Inspection, Same-Group Guard, Auto Time-Alignment, Arrivals/Group Delay & .FRD Export (/?preset=theater-raked-balcony & /?preset=festival-endfire-delays) · 5 shots

### [Loudspeaker Library, 3-Tier Persistence & Offline PWA](library-and-persistence.md)

- **CUJ-7** — Loudspeaker Library: Acoustics Preview, Datasheet Spec Builder, Multi-Format Importer & Error Handling (/?preset=club-cardioid-pa (speaker-library-modal)) · 6 shots
- **CUJ-8** — 3-Tier Persistence: Undo/Redo, Scene Popover, IndexedDB Projects, .wss-project.json Round-Trip & Help Modal (/?preset=club-cardioid-pa (scene-popover, projects-modal, help-modal)) · 6 shots
- **CUJ-9** — Offline PWA Simulation & Local Persistence Resilience (/ (context.setOffline(true))) · 2 shots

> **Non-Visual Automated Coverage:** Non-visual acoustic solver math, 3D balloon interpolation, GLL/CLF/FRD parsers, subwoofer array synthesis, and project serialization are verified by `npm test` (Vitest unit & integration suites) and `npm run test:e2e`.
