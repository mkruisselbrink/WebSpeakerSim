<!-- Generated from co-located CUJ specs in docs/scripts/ via `npm run docs:cujs:render`. Do not edit by hand. -->

# Loudspeaker Library, Multi-Tab Session Persistence & Offline PWA

Verifies the Loudspeaker Catalog acoustics preview, Datasheet Spec Builder, multi-format (.clf/.gll/.frd) importer and error handling, <wss-start-picker> with pinned Reopen Last Project, multi-tab <sbus-session-conflict-dialog>, .wss-project.json round-trip, Help modal, and full offline Web Worker simulation.

- **Back to index:** [CUJ Index](README.md)
- **Executable spec:** [`docs/scripts/cuj-library-and-persistence.ts`](../../docs/scripts/cuj-library-and-persistence.ts)
- **Coverage:** 3 journeys · 15 Retina screenshots

---

## CUJ-7 — Loudspeaker Library: Acoustics Preview, Datasheet Spec Builder, Multi-Format Importer & Error Handling (/?preset=club-cardioid-pa -> ?doc=<uuid> (speaker-library-modal))

1. Open Loudspeaker Library Catalog tab and expand the inline <sbus-speaker-acoustics-card> FR & H/V polar preview on a built-in speaker.
2. Switch to Datasheet Spec Builder, synthesize a custom 80° × 50° / 134 dB coax top and an intrinsic cardioid subwoofer.
3. Switch to Import File tab, import .clf, binary EGLL .gll, and .frd fixtures, then verify inline error handling on a malformed file.
4. Assign the synthesized speaker to a Point Source, reload ?doc=<uuid> verifying wss-session-db hydration of both the active draft and custom speakers, export .wss-speaker.json, and delete the custom entry.

![Loudspeaker Catalog with expanded FR & H/V polar acoustics preview card](images/cuj07-library-catalog-acoustics.png)

![Datasheet Spec Builder synthesizing custom Touring 10-inch Coax](images/cuj07-library-spec-builder-top.png)

![Datasheet Spec Builder synthesizing intrinsic cardioid subwoofer](images/cuj07-library-spec-builder-cardioid-sub.png)

![File Import tab confirming .clf / .gll / .frd import](images/cuj07-library-import-success.png)

![File Import tab displaying inline validation error for malformed file](images/cuj07-library-import-error.png)

![Custom speaker assigned to Point Source and hydrated from wss-session-db after ?doc=<uuid> reload](images/cuj07-custom-speaker-assigned-reloaded.png)

---

## CUJ-8 — Multi-Tab Session Persistence: Start Picker, Reopen Last Project, Conflict Dialog, .wss-project.json Round-Trip & Help Modal (/, /?doc=<uuid> (wss-start-picker, sbus-session-conflict-dialog, help-modal))

1. Add a Point Source (P), exercise Undo/Redo, open #wss-scene-popover, and export a portable .wss-project.json bundle.
2. Return to bare / <wss-start-picker> verifying the pinned "Reopen last project" card and recent IndexedDB drafts, then reopen the project.
3. Open the same ?doc=<uuid> in a second tab triggering <sbus-session-conflict-dialog entity-label="speaker project"> and inspect View Read-Only with <sbus-status-banner>.
4. Switch to another preset, re-import the exported .wss-project.json bundle, verify corrupt JSON error handling, and open/dismiss Help modal (?).

![Topbar Scene popover with presets, Save .json, Export/Open, Save as Copy, and Start Picker actions](images/cuj08-scene-popover-open.png)

![Bare / <wss-start-picker> with pinned Reopen Last Project card, recent drafts, and demo presets](images/cuj08-start-picker-reopen.png)

![Second-tab <sbus-session-conflict-dialog entity-label="speaker project"> offering Open as Copy, Take Over Here, and View Read-Only](images/cuj08-multitab-conflict-dialog.png)

![Read-only session banner (<sbus-status-banner>) with disabled workspace mutations and Take Over / Copy actions](images/cuj08-readonly-banner.png)

![Restored .wss-project.json bundle with toast confirmation](images/cuj08-project-roundtrip-restored.png)

![Inline error toast for corrupt .wss-project.json leaving active scene intact](images/cuj08-corrupt-project-toast.png)

![Help, Keyboard Shortcuts & Resources modal opened via ?](images/cuj08-help-shortcuts-modal.png)

---

## CUJ-9 — Offline PWA Simulation & Local Persistence Resilience (/?preset=club-cardioid-pa (context.setOffline(true)))

1. Load online once to populate browser caches, then switch Playwright context to offline mode (context.setOffline(true)).
2. Switch preset to theater-raked-balcony, add a Point Source, change frequency band to 1 kHz, run Auto Time-Alignment via the local Web Worker, and verify offline wss-session-db autosave.

![Full 3D SPL Web Worker simulation and WebGL2 heatmap running offline](images/cuj09-offline-simulation-worker.png)

![Virtual Mic Auto Time-Alignment and Scene popover showing Offline badge with local wss-session-db persistence](images/cuj09-offline-alignment-and-save.png)
