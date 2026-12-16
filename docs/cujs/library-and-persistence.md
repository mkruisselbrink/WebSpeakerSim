<!-- Generated from co-located CUJ specs in docs/scripts/ via `npm run docs:cujs:render`. Do not edit by hand. -->

# Loudspeaker Library, 3-Tier Persistence & Offline PWA

Verifies the Loudspeaker Catalog acoustics preview, Datasheet Spec Builder, multi-format (.clf/.gll/.frd) importer and error handling, IndexedDB projects, .wss-project.json round-trip, Help modal, and full offline Web Worker simulation.

- **Back to index:** [CUJ Index](README.md)
- **Executable spec:** [`docs/scripts/cuj-library-and-persistence.ts`](../../docs/scripts/cuj-library-and-persistence.ts)
- **Coverage:** 3 journeys · 14 Retina screenshots

---

## CUJ-7 — Loudspeaker Library: Acoustics Preview, Datasheet Spec Builder, Multi-Format Importer & Error Handling (/?preset=club-cardioid-pa (speaker-library-modal))

1. Open Loudspeaker Library Catalog tab and expand the inline <sbus-speaker-acoustics-card> FR & H/V polar preview on a built-in speaker.
2. Switch to Datasheet Spec Builder, synthesize a custom 80° × 50° / 134 dB coax top and an intrinsic cardioid subwoofer.
3. Switch to Import File tab, import .clf, binary EGLL .gll, and .frd fixtures, then verify inline error handling on a malformed file.
4. Assign the synthesized speaker to a Point Source, reload verifying IndexedDB hydration, export .wss-speaker.json, and delete the custom entry.

![Loudspeaker Catalog with expanded FR & H/V polar acoustics preview card](images/cuj07-library-catalog-acoustics.png)

![Datasheet Spec Builder synthesizing custom Touring 10-inch Coax](images/cuj07-library-spec-builder-top.png)

![Datasheet Spec Builder synthesizing intrinsic cardioid subwoofer](images/cuj07-library-spec-builder-cardioid-sub.png)

![File Import tab confirming .clf / .gll / .frd import](images/cuj07-library-import-success.png)

![File Import tab displaying inline validation error for malformed file](images/cuj07-library-import-error.png)

![Custom speaker assigned to Point Source and hydrated from IndexedDB after reload](images/cuj07-custom-speaker-assigned-reloaded.png)

---

## CUJ-8 — 3-Tier Persistence: Undo/Redo, Scene Popover, IndexedDB Projects, .wss-project.json Round-Trip & Help Modal (/?preset=club-cardioid-pa (scene-popover, projects-modal, help-modal))

1. Add a Point Source (P), exercise Undo/Redo, open #wss-scene-popover, and save an IndexedDB snapshot.
2. Open Saved Projects modal, switch presets and restore the saved Club scene, export .wss-project.json, reset local autosave, and re-import .wss-project.json.
3. Upload corrupt JSON verifying the Project import failed toast without losing the active scene; open Help modal (?) and dismiss via Escape.

![Topbar Scene popover with presets, Save Snapshot, Export/Import, and Projects actions](images/cuj08-scene-popover-open.png)

![Saved Browser Projects (IndexedDB) modal with snapshots and Reset Local Autosave](images/cuj08-projects-modal-snapshots.png)

![Saved Browser Projects modal showing inline two-step Confirm Reset / Cancel guard](images/cuj08-projects-confirm-reset.png)

![Restored .wss-project.json bundle with toast confirmation](images/cuj08-project-roundtrip-restored.png)

![Inline error toast for corrupt .wss-project.json leaving active scene intact](images/cuj08-corrupt-project-toast.png)

![Help, Keyboard Shortcuts & Resources modal opened via ?](images/cuj08-help-shortcuts-modal.png)

---

## CUJ-9 — Offline PWA Simulation & Local Persistence Resilience (/ (context.setOffline(true)))

1. Load online once to populate browser caches, then switch Playwright context to offline mode (context.setOffline(true)).
2. Switch preset to theater-raked-balcony, add a Point Source, change frequency band to 1 kHz, run Auto Time-Alignment via the local Web Worker, and save an IndexedDB snapshot offline.

![Full 3D SPL Web Worker simulation and WebGL2 heatmap running offline](images/cuj09-offline-simulation-worker.png)

![Virtual Mic Auto Time-Alignment and IndexedDB snapshot save completed offline](images/cuj09-offline-alignment-and-save.png)
