// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { expect, test } from 'stagebus/doc-tools/e2e-coverage-fixture';
import { WssPageDriver } from './wss-page-driver.ts';

test.describe('Venue Boot, Help Modal, Viewports, Heatmaps & Charts', () => {
  test('boots with live Web Worker SPL simulation, dual viewports, coverage metrics, and chart tabs', async ({
    page,
  }) => {
    const wss = new WssPageDriver(page);
    await wss.goto('/?preset=club-cardioid-pa');

    await expect(page.getByTestId('app-topbar')).toBeVisible();
    const topbarBox = await page.getByTestId('app-topbar').boundingBox();
    expect(topbarBox?.height).toBe(40);
    await expect(page.getByTestId('viewport-plan')).toBeVisible();
    await expect(page.getByTestId('viewport-section')).toBeVisible();
    await expect(page.getByTestId('chart-drawer')).toBeVisible();

    // Verify Help modal open/close via button and Escape
    await page.getByTestId('btn-help').click();
    await expect(page.getByTestId('help-modal')).toBeVisible();
    await expect(page.getByTestId('help-link-source')).toHaveAttribute(
      'href',
      'https://github.com/mkruisselbrink/WebSpeakerSim',
    );
    await expect(page.getByTestId('help-link-issues')).toHaveAttribute(
      'href',
      'https://github.com/mkruisselbrink/WebSpeakerSim/issues',
    );
    const cardBoxes = await page
      .locator('sbus-help-modal .resource-card')
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect()));
    expect(cardBoxes).toHaveLength(4);
    expect(cardBoxes[0].bottom).toBeLessThanOrEqual(cardBoxes[2].top);
    expect(cardBoxes[1].bottom).toBeLessThanOrEqual(cardBoxes[3].top);
    await expect(page.getByTestId('help-link-commit')).toHaveCount(0);
    await page.locator('sbus-help-modal').evaluate((el: Element) => {
      (el as HTMLElement & { commitSha: string }).commitSha =
        'df48c8b1a2b3c4d5e6f708192a3b4c5d6e7f8091';
    });
    await expect(page.getByTestId('help-link-commit')).toHaveAttribute(
      'href',
      'https://github.com/mkruisselbrink/WebSpeakerSim/commit/df48c8b1a2b3c4d5e6f708192a3b4c5d6e7f8091',
    );
    await expect(page.getByTestId('help-link-commit')).toContainText('df48c8b1');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('help-modal')).not.toBeVisible();

    // Switch viewport layouts
    await wss.setViewportLayout('plan');
    await expect(page.getByTestId('viewport-plan')).toBeVisible();
    await expect(page.getByTestId('viewport-section')).toHaveCount(0);

    await wss.setViewportLayout('split');
    await expect(page.getByTestId('viewport-section')).toBeVisible();

    // Switch chart tabs inside <wss-chart-panel>
    await wss.selectChartTab('phase');
    await wss.selectChartTab('arrivals');
    await wss.selectChartTab('histogram');
  });

  test('immediately repaints Plan & Section heatmaps when Contours, Scale, Palette, or Stepped change', async ({
    page,
  }) => {
    const wss = new WssPageDriver(page);
    await wss.goto('/?preset=club-cardioid-pa');

    const readGlCanvasDataUrl = () =>
      page.evaluate(() => {
        const app = document.querySelector('web-speaker-sim-app');
        const vp = app?.shadowRoot?.querySelector('[data-testid="viewport-plan"]');
        const canvas = vp?.shadowRoot?.querySelector(
          'canvas.gl-canvas',
        ) as HTMLCanvasElement | null;
        return canvas ? canvas.toDataURL() : '';
      });

    await page.waitForTimeout(100);
    const initialSnap = await readGlCanvasDataUrl();
    expect(initialSnap.length).toBeGreaterThan(200);

    // 1. Toggle Contours from 3 dB -> Off -> 1 dB and verify pixels change each time
    await wss.setIsolineStep(0);
    await page.waitForTimeout(80);
    const contoursOffSnap = await readGlCanvasDataUrl();
    expect(contoursOffSnap).not.toBe(initialSnap);

    await wss.setIsolineStep(1);
    await page.waitForTimeout(80);
    const contours1dBSnap = await readGlCanvasDataUrl();
    expect(contours1dBSnap).not.toBe(contoursOffSnap);

    // 2. Switch Scale to Auto ±3 dB (tight contrast)
    await wss.setColormapRange('auto-6');
    await page.waitForTimeout(80);
    const tightScaleSnap = await readGlCanvasDataUrl();
    expect(tightScaleSnap).not.toBe(contours1dBSnap);

    // 3. Switch Palette to Thermal (inferno) and toggle Stepped bands
    await wss.setColormapPalette('inferno');
    await page.waitForTimeout(80);
    const infernoSnap = await readGlCanvasDataUrl();
    expect(infernoSnap).not.toBe(tightScaleSnap);

    await wss.toggleSteppedColormap();
    await page.waitForTimeout(80);
    const steppedSnap = await readGlCanvasDataUrl();
    expect(steppedSnap).not.toBe(infernoSnap);

    // 4. Verify Magnitude Span selector in <wss-chart-panel> and zero header wrap on hover
    await wss.setMagnitudeSpan('auto-30');
    await expect(page.getByTestId('chart-mag-span-select')).toHaveValue('auto-30');

    const getHeaderHeight = () =>
      page.evaluate(() => {
        const app = document.querySelector('web-speaker-sim-app');
        const chart = app?.shadowRoot?.querySelector('wss-chart-panel');
        const hdr = chart?.shadowRoot?.querySelector('.chart-header') as HTMLElement | null;
        return hdr ? hdr.getBoundingClientRect().height : 0;
      });

    const beforeHoverHeight = await getHeaderHeight();
    expect(beforeHoverHeight).toBeGreaterThan(20);

    const chartDrawer = page.getByTestId('chart-drawer');
    const box = await chartDrawer.boundingBox();
    if (box) {
      await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.65);
      await page.waitForTimeout(60);
    }
    const duringHoverHeight = await getHeaderHeight();
    expect(duringHoverHeight).toBe(beforeHoverHeight);
  });
});
