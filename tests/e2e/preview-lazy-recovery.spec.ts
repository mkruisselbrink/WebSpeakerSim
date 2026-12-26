// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { startVitePreviewServer, type VitePreviewServer } from 'stagebus/doc-tools';
import { expect, test } from 'stagebus/doc-tools/e2e-coverage-fixture';

const REPO_ROOT = path.resolve(import.meta.dirname, '../..');

async function allocateEphemeralPort(): Promise<number> {
  return await new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        server.close(() => reject(new Error('Failed to allocate ephemeral TCP port.')));
        return;
      }
      const { port } = addr;
      server.close((err) => {
        if (err) reject(err);
        else resolve(port);
      });
    });
  });
}

test.use({ serviceWorkers: 'block' });

test.describe('Production Vite Preview Lazy Chunk Failure & Recovery', () => {
  let previewServer: VitePreviewServer;

  test.beforeAll(async () => {
    const distIndex = path.join(REPO_ROOT, 'dist', 'index.html');
    if (!fs.existsSync(distIndex)) {
      throw new Error(
        `Production bundle not found at ${distIndex}. Run "npm run build" before "npm run test:e2e".`,
      );
    }
    const port = await allocateEphemeralPort();
    previewServer = await startVitePreviewServer({
      cwd: REPO_ROOT,
      port,
      host: '127.0.0.1',
      label: 'WebSpeakerSim Preview E2E',
    });
  });

  test.afterAll(() => {
    previewServer?.stop();
  });

  test('renders fallback UI with Retry recovery and sbus-help-modal update-ready Reload when lazy chunks abort in vite preview', async ({
    page,
  }) => {
    let abortSpeakerLibrary = true;
    let abortHelpModal = true;

    await page.route('**/assets/speaker-library-modal-*.js', async (route) => {
      if (abortSpeakerLibrary) {
        await route.abort();
      } else {
        await route.continue();
      }
    });

    await page.route('**/assets/sbus-help-modal-*.js', async (route) => {
      if (abortHelpModal) {
        await route.abort();
      } else {
        await route.continue();
      }
    });

    await page.goto(`${previewServer.url}/?preset=club-cardioid-pa`);
    const metrics = page.getByTestId('coverage-metrics');
    await expect(metrics).toBeVisible({ timeout: 10000 });
    await expect(metrics).toContainText('Mean');

    // 1. Trigger lazy speaker-library chunk abort -> fallback alert renders + update-ready badge activates
    await page.getByTestId('btn-speaker-library').click();
    const speakerErr = page.getByTestId('speaker-library-error');
    await expect(speakerErr).toBeVisible({ timeout: 10000 });
    await expect(speakerErr).toContainText("Couldn't load. Reload to update");
    await expect(speakerErr.getByTestId('lazy-retry-btn')).toBeVisible();
    await expect(speakerErr.getByTestId('lazy-reload-btn')).toBeVisible();
    await expect(page.getByTestId('btn-help')).toHaveAttribute('data-update-ready', 'true');

    // 2. Restore chunk and click Retry -> speaker library modal recovers and opens cleanly
    abortSpeakerLibrary = false;
    await speakerErr.getByTestId('lazy-retry-btn').click();
    await expect(page.getByTestId('speaker-library-modal')).toBeVisible({ timeout: 8000 });
    await expect(speakerErr).toBeHidden();
    await page.getByTestId('btn-close-library-modal').click();

    // 3. Trigger sbus-help-modal chunk abort while swUpdateReady is true -> Reload recovers
    await page.getByTestId('btn-help').click();
    const helpErr = page.getByTestId('help-modal-error');
    await expect(helpErr).toBeVisible({ timeout: 10000 });
    await expect(helpErr).toContainText('New version available — Apply update & reload.');

    abortHelpModal = false;
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'load' }),
      helpErr.getByTestId('lazy-reload-btn').click(),
    ]);
    await expect(page.getByTestId('coverage-metrics')).toContainText('Mean', { timeout: 10000 });
    await page.getByTestId('btn-help').click();
    await expect(page.getByTestId('help-modal')).toBeVisible({ timeout: 8000 });
  });
});
