<!-- Generated from co-located CUJ specs in docs/scripts/ via `npm run docs:cujs:render`. Do not edit by hand. -->

# StageManifest Event Sim & Speaker Acoustics Card

Verifies embedded StageManifest Event Sim (?embed=1) with the unified [Main PA ▾] [+] [⋯] in-embed document switcher (siblingDocuments, canManageDocuments, documents-updated, document-action) in normal and Fullscreen modes, Event Speakers packed/catalog placement, lazy .gll/.wss-speaker.json streaming, multi-box GLL BoxType selection, companion stage dimension matching, Save to StageManifest summary/SVG exports, view-only light theme, and the standalone Speaker Acoustics Card (?embed=1&view=speaker-card).

- **Back to index:** [CUJ Index](README.md)
- **Executable spec:** [`docs/scripts/cuj-embed-and-speaker-card.ts`](../../docs/scripts/cuj-embed-and-speaker-card.ts)
- **Coverage:** 2 journeys · 9 Retina screenshots

---

## CUJ-10 — Embedded Event Sim (?embed=1): In-Embed Switcher, Event Speakers Tab, Lazy .gll Streaming & Save to StageManifest (/?embed=1 & /?embed=1&mode=view)

1. Boot ?embed=1 inside a StageManifest mock host iframe with "{}" blank init, siblingDocuments, canManageDocuments, packed speakers, and a companion Stage Plot document.
2. Open the Event Speakers tab, match stage dimensions from the companion Stage Plot, place packed speakers, and stream a multi-box .gll asset to select a BoxType in the modal.
3. Verify mixed placed / packed counters, click Save to StageManifest verifying pa_speakers / subwoofers summary and plotSvgs.
4. Push live documents-updated from the host, open the in-embed [Main PA ▾] switcher popover, switch to Delay Tower Sim (document-action: select), trigger [+] (create) and [⋯] Rename… (rename), and verify the switcher inside Fullscreen overlay mode.
5. Verify mode=view in light theme with canManageDocuments: false renders View-Only without [+] / [⋯] buttons alongside <sbus-status-banner>.

![Multi-box .gll BoxType selector modal streamed lazily from StageManifest host asset RPC](images/cuj10-embed-gll-boxtype-modal.png)

![Event Sim Event Speakers tab showing Main PA switcher (+ / ⋯), live placed / packed counters, and companion Stage Plot dimension match](images/cuj10-embed-event-speakers-placed.png)

![Confirmed Save to StageManifest with updated host revision pill and in-embed switcher](images/cuj10-embed-save-synced.png)

![In-embed Main PA ▾ document switcher popover showing sibling acoustic simulations with Rev badges alongside + and ⋯ management controls](images/cuj10-embed-doc-switcher.png)

![Embedded WebSpeakerSim expanded to Fullscreen mode after switching to Delay Tower Sim with Delay Tower Sim ▾ / + / ⋯ active inside the overlay](images/cuj10-embed-fullscreen-switcher.png)

![Embedded Event Sim in mode=view and light theme showing <sbus-status-banner> and View-Only badge with management actions hidden](images/cuj10-embed-view-only-light.png)

---

## CUJ-11 — Embedded Speaker Card (?embed=1&view=speaker-card): Multi-Box .gll, Selectable Polar Plot & Apply Specs to Model (/?embed=1&view=speaker-card)

1. Boot ?embed=1&view=speaker-card with scope="model" and multi-box .gll + .wss-speaker.json attachments.
2. Switch BoxType and polar directivity frequency, then click admin "Apply Specs to Model" confirming apply-model-specs RPC.
3. Verify light-theme non-admin speaker card rendering.

![Speaker Acoustics Card with source selector, multi-box .gll BoxType selector, FR plot, and polar directivity plot](images/cuj11-speaker-card-multibox-dark.png)

![Switched BoxType (110° × 20°) and polar frequency with Apply Specs to Model confirmation](images/cuj11-speaker-card-applied-specs.png)

![Speaker Acoustics Card rendered in light theme with canApplySpecs=false](images/cuj11-speaker-card-light-theme.png)
