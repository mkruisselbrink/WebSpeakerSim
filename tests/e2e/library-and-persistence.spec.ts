// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { expect, test } from 'stagebus/doc-tools/e2e-coverage-fixture';
import { WssPageDriver } from './wss-page-driver.ts';

test.describe('Speaker Library, Importers & IndexedDB Persistence', () => {
  test('synthesizes custom speakers via Spec Builder, imports .gll & .clf files, and persists in IndexedDB', async ({
    page,
  }) => {
    const wss = new WssPageDriver(page);
    await wss.goto('/?preset=club-cardioid-pa');
    await page.waitForFunction(() => Boolean(new URL(location.href).searchParams.get('doc')));
    await wss.openSpeakerLibraryModal();

    // 1. Create speaker from Datasheet Spec Builder
    await page.getByTestId('tab-spec-builder').click();
    await page.getByTestId('spec-name-input').fill('Touring 10-inch Coax');
    await page.getByTestId('btn-create-spec-speaker').click();
    await expect(page.getByTestId('catalog-speaker-list')).toContainText('Touring 10-inch Coax');

    // 2. Import both a .clf polar file and a binary EGLL .gll file in the browser
    await page.getByTestId('tab-import-file').click();

    const clfContent = [
      '<CABINET> Imported 90x40 Horn',
      '<MANUFACTURER> Studio Acoustic Labs',
      '<SENSITIVITY> 99 100 100',
      '<MAXSPL> 134',
      '<FREQ> 500 2000 8000',
      '<HORIZONTAL>',
      '0 0 0 0',
      '45 -6 -6 -7',
      '90 -18 -20 -22',
      '<VERTICAL>',
      '0 0 0 0',
      '20 -6 -6 -7',
      '90 -20 -22 -24',
      '<END>',
    ].join('\n');

    const gllAscii = 'EGLL\x01\x00\x00\x00HDL-Series 90x60 135 dB\x00RCF S.p.A.\x00\x00\x00\x00';
    const gllBytes = new Uint8Array(gllAscii.length);
    for (let i = 0; i < gllAscii.length; i++) {
      gllBytes[i] = gllAscii.charCodeAt(i) & 0xff;
    }

    await page.getByTestId('speaker-file-input').setInputFiles([
      {
        name: 'horn90x40.clf',
        mimeType: 'text/plain',
        buffer: Buffer.from(clfContent, 'utf8'),
      },
      {
        name: 'hdl-custom.gll',
        mimeType: 'application/octet-stream',
        buffer: Buffer.from(gllBytes),
      },
    ]);

    const catalogList = page.getByTestId('catalog-speaker-list');
    await expect(catalogList).toContainText('Imported 90x40 Horn');
    await expect(catalogList).toContainText('HDL-Series');

    // Reload browser and confirm IndexedDB re-hydrates all custom & imported speakers
    await wss.closeSpeakerLibraryModal();
    await page.reload();
    await wss.waitForSimulationReady();
    await wss.openSpeakerLibraryModal();
    await expect(page.getByTestId('catalog-speaker-list')).toContainText('Touring 10-inch Coax');
    await expect(page.getByTestId('catalog-speaker-list')).toContainText('Imported 90x40 Horn');
    await expect(page.getByTestId('catalog-speaker-list')).toContainText('HDL-Series');
  });
});
