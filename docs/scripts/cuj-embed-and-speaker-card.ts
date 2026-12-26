// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Domain CUJ runner: StageManifest Embedded Event Sim (`?embed=1`) & Speaker Acoustics Card
 * (`?embed=1&view=speaker-card`).
 * Covers CUJ-10 and CUJ-11.
 */

import { expect } from '@playwright/test';
import type { CujDomainSuiteDoc, CujSession } from 'stagebus/doc-tools';
import {
  SAMPLE_COMPANION_STAGEPLOT,
  buildMultiBoxGllBase64,
  buildSampleWssSpeakerBase64,
  mountWssMockHost,
} from './embed-mock-host.ts';

export const CUJ_SUITE_DOC: CujDomainSuiteDoc = {
  slug: 'embed-and-speaker-card',
  title: 'StageManifest Event Sim & Speaker Acoustics Card',
  summary:
    'Verifies embedded StageManifest Event Sim (?embed=1) with Event Speakers packed/catalog placement, lazy .gll/.wss-speaker.json streaming, multi-box GLL BoxType selection, companion stage dimension matching, Save to StageManifest summary/SVG exports, view-only light theme, and the standalone Speaker Acoustics Card (?embed=1&view=speaker-card).',
  scriptPath: 'docs/scripts/cuj-embed-and-speaker-card.ts',
  journeys: [
    {
      id: 'CUJ-10',
      title:
        'Embedded Event Sim (?embed=1): Event Speakers Tab, Lazy .gll Streaming, BoxType Selection & Save to StageManifest',
      routes: '/?embed=1 & /?embed=1&mode=view',
      steps: [
        'Boot ?embed=1 inside a StageManifest mock host iframe with "{}" blank init, packed speakers, and a companion Stage Plot document.',
        'Open the Event Speakers tab, match stage dimensions from the companion Stage Plot, place packed speakers, and stream a multi-box .gll asset to select a BoxType in the modal.',
        'Verify mixed placed / packed counters, click Save to StageManifest verifying pa_speakers / subwoofers summary and plotSvgs, then verify mode=view in light theme.',
      ],
      shots: [
        {
          shot: 'cuj10-embed-gll-boxtype-modal',
          caption:
            'Multi-box .gll BoxType selector modal streamed lazily from StageManifest host asset RPC',
        },
        {
          shot: 'cuj10-embed-event-speakers-placed',
          caption:
            'Event Sim Event Speakers tab showing live placed / packed counters and companion Stage Plot dimension match',
        },
        {
          shot: 'cuj10-embed-save-synced',
          caption:
            'Confirmed Save to StageManifest with updated host revision pill and separable left-hand doc slot',
        },
        {
          shot: 'cuj10-embed-view-only-light',
          caption:
            'Embedded Event Sim in mode=view and light theme showing <sbus-status-banner> and View-Only badge',
        },
      ],
    },
    {
      id: 'CUJ-11',
      title:
        'Embedded Speaker Card (?embed=1&view=speaker-card): Multi-Box .gll, Selectable Polar Plot & Apply Specs to Model',
      routes: '/?embed=1&view=speaker-card',
      steps: [
        'Boot ?embed=1&view=speaker-card with scope="model" and multi-box .gll + .wss-speaker.json attachments.',
        'Switch BoxType and polar directivity frequency, then click admin "Apply Specs to Model" confirming apply-model-specs RPC.',
        'Verify light-theme non-admin speaker card rendering.',
      ],
      shots: [
        {
          shot: 'cuj11-speaker-card-multibox-dark',
          caption:
            'Speaker Acoustics Card with source selector, multi-box .gll BoxType selector, FR plot, and polar directivity plot',
        },
        {
          shot: 'cuj11-speaker-card-applied-specs',
          caption:
            'Switched BoxType (110° × 20°) and polar frequency with Apply Specs to Model confirmation',
        },
        {
          shot: 'cuj11-speaker-card-light-theme',
          caption: 'Speaker Acoustics Card rendered in light theme with canApplySpecs=false',
        },
      ],
    },
  ],
};

export async function runEmbedAndSpeakerCardJourneys(session: CujSession): Promise<void> {
  const { page, baseUrl } = session;
  const gllB64 = buildMultiBoxGllBase64();
  const subB64 = buildSampleWssSpeakerBase64({
    id: 'cat-sub-ks118',
    name: 'QSC KS118 Sub',
    category: 'subwoofer',
    maxSpl: 136,
  });
  const topJsonB64 = buildSampleWssSpeakerBase64({
    id: 'cat-top-backup',
    name: 'StageTop 12 Backup',
    category: 'point-source',
    maxSpl: 132,
  });

  // ── CUJ-10: ?embed=1 Event Sim + Event Speakers + GLL BoxType + Save ──
  await mountWssMockHost(page, {
    wssBaseUrl: baseUrl,
    iframePath: '/?embed=1',
    mode: 'edit',
    theme: 'dark',
    documentId: 'doc-cuj10-embed',
    revision: 1,
    documentJson: '{}',
    storedSummaryMeta: null,
    companionDocuments: [SAMPLE_COMPANION_STAGEPLOT],
    assets: {
      'ast-gll-1': {
        filename: 'soundtools-linearray.gll',
        mimeType: 'application/octet-stream',
        sha256: 'sha-gll-cuj',
        bytesBase64: gllB64,
      },
      'ast-sub-1': {
        filename: 'ks118.wss-speaker.json',
        mimeType: 'application/json',
        sha256: 'sha-sub-cuj',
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
              sha256: 'sha-gll-cuj',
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
              sha256: 'sha-sub-cuj',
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

  // Match stage dimensions from companion Stage Plot, place built-in top (1 / 2) and sub (1 / 1)
  await frame
    .locator('[data-testid="wss-event-speakers-panel"] [data-testid="btn-match-stage-dimensions"]')
    .click();
  await frame.locator('[data-testid="btn-place-catalog-speaker-mod-top-builtin"]').click();
  await frame.locator('[data-testid="btn-place-catalog-speaker-mod-sub-json"]').click();

  // Stream multi-box .gll and capture BoxType selection modal
  await frame.locator('[data-testid="btn-place-catalog-speaker-mod-line-gll"]').click();
  await expect(frame.locator('[data-testid="wss-gll-boxtype-modal"]')).toBeVisible();
  await frame.locator('[data-testid="gll-boxtype-option-1"]').click();
  await session.snap('cuj10-embed-gll-boxtype-modal');

  await frame.locator('[data-testid="btn-confirm-gll-boxtype"]').click();
  await expect(frame.locator('[data-testid="wss-gll-boxtype-modal"]')).toBeHidden();

  // Place a second LineArray cabinet so 2 / 2 matched sits alongside 1 / 2 short & 1 / 1 matched
  await frame.locator('[data-testid="btn-place-catalog-speaker-mod-line-gll"]').click();
  await expect(frame.locator('[data-testid="wss-gll-boxtype-modal"]')).toBeVisible();
  await frame.locator('[data-testid="btn-confirm-gll-boxtype"]').click();
  await expect(frame.locator('[data-testid="packed-counter-mod-line-gll"]')).toHaveAttribute(
    'data-status',
    'matched',
  );
  await page.waitForTimeout(300);
  await session.snap('cuj10-embed-event-speakers-placed');

  // Save to StageManifest
  await frame.locator('[data-testid="wss-embed-save-btn"]').click();
  await expect(page.locator('#sm-host-status')).toContainText('Saved Rev 2');
  await page.waitForTimeout(250);
  await session.snap('cuj10-embed-save-synced');

  // View-only Light theme
  const savedDocJson = await page.evaluate(
    () =>
      (window as unknown as { __HOST_CONFIG__: { documentJson: string } }).__HOST_CONFIG__
        .documentJson,
  );
  await mountWssMockHost(page, {
    wssBaseUrl: baseUrl,
    iframePath: '/?embed=1&mode=view',
    mode: 'view',
    theme: 'light',
    documentId: 'doc-cuj10-embed-view',
    revision: 2,
    documentJson: savedDocJson,
    assets: {
      'ast-gll-1': {
        filename: 'soundtools-linearray.gll',
        mimeType: 'application/octet-stream',
        sha256: 'sha-gll-cuj',
        bytesBase64: gllB64,
      },
      'ast-sub-1': {
        filename: 'ks118.wss-speaker.json',
        mimeType: 'application/json',
        sha256: 'sha-sub-cuj',
        bytesBase64: subB64,
      },
    },
  });
  await expect(frame.locator('[data-testid="wss-readonly-banner"]')).toBeVisible();
  await page.waitForTimeout(350);
  await session.snap('cuj10-embed-view-only-light');

  // ── CUJ-11: ?embed=1&view=speaker-card ──
  await mountWssMockHost(page, {
    wssBaseUrl: baseUrl,
    iframePath: '/?embed=1&view=speaker-card',
    mode: 'edit',
    theme: 'dark',
    scope: 'model',
    documentId: 'model-cuj11-card',
    documentJson: '{}',
    assets: {
      'ast-card-gll': {
        filename: 'soundtools-linearray.gll',
        mimeType: 'application/octet-stream',
        sha256: 'sha-card-cuj',
        bytesBase64: gllB64,
      },
      'ast-card-json': {
        filename: 'stagetop-backup.wss-speaker.json',
        mimeType: 'application/json',
        sha256: 'sha-card-json',
        bytesBase64: topJsonB64,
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
          sha256: 'sha-card-cuj',
        },
        {
          assetId: 'ast-card-json',
          kind: 'wss_speaker',
          filename: 'stagetop-backup.wss-speaker.json',
          mimeType: 'application/json',
          byteLength: 1024,
          sha256: 'sha-card-json',
        },
      ],
    },
  });

  await expect(frame.locator('[data-testid="speaker-card-boxtype-select"]')).toBeVisible();
  await page.waitForTimeout(250);
  await session.snap('cuj11-speaker-card-multibox-dark');

  await frame.locator('[data-testid="speaker-card-boxtype-select"]').selectOption('1');
  const polarSel = frame.locator('[data-testid="speaker-card-polar-freq-select"]');
  const firstPolar = await polarSel.locator('option').first().getAttribute('value');
  if (firstPolar) await polarSel.selectOption(firstPolar);
  await frame.locator('[data-testid="btn-apply-model-specs"]').click();
  await expect(frame.locator('[data-testid="speaker-card-apply-status"]')).toContainText(
    'Cached on attachment',
  );
  await page.waitForTimeout(200);
  await session.snap('cuj11-speaker-card-applied-specs');

  // Light theme non-admin view
  await mountWssMockHost(page, {
    wssBaseUrl: baseUrl,
    iframePath: '/?embed=1&view=speaker-card',
    mode: 'view',
    theme: 'light',
    scope: 'model',
    documentId: 'model-cuj11-card-light',
    documentJson: '{}',
    assets: {
      'ast-card-gll': {
        filename: 'soundtools-linearray.gll',
        mimeType: 'application/octet-stream',
        sha256: 'sha-card-cuj',
        bytesBase64: gllB64,
      },
    },
    modelContext: {
      modelId: 'mod-line-gll',
      modelName: 'SoundTools LineArray',
      manufacturer: 'SoundTools Pro',
      canApplySpecs: false,
      attachments: [
        {
          assetId: 'ast-card-gll',
          kind: 'gll_data',
          filename: 'soundtools-linearray.gll',
          mimeType: 'application/octet-stream',
          byteLength: 2048,
          sha256: 'sha-card-cuj',
        },
      ],
    },
  });
  await expect(frame.locator('[data-testid="speaker-card-boxtype-select"]')).toBeVisible();
  await page.waitForTimeout(200);
  await session.snap('cuj11-speaker-card-light-theme');
}
