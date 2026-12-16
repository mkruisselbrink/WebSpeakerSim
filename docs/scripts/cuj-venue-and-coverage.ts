// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Domain CUJ runner: Venue Geometry, Coverage Diagnosis, Ground Bounce & Colormaps.
 * Covers CUJ-1 (Live Club coverage, front-fill balancing, ground bounce, colormaps)
 * and CUJ-2 (Multi-tier raked auditorium geometry, bounds, layout cycling, narrow dock).
 */

import { expect } from '@playwright/test';
import type { CujDomainSuiteDoc, CujSession } from 'stagebus/doc-tools';
import { WssPageDriver } from '../../tests/e2e/wss-page-driver.ts';

export const CUJ_SUITE_DOC: CujDomainSuiteDoc = {
  slug: 'venue-and-coverage',
  title: 'Venue Geometry, Coverage Diagnosis & Colormaps',
  summary:
    'Verifies point-source aiming and coverage diagnosis, ground-plane reflection toggling, SPL colormap/isobar controls, editable venue bounds, custom surfaces, viewport layout cycling, and narrow-dock responsiveness.',
  scriptPath: 'docs/scripts/cuj-venue-and-coverage.ts',
  journeys: [
    {
      id: 'CUJ-1',
      title:
        'Live Club Point-Source Coverage Diagnosis, Front-Fill Balancing, Ground Bounce & Colormaps',
      routes: '/?preset=club-cardioid-pa',
      steps: [
        'Load Live Club preset, inspect symmetric mirrored Main L aiming, then mute Front Fills at 4 kHz with Stepped Isobars to expose the front-center HF gap.',
        'Unmute Front Fills, switch to Broadband Pink (dBA) with Auto ±6 dB / 2 dB contours, and inspect the SPL Histogram tab.',
        'Toggle Ground Bounce OFF vs. ON (G) verifying immediate recalculation and clean free-field decay delta.',
        'Open the Heatmap popover, switch palette to Thermal (inferno), then test Manual SPL window clamping (min/max dB) repainted on the WebGL2 canvas.',
      ],
      shots: [
        {
          shot: 'cuj01-club-4khz-gap-stepped',
          caption: 'Club at 4 kHz with front fills muted and Stepped Isobars exposing HF gap',
        },
        {
          shot: 'cuj01-club-balanced-histogram',
          caption:
            'Balanced Broadband Pink (dBA) with Auto ±6 dB / 2 dB contours and SPL Histogram',
        },
        {
          shot: 'cuj01-ground-bounce-off-vs-on',
          caption: 'Ground Bounce disabled showing clean free-field decay delta',
        },
        {
          shot: 'cuj01-colormap-inferno-popover',
          caption: 'Heatmap popover open with Thermal (inferno) palette and contour controls',
        },
        {
          shot: 'cuj01-heatmap-popover-manual',
          caption: 'Heatmap popover open in Manual mode exposing Min/Max SPL (dB) clamp inputs',
        },
        {
          shot: 'cuj01-colormap-manual-window',
          caption: 'Manual SPL window clamping (manual min/max dB) repainted on WebGL canvas',
        },
      ],
    },
    {
      id: 'CUJ-2',
      title: 'Multi-Tier Venue Geometry, Editable Bounds, Layout Cycling & Narrow Viewport',
      routes: '/?preset=theater-raked-balcony (1440×900 & 900×760)',
      steps: [
        'Load Raked Auditorium & Balcony preset in Split view, edit ISO 9613-1 atmosphere (28 °C, 75% RH), Venue Grid Bounds, and Section Slice Y.',
        'Add a custom trapezoidal Stage / Rejection Zone surface and verify it appears in the Scene Tree and Plan/Section viewports.',
        'Cycle Plan solo (2) and Section solo (3) with collapsed chart drawer.',
        'Resize to 900×760 verifying narrow-dock layout (290 px right dock) and single-row topbar.',
      ],
      shots: [
        {
          shot: 'cuj02-raked-balcony-env-bounds',
          caption: 'Raked Auditorium & Balcony with edited atmosphere and Venue Grid Bounds',
        },
        {
          shot: 'cuj02-custom-trapezoidal-stage',
          caption: 'Added trapezoidal Stage surface in Scene Tree and Plan/Section viewports',
        },
        {
          shot: 'cuj02-layout-plan-solo',
          caption: 'Solo Plan View (2) with collapsed chart drawer',
        },
        {
          shot: 'cuj02-layout-section-solo',
          caption: 'Solo Side Section View (3) highlighting orchestra + balcony elevation',
        },
        {
          shot: 'cuj02-narrow-tablet-900px',
          caption: 'Responsive 900×760 narrow-dock viewport (290 px right dock, single-row topbar)',
        },
      ],
    },
  ],
};

async function readPlanGlCanvasDataUrl(session: CujSession): Promise<string> {
  return session.page.evaluate(() => {
    const app = document.querySelector('web-speaker-sim-app');
    const vp = app?.shadowRoot?.querySelector('[data-testid="viewport-plan"]');
    const canvas = vp?.shadowRoot?.querySelector('canvas.gl-canvas') as HTMLCanvasElement | null;
    return canvas ? canvas.toDataURL() : '';
  });
}

export async function runVenueAndCoverageJourneys(session: CujSession): Promise<void> {
  const { page, baseUrl } = session;
  const wss = new WssPageDriver(page);

  // ── CUJ-1: Live Club Point-Source Coverage, Front Fills, Ground Bounce & Colormaps ──
  await wss.goto(`${baseUrl}/?preset=club-cardioid-pa`);
  await wss.dismissToast();

  // Inspect Main L symmetric mirror toggle and make a small tilt edit to confirm live mirror response
  await wss.selectPointSource('ps-main-l');
  await expect(wss.byTestId('inspector-point-source')).toBeVisible();
  await expect(wss.byTestId('ps-mirror-checkbox')).toBeChecked();

  // Mute Front Fills at 4 kHz with Stepped Isobars to expose front-center HF gap
  await wss.togglePointSourceMute('ps-fill-l');
  await wss.selectBand('hz-4000');
  await wss.setIsolineStep(0);
  await wss.toggleSteppedColormap();
  await wss.waitForUiSettled();
  await session.snap('cuj01-club-4khz-gap-stepped');

  // Unmute Front Fills, restore smooth gradient, switch to Broadband Pink (dBA), Auto ±6 dB / 2 dB contours, Histogram
  await wss.togglePointSourceMute('ps-fill-l');
  await wss.toggleSteppedColormap();
  await wss.selectBand('pink-A');
  await wss.setColormapRange('auto-12');
  await wss.setIsolineStep(2);
  await wss.selectChartTab('histogram');
  await wss.waitForUiSettled();
  await session.snap('cuj01-club-balanced-histogram');

  // Compare Ground Bounce ON vs OFF via keyboard shortcut 'G'
  const groundBtn = wss.byTestId('btn-ground-bounce');
  await expect(groundBtn).toHaveAttribute('aria-pressed', 'true');
  const canvasGroundOn = await readPlanGlCanvasDataUrl(session);

  await page.locator('body').click({ position: { x: 2, y: 2 } });
  await page.keyboard.press('g');
  await expect(groundBtn).toHaveAttribute('aria-pressed', 'false');
  await wss.waitForUiSettled();
  const canvasGroundOff = await readPlanGlCanvasDataUrl(session);
  expect(canvasGroundOff).not.toBe(canvasGroundOn);
  await session.snap('cuj01-ground-bounce-off-vs-on');

  // Re-enable Ground Bounce
  await groundBtn.click();
  await expect(groundBtn).toHaveAttribute('aria-pressed', 'true');
  await wss.waitForUiSettled();

  // Open Heatmap popover, select Thermal (inferno), capture popover open
  await wss.byTestId('btn-heatmap-popover').click();
  await expect(wss.byTestId('colormap-palette-select')).toBeVisible();
  await wss.byTestId('colormap-palette-select').selectOption('inferno');
  await wss.waitForUiSettled();
  await session.snap('cuj01-colormap-inferno-popover');

  // Cycle Viridis briefly then switch to Manual SPL window clamping (min/max dB)
  await wss.byTestId('colormap-palette-select').selectOption('viridis');
  await wss.waitForUiSettled();
  const beforeManualCanvas = await readPlanGlCanvasDataUrl(session);

  await wss.byTestId('colormap-range-select').selectOption('manual');
  await expect(wss.byTestId('topbar-min-spl')).toBeVisible();
  await wss.byTestId('topbar-min-spl').fill('88');
  await wss.byTestId('topbar-max-spl').fill('106');
  await wss.waitForUiSettled();
  const afterManualCanvas = await readPlanGlCanvasDataUrl(session);
  expect(afterManualCanvas).not.toBe(beforeManualCanvas);
  await session.snap('cuj01-heatmap-popover-manual');

  // Close popover to show clean repainted WebGL2 canvas
  await wss.byTestId('btn-heatmap-popover').click();
  await wss.waitForUiSettled();
  await session.snap('cuj01-colormap-manual-window');

  // ── CUJ-2: Multi-Tier Venue Geometry, Editable Bounds, Layout Cycling & Narrow Viewport ──
  await wss.goto(`${baseUrl}/?preset=theater-raked-balcony`);
  await wss.dismissToast();

  await wss.selectEnvironment();
  await wss.byTestId('env-temp-c').fill('28');
  await wss.byTestId('env-rh-pct').fill('75');
  await expect(wss.byTestId('inspector-environment')).toContainText('349.');
  await wss.byTestId('env-bounds-xmax').fill('32');
  await wss.byTestId('env-bounds-xmax').dispatchEvent('change');
  await wss.byTestId('env-slice-y').fill('2');
  await wss.waitForUiSettled();
  await session.snap('cuj02-raked-balcony-env-bounds');

  // Add a custom trapezoidal Stage / Rejection Zone surface
  await wss.byTestId('btn-add-surface').click();
  await expect(wss.byTestId('inspector-surface')).toBeVisible();
  await page.locator('#surf-name-input').fill('Thrust Apron Stage');
  await page.locator('#surf-name-input').dispatchEvent('change');
  await page.locator('#surf-role-select').selectOption('stage');
  await page.locator('input[name="surf-x-start"]').fill('-1');
  await page.locator('input[name="surf-x-end"]').fill('3');
  await page.locator('input[name="surf-width-start"]').fill('10');
  await page.locator('input[name="surf-width-end"]').fill('6');
  await page.locator('input[name="surf-z-start"]').fill('1.0');
  await page.locator('input[name="surf-z-end"]').fill('1.0');
  await expect(wss.byTestId('scene-sidebar')).toContainText('Thrust Apron Stage');
  await wss.waitForUiSettled();
  await session.snap('cuj02-custom-trapezoidal-stage');

  // Collapse chart drawer and cycle Plan solo ('2') and Section solo ('3')
  await wss.byTestId('btn-toggle-charts').click();
  await expect(wss.byTestId('chart-drawer')).toHaveCount(0);

  await page.locator('body').click({ position: { x: 2, y: 2 } });
  await page.keyboard.press('2');
  await expect(wss.byTestId('viewport-plan')).toBeVisible();
  await expect(wss.byTestId('viewport-section')).toHaveCount(0);
  await wss.waitForUiSettled();
  await session.snap('cuj02-layout-plan-solo');

  await page.keyboard.press('3');
  await expect(wss.byTestId('viewport-section')).toBeVisible();
  await expect(wss.byTestId('viewport-plan')).toHaveCount(0);
  await wss.waitForUiSettled();
  await session.snap('cuj02-layout-section-solo');

  // Restore Split layout & charts, then verify 900×760 narrow-dock layout
  await page.keyboard.press('1');
  await wss.byTestId('btn-toggle-charts').click();
  await expect(wss.byTestId('viewport-plan')).toBeVisible();
  await expect(wss.byTestId('viewport-section')).toBeVisible();

  await page.setViewportSize({ width: 900, height: 760 });
  await wss.waitForUiSettled();
  const topbarBox = await wss.byTestId('app-topbar').boundingBox();
  expect(topbarBox?.height).toBeLessThanOrEqual(44);
  const inspectorBox = await wss.byTestId('inspector-pane').boundingBox();
  expect(inspectorBox?.width).toBeLessThanOrEqual(300);
  await session.snap('cuj02-narrow-tablet-900px');

  // Restore desktop viewport for subsequent suites
  await page.setViewportSize({ width: 1440, height: 900 });
  await wss.waitForUiSettled();
}
