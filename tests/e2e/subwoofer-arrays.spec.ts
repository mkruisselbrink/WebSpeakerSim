// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { expect, test } from 'stagebus/doc-tools/e2e-coverage-fixture';
import { WssPageDriver } from './wss-page-driver.ts';

test.describe('Subwoofer Arrays, Preset Switching & Undo/Redo', () => {
  test('supports preset switching, adding tops & sub arrays, Undo/Redo, and localStorage reload persistence', async ({
    page,
  }) => {
    const wss = new WssPageDriver(page);
    await wss.gotoHome('/');
    await wss.openPresetFromStart('club-cardioid-pa');

    // Switch to Raked Auditorium & Balcony preset
    await wss.selectVenuePreset('theater-raked-balcony');
    await expect(page.getByTestId('toast-banner')).toContainText('Raked Auditorium');

    const sidebar = page.getByTestId('scene-sidebar');
    await expect(sidebar).toContainText('Balcony');

    // Add a new Point Source and edit its name
    await page.getByTestId('btn-add-point-source').click();
    await expect(page.getByTestId('inspector-point-source')).toBeVisible();
    const nameInput = page.getByTestId('ps-name-input');
    await nameInput.fill('Delay Outfill Top');
    await nameInput.press('Enter');
    await expect(sidebar).toContainText('Delay Outfill Top');

    // Undo name change, then Undo adding the point source, then Redo
    await page.getByTestId('btn-undo').click();
    await page.getByTestId('btn-undo').click();
    await expect(sidebar).not.toContainText('Delay Outfill Top');

    await page.getByTestId('btn-redo').click();
    await page.getByTestId('btn-redo').click();
    await expect(sidebar).toContainText('Delay Outfill Top');

    // Add a Subwoofer Array and click Set lambda/4 spacing
    await page.getByTestId('btn-add-sub-array').click();
    await expect(page.getByTestId('inspector-sub-array')).toBeVisible();
    await wss.applyQuarterWaveSpacing();

    // Wait >400ms for debounced wss-session-db IDB autosave, reload ?doc=<uuid>, and verify state persisted
    await page.waitForTimeout(700);
    await page.reload();
    await wss.waitForSimulationReady();
    await expect(page.getByTestId('scene-sidebar')).toContainText('Delay Outfill Top');
  });
});
