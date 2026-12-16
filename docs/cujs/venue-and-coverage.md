<!-- Generated from co-located CUJ specs in docs/scripts/ via `npm run docs:cujs:render`. Do not edit by hand. -->

# Venue Geometry, Coverage Diagnosis & Colormaps

Verifies point-source aiming and coverage diagnosis, ground-plane reflection toggling, SPL colormap/isobar controls, editable venue bounds, custom surfaces, viewport layout cycling, and narrow-dock responsiveness.

- **Back to index:** [CUJ Index](README.md)
- **Executable spec:** [`docs/scripts/cuj-venue-and-coverage.ts`](../../docs/scripts/cuj-venue-and-coverage.ts)
- **Coverage:** 2 journeys · 11 Retina screenshots

---

## CUJ-1 — Live Club Point-Source Coverage Diagnosis, Front-Fill Balancing, Ground Bounce & Colormaps (/?preset=club-cardioid-pa)

1. Load Live Club preset, inspect symmetric mirrored Main L aiming, then mute Front Fills at 4 kHz with Stepped Isobars to expose the front-center HF gap.
2. Unmute Front Fills, switch to Broadband Pink (dBA) with Auto ±6 dB / 2 dB contours, and inspect the SPL Histogram tab.
3. Toggle Ground Bounce OFF vs. ON (G) verifying immediate recalculation and clean free-field decay delta.
4. Open the Heatmap popover, switch palette to Thermal (inferno), then test Manual SPL window clamping (min/max dB) repainted on the WebGL2 canvas.

![Club at 4 kHz with front fills muted and Stepped Isobars exposing HF gap](images/cuj01-club-4khz-gap-stepped.png)

![Balanced Broadband Pink (dBA) with Auto ±6 dB / 2 dB contours and SPL Histogram](images/cuj01-club-balanced-histogram.png)

![Ground Bounce disabled showing clean free-field decay delta](images/cuj01-ground-bounce-off-vs-on.png)

![Heatmap popover open with Thermal (inferno) palette and contour controls](images/cuj01-colormap-inferno-popover.png)

![Heatmap popover open in Manual mode exposing Min/Max SPL (dB) clamp inputs](images/cuj01-heatmap-popover-manual.png)

![Manual SPL window clamping (manual min/max dB) repainted on WebGL canvas](images/cuj01-colormap-manual-window.png)

---

## CUJ-2 — Multi-Tier Venue Geometry, Editable Bounds, Layout Cycling & Narrow Viewport (/?preset=theater-raked-balcony (1440×900 & 900×760))

1. Load Raked Auditorium & Balcony preset in Split view, edit ISO 9613-1 atmosphere (28 °C, 75% RH), Venue Grid Bounds, and Section Slice Y.
2. Add a custom trapezoidal Stage / Rejection Zone surface and verify it appears in the Scene Tree and Plan/Section viewports.
3. Cycle Plan solo (2) and Section solo (3) with collapsed chart drawer.
4. Resize to 900×760 verifying narrow-dock layout (290 px right dock) and single-row topbar.

![Raked Auditorium & Balcony with edited atmosphere and Venue Grid Bounds](images/cuj02-raked-balcony-env-bounds.png)

![Added trapezoidal Stage surface in Scene Tree and Plan/Section viewports](images/cuj02-custom-trapezoidal-stage.png)

![Solo Plan View (2) with collapsed chart drawer](images/cuj02-layout-plan-solo.png)

![Solo Side Section View (3) highlighting orchestra + balcony elevation](images/cuj02-layout-section-solo.png)

![Responsive 900×760 narrow-dock viewport (290 px right dock, single-row topbar)](images/cuj02-narrow-tablet-900px.png)
