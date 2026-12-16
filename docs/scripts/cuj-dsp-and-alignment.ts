// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Domain CUJ runner: DSP Processor Groups, Parametric EQ, Virtual Mic Inspection,
 * Auto Time-Alignment, Arrivals/Group Delay & `.FRD` Export.
 * Covers CUJ-5 and CUJ-6.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect } from '@playwright/test';
import type { CujDomainSuiteDoc, CujSession } from 'stagebus/doc-tools';
import { WssPageDriver } from '../../tests/e2e/wss-page-driver.ts';

export const CUJ_SUITE_DOC: CujDomainSuiteDoc = {
  slug: 'dsp-and-alignment',
  title: 'DSP Processor Groups, Virtual Microphones & Auto Time-Alignment',
  summary:
    'Verifies DSP group crossovers, 8-band Parametric EQ limits, Magnitude spans, last-group delete guard, Virtual Mic same-group alignment guard, before/after Phase alignment, Arrivals stem plots, Group Delay, and predicted .FRD export.',
  scriptPath: 'docs/scripts/cuj-dsp-and-alignment.ts',
  journeys: [
    {
      id: 'CUJ-5',
      title:
        'DSP Processor Group Crossovers, 8-Band Parametric EQ, Magnitude Spans & Last-Group Guard',
      routes: '/?preset=club-cardioid-pa',
      steps: [
        'Select Main PA DSP group, configure LR24 HPF (90 Hz) and 3 Parametric EQ bands (peaking, high-shelf, notch) with on-chart EQ1–EQ3 handles.',
        'Compare Magnitude spans (auto-30 vs. auto-80) and add bands up to the 8-band cap verifying btn-add-eq-band disables at 8.',
        'Add a secondary DSP group, then delete groups down to the last remaining group verifying the Delete button disables.',
      ],
      shots: [
        {
          shot: 'cuj05-dsp-crossover-3band-eq',
          caption: 'DSP Group Inspector with LR24 HPF, 3 EQ bands, and on-chart EQ handles',
        },
        {
          shot: 'cuj05-dsp-8band-cap-auto80',
          caption: '8-band EQ cap reached with auto-80 Magnitude span',
        },
        {
          shot: 'cuj05-dsp-add-and-delete-guard',
          caption: 'Added secondary DSP group and verified delete guard on final group',
        },
      ],
    },
    {
      id: 'CUJ-6',
      title:
        'Virtual Microphone Inspection, Same-Group Guard, Auto Time-Alignment, Arrivals/Group Delay & .FRD Export',
      routes: '/?preset=theater-raked-balcony & /?preset=festival-endfire-delays',
      steps: [
        'In Raked Auditorium, select mic-balcony and set Reference = Target = grp-proscenium verifying the same-group guidance message and hidden Apply button.',
        'Set Reference = grp-proscenium and Target = grp-balcony-fills, capturing Phase (°) before and after one-click Auto Time-Alignment.',
        'Switch to Outdoor Festival, inspect mic-rear Arrivals stem plot (direct + ground-reflection taps) and Group Delay tab, align grp-delays, and verify exported .FRD content.',
      ],
      shots: [
        {
          shot: 'cuj06-align-same-group-guard',
          caption: 'Auto Time-Alignment same-group guidance state with Apply hidden',
        },
        {
          shot: 'cuj06-balcony-phase-before',
          caption: 'Upper Balcony Virtual Mic Phase (°) before auto-alignment',
        },
        {
          shot: 'cuj06-balcony-phase-after',
          caption: 'Upper Balcony Virtual Mic Phase (°) after one-click Auto Time-Alignment',
        },
        {
          shot: 'cuj06-festival-arrivals-stems',
          caption:
            'Festival delay-ring Arrivals stem plot showing direct and ground-reflection taps',
        },
        {
          shot: 'cuj06-festival-group-delay-frd',
          caption: 'Festival Group Delay plot and verified .FRD export',
        },
      ],
    },
  ],
};

export async function runDspAndAlignmentJourneys(session: CujSession): Promise<void> {
  const { page, baseUrl } = session;
  const wss = new WssPageDriver(page);

  // ── CUJ-5: DSP Processor Group Crossovers, 8-Band EQ, Magnitude Spans & Last-Group Guard ──
  await wss.goto(`${baseUrl}/?preset=club-cardioid-pa`);
  await wss.dismissToast();

  await wss.selectChartTab('magnitude');
  await wss.selectFirstDspGroup();

  // Configure LR24 HPF (90 Hz)
  await wss.byTestId('grp-hpf-topology').selectOption('linkwitz-riley-24');
  await page.getByLabel('HPF Frequency (Hz)').fill('90');

  // Add 3 Parametric EQ bands (peaking, highshelf, notch)
  await wss.addEqBand();
  await wss.addEqBand();
  await wss.addEqBand();
  await expect(page.getByTestId('eq-band-0')).toBeVisible();
  await expect(page.getByTestId('eq-band-1')).toBeVisible();
  await expect(page.getByTestId('eq-band-2')).toBeVisible();

  await page.getByTestId('eq-band-1').locator('select').first().selectOption('highshelf');
  await page.getByTestId('eq-band-2').locator('select').first().selectOption('notch');

  await wss.setMagnitudeSpan('auto-30');
  await expect(wss.byTestId('chart-mag-span-select')).toHaveValue('auto-30');
  await wss.waitForUiSettled();
  await session.snap('cuj05-dsp-crossover-3band-eq');

  // Add bands up to 8-band cap and switch to auto-80 span
  for (let i = 3; i < 8; i++) {
    await wss.addEqBand();
  }
  await expect(page.getByTestId('eq-band-7')).toBeVisible();
  await expect(wss.byTestId('btn-add-eq-band')).toBeDisabled();

  await wss.setMagnitudeSpan('auto-80');
  await expect(wss.byTestId('chart-mag-span-select')).toHaveValue('auto-80');
  await wss.waitForUiSettled();
  await session.snap('cuj05-dsp-8band-cap-auto80');

  // Add a secondary DSP group, then verify delete guard when only 1 group remains
  await wss.byTestId('btn-add-dsp-group').click();
  await expect(wss.byTestId('inspector-dsp-group')).toBeVisible();
  const deleteGroupBtn = wss
    .byTestId('inspector-dsp-group')
    .locator('.sbus-insp-header button.sbus-btn-danger');
  await expect(deleteGroupBtn).toBeEnabled();

  while ((await page.locator('[data-testid^="tree-grp-"]').count()) > 1) {
    await page.locator('[data-testid^="tree-grp-"]').last().click();
    await expect(deleteGroupBtn).toBeEnabled();
    await deleteGroupBtn.click();
  }
  await expect(page.locator('[data-testid^="tree-grp-"]')).toHaveCount(1);
  await page.locator('[data-testid^="tree-grp-"]').first().click();
  await expect(deleteGroupBtn).toBeDisabled();
  await wss.waitForUiSettled();
  await session.snap('cuj05-dsp-add-and-delete-guard');

  // ── CUJ-6: Virtual Mic Inspection, Same-Group Guard, Auto Alignment, Arrivals/Group Delay & .FRD ──
  await wss.goto(`${baseUrl}/?preset=theater-raked-balcony`);
  await wss.dismissToast();

  await wss.selectVirtualMic('mic-balcony');
  await wss.selectChartTab('phase');

  // Alignment guard: muting target group hides btn-apply-alignment and displays guidance
  await wss.byTestId('align-ref-select').selectOption('grp-proscenium');
  const balconyGroupMuteBtn = wss
    .treeRow('grp', 'grp-balcony-fills')
    .locator('button.sbus-tree-toggle-btn');
  await balconyGroupMuteBtn.click();
  await wss.byTestId('align-target-select').selectOption('grp-balcony-fills');
  await expect(wss.byTestId('btn-apply-alignment')).toHaveCount(0);
  await expect(wss.byTestId('auto-time-align-panel')).toContainText(
    'Select two distinct active DSP groups',
  );
  await wss.waitForUiSettled();
  await session.snap('cuj06-align-same-group-guard');

  // Unmute Balcony Fills for Before auto-alignment: Reference = grp-proscenium, Target = grp-balcony-fills
  await balconyGroupMuteBtn.click();
  await wss.byTestId('align-target-select').selectOption('grp-balcony-fills');
  await expect(wss.byTestId('btn-apply-alignment')).toBeVisible();
  await wss.waitForUiSettled();
  await session.snap('cuj06-balcony-phase-before');

  // Apply one-click Auto Time-Alignment and capture After Phase (°)
  await wss.applyAutoTimeAlignment({
    referenceGroupId: 'grp-proscenium',
    targetGroupId: 'grp-balcony-fills',
  });
  await expect(wss.byTestId('toast-banner')).toContainText('Aligned');
  await wss.waitForUiSettled();
  await session.snap('cuj06-balcony-phase-after');

  // Festival delay ring: Arrivals stem plot + Group Delay + .FRD export
  await wss.goto(`${baseUrl}/?preset=festival-endfire-delays`);
  await wss.dismissToast();

  await wss.selectVirtualMic('mic-rear');
  await wss.selectChartTab('arrivals');
  await wss.waitForUiSettled();
  await session.snap('cuj06-festival-arrivals-stems');

  await wss.applyAutoTimeAlignment({
    referenceGroupId: 'grp-mains',
    targetGroupId: 'grp-delays',
  });
  await wss.selectChartTab('group-delay');
  await wss.waitForUiSettled();

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wss-cuj-frd-'));
  try {
    const frdPath = path.join(tmpDir, 'mic-rear-predicted.frd');
    const download = await wss.exportVirtualMicFrd(frdPath);
    expect(download.suggestedFilename()).toContain('.frd');
    const frdContent = fs.readFileSync(frdPath, 'utf8');
    expect(
      frdContent.split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('*')).length,
    ).toBeGreaterThan(20);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  await wss.waitForUiSettled();
  await session.snap('cuj06-festival-group-delay-frd');
}
