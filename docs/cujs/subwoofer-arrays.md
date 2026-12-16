<!-- Generated from co-located CUJ specs in docs/scripts/ via `npm run docs:cujs:render`. Do not edit by hand. -->

# Subwoofer Array Synthesis & Acoustic Ruler

Verifies Broadside vs. 2-box and 3-box triplet Cardioid Stack (CSA) synthesis, quarter-wave spacing, enclosure count clamping, Outdoor Festival End-Fire gradients, Electronic Delay Arcs, and the Plan View Acoustic Ruler.

- **Back to index:** [CUJ Index](README.md)
- **Executable spec:** [`docs/scripts/cuj-subwoofer-arrays.ts`](../../docs/scripts/cuj-subwoofer-arrays.ts)
- **Coverage:** 2 journeys · 7 Retina screenshots

---

## CUJ-3 — Cardioid Stack (CSA) 2-Box & 3-Box Triplet Synthesis vs. Broadside Stage Spill (/?preset=club-cardioid-pa)

1. Inspect the center sub array in Broadside Line mode at 63 Hz (Auto 36 dB, 3 dB contours) showing stage spill.
2. Switch to Cardioid Stack (CSA) 4-box (2-box pairs) and click Set λ/4 to carve the rear stage null.
3. Verify enclosure count clamping (0 → 1, 30 → 24), then scale to 6-box (3-box CSA triplets) verifying the Generated Enclosure Schedule delays and inverted polarity.

![Broadside subwoofer line at 63 Hz spilling onto stage deck](images/cuj03-broadside-63hz-spill.png)

![4-box (2-box pair) CSA cardioid stack with Set λ/4 stage rejection](images/cuj03-csa-2box-quarter-wave.png)

![6-box (3-box triplet) CSA cardioid array and Generated Enclosure Schedule](images/cuj03-csa-3box-triplet-schedule.png)

---

## CUJ-4 — Outdoor Festival End-Fire Gradient vs. Electronic Delay Arc & Acoustic Ruler (/?preset=festival-endfire-delays)

1. Load Outdoor Festival preset and inspect the End-Fire gradient sub array at Subband Average (31.5–100 Hz dBC) with progressive enclosure delays.
2. Switch to Electronic Delay Arc at 0° baseline, then widen to 90° arc angle verifying expanded horizontal low-frequency coverage.
3. Switch to Plan View and drag the Acoustic Ruler (Shift + Drag) from the main hang to the 26 m delay tower verifying the distance and flight-time HUD.

![Outdoor Festival End-Fire gradient at 31.5–100 Hz dBC with progressive delays](images/cuj04-festival-endfire-subband.png)

![Electronic Delay Arc at 0° baseline before widening](images/cuj04-festival-delay-arc-0deg.png)

![Electronic Delay Arc at 90° widening horizontal low-frequency coverage](images/cuj04-festival-delay-arc-90deg.png)

![Plan View Acoustic Ruler measuring 26 m throw distance and flight time](images/cuj04-acoustic-ruler-26m.png)
