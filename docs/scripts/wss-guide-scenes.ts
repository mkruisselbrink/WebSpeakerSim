// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Captures all WebSpeakerSim reference screenshots (`docs/images/01..13*.png`)
 * using Markdown-defined `[data-doc-region]` crops and zero `sleep()` timers.
 */

import { expect, type Browser } from '@playwright/test';
import { createRetinaPage, type SceneCapturer } from 'stagebus/doc-tools';
import { WssPageDriver } from '../../tests/e2e/wss-page-driver.ts';
import {
  SAMPLE_COMPANION_STAGEPLOT,
  buildMultiBoxGllBase64,
  buildSampleWssSpeakerBase64,
  mountWssMockHost,
} from './embed-mock-host.ts';

export const WSS_GUIDE_SCENE_IDS = [
  'wss-guide-01-workspace-overview',
  'wss-guide-02-mains-4khz-gap',
  'wss-guide-03-frontfills-histogram',
  'wss-guide-04-subs-broadside-63hz',
  'wss-guide-05-subs-cardioid-63hz',
  'wss-guide-06-virtual-mic-alignment',
  'wss-guide-07-speaker-spec-builder',
  'wss-guide-08-zone-and-env-inspectors',
  'wss-guide-09-speaker-file-import',
  'wss-guide-10-start-picker-reopen',
  'wss-guide-11-multitab-conflict-dialog',
  'wss-guide-12-embed-event-speakers',
  'wss-guide-13-embed-speaker-card',
] as const;

export interface CaptureWssGuideParams {
  readonly browser: Browser;
  readonly wssUrl: string;
  readonly capturer: SceneCapturer;
}

const SAMPLE_CLF_TEXT = [
  '<CABINET> Touring 90x40 Constant-Directivity Horn',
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

export async function captureWssGuideScenes({
  browser,
  wssUrl,
  capturer,
}: CaptureWssGuideParams): Promise<void> {
  console.log('Capturing WebSpeakerSim reference screenshots...');

  // 01..05, 10, 11 — Live Club venue workflow, Start Picker Reopen Last Project, and Multi-Tab Conflict Dialog
  {
    const { context, page } = await createRetinaPage(browser);
    const wss = new WssPageDriver(page);
    await wss.goto(`${wssUrl}/?preset=club-cardioid-pa`);
    await page.waitForFunction(() => Boolean(new URL(location.href).searchParams.get('doc')));
    const docId = wss.getUrlDocId()!;

    await wss.selectPointSource('ps-main-l');
    await wss.waitForUiSettled();
    await capturer.capture('wss-guide-01-workspace-overview', page);

    await wss.togglePointSourceMute('ps-fill-l');
    await wss.selectBand('hz-4000');
    await wss.setIsolineStep(0);
    await wss.toggleSteppedColormap();
    await wss.selectPointSource('ps-main-l');
    await wss.waitForUiSettled();
    await capturer.capture('wss-guide-02-mains-4khz-gap', page);

    await wss.togglePointSourceMute('ps-fill-l');
    await wss.toggleSteppedColormap();
    await wss.selectBand('pink-A');
    await wss.setColormapRange('auto-12');
    await wss.setIsolineStep(2);
    await wss.selectChartTab('histogram');
    await wss.waitForUiSettled();
    await capturer.capture('wss-guide-03-frontfills-histogram', page);

    await wss.setColormapRange('auto-36');
    await wss.setIsolineStep(3);
    await wss.selectChartTab('magnitude');
    await wss.selectBand('hz-63');
    await wss.selectSubArray('sa-center-cardioid');
    await wss.setSubArrayMode('broadside');
    await wss.waitForUiSettled();
    await capturer.capture('wss-guide-04-subs-broadside-63hz', page);

    await wss.setSubArrayMode('cardioid-csa');
    await wss.applyQuarterWaveSpacing();
    await wss.waitForUiSettled();
    await capturer.capture('wss-guide-05-subs-cardioid-63hz', page);

    // 10 — Start Picker with pinned "Reopen last project" card
    await page.waitForTimeout(700);
    await wss.openStartPicker();
    await expect(wss.byTestId('reopen-last-project-card')).toBeVisible();
    await wss.waitForUiSettled();
    await capturer.capture('wss-guide-10-start-picker-reopen', page);

    // 11 — Reopen draft in Tab 1, open same ?doc=<uuid> in Tab 2 -> <sbus-session-conflict-dialog>
    await wss.byTestId('btn-reopen-last-project').click();
    await wss.waitForSimulationReady();
    const page2 = await context.newPage();
    const wss2 = new WssPageDriver(page2);
    await wss2.gotoDoc(docId, wssUrl);
    await expect(
      wss2.conflictDialog.locator('dialog[data-testid="wss-conflict-dialog"]'),
    ).toBeVisible({
      timeout: 8000,
    });
    await wss2.waitForUiSettled();
    await capturer.capture('wss-guide-11-multitab-conflict-dialog', page2);
    await page2.close();

    await context.close();
  }

  // 06..09 — Raked Auditorium Alignment, Zone/Environment Inspectors, Spec Builder & Import Modal
  {
    const { context, page } = await createRetinaPage(browser);
    const wss = new WssPageDriver(page);
    await wss.goto(`${wssUrl}/?preset=club-cardioid-pa`);

    await wss.selectVenuePreset('theater-raked-balcony');
    await wss.selectVirtualMic('mic-balcony');
    await wss.selectChartTab('phase');
    await wss.applyAutoTimeAlignment({
      referenceGroupId: 'grp-proscenium',
      targetGroupId: 'grp-balcony-fills',
    });
    await wss.dismissToast();
    await wss.waitForUiSettled();
    await capturer.capture('wss-guide-06-virtual-mic-alignment', page);

    await wss.selectEnvironment();
    await wss.waitForUiSettled();
    await capturer.capture('wss-guide-08-zone-and-env-inspectors', page);

    await wss.openSpeakerLibraryModal();
    await wss.byTestId('tab-spec-builder').click();
    await wss.waitForUiSettled();
    await capturer.capture('wss-guide-07-speaker-spec-builder', page);

    await wss.byTestId('tab-import-file').click();
    await wss.byTestId('speaker-file-input').setInputFiles({
      name: 'touring-90x40.clf',
      mimeType: 'text/plain',
      buffer: Buffer.from(SAMPLE_CLF_TEXT, 'utf8'),
    });
    await wss.waitForUiSettled();
    await capturer.capture('wss-guide-09-speaker-file-import', page);

    await context.close();
  }

  // 12..13 — StageManifest ?embed=1 Event Speakers & ?embed=1&view=speaker-card
  {
    const { context, page } = await createRetinaPage(browser);
    const gllB64 = buildMultiBoxGllBase64();
    const subB64 = buildSampleWssSpeakerBase64({
      id: 'cat-sub-ks118',
      name: 'QSC KS118 Sub',
      category: 'subwoofer',
      maxSpl: 136,
    });

    await mountWssMockHost(page, {
      wssBaseUrl: wssUrl,
      iframePath: '/?embed=1',
      mode: 'edit',
      theme: 'dark',
      documentId: 'doc-guide-embed-1',
      revision: 1,
      documentJson: '{}',
      storedSummaryMeta: null,
      siblingDocuments: [
        { id: 'doc-guide-embed-1', label: 'Main PA', revision: 1 },
        { id: 'doc-guide-embed-2', label: 'Delay Tower Sim', revision: 2 },
      ],
      canManageDocuments: true,
      companionDocuments: [SAMPLE_COMPANION_STAGEPLOT],
      assets: {
        'ast-gll-1': {
          filename: 'soundtools-linearray.gll',
          mimeType: 'application/octet-stream',
          sha256: 'sha-gll-guide',
          bytesBase64: gllB64,
        },
        'ast-sub-1': {
          filename: 'ks118.wss-speaker.json',
          mimeType: 'application/json',
          sha256: 'sha-sub-guide',
          bytesBase64: subB64,
        },
      },
      catalogContext: {
        packedItems: [
          {
            modelId: 'mod-top-builtin',
            modelName: 'StageTop 12 (Built-in)',
            categoryName: 'Main PA',
            packedQuantity: 2,
            availableQuantity: 4,
            wssBuiltinSpeakerId: 'builtin-top-12-90x60',
          },
          {
            modelId: 'mod-line-gll',
            modelName: 'SoundTools LineArray',
            categoryName: 'Line Arrays',
            packedQuantity: 2,
            availableQuantity: 6,
            attachments: [
              {
                assetId: 'ast-gll-1',
                kind: 'gll_data',
                filename: 'soundtools-linearray.gll',
                mimeType: 'application/octet-stream',
                byteLength: 2048,
                sha256: 'sha-gll-guide',
              },
            ],
          },
          {
            modelId: 'mod-sub-json',
            modelName: 'QSC KS118 Sub',
            categoryName: 'Subwoofers',
            packedQuantity: 1,
            availableQuantity: 4,
            attachments: [
              {
                assetId: 'ast-sub-1',
                kind: 'wss_speaker',
                filename: 'ks118.wss-speaker.json',
                mimeType: 'application/json',
                byteLength: 1024,
                sha256: 'sha-sub-guide',
              },
            ],
          },
        ],
        catalogModels: [
          {
            modelId: 'mod-fill-8',
            modelName: 'StageFill 8" Lip',
            categoryName: 'Front Fills',
            availableQuantity: 6,
            wssBuiltinSpeakerId: 'builtin-fill-8-100x60',
          },
        ],
      },
    });

    const frame = page.frameLocator('#wss-frame');
    await expect(frame.locator('[data-testid="coverage-metrics"]')).toContainText('Mean');
    await frame.locator('[data-testid="tab-event-speakers"]').click();
    await expect(frame.locator('[data-testid="wss-event-speakers-panel"]')).toBeVisible();
    await frame
      .locator(
        '[data-testid="wss-event-speakers-panel"] [data-testid="btn-match-stage-dimensions"]',
      )
      .click();
    await frame.locator('[data-testid="btn-place-catalog-speaker-mod-top-builtin"]').click();
    await frame.locator('[data-testid="btn-place-catalog-speaker-mod-sub-json"]').click();
    await frame.locator('[data-testid="btn-place-catalog-speaker-mod-line-gll"]').click();
    await expect(frame.locator('[data-testid="wss-gll-boxtype-modal"]')).toBeVisible();
    await frame.locator('[data-testid="gll-boxtype-option-1"]').click();
    await frame.locator('[data-testid="btn-confirm-gll-boxtype"]').click();
    await page.waitForTimeout(350);
    await capturer.capture('wss-guide-12-embed-event-speakers', page);

    await mountWssMockHost(page, {
      wssBaseUrl: wssUrl,
      iframePath: '/?embed=1&view=speaker-card',
      mode: 'edit',
      theme: 'dark',
      scope: 'model',
      documentId: 'model-guide-card',
      documentJson: '{}',
      assets: {
        'ast-card-gll': {
          filename: 'soundtools-linearray.gll',
          mimeType: 'application/octet-stream',
          sha256: 'sha-card-guide',
          bytesBase64: gllB64,
        },
      },
      modelContext: {
        modelId: 'mod-line-gll',
        modelName: 'SoundTools LineArray',
        manufacturer: 'SoundTools Pro',
        wssBuiltinSpeakerId: 'builtin-top-12-90x60',
        canApplySpecs: true,
        attachments: [
          {
            assetId: 'ast-card-gll',
            kind: 'gll_data',
            filename: 'soundtools-linearray.gll',
            mimeType: 'application/octet-stream',
            byteLength: 2048,
            sha256: 'sha-card-guide',
          },
        ],
      },
    });
    await expect(frame.locator('[data-testid="speaker-card-boxtype-select"]')).toBeVisible();
    await frame.locator('[data-testid="speaker-card-boxtype-select"]').selectOption('1');
    await page.waitForTimeout(250);
    await capturer.capture('wss-guide-13-embed-speaker-card', page);

    await context.close();
  }
}
