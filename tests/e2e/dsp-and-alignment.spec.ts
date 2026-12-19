// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { expect, test } from 'stagebus/doc-tools/e2e-coverage-fixture';
import { WssPageDriver } from './wss-page-driver.ts';

test.describe('DSP Group Parametric EQ & Virtual Mic Alignment', () => {
  test('edits DSP Group Parametric EQ and applies Virtual Mic Auto Time-Alignment', async ({
    page,
  }) => {
    const wss = new WssPageDriver(page);
    await wss.goto('/?preset=club-cardioid-pa');

    await wss.selectFirstDspGroup();
    const gainInput = page.getByTestId('grp-gain-db');
    await gainInput.focus();
    const initialGain = await gainInput.inputValue();
    const gainBox = await gainInput.boundingBox();
    if (gainBox) {
      await page.mouse.move(gainBox.x + gainBox.width / 2, gainBox.y + gainBox.height / 2);
      await page.mouse.wheel(0, 120);
      await page.mouse.wheel(0, -120);
    }
    await expect(gainInput).toHaveValue(initialGain);

    await wss.addEqBand();
    await expect(page.getByTestId('eq-band-0')).toBeVisible();

    // Select a Virtual Microphone, verify ?selected alignment persistence across entity switches, and apply Auto Time-Alignment
    await wss.selectVirtualMic('mic-foh');
    await expect(page.getByTestId('mic-predicted-readout')).toContainText('dBA');

    await page.getByTestId('align-ref-select').selectOption('grp-subs');
    await page.getByTestId('align-target-select').selectOption('grp-mains');
    await wss.selectPointSource('ps-main-l');
    await wss.selectVirtualMic('mic-foh');
    await expect(page.getByTestId('align-ref-select')).toHaveValue('grp-subs');
    await expect(page.getByTestId('align-target-select')).toHaveValue('grp-mains');

    await wss.applyAutoTimeAlignment();
    await expect(page.getByTestId('toast-banner')).toBeVisible();
  });
});
