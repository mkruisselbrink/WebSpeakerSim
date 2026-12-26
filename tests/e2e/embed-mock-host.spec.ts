// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { expect, test } from 'stagebus/doc-tools/e2e-coverage-fixture';
import {
  SAMPLE_COMPANION_STAGEPLOT,
  buildMultiBoxGllBase64,
  buildSampleWssSpeakerBase64,
  mountWssMockHost,
} from '../../docs/scripts/embed-mock-host.ts';

test.describe('WebSpeakerSim ?embed=1 Event Sim & Speaker Card (Mock Host)', () => {
  test.use({ serviceWorkers: 'block' });

  test('boots "{}" blank init, skips Start Picker, refreshes stale summary, toggles fullscreen/theme, and saves summary + SVGs + clears embedded draft', async ({
    page,
    baseURL,
  }) => {
    const wssBaseUrl = baseURL ?? 'http://localhost:5174';
    const subB64 = buildSampleWssSpeakerBase64({
      id: 'cat-sub-ks118',
      name: 'QSC KS118 Sub',
      category: 'subwoofer',
      maxSpl: 136,
    });
    const gllB64 = buildMultiBoxGllBase64();

    await mountWssMockHost(page, {
      wssBaseUrl,
      iframePath: '/?embed=1',
      mode: 'edit',
      theme: 'dark',
      documentId: 'doc-embed-e2e-1',
      revision: 1,
      documentJson: '{}',
      storedSummaryMeta: null,
      companionDocuments: [SAMPLE_COMPANION_STAGEPLOT],
      assets: {
        'ast-gll-1': {
          filename: 'linearray.gll',
          mimeType: 'application/octet-stream',
          sha256: 'sha-gll-v1',
          bytesBase64: gllB64,
        },
        'ast-sub-1': {
          filename: 'ks118.wss-speaker.json',
          mimeType: 'application/json',
          sha256: 'sha-sub-v1',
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
                filename: 'linearray.gll',
                mimeType: 'application/octet-stream',
                byteLength: 2048,
                sha256: 'sha-gll-v1',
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
                sha256: 'sha-sub-v1',
              },
            ],
          },
        ],
        catalogModels: [],
      },
    });

    const frame = page.frameLocator('#wss-frame');
    await expect(frame.locator('wss-start-picker')).toHaveCount(0);
    await expect(frame.locator('[data-embed-doc-slot="true"]')).toBeVisible();
    await expect(frame.locator('[data-embed-doc-slot="true"]')).toContainText('Main Hall Sim');
    await expect(frame.locator('[data-testid="wss-embed-save-btn"]')).toContainText(
      'Save to StageManifest',
    );
    await expect(frame.locator('[data-testid="coverage-metrics"]')).toContainText('Mean');

    // Verify embedded topbar fits cleanly at 1136px iframe width without clipping Fullscreen or Help
    await page.setViewportSize({ width: 1136, height: 720 });
    const fullscreenBox = await frame
      .locator('[data-testid="wss-embed-fullscreen-btn"]')
      .boundingBox();
    const helpBox = await frame.locator('[data-testid="btn-help"]').boundingBox();
    expect(fullscreenBox).not.toBeNull();
    expect(helpBox).not.toBeNull();
    expect(fullscreenBox!.x + fullscreenBox!.width).toBeLessThanOrEqual(1136);
    expect(helpBox!.x + helpBox!.width).toBeLessThanOrEqual(1136);
    await page.setViewportSize({ width: 1280, height: 720 });

    // Stale summary refreshed automatically when storedSummaryMeta is null
    await expect
      .poll(async () =>
        page.evaluate(() =>
          (
            window as unknown as { __HOST_LOG__: { rpcs: Array<{ method: string }> } }
          ).__HOST_LOG__.rpcs.some((r) => r.method === 'update-summary'),
        ),
      )
      .toBe(true);

    // Toggle fullscreen sends toggle-fullscreen to host
    await frame.locator('[data-testid="wss-embed-fullscreen-btn"]').click();
    await expect
      .poll(async () =>
        page.evaluate(
          () =>
            (window as unknown as { __HOST_LOG__: { fullscreen: number } }).__HOST_LOG__.fullscreen,
        ),
      )
      .toBe(1);

    // Apply theme-changed live
    await page.evaluate(() => {
      const port = (window as unknown as { __HOST_PORT__: MessagePort }).__HOST_PORT__;
      port.postMessage({ type: 'theme-changed', theme: 'light' });
    });
    const childFrame = page.frames().find((f) => f !== page.mainFrame());
    await expect
      .poll(async () => childFrame?.evaluate(() => document.documentElement.dataset.theme))
      .toBe('light');

    // Switch to Event Speakers tab & test Match Stage Dimensions from Stage Plot
    await frame.locator('[data-testid="tab-event-speakers"]').click();
    await expect(frame.locator('[data-testid="wss-event-speakers-panel"]')).toBeVisible();
    await frame
      .locator(
        '[data-testid="wss-event-speakers-panel"] [data-testid="btn-match-stage-dimensions"]',
      )
      .click();
    await expect(frame.locator('[data-testid="toast-banner"]')).toContainText('12.2m');

    // Place built-in top -> counter updates 0 / 2 -> 1 / 2
    await expect(frame.locator('[data-testid="packed-counter-mod-top-builtin"]')).toContainText(
      '0 / 2',
    );
    await frame.locator('[data-testid="btn-place-catalog-speaker-mod-top-builtin"]').click();
    await expect(frame.locator('[data-testid="packed-counter-mod-top-builtin"]')).toContainText(
      '1 / 2',
    );

    // Muting a placed cabinet still counts toward packed/demand counters
    await frame.locator('[data-testid="tab-scene"]').click();
    await frame.locator('[data-testid^="tree-ps-"] button.sbus-tree-toggle-btn').first().click();
    await frame.locator('[data-testid="tab-event-speakers"]').click();
    await expect(frame.locator('[data-testid="packed-counter-mod-top-builtin"]')).toContainText(
      '1 / 2',
    );

    // Place multi-box .gll -> streams ast-gll-1 once, opens BoxType modal, pick BoxType 1
    await frame.locator('[data-testid="btn-place-catalog-speaker-mod-line-gll"]').click();
    await expect(frame.locator('[data-testid="wss-gll-boxtype-modal"]')).toBeVisible();
    await frame.locator('[data-testid="gll-boxtype-option-1"]').click();
    await frame.locator('[data-testid="btn-confirm-gll-boxtype"]').click();
    await expect(frame.locator('[data-testid="wss-gll-boxtype-modal"]')).toBeHidden();
    await expect(frame.locator('[data-testid="packed-counter-mod-line-gll"]')).toContainText(
      '1 / 2',
    );

    // Place again -> (assetId, sha256) cache hit avoids second request-asset RPC
    await frame.locator('[data-testid="btn-place-catalog-speaker-mod-line-gll"]').click();
    await expect(frame.locator('[data-testid="wss-gll-boxtype-modal"]')).toBeVisible();
    await frame.locator('[data-testid="gll-boxtype-option-0"]').click();
    await frame.locator('[data-testid="btn-confirm-gll-boxtype"]').click();
    await expect(frame.locator('[data-testid="packed-counter-mod-line-gll"]')).toContainText(
      '2 / 2',
    );
    await expect(frame.locator('[data-testid="packed-counter-mod-line-gll"]')).toHaveAttribute(
      'data-status',
      'matched',
    );

    const gllRequestsCount = await page.evaluate(
      () =>
        (
          window as unknown as { __HOST_LOG__: { assetRequests: string[] } }
        ).__HOST_LOG__.assetRequests.filter((id) => id === 'ast-gll-1').length,
    );
    expect(gllRequestsCount).toBe(1);

    // Place .wss-speaker.json sub -> 1 / 1
    await frame.locator('[data-testid="btn-place-catalog-speaker-mod-sub-json"]').click();
    await expect(frame.locator('[data-testid="packed-counter-mod-sub-json"]')).toContainText(
      '1 / 1',
    );

    // Live catalog-updated lowers packedQuantity of mod-sub-json? Raise to 2 -> status becomes 'short'
    await page.evaluate(() => {
      const port = (window as unknown as { __HOST_PORT__: MessagePort }).__HOST_PORT__;
      const cfg = (
        window as unknown as {
          __HOST_CONFIG__: {
            catalogContext: { packedItems: Array<{ modelId: string; packedQuantity: number }> };
          };
        }
      ).__HOST_CONFIG__;
      const nextPacked = cfg.catalogContext.packedItems.map((it) =>
        it.modelId === 'mod-sub-json' ? { ...it, packedQuantity: 2 } : it,
      );
      port.postMessage({
        type: 'catalog-updated',
        catalogContext: { packedItems: nextPacked, catalogModels: [] },
      });
    });
    await expect(frame.locator('[data-testid="packed-counter-mod-sub-json"]')).toContainText(
      '1 / 2',
    );
    await expect(frame.locator('[data-testid="packed-counter-mod-sub-json"]')).toHaveAttribute(
      'data-status',
      'short',
    );

    // Add a non-catalog custom speaker via Speaker Library Spec Builder & assign to an unlinked Point Source
    await frame.locator('[data-testid="btn-speaker-library"]').click();
    await expect(frame.locator('[data-testid="speaker-library-modal"]')).toBeVisible();
    await frame.locator('[data-testid="tab-spec-builder"]').click();
    await frame.locator('[data-testid="spec-name-input"]').fill('NonCatalog Custom Wedge');
    await frame.locator('[data-testid="btn-create-spec-speaker"]').click();
    await frame.locator('[data-testid="btn-close-library-modal"]').click();

    await frame.locator('[data-testid="tab-scene"]').click();
    await frame.locator('[data-testid="btn-add-point-source"]').click();
    const customOptVal = await frame
      .locator('[data-testid="ps-speaker-select"] option', { hasText: 'NonCatalog Custom Wedge' })
      .getAttribute('value');
    expect(customOptVal).toBeTruthy();
    await frame.locator('[data-testid="ps-speaker-select"]').selectOption(customOptVal!);

    // Wait >450ms for 'embedded' recovery draft autosave, then click Save to StageManifest
    await page.waitForTimeout(550);
    await frame.locator('[data-testid="wss-embed-save-btn"]').click();

    const saveResult = await expect
      .poll(async () =>
        page.evaluate(() => {
          const rpcs = (
            window as unknown as {
              __HOST_LOG__: {
                rpcs: Array<{
                  method: string;
                  payload: {
                    documentJson?: string;
                    summary?: {
                      linkedModelDemands?: Array<{
                        modelId: string;
                        quantity: number;
                        domainGroup?: string;
                      }>;
                      unlinkedAdvisories?: Array<{ label: string }>;
                    };
                    derivedExports?: {
                      plotSvgs?: Array<{ colorMode: string; svg: string }>;
                    };
                  };
                }>;
              };
            }
          ).__HOST_LOG__.rpcs;
          const saveRpc = rpcs.find((r) => r.method === 'save');
          if (!saveRpc) return null;
          return {
            demands: saveRpc.payload.summary?.linkedModelDemands ?? [],
            unlinkedCount: saveRpc.payload.summary?.unlinkedAdvisories?.length ?? 0,
            colorModes: saveRpc.payload.derivedExports?.plotSvgs?.map((p) => p.colorMode) ?? [],
            svgPrefix: saveRpc.payload.derivedExports?.plotSvgs?.[0]?.svg?.slice(0, 4) ?? '',
            documentJson: saveRpc.payload.documentJson ?? '',
          };
        }),
      )
      .not.toBeNull();
    void saveResult;

    const savedPayload = await page.evaluate(() => {
      const rpcs = (
        window as unknown as {
          __HOST_LOG__: {
            rpcs: Array<{
              method: string;
              payload: {
                documentJson: string;
                summary: {
                  generatorVersion: number;
                  linkedModelDemands: Array<{
                    modelId: string;
                    quantity: number;
                    domainGroup?: string;
                  }>;
                  unlinkedAdvisories: Array<{ label: string }>;
                };
                derivedExports: {
                  plotSvgs: Array<{ colorMode: string; svg: string }>;
                };
              };
            }>;
          };
        }
      ).__HOST_LOG__.rpcs;
      const saveRpc = rpcs.find((r) => r.method === 'save')!;
      return saveRpc.payload;
    });

    expect(savedPayload.summary.linkedModelDemands).toEqual([
      {
        modelId: 'mod-line-gll',
        modelName: 'SoundTools LineArray',
        quantity: 2,
        domainGroup: 'pa_speakers',
      },
      {
        modelId: 'mod-sub-json',
        modelName: 'QSC KS118 Sub',
        quantity: 1,
        domainGroup: 'subwoofers',
      },
      {
        modelId: 'mod-top-builtin',
        modelName: 'StageTop 12 (Built-in)',
        quantity: 1,
        domainGroup: 'pa_speakers',
      },
    ]);
    expect(savedPayload.summary.unlinkedAdvisories.length).toBe(1);
    expect(savedPayload.derivedExports.plotSvgs.map((p) => p.colorMode)).toEqual([
      'print_color',
      'print_bw',
    ]);
    expect(savedPayload.derivedExports.plotSvgs[0]!.svg.startsWith('<svg')).toBe(true);

    // Reload with the saved documentJson & matching raw hex summarySha256:
    // 1) Embedded draft was cleared on save (no recovery banner!)
    // 2) Matching summarySha256 avoids redundant update-summary RPC
    // 3) Non-catalog custom speaker is preserved across reload!
    const savedShaHex = await page.evaluate(async (summary) => {
      const bytes = new TextEncoder().encode(JSON.stringify(summary));
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }, savedPayload.summary);

    await mountWssMockHost(page, {
      wssBaseUrl,
      iframePath: '/?embed=1',
      mode: 'edit',
      documentId: 'doc-embed-e2e-1',
      revision: 2,
      documentJson: savedPayload.documentJson,
      storedSummaryMeta: {
        generatorVersion: savedPayload.summary.generatorVersion,
        summarySha256: savedShaHex,
      },
      assets: {
        'ast-gll-1': {
          filename: 'linearray.gll',
          mimeType: 'application/octet-stream',
          sha256: 'sha-gll-v1',
          bytesBase64: gllB64,
        },
        'ast-sub-1': {
          filename: 'ks118.wss-speaker.json',
          mimeType: 'application/json',
          sha256: 'sha-sub-v1',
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
                filename: 'linearray.gll',
                mimeType: 'application/octet-stream',
                byteLength: 2048,
                sha256: 'sha-gll-v1',
              },
            ],
          },
          {
            modelId: 'mod-sub-json',
            modelName: 'QSC KS118 Sub',
            categoryName: 'Subwoofers',
            packedQuantity: 2,
            availableQuantity: 4,
            attachments: [
              {
                assetId: 'ast-sub-1',
                kind: 'wss_speaker',
                filename: 'ks118.wss-speaker.json',
                mimeType: 'application/json',
                byteLength: 1024,
                sha256: 'sha-sub-v1',
              },
            ],
          },
        ],
        catalogModels: [],
      },
    });

    await expect(frame.locator('[data-testid="coverage-metrics"]')).toContainText('Mean');
    await expect(frame.locator('[data-testid="wss-embed-recovery-banner"]')).toHaveCount(0);

    // Non-catalog custom speaker still present on Point Source
    await frame.locator('[data-testid^="tree-ps-"]').last().click();
    await expect(frame.locator('[data-testid="ps-speaker-select"]')).toContainText(
      'NonCatalog Custom Wedge',
    );

    // Same (assetId, sha256) cache hit -> zero request-asset RPCs and zero redundant update-summary RPCs
    await page.waitForTimeout(300);
    const reopenLogs = await page.evaluate(
      () =>
        (
          window as unknown as {
            __HOST_LOG__: { rpcs: Array<{ method: string }>; assetRequests: string[] };
          }
        ).__HOST_LOG__,
    );
    expect(reopenLogs.assetRequests).toEqual([]);
    expect(reopenLogs.rpcs.some((r) => r.method === 'update-summary')).toBe(false);

    // Deleted-asset graceful fallback + missing_catalog_speaker_asset preflight warning
    await mountWssMockHost(page, {
      wssBaseUrl,
      iframePath: '/?embed=1',
      mode: 'edit',
      documentId: 'doc-embed-e2e-deleted',
      revision: 3,
      documentJson: savedPayload.documentJson,
      storedSummaryMeta: null,
      assets: {},
      catalogContext: { packedItems: [], catalogModels: [] },
    });
    await expect(frame.locator('[data-testid="coverage-metrics"]')).toContainText('Mean');
    await expect
      .poll(async () =>
        page.evaluate(() => {
          const rpcs = (
            window as unknown as {
              __HOST_LOG__: {
                rpcs: Array<{
                  method: string;
                  payload: { summary?: { preflight?: { highlights?: Array<{ code: string }> } } };
                }>;
              };
            }
          ).__HOST_LOG__.rpcs;
          const upd = rpcs.find((r) => r.method === 'update-summary');
          return upd?.payload.summary?.preflight?.highlights?.map((h) => h.code) ?? [];
        }),
      )
      .toContain('missing_catalog_speaker_asset');
  });

  test('enforces mode=view read-only lock and renders ?embed=1&view=speaker-card with multi-box GLL & Apply Specs RPC', async ({
    page,
    baseURL,
  }) => {
    const wssBaseUrl = baseURL ?? 'http://localhost:5174';
    const gllB64 = buildMultiBoxGllBase64();

    // 1. View-only Event Sim
    await mountWssMockHost(page, {
      wssBaseUrl,
      iframePath: '/?embed=1&mode=view',
      mode: 'view',
      documentId: 'doc-embed-view',
      documentJson: '{}',
    });
    const frame = page.frameLocator('#wss-frame');
    await expect(frame.locator('[data-testid="wss-readonly-banner"]')).toContainText(
      'View-only mode',
    );
    await expect(frame.locator('[data-testid="wss-embed-save-btn"]')).toBeDisabled();
    await expect(frame.locator('[data-testid="btn-add-point-source"]')).toBeDisabled();

    // 2. ?embed=1&view=speaker-card with multi-box GLL + polar frequency selector + Apply Specs to Model
    await mountWssMockHost(page, {
      wssBaseUrl,
      iframePath: '/?embed=1&view=speaker-card',
      mode: 'edit',
      scope: 'model',
      documentId: 'model-card-1',
      documentJson: '{}',
      assets: {
        'ast-card-gll': {
          filename: 'soundtools-linearray.gll',
          mimeType: 'application/octet-stream',
          sha256: 'sha-card-1',
          bytesBase64: gllB64,
        },
      },
      modelContext: {
        modelId: 'mod-line-gll',
        modelName: 'SoundTools LineArray',
        manufacturer: 'SoundTools Pro',
        canApplySpecs: true,
        attachments: [
          {
            assetId: 'ast-card-gll',
            kind: 'gll_data',
            filename: 'soundtools-linearray.gll',
            mimeType: 'application/octet-stream',
            byteLength: 2048,
            sha256: 'sha-card-1',
          },
        ],
      },
    });

    const card = frame.locator('[data-testid="speaker-card-view"]');
    await expect(card).toBeVisible();
    await expect(frame.locator('[data-testid="speaker-card-boxtype-select"]')).toBeVisible();
    await expect(card).toContainText('80° × 15°');

    // Switch BoxType to index 1 (110° × 20°) and polar frequency
    await frame.locator('[data-testid="speaker-card-boxtype-select"]').selectOption('1');
    await expect(card).toContainText('110° × 20°');

    const polarSel = frame.locator('[data-testid="speaker-card-polar-freq-select"]');
    const firstPolarVal = await polarSel.locator('option').first().getAttribute('value');
    expect(firstPolarVal).toBeTruthy();
    await polarSel.selectOption(firstPolarVal!);
    await expect(polarSel).toHaveValue(firstPolarVal!);

    // Admin clicks "Apply Specs to Model" -> sends apply-model-specs RPC with AcousticProfileSummary
    await frame.locator('[data-testid="btn-apply-model-specs"]').click();
    await expect(frame.locator('[data-testid="speaker-card-apply-status"]')).toContainText(
      'Cached on attachment',
    );

    const applyPayload = await page.evaluate(() => {
      const rpcs = (
        window as unknown as {
          __HOST_LOG__: {
            rpcs: Array<{
              method: string;
              payload: {
                modelId: string;
                attachmentId?: string;
                summary: { nominalDispersionDeg: { horizontal: number; vertical: number } };
              };
            }>;
          };
        }
      ).__HOST_LOG__.rpcs;
      return rpcs.find((r) => r.method === 'apply-model-specs')?.payload ?? null;
    });

    expect(applyPayload).not.toBeNull();
    expect(applyPayload?.modelId).toBe('mod-line-gll');
    expect(applyPayload?.attachmentId).toBe('ast-card-gll');
    expect(applyPayload?.summary.nominalDispersionDeg).toEqual({ horizontal: 110, vertical: 20 });
  });
});
