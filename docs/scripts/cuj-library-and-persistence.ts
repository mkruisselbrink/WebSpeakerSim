// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Domain CUJ runner: Loudspeaker Library, Spec Builder, File Importers,
 * Multi-Tab Session Persistence (`wss-session-db`, `<wss-start-picker>`,
 * `<sbus-session-conflict-dialog>`, `.wss-project.json` Round-Trip), Help Modal
 * & Offline PWA Resilience.
 * Covers CUJ-7, CUJ-8, and CUJ-9.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect } from '@playwright/test';
import type { CujDomainSuiteDoc, CujSession } from 'stagebus/doc-tools';
import { WssPageDriver } from '../../tests/e2e/wss-page-driver.ts';

const SAMPLE_CLF_TEXT = [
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

const SAMPLE_FRD_TEXT = [
  '* Synthetic On-Axis FRD Fixture',
  '60 95.0 -45.0',
  '125 99.5 -18.0',
  '250 100.0 -6.0',
  '500 100.2 0.0',
  '1000 100.0 2.0',
  '2000 99.8 -5.0',
  '4000 99.4 -12.0',
  '8000 98.5 -25.0',
  '16000 96.0 -45.0',
].join('\n');

function buildSampleGllBuffer(): Buffer {
  const gllAscii = 'EGLL\x01\x00\x00\x00HDL-Series 90x60 135 dB\x00RCF S.p.A.\x00\x00\x00\x00';
  const gllBytes = new Uint8Array(gllAscii.length);
  for (let i = 0; i < gllAscii.length; i++) {
    gllBytes[i] = gllAscii.charCodeAt(i) & 0xff;
  }
  return Buffer.from(gllBytes);
}

export const CUJ_SUITE_DOC: CujDomainSuiteDoc = {
  slug: 'library-and-persistence',
  title: 'Loudspeaker Library, Multi-Tab Session Persistence & Offline PWA',
  summary:
    'Verifies the Loudspeaker Catalog acoustics preview, Datasheet Spec Builder, multi-format (.clf/.gll/.frd) importer and error handling, <wss-start-picker> with pinned Reopen Last Project, multi-tab <sbus-session-conflict-dialog>, .wss-project.json round-trip, Help modal, and full offline Web Worker simulation.',
  scriptPath: 'docs/scripts/cuj-library-and-persistence.ts',
  journeys: [
    {
      id: 'CUJ-7',
      title:
        'Loudspeaker Library: Acoustics Preview, Datasheet Spec Builder, Multi-Format Importer & Error Handling',
      routes: '/?preset=club-cardioid-pa -> ?doc=<uuid> (speaker-library-modal)',
      steps: [
        'Open Loudspeaker Library Catalog tab and expand the inline <sbus-speaker-acoustics-card> FR & H/V polar preview on a built-in speaker.',
        'Switch to Datasheet Spec Builder, synthesize a custom 80° × 50° / 134 dB coax top and an intrinsic cardioid subwoofer.',
        'Switch to Import File tab, import .clf, binary EGLL .gll, and .frd fixtures, then verify inline error handling on a malformed file.',
        'Assign the synthesized speaker to a Point Source, reload ?doc=<uuid> verifying wss-session-db hydration of both the active draft and custom speakers, export .wss-speaker.json, and delete the custom entry.',
      ],
      shots: [
        {
          shot: 'cuj07-library-catalog-acoustics',
          caption: 'Loudspeaker Catalog with expanded FR & H/V polar acoustics preview card',
        },
        {
          shot: 'cuj07-library-spec-builder-top',
          caption: 'Datasheet Spec Builder synthesizing custom Touring 10-inch Coax',
        },
        {
          shot: 'cuj07-library-spec-builder-cardioid-sub',
          caption: 'Datasheet Spec Builder synthesizing intrinsic cardioid subwoofer',
        },
        {
          shot: 'cuj07-library-import-success',
          caption: 'File Import tab confirming .clf / .gll / .frd import',
        },
        {
          shot: 'cuj07-library-import-error',
          caption: 'File Import tab displaying inline validation error for malformed file',
        },
        {
          shot: 'cuj07-custom-speaker-assigned-reloaded',
          caption:
            'Custom speaker assigned to Point Source and hydrated from wss-session-db after ?doc=<uuid> reload',
        },
      ],
    },
    {
      id: 'CUJ-8',
      title:
        'Multi-Tab Session Persistence: Start Picker, Reopen Last Project, Conflict Dialog, .wss-project.json Round-Trip & Help Modal',
      routes: '/, /?doc=<uuid> (wss-start-picker, sbus-session-conflict-dialog, help-modal)',
      steps: [
        'Add a Point Source (P), exercise Undo/Redo, open #wss-scene-popover, and export a portable .wss-project.json bundle.',
        'Return to bare / <wss-start-picker> verifying the pinned "Reopen last project" card and recent IndexedDB drafts, then reopen the project.',
        'Open the same ?doc=<uuid> in a second tab triggering <sbus-session-conflict-dialog entity-label="speaker project"> and inspect View Read-Only with <sbus-status-banner>.',
        'Switch to another preset, re-import the exported .wss-project.json bundle, verify corrupt JSON error handling, and open/dismiss Help modal (?).',
      ],
      shots: [
        {
          shot: 'cuj08-scene-popover-open',
          caption:
            'Topbar Scene popover with presets, Save .json, Export/Open, Save as Copy, and Start Picker actions',
        },
        {
          shot: 'cuj08-start-picker-reopen',
          caption:
            'Bare / <wss-start-picker> with pinned Reopen Last Project card, recent drafts, and demo presets',
        },
        {
          shot: 'cuj08-multitab-conflict-dialog',
          caption:
            'Second-tab <sbus-session-conflict-dialog entity-label="speaker project"> offering Open as Copy, Take Over Here, and View Read-Only',
        },
        {
          shot: 'cuj08-readonly-banner',
          caption:
            'Read-only session banner (<sbus-status-banner>) with disabled workspace mutations and Take Over / Copy actions',
        },
        {
          shot: 'cuj08-project-roundtrip-restored',
          caption: 'Restored .wss-project.json bundle with toast confirmation',
        },
        {
          shot: 'cuj08-corrupt-project-toast',
          caption: 'Inline error toast for corrupt .wss-project.json leaving active scene intact',
        },
        {
          shot: 'cuj08-help-shortcuts-modal',
          caption: 'Help, Keyboard Shortcuts & Resources modal opened via ?',
        },
      ],
    },
    {
      id: 'CUJ-9',
      title: 'Offline PWA Simulation & Local Persistence Resilience',
      routes: '/?preset=club-cardioid-pa (context.setOffline(true))',
      steps: [
        'Load online once to populate browser caches, then switch Playwright context to offline mode (context.setOffline(true)).',
        'Switch preset to theater-raked-balcony, add a Point Source, change frequency band to 1 kHz, run Auto Time-Alignment via the local Web Worker, and verify offline wss-session-db autosave.',
      ],
      shots: [
        {
          shot: 'cuj09-offline-simulation-worker',
          caption: 'Full 3D SPL Web Worker simulation and WebGL2 heatmap running offline',
        },
        {
          shot: 'cuj09-offline-alignment-and-save',
          caption:
            'Virtual Mic Auto Time-Alignment and Scene popover showing Offline badge with local wss-session-db persistence',
        },
      ],
    },
  ],
};

export async function runLibraryAndPersistenceJourneys(session: CujSession): Promise<void> {
  const { page, context, baseUrl } = session;
  const wss = new WssPageDriver(page);

  // ── CUJ-7: Loudspeaker Library, Spec Builder, Multi-Format Importer & Error Handling ──
  await wss.goto(`${baseUrl}/?preset=club-cardioid-pa`);
  await page.waitForFunction(() => Boolean(new URL(location.href).searchParams.get('doc')));
  const cuj7DocId = wss.getUrlDocId();
  expect(cuj7DocId).toBeTruthy();
  await wss.dismissToast();

  await wss.openSpeakerLibraryModal();

  // Expand <sbus-speaker-acoustics-card> on first built-in speaker
  const firstAcousticsBtn = wss
    .byTestId('catalog-speaker-list')
    .getByRole('button', { name: 'Acoustics' })
    .first();
  await firstAcousticsBtn.click();
  await expect(page.locator('sbus-speaker-acoustics-card')).toBeVisible();
  await wss.waitForUiSettled();
  await session.snap('cuj07-library-catalog-acoustics');

  // Spec Builder: synthesize custom 80° x 50°, 134 dB coax top
  await wss.byTestId('tab-spec-builder').click();
  await wss.byTestId('spec-name-input').fill('Touring 10-inch Coax');
  await wss.byTestId('spec-h-deg').fill('80');
  await wss.byTestId('spec-v-deg').fill('50');
  await wss.byTestId('spec-max-spl').fill('134');
  await wss.waitForUiSettled();
  await session.snap('cuj07-library-spec-builder-top');

  await wss.byTestId('btn-create-spec-speaker').click();
  await expect(wss.byTestId('catalog-speaker-list')).toContainText('Touring 10-inch Coax');

  // Spec Builder: synthesize intrinsic cardioid subwoofer
  await wss.byTestId('tab-spec-builder').click();
  await wss.byTestId('spec-name-input').fill('Cardioid 18-inch Sub');
  await wss.byTestId('spec-category-select').selectOption('subwoofer');
  await page.locator('#spec-lf-pattern-select').selectOption('cardioid');
  await wss.byTestId('spec-max-spl').fill('136');
  await wss.waitForUiSettled();
  await session.snap('cuj07-library-spec-builder-cardioid-sub');

  await wss.byTestId('btn-create-spec-speaker').click();
  await expect(wss.byTestId('catalog-speaker-list')).toContainText('Cardioid 18-inch Sub');

  // Import File tab: import .clf, binary EGLL .gll, and .frd fixtures
  await wss.byTestId('tab-import-file').click();
  await wss.byTestId('speaker-file-input').setInputFiles([
    {
      name: 'horn90x40.clf',
      mimeType: 'text/plain',
      buffer: Buffer.from(SAMPLE_CLF_TEXT, 'utf8'),
    },
    {
      name: 'hdl-custom.gll',
      mimeType: 'application/octet-stream',
      buffer: buildSampleGllBuffer(),
    },
    {
      name: 'measured-fill.frd',
      mimeType: 'text/plain',
      buffer: Buffer.from(SAMPLE_FRD_TEXT, 'utf8'),
    },
  ]);

  const catalogList = wss.byTestId('catalog-speaker-list');
  await expect(catalogList).toContainText('Imported 90x40 Horn');
  await expect(catalogList).toContainText('HDL-Series');
  await expect(catalogList).toContainText('measured-fill');
  await wss.waitForUiSettled();
  await session.snap('cuj07-library-import-success');

  // Malformed file inline validation error state
  await wss.byTestId('tab-import-file').click();
  await wss.byTestId('speaker-file-input').setInputFiles({
    name: 'corrupt-speaker.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{ not valid json', 'utf8'),
  });
  await expect(page.locator('wss-speaker-library-modal .status')).toContainText(
    'File is not valid JSON.',
  );
  await wss.waitForUiSettled();
  await session.snap('cuj07-library-import-error');

  // Close modal, assign custom speaker to Main L, wait for 400ms debounced autosave, reload ?doc=<uuid>
  await wss.closeSpeakerLibraryModal();
  await wss.selectPointSource('ps-main-l');
  const speakerSelect = wss.byTestId('ps-speaker-select');
  const coaxValue = await speakerSelect
    .locator('option', { hasText: 'Touring 10-inch Coax' })
    .getAttribute('value');
  expect(coaxValue).toBeTruthy();
  await speakerSelect.selectOption(coaxValue!);
  await page.waitForTimeout(700);

  await page.reload();
  await wss.waitForSimulationReady();
  expect(wss.getUrlDocId()).toBe(cuj7DocId);
  await wss.selectPointSource('ps-main-l');
  await expect(wss.byTestId('ps-speaker-select')).toHaveValue(coaxValue!);
  await wss.waitForUiSettled();
  await session.snap('cuj07-custom-speaker-assigned-reloaded');

  // Export .wss-speaker.json and delete custom entry to verify full lifecycle
  await wss.openSpeakerLibraryModal();
  const coaxCard = wss
    .byTestId('catalog-speaker-list')
    .locator('.spk-card-wrap', { hasText: 'Touring 10-inch Coax' });
  const [spkDownload] = await Promise.all([
    page.waitForEvent('download'),
    coaxCard.getByRole('button', { name: 'JSON' }).click(),
  ]);
  expect(spkDownload.suggestedFilename()).toContain('.wss-speaker.json');
  await coaxCard.getByRole('button', { name: 'Delete' }).click();
  await coaxCard.getByRole('button', { name: 'Confirm' }).click();
  await expect(wss.byTestId('catalog-speaker-list')).not.toContainText('Touring 10-inch Coax');
  await wss.closeSpeakerLibraryModal();

  // ── CUJ-8: Start Picker, Reopen Last Project, Multi-Tab Conflict Dialog, .wss-project.json & Help ──
  await wss.goto(`${baseUrl}/?preset=club-cardioid-pa`);
  await page.waitForFunction(() => Boolean(new URL(location.href).searchParams.get('doc')));
  const cuj8DocId = wss.getUrlDocId();
  expect(cuj8DocId).toBeTruthy();
  await wss.dismissToast();

  // Add Point Source via 'P' shortcut, rename, test Undo/Redo
  await page.locator('body').click({ position: { x: 2, y: 2 } });
  await page.keyboard.press('p');
  await expect(wss.byTestId('inspector-point-source')).toBeVisible();
  await wss.byTestId('ps-name-input').fill('CUJ Outfill Top');
  await wss.byTestId('ps-name-input').press('Enter');
  await expect(wss.byTestId('scene-sidebar')).toContainText('CUJ Outfill Top');

  await wss.byTestId('btn-undo').click();
  await expect(wss.byTestId('scene-sidebar')).not.toContainText('CUJ Outfill Top');
  await wss.byTestId('btn-redo').click();
  await expect(wss.byTestId('scene-sidebar')).toContainText('CUJ Outfill Top');
  await page.waitForTimeout(700);

  // Open #wss-scene-popover and capture
  await wss.byTestId('btn-scene-popover').click();
  await expect(wss.byTestId('preset-select')).toBeVisible();
  await wss.waitForUiSettled();
  await session.snap('cuj08-scene-popover-open');

  // Export .wss-project.json before returning to Start Picker
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wss-cuj-proj-'));
  try {
    const projPath = path.join(tmpDir, 'club-cuj.wss-project.json');
    const corruptPath = path.join(tmpDir, 'corrupt.wss-project.json');
    fs.writeFileSync(corruptPath, '{ broken-json', 'utf8');

    await page.evaluate(() => {
      delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker;
    });
    const [projDownload] = await Promise.all([
      page.waitForEvent('download'),
      wss.byTestId('btn-export-project').click(),
    ]);
    expect(projDownload.suggestedFilename()).toContain('.wss-project.json');
    await projDownload.saveAs(projPath);

    // Return to <wss-start-picker> -> verify pinned "Reopen last project" card -> snap
    await wss.openStartPicker();
    await expect(wss.byTestId('reopen-last-project-card')).toBeVisible();
    await wss.waitForUiSettled();
    await session.snap('cuj08-start-picker-reopen');

    // Click Reopen Last Project
    await wss.byTestId('btn-reopen-last-project').click();
    await wss.waitForSimulationReady();
    expect(wss.getUrlDocId()).toBe(cuj8DocId);
    await expect(wss.byTestId('scene-sidebar')).toContainText('CUJ Outfill Top');

    // Release lock on primary tab, open ?doc=<uuid> in background tab, then revisit in primary tab -> conflict dialog!
    const bgPage = await session.newPage();
    try {
      await wss.openStartPicker();
      const bgWss = new WssPageDriver(bgPage);
      await bgWss.gotoDoc(cuj8DocId!, baseUrl);
      await bgWss.waitForSimulationReady();

      await wss.gotoDoc(cuj8DocId!, baseUrl);
      const conflictModal = wss.conflictDialog.locator('dialog[data-testid="wss-conflict-dialog"]');
      await expect(conflictModal).toBeVisible({ timeout: 8000 });
      await wss.waitForUiSettled();
      await session.snap('cuj08-multitab-conflict-dialog');

      // Resolve via View Read-Only -> capture <sbus-status-banner> read-only state
      await wss.conflictDialog.getByRole('button', { name: 'View Read-Only' }).click();
      await expect(conflictModal).toBeHidden();
      await wss.waitForSimulationReady();
      await expect(wss.readonlyBanner).toBeVisible();
      await wss.waitForUiSettled();
      await session.snap('cuj08-readonly-banner');
    } finally {
      await bgPage.close();
    }

    // Reclaim editing lock via Take Over Here before continuing
    await wss.byTestId('btn-readonly-takeover').click();
    await expect(wss.readonlyBanner).toBeHidden();

    // Switch to another preset & re-import saved .wss-project.json via filechooser fallback
    await wss.selectVenuePreset('festival-endfire-delays');
    await expect(wss.byTestId('scene-sidebar')).not.toContainText('CUJ Outfill Top');

    await page.evaluate(() => {
      delete (window as { showOpenFilePicker?: unknown }).showOpenFilePicker;
    });
    await wss.byTestId('btn-scene-popover').click();
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      wss.byTestId('btn-import-project').click(),
    ]);
    await chooser.setFiles(projPath);
    await expect(wss.byTestId('scene-sidebar')).toContainText('CUJ Outfill Top');
    await wss.waitForUiSettled();
    await session.snap('cuj08-project-roundtrip-restored');

    // Upload corrupt JSON verifying error toast without losing active scene
    await wss.byTestId('btn-scene-popover').click();
    const [corruptChooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      wss.byTestId('btn-import-project').click(),
    ]);
    await corruptChooser.setFiles(corruptPath);
    await expect(wss.byTestId('toast-banner')).toContainText('File is not valid JSON.');
    await expect(wss.byTestId('scene-sidebar')).toContainText('CUJ Outfill Top');
    await wss.waitForUiSettled();
    await session.snap('cuj08-corrupt-project-toast');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  // Open Help modal via '?' shortcut and dismiss via Escape
  await wss.dismissToast();
  await page.locator('body').click({ position: { x: 2, y: 2 } });
  await page.keyboard.press('?');
  await expect(wss.byTestId('help-modal')).toBeVisible();
  await wss.waitForUiSettled();
  await session.snap('cuj08-help-shortcuts-modal');

  await page.keyboard.press('Escape');
  await expect(wss.byTestId('help-modal')).not.toBeVisible();

  // ── CUJ-9: Offline PWA Simulation & Local Persistence Resilience ──
  await wss.goto(`${baseUrl}/?preset=club-cardioid-pa`);
  await page.waitForFunction(() => Boolean(new URL(location.href).searchParams.get('doc')));
  await wss.dismissToast();

  await context.setOffline(true);
  try {
    await wss.selectVenuePreset('theater-raked-balcony');
    await wss.byTestId('btn-add-point-source').click();
    await expect(wss.byTestId('inspector-point-source')).toBeVisible();
    await wss.selectBand('hz-1000');
    await wss.waitForUiSettled();
    await session.snap('cuj09-offline-simulation-worker');

    await wss.selectVirtualMic('mic-balcony');
    await wss.selectChartTab('phase');
    await wss.applyAutoTimeAlignment({
      referenceGroupId: 'grp-proscenium',
      targetGroupId: 'grp-balcony-fills',
    });
    await page.waitForTimeout(700);
    await wss.byTestId('btn-scene-popover').click();
    await expect(wss.byTestId('scene-offline-pill')).toBeVisible();
    await wss.waitForUiSettled();
    await session.snap('cuj09-offline-alignment-and-save');
  } finally {
    await context.setOffline(false);
  }
}
