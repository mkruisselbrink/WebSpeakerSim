// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { expect, test } from 'stagebus/doc-tools/e2e-coverage-fixture';
import { WSS_TEST_IDS, WssPageDriver } from './wss-page-driver.ts';

test.describe('Multi-Tab Storage, Start Picker, Conflict Dialog & .wss-project.json Round-Trip', () => {
  test('shows <wss-start-picker> on bare /, autosaves ?doc=<uuid>, pins Reopen Last Project, and guards multi-tab conflicts', async ({
    browser,
  }) => {
    const context = await browser.newContext();
    const page1 = await context.newPage();
    const driver1 = new WssPageDriver(page1);

    // 1. Bare / always boots to <wss-start-picker>
    await driver1.gotoHome('/');
    await expect(driver1.startPicker.locator('article[data-preset-id]')).toHaveCount(3);
    await expect(driver1.byTestId(WSS_TEST_IDS.reopenLastProjectCard)).toHaveCount(0);

    // 2. Open club preset -> binds ?doc=<uuid>
    await driver1.openPresetFromStart('club-cardioid-pa');
    await driver1.dismissToast();
    const docId = driver1.getUrlDocId();
    expect(docId).toBeTruthy();

    // Edit Main L name -> debounced autosave to wss-session-db -> reload recovers ?doc=<uuid>
    await driver1.selectPointSource('ps-main-l');
    await driver1.byTestId(WSS_TEST_IDS.psNameInput).fill('Main L (Autosaved)');
    await driver1.byTestId(WSS_TEST_IDS.psNameInput).press('Enter');
    await expect(driver1.byTestId(WSS_TEST_IDS.sceneSidebar)).toContainText('Main L (Autosaved)');

    await page1.waitForTimeout(700);
    await page1.reload();
    await driver1.waitForSimulationReady();
    expect(driver1.getUrlDocId()).toBe(docId);
    await expect(driver1.byTestId(WSS_TEST_IDS.sceneSidebar)).toContainText('Main L (Autosaved)');

    // 3. Return to bare / Start Picker -> "Reopen last project" card pinned at top
    await driver1.openStartPicker();
    const reopenCard = driver1.byTestId(WSS_TEST_IDS.reopenLastProjectCard);
    await expect(reopenCard).toBeVisible();
    await expect(reopenCard).toContainText('Reopen last project');
    await expect(reopenCard).toContainText('Live Club');

    await driver1.byTestId(WSS_TEST_IDS.reopenLastProjectBtn).click();
    await driver1.waitForSimulationReady();
    expect(driver1.getUrlDocId()).toBe(docId);
    await expect(driver1.byTestId(WSS_TEST_IDS.sceneSidebar)).toContainText('Main L (Autosaved)');

    // 4. Open same ?doc=<uuid> in Tab 2 -> <sbus-session-conflict-dialog entity-label="speaker project"> -> Open as Copy
    const page2 = await context.newPage();
    const driver2 = new WssPageDriver(page2);
    await driver2.gotoDoc(docId!);

    const conflictModal2 = driver2.conflictDialog.locator(
      `dialog[data-testid="${WSS_TEST_IDS.conflictDialog}"]`,
    );
    await expect(conflictModal2).toBeVisible({ timeout: 8000 });
    await expect(driver2.conflictDialog).toContainText('Document Already Open in Another Tab');
    await expect(driver2.conflictDialog).toContainText('speaker project');

    await driver2.conflictDialog.getByRole('button', { name: 'Open as Copy' }).click();
    await expect(conflictModal2).toBeHidden();
    await driver2.waitForSimulationReady();
    await page2.waitForFunction((origId) => {
      const id = new URL(location.href).searchParams.get('doc');
      return Boolean(id && id !== origId);
    }, docId);
    const copyDocId = driver2.getUrlDocId();
    expect(copyDocId).toBeTruthy();
    expect(copyDocId).not.toBe(docId);
    await expect(driver2.byTestId(WSS_TEST_IDS.sceneSidebar)).toContainText('Main L (Autosaved)');
    await page2.close();

    // 5. Open same ?doc=<uuid> in Tab 3 -> View Read-Only -> verify <sbus-status-banner> & disabled mutations
    const page3 = await context.newPage();
    const driver3 = new WssPageDriver(page3);
    await driver3.gotoDoc(docId!);

    const conflictModal3 = driver3.conflictDialog.locator(
      `dialog[data-testid="${WSS_TEST_IDS.conflictDialog}"]`,
    );
    await expect(conflictModal3).toBeVisible({ timeout: 8000 });
    await driver3.conflictDialog.getByRole('button', { name: 'View Read-Only' }).click();
    await expect(conflictModal3).toBeHidden();
    await driver3.waitForSimulationReady();

    await expect(driver3.readonlyBanner).toBeVisible();
    await expect(driver3.readonlyBanner).toContainText('Read-only session');
    await expect(driver3.byTestId(WSS_TEST_IDS.addPointSourceBtn)).toBeDisabled();
    await expect(driver3.byTestId(WSS_TEST_IDS.undoBtn)).toBeDisabled();
    await expect(driver3.byTestId(WSS_TEST_IDS.groundBounceBtn)).toBeDisabled();

    await driver3.selectPointSource('ps-main-l');
    await expect(driver3.byTestId(WSS_TEST_IDS.psNameInput)).toBeDisabled();
    await expect(driver3.byTestId(WSS_TEST_IDS.deleteEntityBtn)).toBeDisabled();

    // 6. Open same ?doc=<uuid> in Tab 4 -> Take Over Here from conflict dialog -> Tab 1 transitions to Read-Only
    await page3.close();
    const page4 = await context.newPage();
    const driver4 = new WssPageDriver(page4);
    await driver4.gotoDoc(docId!);

    const conflictModal4 = driver4.conflictDialog.locator(
      `dialog[data-testid="${WSS_TEST_IDS.conflictDialog}"]`,
    );
    await expect(conflictModal4).toBeVisible({ timeout: 8000 });
    await driver4.conflictDialog.getByRole('button', { name: 'Take Over Here' }).click();
    await expect(conflictModal4).toBeHidden();
    await driver4.waitForSimulationReady();

    await expect(driver4.readonlyBanner).toBeHidden();
    await expect(driver4.byTestId(WSS_TEST_IDS.addPointSourceBtn)).toBeEnabled();

    // Tab 1 automatically transitions to Read-Only ("Editing moved to another tab")
    await expect(driver1.readonlyBanner).toBeVisible({ timeout: 8000 });
    await expect(driver1.readonlyBanner).toContainText('Editing moved to another tab');
    await expect(driver1.byTestId(WSS_TEST_IDS.addPointSourceBtn)).toBeDisabled();

    await context.close();
  });

  test('exports .wss-project.json and re-opens it cleanly via Start Picker round-trip', async ({
    browser,
  }) => {
    const exportContext = await browser.newContext({ acceptDownloads: true });
    await exportContext.addInitScript(() => {
      delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker;
    });

    const page = await exportContext.newPage();
    const wss = new WssPageDriver(page);
    await wss.gotoHome('/');
    await wss.openPresetFromStart('club-cardioid-pa');
    await wss.dismissToast();

    await wss.selectPointSource('ps-main-l');
    await wss.byTestId(WSS_TEST_IDS.psNameInput).fill('Roundtrip Main L');
    await wss.byTestId(WSS_TEST_IDS.psNameInput).press('Enter');
    await expect(wss.byTestId(WSS_TEST_IDS.sceneSidebar)).toContainText('Roundtrip Main L');

    await wss.byTestId(WSS_TEST_IDS.scenePopoverBtn).click();
    const downloadPromise = page.waitForEvent('download');
    await wss.byTestId(WSS_TEST_IDS.exportProjectBtn).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.wss-project\.json$/);

    const stream = await download.createReadStream();
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.from(chunk));
    }
    const exportedJson = Buffer.concat(chunks).toString('utf8');
    const parsed = JSON.parse(exportedJson) as {
      readonly format?: string;
      readonly scene?: { readonly pointSources?: readonly { readonly name: string }[] };
    };
    expect(parsed.format).toBe('wss-project-v1');
    expect(parsed.scene?.pointSources?.some((ps) => ps.name === 'Roundtrip Main L')).toBe(true);
    await exportContext.close();

    // Open the exported .wss-project.json in a fresh browser context via mocked showOpenFilePicker
    const openContext = await browser.newContext();
    await openContext.addInitScript((jsonText: string) => {
      const mockHandle = {
        kind: 'file',
        name: 'roundtrip-club.wss-project.json',
        async getFile() {
          return new File([jsonText], 'roundtrip-club.wss-project.json', {
            type: 'application/json',
          });
        },
        async queryPermission() {
          return 'granted';
        },
        async requestPermission() {
          return 'granted';
        },
      };
      (window as unknown as { showOpenFilePicker?: unknown }).showOpenFilePicker = async () => [
        mockHandle,
      ];
    }, exportedJson);

    const openPage = await openContext.newPage();
    const openDriver = new WssPageDriver(openPage);
    await openDriver.gotoHome('/');
    await openDriver.page.getByTestId('btn-start-open-file').click();

    await openDriver.waitForSimulationReady();
    expect(openDriver.getUrlDocId()).toBeTruthy();
    await expect(openDriver.byTestId(WSS_TEST_IDS.sceneSidebar)).toContainText('Roundtrip Main L');
    await openContext.close();
  });
});
