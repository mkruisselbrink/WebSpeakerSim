// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import type { ReactiveController, ReactiveControllerHost } from 'lit';
import {
  EMBED_PROTOCOL_VERSION,
  type EmbedApplyModelSpecsParams,
  type EmbedHostPortMessage,
  type EmbedInitMessage,
  type EmbedReadyMessage,
  type EmbedSaveParams,
  type EmbedUpdateSummaryParams,
  type HostCatalogContext,
  type HostDocumentDescriptor,
} from 'stagebus/embed';
import { IdbAssetStore, IdbDraftStore } from 'stagebus/session';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_COLORMAP_CONFIG } from '../domain/acoustics/colormap.js';
import { createEmptyProjectScene } from '../domain/scene/default-scene.js';
import { createWssSessionIdbRepository } from '../persistence/idb-repository.js';
import type { WssDraftExtras, WssSessionDocument } from '../persistence/wss-project-codec.js';
import { ProjectStore } from '../state/project-store.js';
import {
  EMBEDDED_DRAFT_MAX_AGE_MS,
  WssEmbedController,
  buildEmbeddedRecoveryKey,
  computeSummarySha256,
} from './wss-embed-controller.js';
import { buildWssEventDemandSummary } from './wss-embed-summary.js';

class MockReactiveHost implements ReactiveControllerHost {
  public readonly controllers: ReactiveController[] = [];
  public updates = 0;

  public addController(controller: ReactiveController): void {
    this.controllers.push(controller);
  }

  public removeController(controller: ReactiveController): void {
    const idx = this.controllers.indexOf(controller);
    if (idx >= 0) this.controllers.splice(idx, 1);
  }

  public requestUpdate(): void {
    this.updates += 1;
  }

  public get updateComplete(): Promise<boolean> {
    return Promise.resolve(true);
  }
}

class MockGuestWindow {
  public readonly listeners = new Set<(ev: MessageEvent) => void>();
  public readonly postedToParent: unknown[] = [];
  public readonly parent = {
    postMessage: (data: unknown) => {
      this.postedToParent.push(data);
    },
  };

  public addEventListener(_type: 'message', fn: (ev: MessageEvent) => void): void {
    this.listeners.add(fn);
  }

  public removeEventListener(_type: 'message', fn: (ev: MessageEvent) => void): void {
    this.listeners.delete(fn);
  }

  public dispatchInit(init: EmbedInitMessage, origin: string, port: MessagePort): void {
    const ev = {
      data: init,
      origin,
      source: this.parent,
      ports: [port],
    } as unknown as MessageEvent;
    for (const fn of this.listeners) fn(ev);
  }
}

async function flushAsync(rounds = 10): Promise<void> {
  for (let i = 0; i < rounds; i += 1) {
    await Promise.resolve();
  }
}

function makeDoc(name = 'Club Night'): WssSessionDocument {
  const scene = { ...createEmptyProjectScene(), id: 'proj-1', name };
  return { scene, colormap: { ...DEFAULT_COLORMAP_CONFIG }, customSpeakers: [] };
}

function makeCatalog(): HostCatalogContext {
  return {
    packedItems: [
      {
        modelId: 'mod-k12',
        modelName: 'QSC K12.2',
        categoryName: 'PA Speakers',
        packedQuantity: 2,
        availableQuantity: 4,
        wssBuiltinSpeakerId: 'builtin-top-12-90x60',
      },
    ],
    catalogModels: [],
  };
}

function makeInitPayload(
  doc: WssSessionDocument,
  overrides: Partial<EmbedInitMessage> = {},
): EmbedInitMessage {
  return {
    type: 'init',
    protocolVersion: EMBED_PROTOCOL_VERSION,
    documentId: 'doc-embed-1',
    revision: 2,
    mode: 'edit',
    theme: 'dark',
    documentJson: JSON.stringify({
      schemaVersion: 1,
      scene: doc.scene,
      colormap: doc.colormap,
    }),
    storedSummaryMeta: null,
    eventContext: { id: 'evt-1', name: 'Festival Night', documentLabel: 'Main Hall' },
    catalogContext: makeCatalog(),
    eventAssets: [],
    ...overrides,
  };
}

describe('WssEmbedController', () => {
  const cleanups: Array<() => void> = [];

  afterEach(() => {
    while (cleanups.length > 0) {
      cleanups.pop()!();
    }
    vi.useRealTimers();
  });

  it('prunes >14-day embedded drafts, handles "{}" blank init, refreshes stale summary, and clears draft immediately after save', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    vi.setSystemTime(new Date('2026-12-25T20:00:00.000Z'));

    const repo = createWssSessionIdbRepository({ fallbackMode: 'memory', indexedDbFactory: null });
    const draftStore = new IdbDraftStore<WssSessionDocument, WssDraftExtras>(repo);
    const assetStore = new IdbAssetStore(repo);
    const store = new ProjectStore();
    const host = new MockReactiveHost();
    const guestWin = new MockGuestWindow();
    const themes: string[] = [];
    const toasts: string[] = [];

    const hostOrigin = 'https://manifest.mkrsound.com';
    const currentRecKey = buildEmbeddedRecoveryKey(hostOrigin, 'evt-1', 'doc-embed-1');
    const expiredKey = buildEmbeddedRecoveryKey(hostOrigin, 'evt-old', 'doc-old');
    const recentKey = buildEmbeddedRecoveryKey(hostOrigin, 'evt-recent', 'doc-recent');

    // Seed expired embedded draft (15 days old), recent embedded draft (2 days old), and standalone draft (20 days old)
    const expiredIso = new Date(
      Date.now() - EMBEDDED_DRAFT_MAX_AGE_MS - 24 * 60 * 60 * 1000,
    ).toISOString();
    const recentIso = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();

    await draftStore.putDraft({
      docId: expiredKey,
      title: 'Expired Embedded',
      document: makeDoc('Expired Embedded'),
      dirty: true,
      fileName: null,
      fileHandle: null,
      lastSavedDiskHash: null,
      updatedAt: expiredIso,
      source: 'local',
      scope: 'embedded',
    });
    await draftStore.putDraft({
      docId: recentKey,
      title: 'Recent Embedded',
      document: makeDoc('Recent Embedded'),
      dirty: true,
      fileName: null,
      fileHandle: null,
      lastSavedDiskHash: null,
      updatedAt: recentIso,
      source: 'local',
      scope: 'embedded',
    });
    await draftStore.putDraft({
      docId: 'standalone-old',
      title: 'Standalone Old',
      document: makeDoc('Standalone Old'),
      dirty: true,
      fileName: null,
      fileHandle: null,
      lastSavedDiskHash: null,
      updatedAt: expiredIso,
      source: 'local',
      scope: 'standalone',
    });

    const ctrl = new WssEmbedController(host, {
      draftStore,
      assetStore,
      getCurrentScene: () => store.scene,
      getCurrentColormap: () => store.view.colormap,
      getSpeakerCatalog: () => store.speakers,
      onHydrateDocument: (d) => {
        store.view.setColormap(d.colormap);
        store.replaceProject(d.scene, false);
      },
      onThemeChanged: (t) => themes.push(t),
      onToast: (m) => toasts.push(m),
      embedded: true,
      speakerCardView: false,
      allowedHostOrigins: [hostOrigin],
      allowLocalhost: false,
      guestWindow: guestWin as unknown as Window,
      autosaveDelayMs: 200,
    });
    cleanups.push(() => ctrl.hostDisconnected());
    ctrl.hostConnected();

    const ch = new MessageChannel();
    cleanups.push(() => {
      ch.port1.close();
      ch.port2.close();
    });

    const hostMessages: EmbedGuestPortMessageOrUnknown[] = [];
    type EmbedGuestPortMessageOrUnknown = {
      type?: string;
      requestId?: string;
      method?: string;
      payload?: unknown;
    };
    const rpcCalls: Array<{ method: string; payload: unknown }> = [];
    ch.port1.onmessage = (ev) => {
      const msg = ev.data as EmbedGuestPortMessageOrUnknown;
      hostMessages.push(msg);
      if (msg.type === 'rpc-request' && msg.requestId && msg.method) {
        rpcCalls.push({ method: msg.method, payload: msg.payload });
        if (msg.method === 'update-summary') {
          const p = msg.payload as EmbedUpdateSummaryParams;
          ch.port1.postMessage({
            type: 'rpc-response',
            requestId: msg.requestId,
            ok: true,
            result: {
              revision: p.baseRevision,
              summarySha256: 'raw-hex-sha',
              readiness: { isReady: true, shortfallCount: 0 },
            },
          } satisfies EmbedHostPortMessage);
        } else if (msg.method === 'save') {
          const p = msg.payload as EmbedSaveParams;
          ch.port1.postMessage({
            type: 'rpc-response',
            requestId: msg.requestId,
            ok: true,
            result: {
              revision: (p.baseRevision ?? 0) + 1,
              updatedAt: '2026-12-25T20:05:00.000Z',
              summarySha256: 'raw-hex-saved',
              readiness: { isReady: true, shortfallCount: 0 },
            },
          } satisfies EmbedHostPortMessage);
        }
      }
    };
    ch.port1.start();

    // Blank "{}" init with companion stageplot
    guestWin.dispatchInit(
      makeInitPayload(makeDoc(), {
        documentJson: '{}',
        theme: 'light',
        companionDocuments: [
          {
            appKind: 'stageplot',
            documentId: 'sp-1',
            label: 'Main Plot',
            documentJson: JSON.stringify({ stage: { widthFt: 40, depthFt: 24 } }),
          },
        ],
      }),
      hostOrigin,
      ch.port2,
    );

    await vi.waitFor(() => {
      expect(ctrl.connected).toBe(true);
      expect(ctrl.hasLoadedDocument).toBe(true);
      expect(rpcCalls.some((c) => c.method === 'update-summary')).toBe(true);
    });

    expect(ctrl.isLoadedFromBlank).toBe(true);
    expect(ctrl.theme).toBe('light');
    expect(themes).toEqual(['light']);
    expect(store.scene.name).toBe('Main Hall');
    expect(ctrl.companionStageDimensions?.label).toBe('Main Plot');

    // Expired embedded draft was pruned, recent & standalone preserved
    expect(await draftStore.getDraft(expiredKey)).toBeUndefined();
    expect(await draftStore.getDraft(recentKey)).toBeDefined();
    expect(await draftStore.getDraft('standalone-old')).toBeDefined();

    // Edit triggers recovery draft write; confirmed save clears it immediately
    store.venue.setProjectName('Main Hall Tuned');
    ctrl.notifyDocumentEdited();
    expect(ctrl.dirty).toBe(true);
    await vi.advanceTimersByTimeAsync(250);
    await flushAsync();
    expect((await draftStore.getDraft(currentRecKey))?.dirty).toBe(true);

    const saved = await ctrl.save();
    expect(saved).toBe(true);
    expect(ctrl.revision).toBe(3);
    expect(ctrl.dirty).toBe(false);
    expect(await draftStore.getDraft(currentRecKey)).toBeUndefined();
    expect(toasts.some((t) => t.includes('Saved to StageManifest'))).toBe(true);

    // Toggle fullscreen & theme-changed
    expect(ctrl.toggleFullscreen()).toBe(true);
    ch.port1.postMessage({ type: 'theme-changed', theme: 'dark' } satisfies EmbedHostPortMessage);
    await vi.waitFor(() => {
      expect(ctrl.theme).toBe('dark');
      expect(hostMessages.some((m) => m.type === 'toggle-fullscreen')).toBe(true);
    });
  });

  it('skips update-summary when raw hex summarySha256 matches, handles recovery prompt, and enforces scope separation', async () => {
    const repo = createWssSessionIdbRepository({ fallbackMode: 'memory', indexedDbFactory: null });
    const draftStore = new IdbDraftStore<WssSessionDocument, WssDraftExtras>(repo);
    const assetStore = new IdbAssetStore(repo);
    const store = new ProjectStore();
    const host = new MockReactiveHost();
    const guestWin = new MockGuestWindow();
    const hostOrigin = 'https://manifest.mkrsound.com';

    const doc = makeDoc('Exact Sha Venue');
    const summary = buildWssEventDemandSummary({
      scene: doc.scene,
      speakerMap: store.speakers.getMap(),
    });
    const rawHex = await computeSummarySha256(summary);
    expect(rawHex).not.toMatch(/^sha256:/);

    const ctrl = new WssEmbedController(host, {
      draftStore,
      assetStore,
      getCurrentScene: () => store.scene,
      getCurrentColormap: () => store.view.colormap,
      getSpeakerCatalog: () => store.speakers,
      onHydrateDocument: (d) => store.replaceProject(d.scene, false),
      embedded: true,
      speakerCardView: false,
      allowedHostOrigins: [hostOrigin],
      allowLocalhost: false,
      guestWindow: guestWin as unknown as Window,
    });
    cleanups.push(() => ctrl.hostDisconnected());
    ctrl.hostConnected();

    const ch1 = new MessageChannel();
    cleanups.push(() => {
      ch1.port1.close();
      ch1.port2.close();
    });
    const rpc1: string[] = [];
    ch1.port1.onmessage = (ev) => {
      const msg = ev.data as { type?: string; method?: string };
      if (msg.type === 'rpc-request' && msg.method) rpc1.push(msg.method);
    };
    ch1.port1.start();

    guestWin.dispatchInit(
      makeInitPayload(doc, {
        storedSummaryMeta: {
          generatorVersion: summary.generatorVersion,
          summarySha256: rawHex,
        },
      }),
      hostOrigin,
      ch1.port2,
    );
    await flushAsync();
    expect(ctrl.hasLoadedDocument).toBe(true);
    expect(rpc1).toEqual([]); // No stale summary update needed!

    // Event Sim rejects scope === 'model'
    const ch2 = new MessageChannel();
    cleanups.push(() => {
      ch2.port1.close();
      ch2.port2.close();
    });
    guestWin.dispatchInit(
      makeInitPayload(doc, {
        scope: 'model',
        modelContext: {
          modelId: 'm1',
          modelName: 'Test Model',
          canApplySpecs: false,
          attachments: [],
        },
      }),
      hostOrigin,
      ch2.port2,
    );
    await flushAsync();
    expect(ctrl.hasLoadedDocument).toBe(false);
    expect(ctrl.initError).toMatch(/model/i);

    // Recovery prompt restore/discard
    const recKey = buildEmbeddedRecoveryKey(hostOrigin, 'evt-1', 'doc-embed-1');
    await draftStore.putDraft({
      docId: recKey,
      title: 'Recovered Draft',
      document: makeDoc('Recovered Draft'),
      dirty: true,
      fileName: null,
      fileHandle: null,
      lastSavedDiskHash: null,
      updatedAt: '2026-12-25T19:00:00.000Z',
      source: 'local',
      scope: 'embedded',
    });

    const ch3 = new MessageChannel();
    cleanups.push(() => {
      ch3.port1.close();
      ch3.port2.close();
    });
    guestWin.dispatchInit(
      makeInitPayload(doc, {
        storedSummaryMeta: {
          generatorVersion: summary.generatorVersion,
          summarySha256: rawHex,
        },
      }),
      hostOrigin,
      ch3.port2,
    );
    await flushAsync();
    expect(ctrl.hasRecoveryDraft).toBe(true);
    expect(ctrl.recoveryDraftTitle).toBe('Recovered Draft');
    await ctrl.restoreRecoveryDraft();
    expect(ctrl.hasRecoveryDraft).toBe(false);
    expect(store.scene.name).toBe('Recovered Draft');
    expect(ctrl.dirty).toBe(true);
  });

  it('supports Speaker Card mode (scope: "model"), rejects non-model scope, and sends applyModelSpecs RPC', async () => {
    const repo = createWssSessionIdbRepository({ fallbackMode: 'memory', indexedDbFactory: null });
    const draftStore = new IdbDraftStore<WssSessionDocument, WssDraftExtras>(repo);
    const assetStore = new IdbAssetStore(repo);
    const host = new MockReactiveHost();
    const guestWin = new MockGuestWindow();
    const hostOrigin = 'https://manifest.mkrsound.com';

    const ctrl = new WssEmbedController(host, {
      draftStore,
      assetStore,
      embedded: true,
      speakerCardView: true,
      allowedHostOrigins: [hostOrigin],
      allowLocalhost: false,
      guestWindow: guestWin as unknown as Window,
    });
    cleanups.push(() => ctrl.hostDisconnected());
    ctrl.hostConnected();

    // Rejects scope !== 'model'
    const chReject = new MessageChannel();
    cleanups.push(() => {
      chReject.port1.close();
      chReject.port2.close();
    });
    guestWin.dispatchInit(
      makeInitPayload(makeDoc(), { scope: 'event' }),
      hostOrigin,
      chReject.port2,
    );
    await flushAsync();
    expect(ctrl.hasLoadedDocument).toBe(false);
    expect(ctrl.initError).toMatch(/scope "model"/i);

    // Accepts scope === 'model' and retains modelContext, theme, hostOrigin
    const chOk = new MessageChannel();
    cleanups.push(() => {
      chOk.port1.close();
      chOk.port2.close();
    });
    const receivedSpecs: EmbedApplyModelSpecsParams[] = [];
    chOk.port1.onmessage = (ev) => {
      const msg = ev.data as {
        type?: string;
        requestId?: string;
        method?: string;
        payload?: unknown;
      };
      if (msg.type === 'rpc-request' && msg.requestId && msg.method === 'apply-model-specs') {
        receivedSpecs.push(msg.payload as EmbedApplyModelSpecsParams);
        chOk.port1.postMessage({
          type: 'rpc-response',
          requestId: msg.requestId,
          ok: true,
          result: { applied: true, cachedOnAttachment: true },
        } satisfies EmbedHostPortMessage);
      }
    };
    chOk.port1.start();

    guestWin.dispatchInit(
      makeInitPayload(makeDoc(), {
        scope: 'model',
        theme: 'light',
        modelContext: {
          modelId: 'mod-k12',
          modelName: 'QSC K12.2',
          manufacturer: 'QSC',
          wssBuiltinSpeakerId: 'builtin-top-12-90x60',
          canApplySpecs: true,
          attachments: [],
        },
      }),
      hostOrigin,
      chOk.port2,
    );
    await flushAsync();

    expect(ctrl.initError).toBeNull();
    expect(ctrl.hasLoadedDocument).toBe(true);
    expect(ctrl.theme).toBe('light');
    expect(ctrl.hostOrigin).toBe(hostOrigin);
    expect(ctrl.modelContext?.modelId).toBe('mod-k12');

    const res = await ctrl.applyModelSpecs({
      modelId: 'mod-k12',
      summary: {
        summaryVersion: 1,
        speakerId: 'builtin-top-12-90x60',
        name: 'QSC K12.2',
        manufacturer: 'QSC',
        category: 'point-source',
        symmetry: 'quadrant',
        dimensionsMeters: { width: 0.36, height: 0.6, depth: 0.35 },
        nominalDispersionDeg: { horizontal: 75, vertical: 75 },
        passbandHz: { low3dB: 50, high3dB: 20000 },
        sensitivity1W1mDbSpl: 99,
        maxContinuousSpl1mDb: 132,
        onAxis: { frequenciesHz: [100, 1000], magDb: [99, 99] },
        horizontalPolar: [
          { frequencyHz: 2000, anglesDeg: [-90, 0, 90], attenuationDb: [-6, 0, -6] },
        ],
        verticalPolar: [{ frequencyHz: 2000, anglesDeg: [-90, 0, 90], attenuationDb: [-8, 0, -8] }],
      },
    });
    expect(res).toEqual({ applied: true, cachedOnAttachment: true });
    expect(receivedSpecs).toHaveLength(1);
    expect(receivedSpecs[0]?.modelId).toBe('mod-k12');
  });

  it('preserves dirty === false, sends no dirty-changed: true RPC, and writes no recovery draft when catalog-updated triggers SpeakerCatalog updates', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    vi.setSystemTime(new Date('2026-12-26T07:00:00.000Z'));

    const repo = createWssSessionIdbRepository({ fallbackMode: 'memory', indexedDbFactory: null });
    const draftStore = new IdbDraftStore<WssSessionDocument, WssDraftExtras>(repo);
    const assetStore = new IdbAssetStore(repo);
    const store = new ProjectStore();
    const host = new MockReactiveHost();
    const guestWin = new MockGuestWindow();
    const hostOrigin = 'https://manifest.mkrsound.com';
    const recKey = buildEmbeddedRecoveryKey(hostOrigin, 'evt-1', 'doc-embed-1');

    const doc = makeDoc('Clean Catalog Venue');
    const summary = buildWssEventDemandSummary({
      scene: doc.scene,
      speakerMap: store.speakers.getMap(),
    });
    const rawHex = await computeSummarySha256(summary);

    let syncingFromSession = false;
    let speakerChangeEvents = 0;

    const ctrl = new WssEmbedController(host, {
      draftStore,
      assetStore,
      getCurrentScene: () => store.scene,
      getCurrentColormap: () => store.view.colormap,
      getSpeakerCatalog: () => store.speakers,
      onHydrateDocument: (d) => {
        syncingFromSession = true;
        try {
          store.view.setColormap(d.colormap);
          store.replaceProject(d.scene, false);
        } finally {
          syncingFromSession = false;
        }
      },
      embedded: true,
      speakerCardView: false,
      allowedHostOrigins: [hostOrigin],
      allowLocalhost: false,
      guestWindow: guestWin as unknown as Window,
      autosaveDelayMs: 50,
    });
    cleanups.push(() => ctrl.hostDisconnected());

    const unsubStore = store.subscribe((changeKind) => {
      if (changeKind === 'speakers') speakerChangeEvents += 1;
      if (syncingFromSession) return;
      if (changeKind === 'scene' || changeKind === 'colormap' || changeKind === 'speakers') {
        ctrl.notifyDocumentEdited();
      }
    });
    cleanups.push(unsubStore);

    ctrl.hostConnected();

    const ch = new MessageChannel();
    cleanups.push(() => {
      ch.port1.close();
      ch.port2.close();
    });

    const hostMessages: Array<{ type?: string; dirty?: boolean }> = [];
    ch.port1.onmessage = (ev) => {
      hostMessages.push(ev.data as { type?: string; dirty?: boolean });
    };
    ch.port1.start();

    guestWin.dispatchInit(
      makeInitPayload(doc, {
        storedSummaryMeta: {
          generatorVersion: summary.generatorVersion,
          summarySha256: rawHex,
        },
      }),
      hostOrigin,
      ch.port2,
    );

    await vi.waitFor(() => {
      expect(ctrl.hasLoadedDocument).toBe(true);
    });
    expect(ctrl.dirty).toBe(false);

    const eventsAfterInit = speakerChangeEvents;
    expect(eventsAfterInit).toBeGreaterThan(0);

    // Host sends catalog-updated on a clean document
    ch.port1.postMessage({
      type: 'catalog-updated',
      catalogContext: {
        packedItems: [
          ...makeCatalog().packedItems,
          {
            modelId: 'mod-ks118',
            modelName: 'QSC KS118',
            categoryName: 'Subwoofers',
            packedQuantity: 4,
            availableQuantity: 4,
            wssBuiltinSpeakerId: 'builtin-sub-18',
          },
        ],
        catalogModels: [],
      },
    } satisfies EmbedHostPortMessage);

    await flushAsync(20);
    await vi.advanceTimersByTimeAsync(150);
    await flushAsync(10);

    expect(speakerChangeEvents).toBeGreaterThan(eventsAfterInit);
    expect(ctrl.catalogContext?.packedItems).toHaveLength(2);
    expect(ctrl.dirty).toBe(false);
    expect(hostMessages.some((m) => m.type === 'dirty-changed' && m.dirty === true)).toBe(false);
    expect(await draftStore.getDraft(recKey)).toBeUndefined();
  });

  it('advertises supportsDocumentSwitching, handles siblingDocuments & documents-updated, and emits document-action', async () => {
    const repo = createWssSessionIdbRepository({ fallbackMode: 'memory', indexedDbFactory: null });
    const draftStore = new IdbDraftStore<WssSessionDocument, WssDraftExtras>(repo);
    const assetStore = new IdbAssetStore(repo);
    const store = new ProjectStore();
    const host = new MockReactiveHost();
    const guestWin = new MockGuestWindow();
    const hostOrigin = 'https://manifest.mkrsound.com';

    const doc = makeDoc('Main Hall');
    const summary = buildWssEventDemandSummary({
      scene: doc.scene,
      speakerMap: store.speakers.getMap(),
    });
    const rawHex = await computeSummarySha256(summary);

    const ctrl = new WssEmbedController(host, {
      draftStore,
      assetStore,
      getCurrentScene: () => store.scene,
      getCurrentColormap: () => store.view.colormap,
      getSpeakerCatalog: () => store.speakers,
      onHydrateDocument: (d) => store.replaceProject(d.scene, false),
      embedded: true,
      speakerCardView: false,
      allowedHostOrigins: [hostOrigin],
      allowLocalhost: false,
      guestWindow: guestWin as unknown as Window,
    });
    cleanups.push(() => ctrl.hostDisconnected());

    expect(ctrl.requestDocumentAction('create')).toBe(false);

    ctrl.hostConnected();
    const readyMsg = guestWin.postedToParent[0] as EmbedReadyMessage;
    expect(readyMsg.supportsDocumentSwitching).toBe(true);

    // 1. Legacy host omitting siblingDocuments -> siblingDocuments === null
    const chLegacy = new MessageChannel();
    cleanups.push(() => {
      chLegacy.port1.close();
      chLegacy.port2.close();
    });
    guestWin.dispatchInit(
      makeInitPayload(doc, {
        storedSummaryMeta: { generatorVersion: summary.generatorVersion, summarySha256: rawHex },
      }),
      hostOrigin,
      chLegacy.port2,
    );
    await flushAsync();
    expect(ctrl.siblingDocuments).toBeNull();
    expect(ctrl.canManageDocuments).toBe(false);

    // 2. Host providing siblingDocuments & canManageDocuments
    const initialSiblings: readonly HostDocumentDescriptor[] = [
      { id: 'doc-embed-1', label: 'Main Hall', revision: 2 },
      { id: 'doc-embed-2', label: 'Balcony Array', revision: 1 },
    ];
    const chMulti = new MessageChannel();
    cleanups.push(() => {
      chMulti.port1.close();
      chMulti.port2.close();
    });
    const actions: unknown[] = [];
    chMulti.port1.onmessage = (ev) => {
      const msg = ev.data as { type?: string };
      if (msg.type === 'document-action') actions.push(msg);
    };
    chMulti.port1.start();

    guestWin.dispatchInit(
      makeInitPayload(doc, {
        storedSummaryMeta: { generatorVersion: summary.generatorVersion, summarySha256: rawHex },
        siblingDocuments: initialSiblings,
        canManageDocuments: true,
      }),
      hostOrigin,
      chMulti.port2,
    );
    await flushAsync();
    expect(ctrl.siblingDocuments).toEqual(initialSiblings);
    expect(ctrl.canManageDocuments).toBe(true);

    // 3. documents-updated updates siblingDocuments, canManageDocuments, revision & documentLabel
    const updatedSiblings: readonly HostDocumentDescriptor[] = [
      { id: 'doc-embed-1', label: 'Main Hall Tuned', revision: 6 },
      { id: 'doc-embed-2', label: 'Balcony Array', revision: 1 },
    ];
    chMulti.port1.postMessage({
      type: 'documents-updated',
      activeDocumentId: 'doc-embed-1',
      documents: updatedSiblings,
      canManageDocuments: false,
    } satisfies EmbedHostPortMessage);

    await vi.waitFor(() => {
      expect(ctrl.siblingDocuments).toEqual(updatedSiblings);
    });
    expect(ctrl.canManageDocuments).toBe(false);
    expect(ctrl.revision).toBe(6);
    expect(ctrl.eventContext?.documentLabel).toBe('Main Hall Tuned');

    // Non-active activeDocumentId does not overwrite current doc revision/label
    chMulti.port1.postMessage({
      type: 'documents-updated',
      activeDocumentId: 'doc-embed-2',
      documents: [
        { id: 'doc-embed-1', label: 'Main Hall Tuned', revision: 6 },
        { id: 'doc-embed-2', label: 'Balcony v2', revision: 9 },
      ],
      canManageDocuments: true,
    } satisfies EmbedHostPortMessage);
    await vi.waitFor(() => {
      expect(ctrl.canManageDocuments).toBe(true);
    });
    expect(ctrl.revision).toBe(6);
    expect(ctrl.eventContext?.documentLabel).toBe('Main Hall Tuned');

    // 4. requestDocumentAction
    expect(ctrl.requestDocumentAction('select')).toBe(false);
    expect(ctrl.requestDocumentAction('select', 'doc-embed-2')).toBe(true);
    expect(ctrl.requestDocumentAction('create')).toBe(true);
    expect(ctrl.requestDocumentAction('rename', 'doc-embed-1')).toBe(true);
    expect(ctrl.requestDocumentAction('delete', 'doc-embed-2')).toBe(true);

    await vi.waitFor(() => {
      expect(actions).toEqual([
        { type: 'document-action', action: 'select', documentId: 'doc-embed-2' },
        { type: 'document-action', action: 'create' },
        { type: 'document-action', action: 'rename', documentId: 'doc-embed-1' },
        { type: 'document-action', action: 'delete', documentId: 'doc-embed-2' },
      ]);
    });
  });
});
