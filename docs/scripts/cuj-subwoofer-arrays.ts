// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Domain CUJ runner: Subwoofer Array Synthesis (Broadside, CSA 2-Box/3-Box, End-Fire, Delay Arc)
 * and Plan View Acoustic Ruler.
 * Covers CUJ-3 (Cardioid Stack CSA vs Broadside) and CUJ-4 (Outdoor Festival End-Fire, Delay Arc & Ruler).
 */

import { expect } from '@playwright/test';
import type { CujDomainSuiteDoc, CujSession } from 'stagebus/doc-tools';
import { WssPageDriver } from '../../tests/e2e/wss-page-driver.ts';

export const CUJ_SUITE_DOC: CujDomainSuiteDoc = {
  slug: 'subwoofer-arrays',
  title: 'Subwoofer Array Synthesis & Acoustic Ruler',
  summary:
    'Verifies Broadside vs. 2-box and 3-box triplet Cardioid Stack (CSA) synthesis, quarter-wave spacing, enclosure count clamping, Outdoor Festival End-Fire gradients, Electronic Delay Arcs, and the Plan View Acoustic Ruler.',
  scriptPath: 'docs/scripts/cuj-subwoofer-arrays.ts',
  journeys: [
    {
      id: 'CUJ-3',
      title: 'Cardioid Stack (CSA) 2-Box & 3-Box Triplet Synthesis vs. Broadside Stage Spill',
      routes: '/?preset=club-cardioid-pa',
      steps: [
        'Inspect the center sub array in Broadside Line mode at 63 Hz (Auto 36 dB, 3 dB contours) showing stage spill.',
        'Switch to Cardioid Stack (CSA) 4-box (2-box pairs) and click Set λ/4 to carve the rear stage null.',
        'Verify enclosure count clamping (0 → 1, 30 → 24), then scale to 6-box (3-box CSA triplets) verifying the Generated Enclosure Schedule delays and inverted polarity.',
      ],
      shots: [
        {
          shot: 'cuj03-broadside-63hz-spill',
          caption: 'Broadside subwoofer line at 63 Hz spilling onto stage deck',
        },
        {
          shot: 'cuj03-csa-2box-quarter-wave',
          caption: '4-box (2-box pair) CSA cardioid stack with Set λ/4 stage rejection',
        },
        {
          shot: 'cuj03-csa-3box-triplet-schedule',
          caption: '6-box (3-box triplet) CSA cardioid array and Generated Enclosure Schedule',
        },
      ],
    },
    {
      id: 'CUJ-4',
      title: 'Outdoor Festival End-Fire Gradient vs. Electronic Delay Arc & Acoustic Ruler',
      routes: '/?preset=festival-endfire-delays',
      steps: [
        'Load Outdoor Festival preset and inspect the End-Fire gradient sub array at Subband Average (31.5–100 Hz dBC) with progressive enclosure delays.',
        'Switch to Electronic Delay Arc at 0° baseline, then widen to 90° arc angle verifying expanded horizontal low-frequency coverage.',
        'Switch to Plan View and drag the Acoustic Ruler (Shift + Drag) from the main hang to the 26 m delay tower verifying the distance and flight-time HUD.',
      ],
      shots: [
        {
          shot: 'cuj04-festival-endfire-subband',
          caption: 'Outdoor Festival End-Fire gradient at 31.5–100 Hz dBC with progressive delays',
        },
        {
          shot: 'cuj04-festival-delay-arc-0deg',
          caption: 'Electronic Delay Arc at 0° baseline before widening',
        },
        {
          shot: 'cuj04-festival-delay-arc-90deg',
          caption: 'Electronic Delay Arc at 90° widening horizontal low-frequency coverage',
        },
        {
          shot: 'cuj04-acoustic-ruler-26m',
          caption: 'Plan View Acoustic Ruler measuring 26 m throw distance and flight time',
        },
      ],
    },
  ],
};

export async function runSubwooferArrayJourneys(session: CujSession): Promise<void> {
  const { page, baseUrl } = session;
  const wss = new WssPageDriver(page);

  // ── CUJ-3: Cardioid Stack (CSA) 2-Box & 3-Box Triplets vs. Broadside Stage Spill ──
  await wss.goto(`${baseUrl}/?preset=club-cardioid-pa`);
  await wss.dismissToast();

  await wss.setColormapRange('auto-36');
  await wss.setIsolineStep(3);
  await wss.selectBand('hz-63');
  await wss.selectSubArray('sa-center-cardioid');
  await expect(wss.byTestId('inspector-sub-array')).toBeVisible();

  await wss.setSubArrayMode('broadside');
  await wss.waitForUiSettled();
  await session.snap('cuj03-broadside-63hz-spill');

  // Switch to 4-box (2-box pairs) CSA + Set λ/4
  await wss.setSubArrayMode('cardioid-csa');
  await wss.byTestId('sa-box-count').fill('4');
  await wss.applyQuarterWaveSpacing();
  await expect(wss.byTestId('inspector-sub-array')).toContainText(
    'Generated Enclosure Schedule (4)',
  );
  await expect(wss.byTestId('inspector-sub-array')).toContainText('Ø Inv');
  await wss.waitForUiSettled();
  await session.snap('cuj03-csa-2box-quarter-wave');

  // Verify enclosure count clamping (0 -> 1, 30 -> 24)
  await wss.byTestId('sa-box-count').fill('0');
  await expect(wss.byTestId('inspector-sub-array')).toContainText(
    'Generated Enclosure Schedule (1)',
  );
  await wss.byTestId('sa-box-count').fill('30');
  await expect(wss.byTestId('inspector-sub-array')).toContainText(
    'Generated Enclosure Schedule (24)',
  );

  // Scale to 6-box (3-box CSA triplets)
  await wss.byTestId('sa-box-count').fill('6');
  await expect(wss.byTestId('inspector-sub-array')).toContainText(
    'Generated Enclosure Schedule (6)',
  );
  await expect(wss.byTestId('inspector-sub-array')).toContainText('Ø Inv');
  await wss.waitForUiSettled();
  await session.snap('cuj03-csa-3box-triplet-schedule');

  // ── CUJ-4: Outdoor Festival End-Fire Gradient vs. Electronic Delay Arc & Acoustic Ruler ──
  await wss.goto(`${baseUrl}/?preset=festival-endfire-delays`);
  await wss.dismissToast();

  await wss.selectBand('sub-band');
  await wss.setColormapRange('auto-36');
  await wss.setIsolineStep(3);
  await wss.selectSubArray('sa-endfire-c');
  await expect(wss.byTestId('inspector-sub-array')).toBeVisible();
  await wss.waitForUiSettled();
  await session.snap('cuj04-festival-endfire-subband');

  // Switch to Electronic Delay Arc at 0° baseline
  await wss.setSubArrayMode('delay-arc');
  const arcInput = page.locator('input[name="sa-arc-angle-deg"]');
  await expect(arcInput).toBeVisible();
  await arcInput.fill('0');
  await wss.waitForUiSettled();
  await session.snap('cuj04-festival-delay-arc-0deg');

  // Widen Electronic Delay Arc to 90°
  await arcInput.fill('90');
  await wss.waitForUiSettled();
  await session.snap('cuj04-festival-delay-arc-90deg');

  // Plan View Acoustic Ruler (Shift + Drag) from main hang to 26 m delay tower
  await wss.selectBand('pink-A');
  await wss.setColormapRange('auto-21');
  await wss.setViewportLayout('plan');
  await wss.waitForUiSettled();
  await wss.dragAcousticRulerOnPlan({ x: 0.196, y: 0.374 }, { x: 0.524, y: 0.327 });
  await wss.waitForUiSettled();
  await session.snap('cuj04-acoustic-ruler-26m');
  await wss.releaseAcousticRuler();
}
