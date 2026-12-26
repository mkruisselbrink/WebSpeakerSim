// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import type { Page } from '@playwright/test';
import type { HostDocumentDescriptor } from 'stagebus/embed/contracts';
import { expect, test } from 'stagebus/doc-tools/e2e-coverage-fixture';
import {
  MOCK_SPEAKERSIM_ORIGIN,
  MOCK_STAGEMANIFEST_HOST_URL,
  SAMPLE_COMPANION_STAGEPLOT,
  buildMultiBoxGllBase64,
  buildSampleWssSpeakerBase64,
  mountWssMockHost,
} from '../../docs/scripts/embed-mock-host.ts';

async function mountWssMultiDocMockHost(
  page: Page,
  opts: {
    readonly wssBaseUrl: string;
    readonly theme?: 'dark' | 'light';
    readonly documentId?: string;
    readonly revision?: number;
    readonly documentLabel?: string;
    readonly siblingDocuments: readonly HostDocumentDescriptor[];
    readonly canManageDocuments: boolean;
    readonly hostSidebarWidthPx?: number;
  },
): Promise<void> {
  const wssOrigin = opts.wssBaseUrl.replace(/\/$/, '');
  const iframeSrc = `${MOCK_SPEAKERSIM_ORIGIN}/?embed=1`;
  const context = page.context();
  await context.unroute(`${MOCK_SPEAKERSIM_ORIGIN}/**`);
  await context.route(`${MOCK_SPEAKERSIM_ORIGIN}/**`, async (route) => {
    try {
      const reqUrl = new URL(route.request().url());
      if (reqUrl.pathname === '/sw.js') {
        await route.fulfill({
          status: 200,
          contentType: 'application/javascript',
          body: '// mock-host noop sw\n',
        });
        return;
      }
      const resp = await context.request.fetch(`${wssOrigin}${reqUrl.pathname}${reqUrl.search}`);
      await route.fulfill({
        status: resp.status(),
        headers: resp.headers(),
        body: await resp.body(),
      });
    } catch {
      await route.abort().catch(() => undefined);
    }
  });

  await page.unroute(MOCK_STAGEMANIFEST_HOST_URL);
  await page.route(MOCK_STAGEMANIFEST_HOST_URL, async (route) => {
    const sidebarCss = opts.hostSidebarWidthPx ? `padding-left: ${opts.hostSidebarWidthPx}px;` : '';
    const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>StageManifest Multi-Doc Mock Host</title>
  <style>
    * { box-sizing: border-box; }
    html, body { margin: 0; height: 100%; overflow: hidden; }
    body { ${sidebarCss} }
    #wss-frame { display: block; width: 100%; height: 100%; border: 0; }
    #wss-frame.is-fullscreen { position: fixed; inset: 0; width: 100vw; height: 100vh; z-index: 950; }
  </style>
</head>
<body>
  <iframe
    id="wss-frame"
    src="${iframeSrc}"
    sandbox="allow-scripts allow-same-origin allow-downloads allow-modals allow-popups allow-popups-to-escape-sandbox"
  ></iframe>
  <script>
    window.__HOST_CONFIG__ = ${JSON.stringify(opts)};
    window.__HOST_LOG__ = { ready: [], fullscreen: 0, documentActions: [] };
    window.__HOST_PORT__ = null;

    window.addEventListener('message', (event) => {
      const iframe = document.getElementById('wss-frame');
      if (!iframe || event.source !== iframe.contentWindow) return;
      if (!event.data || event.data.type !== 'ready') return;
      window.__HOST_LOG__.ready.push(event.data);

      const channel = new MessageChannel();
      window.__HOST_PORT__ = channel.port1;
      channel.port1.onmessage = (portEv) => {
        const msg = portEv.data;
        if (!msg || typeof msg.type !== 'string') return;
        if (msg.type === 'toggle-fullscreen') {
          window.__HOST_LOG__.fullscreen += 1;
          iframe.classList.toggle('is-fullscreen');
        } else if (msg.type === 'document-action') {
          window.__HOST_LOG__.documentActions.push(msg);
        } else if (msg.type === 'rpc-request' && msg.method === 'update-summary') {
          channel.port1.postMessage({
            type: 'rpc-response',
            requestId: msg.requestId,
            ok: true,
            result: {
              revision: msg.payload.baseRevision,
              summarySha256: 'mock-sha',
              readiness: { isReady: true, shortfallCount: 0 },
            },
          });
        }
      };
      channel.port1.start();

      const cfg = window.__HOST_CONFIG__;
      iframe.contentWindow.postMessage(
        {
          type: 'init',
          protocolVersion: 1,
          scope: 'event',
          documentId: cfg.documentId || 'sim-1',
          revision: cfg.revision || 2,
          mode: 'edit',
          theme: cfg.theme || 'dark',
          documentJson: '{}',
          storedSummaryMeta: null,
          eventContext: {
            id: 'evt-wss-multi',
            name: 'Neon Festival 2026',
            documentLabel: cfg.documentLabel || 'PA Acoustic Sim',
          },
          catalogContext: { packedItems: [], catalogModels: [] },
          eventAssets: [],
          siblingDocuments: cfg.siblingDocuments,
          canManageDocuments: cfg.canManageDocuments,
        },
        ${JSON.stringify(MOCK_SPEAKERSIM_ORIGIN)},
        [channel.port2],
      );
    });
  </script>
</body>
</html>`;
    await route.fulfill({ status: 200, contentType: 'text/html', body: html });
  });

  await page.goto(MOCK_STAGEMANIFEST_HOST_URL);
}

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

  test('renders unified wss-embed-doc switcher, handles select/create/rename/delete & documents-updated, and persists in Fullscreen', async ({
    page,
    baseURL,
  }) => {
    const wssBaseUrl = baseURL ?? 'http://localhost:5174';
    await mountWssMultiDocMockHost(page, {
      wssBaseUrl,
      documentId: 'sim-1',
      revision: 3,
      documentLabel: 'PA Acoustic Sim',
      siblingDocuments: [
        { id: 'sim-1', label: 'PA Acoustic Sim', revision: 3 },
        { id: 'sim-2', label: 'Delay Fill Sim', revision: 1 },
      ],
      canManageDocuments: true,
    });

    const frame = page.frameLocator('#wss-frame');
    const switcher = frame.locator('[data-testid="wss-embed-doc-switcher"]');
    await expect(switcher).toBeVisible();
    await expect(switcher).toContainText('PA Acoustic Sim');
    await expect(frame.locator('[data-testid="wss-embed-doc-add"]')).toBeVisible();
    await expect(frame.locator('[data-testid="wss-embed-doc-more"]')).toBeVisible();

    await expect
      .poll(async () =>
        page.evaluate(
          () =>
            (
              window as unknown as {
                __HOST_LOG__: { ready: Array<{ supportsDocumentSwitching?: boolean }> };
              }
            ).__HOST_LOG__.ready[0]?.supportsDocumentSwitching ?? false,
        ),
      )
      .toBe(true);

    // 1. Select sibling document
    await switcher.click();
    const opt1 = frame.locator('[data-testid="wss-embed-doc-option-sim-1"]');
    const opt2 = frame.locator('[data-testid="wss-embed-doc-option-sim-2"]');
    await expect(opt1).toHaveAttribute('data-active', 'true');
    await expect(opt1).toContainText('Rev 3');
    await expect(opt2).toContainText('Rev 1');
    await opt2.click();

    // 2. Create, Rename, Delete actions
    await frame.locator('[data-testid="wss-embed-doc-add"]').click();
    await frame.locator('[data-testid="wss-embed-doc-more"]').click();
    await frame.locator('[data-testid="wss-embed-doc-rename"]').click();
    await frame.locator('[data-testid="wss-embed-doc-more"]').click();
    await frame.locator('[data-testid="wss-embed-doc-delete"]').click();

    await expect
      .poll(async () =>
        page.evaluate(
          () =>
            (window as unknown as { __HOST_LOG__: { documentActions: unknown[] } }).__HOST_LOG__
              .documentActions,
        ),
      )
      .toEqual([
        { type: 'document-action', action: 'select', documentId: 'sim-2' },
        { type: 'document-action', action: 'create' },
        { type: 'document-action', action: 'rename', documentId: 'sim-1' },
        { type: 'document-action', action: 'delete', documentId: 'sim-1' },
      ]);

    // 3. Live documents-updated updates title & gates management buttons
    await page.evaluate(() => {
      const port = (window as unknown as { __HOST_PORT__: MessagePort }).__HOST_PORT__;
      port.postMessage({
        type: 'documents-updated',
        activeDocumentId: 'sim-1',
        documents: [
          { id: 'sim-1', label: 'FOH Main Array', revision: 7 },
          { id: 'sim-2', label: 'Delay Fill Sim', revision: 1 },
        ],
        canManageDocuments: false,
      });
    });
    await expect(switcher).toContainText('FOH Main Array');
    await expect(frame.locator('[data-testid="wss-embed-doc-add"]')).toHaveCount(0);
    await expect(frame.locator('[data-testid="wss-embed-doc-more"]')).toHaveCount(0);

    // Re-enable management & verify Fullscreen persistence
    await page.evaluate(() => {
      const port = (window as unknown as { __HOST_PORT__: MessagePort }).__HOST_PORT__;
      port.postMessage({
        type: 'documents-updated',
        activeDocumentId: 'sim-1',
        documents: [
          { id: 'sim-1', label: 'FOH Main Array', revision: 7 },
          { id: 'sim-2', label: 'Delay Fill Sim', revision: 1 },
        ],
        canManageDocuments: true,
      });
    });
    await expect(frame.locator('[data-testid="wss-embed-doc-add"]')).toBeVisible();

    await frame.locator('[data-testid="wss-embed-fullscreen-btn"]').click();
    await expect(page.locator('#wss-frame.is-fullscreen')).toBeVisible();
    await expect(switcher).toBeVisible();
    await switcher.click();
    await frame.locator('[data-testid="wss-embed-doc-option-sim-2"]').click();

    await expect
      .poll(async () =>
        page.evaluate(
          () =>
            (window as unknown as { __HOST_LOG__: { documentActions: unknown[] } }).__HOST_LOG__
              .documentActions.length,
        ),
      )
      .toBe(5);
  });

  test('keeps Fullscreen & Help unclipped with zero horizontal overflow across desktop (incl. ~747px embed) and mobile viewports in light & dark themes', async ({
    page,
    baseURL,
  }) => {
    const wssBaseUrl = baseURL ?? 'http://localhost:5174';
    const cases = [
      { width: 1440, height: 900, theme: 'light' as const, sidebarPx: 0 },
      { width: 1280, height: 800, theme: 'dark' as const, sidebarPx: 0 },
      // 1003x720 matches the 1280x800 StageManifest embedded iframe width (900px-1159px tier)
      { width: 1003, height: 720, theme: 'dark' as const, sidebarPx: 0, checkDirty: true },
      // 1024px host viewport with ~277px sidebar+padding => ~747px embedded iframe width
      { width: 1024, height: 768, theme: 'light' as const, sidebarPx: 277 },
      { width: 390, height: 844, theme: 'dark' as const, sidebarPx: 0 },
    ];

    for (const c of cases) {
      await page.setViewportSize({ width: c.width, height: c.height });
      await mountWssMultiDocMockHost(page, {
        wssBaseUrl,
        theme: c.theme,
        documentId: 'sim-1',
        revision: 4,
        documentLabel: 'Festival Main PA Sim',
        siblingDocuments: [
          { id: 'sim-1', label: 'Festival Main PA Sim', revision: 4 },
          { id: 'sim-2', label: 'Outfill Array', revision: 2 },
        ],
        canManageDocuments: true,
        hostSidebarWidthPx: c.sidebarPx,
      });

      const frame = page.frameLocator('#wss-frame');
      await expect(frame.locator('[data-testid="wss-embed-doc-switcher"]')).toBeVisible();
      await expect(frame.locator('[data-testid="wss-embed-fullscreen-btn"]')).toBeVisible();
      await expect(frame.locator('[data-testid="btn-help"]')).toBeVisible();

      const assertNoClip = async (label: string) => {
        const childFrame = page.frames().find((f) => f !== page.mainFrame())!;
        const docOverflow = await childFrame.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        const headerBox = await frame.locator('[data-testid="app-topbar"]').boundingBox();
        const fsBox = await frame.locator('[data-testid="wss-embed-fullscreen-btn"]').boundingBox();
        const helpBox = await frame.locator('[data-testid="btn-help"]').boundingBox();

        expect(docOverflow, `${label} docOverflow`).toBeLessThanOrEqual(0);
        expect(headerBox, `${label} headerBox`).not.toBeNull();
        expect(fsBox?.width ?? 0, `${label} fsWidth`).toBeGreaterThan(0);
        expect(helpBox?.width ?? 0, `${label} helpWidth`).toBeGreaterThan(0);
        if (c.width >= 1003 && headerBox && fsBox && helpBox) {
          expect(fsBox.x + fsBox.width, `${label} fsRight <= headerRight`).toBeLessThanOrEqual(
            headerBox.x + headerBox.width + 1,
          );
          expect(
            helpBox.x + helpBox.width,
            `${label} helpRight <= headerRight`,
          ).toBeLessThanOrEqual(headerBox.x + headerBox.width + 1);
        }
      };

      await assertNoClip(`${c.width}x${c.height} (clean)`);

      if ('checkDirty' in c && c.checkDirty) {
        await frame.locator('[data-testid="btn-add-point-source"]').click();
        await expect(frame.locator('.sbus-embed-doc-dirty')).toBeVisible();
        await assertNoClip(`${c.width}x${c.height} (dirty)`);
      }
    }
  });
});
