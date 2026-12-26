// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Shared Playwright mock `StageManifest` host harness (`https://manifest.mkrsound.com`)
 * used by `tests/e2e/embed-mock-host.spec.ts`, CUJs, and documentation screenshot capture.
 */

import type { Page } from '@playwright/test';
import type {
  CompanionDocumentDescriptor,
  EmbedModelContext,
  HostCatalogContext,
  HostDocumentDescriptor,
} from 'stagebus/embed/contracts';

/** Binary attachment payload served by the mock host `request-asset` RPC handler. */
export interface MockHostAssetPayload {
  readonly filename: string;
  readonly mimeType: string;
  readonly sha256?: string;
  readonly bytesBase64: string;
}

/** Configuration passed into {@link mountWssMockHost}. */
export interface MockWssHostConfig {
  readonly wssBaseUrl: string;
  readonly iframePath?: string;
  readonly mode: 'edit' | 'view';
  readonly theme?: 'dark' | 'light';
  readonly scope?: 'event' | 'model';
  readonly documentId?: string;
  readonly revision?: number;
  readonly documentJson: string;
  readonly storedSummaryMeta?: {
    readonly generatorVersion: number;
    readonly summarySha256: string;
  } | null;
  readonly catalogContext?: HostCatalogContext;
  readonly companionDocuments?: readonly CompanionDocumentDescriptor[];
  readonly modelContext?: EmbedModelContext;
  readonly assets?: Readonly<Record<string, MockHostAssetPayload>>;
  readonly siblingDocuments?: readonly HostDocumentDescriptor[];
  readonly canManageDocuments?: boolean;
  readonly siblingDocsById?: Readonly<
    Record<
      string,
      { readonly label: string; readonly revision: number; readonly documentJson: string }
    >
  >;
}

/** Canonical StageManifest mock host URL matching `DEFAULT_EMBED_PRODUCTION_ORIGINS`. */
export const MOCK_STAGEMANIFEST_HOST_URL = 'https://manifest.mkrsound.com/__mock-host__.html';

/** Canonical WebSpeakerSim HTTPS origin used for two-origin production preview captures. */
export const MOCK_SPEAKERSIM_ORIGIN = 'https://speakersim.mkrsound.com';

class BinaryBuilder {
  private readonly bytes: number[] = [];

  public u8(v: number): this {
    this.bytes.push(v & 0xff);
    return this;
  }
  public i16(v: number): this {
    const buf = new ArrayBuffer(2);
    new DataView(buf).setInt16(0, v, true);
    return this.raw(new Uint8Array(buf));
  }
  public i32(v: number): this {
    const buf = new ArrayBuffer(4);
    new DataView(buf).setInt32(0, v, true);
    return this.raw(new Uint8Array(buf));
  }
  public f64(v: number): this {
    const buf = new ArrayBuffer(8);
    new DataView(buf).setFloat64(0, v, true);
    return this.raw(new Uint8Array(buf));
  }
  public vec3(x: number, y: number, z: number): this {
    return this.f64(x).f64(y).f64(z);
  }
  public ascii(s: string): this {
    for (let i = 0; i < s.length; i++) this.bytes.push(s.charCodeAt(i) & 0xff);
    return this;
  }
  public str(s: string): this {
    const encoded = new TextEncoder().encode(s);
    return this.i16(encoded.byteLength).raw(encoded);
  }
  public raw(arr: Uint8Array | readonly number[]): this {
    for (let i = 0; i < arr.length; i++) this.bytes.push(arr[i]! & 0xff);
    return this;
  }
  public toUint8Array(): Uint8Array {
    return Uint8Array.from(this.bytes);
  }
}

function wrapBlock(inner: BinaryBuilder | Uint8Array): Uint8Array {
  const payload = inner instanceof Uint8Array ? inner : inner.toUint8Array();
  return new BinaryBuilder()
    .i32(payload.byteLength + 4)
    .raw(payload)
    .toUint8Array();
}

function wrapObjectBuffer(items: readonly Uint8Array[]): Uint8Array {
  if (items.length === 0) return new BinaryBuilder().i32(0).toUint8Array();
  const b = new BinaryBuilder().i16(0).i16(0).i32(items.length);
  for (const item of items) b.raw(item);
  return wrapBlock(b);
}

function buildRecordBlock(values: Int16Array): Uint8Array {
  const b = new BinaryBuilder().i16(0).i16(0).i32(0).i32(values.length);
  for (let i = 0; i < values.length; i++) b.i16(values[i]!);
  return wrapBlock(b);
}

function buildTransferFunctionLsPs(
  levelDb: readonly number[],
  startFreqHz = 50,
  bandsPerOctave = 3,
): Uint8Array {
  const lvl16 = Int16Array.from(levelDb.map((v) => Math.round(v / 0.01)));
  const ph16 = new Int16Array(levelDb.length);
  const seq = wrapBlock(
    new BinaryBuilder().i16(0).i16(0).raw(buildRecordBlock(lvl16)).raw(buildRecordBlock(ph16)),
  );
  return wrapBlock(
    new BinaryBuilder()
      .i16(0)
      .i16(0)
      .i32(bandsPerOctave)
      .f64(startFreqHz)
      .i32(levelDb.length)
      .raw(seq)
      .f64(0.0),
  );
}

/**
 * Builds a valid structured `EASE_GLL` v6 binary container with two selectable BoxTypes
 * (`LineArray 80x15` and `LineArray 110x20`) encoded as base64 for mock host asset streaming.
 */
export function buildMultiBoxGllBase64(
  systemName = 'SoundTools LineArray',
  manufacturer = 'SoundTools Pro',
): string {
  // 26 third-octave points starting at 50 Hz -> 50 Hz..16 kHz
  const bandCount = 26;
  const onAxisCurve: number[] = [];
  for (let b = 0; b < bandCount; b++) {
    const f = 50 * Math.pow(2, b / 3);
    const lfDrop = f < 80 ? -3 * ((80 - f) / 30) : 0;
    const hfDrop = f > 10000 ? -2.5 * ((f - 10000) / 6000) : 0;
    onAxisCurve.push(99.5 + lfDrop + hfDrop);
  }

  // On-disk code 1 = Quarter symmetry, 45 deg meridian & polar steps -> 11 responses:
  // [0]=front pole, [1..3]=meridian 0 (45/90/135), [4]=rear pole (180),
  // [5..7]=meridian 45 (45/90/135), [8..10]=meridian 90 (45/90/135)
  const resBlock = wrapBlock(new BinaryBuilder().i16(0).i16(0).i32(1).i32(0).f64(45).f64(45));
  const polarAttenAtIndex = (idx: number, b: number): number => {
    const fScale = Math.min(1.2, Math.max(0.45, b / 14));
    if (idx === 0) return 0;
    if (idx === 4) return -24 * fScale;
    const isMer0 = idx >= 1 && idx <= 3;
    const isMer45 = idx >= 5 && idx <= 7;
    const polIdx = isMer0 ? idx - 1 : isMer45 ? idx - 5 : idx - 8; // 0=45°, 1=90°, 2=135°
    const baseByPolar = isMer0
      ? [-11.0, -21.0, -26.0][polIdx]!
      : isMer45
        ? [-5.5, -14.5, -22.0][polIdx]!
        : [-2.0, -9.5, -19.0][polIdx]!;
    return baseByPolar * fScale;
  };
  const responses: Uint8Array[] = [];
  for (let idx = 0; idx < 11; idx++) {
    const curve = Array.from({ length: bandCount }, (_, b) => polarAttenAtIndex(idx, b));
    responses.push(buildTransferFunctionLsPs(curve));
  }
  const balloon = wrapBlock(
    new BinaryBuilder()
      .i16(1)
      .i16(0)
      .i32(0)
      .raw(resBlock)
      .i32(responses.length)
      .raw(responses.reduce((acc, r) => Uint8Array.from([...acc, ...r]), new Uint8Array())),
  );
  const onAxisTf = buildTransferFunctionLsPs(onAxisCurve);
  const defBlock = wrapBlock(
    new BinaryBuilder()
      .i16(4)
      .i16(0)
      .str('Driver')
      .str(manufacturer)
      .str('Driver')
      .f64(50)
      .f64(18000)
      .i32(1)
      .raw(balloon)
      .i32(0)
      .f64(100)
      .raw(onAxisTf),
  );
  const sourceDefItem = wrapBlock(new BinaryBuilder().i16(0).i16(0).str('sd-main').raw(defBlock));

  const mkVertex = (x: number, y: number, z: number) =>
    wrapBlock(new BinaryBuilder().i16(0).i16(0).i32(0).vec3(x, y, z).str('').u8(0));
  const caseGeom = wrapBlock(
    new BinaryBuilder()
      .i16(0)
      .i16(0)
      .i32(0)
      .f64(0)
      .raw(wrapObjectBuffer([mkVertex(-150, -250, -150), mkVertex(150, 250, 150)]))
      .raw(wrapObjectBuffer([])),
  );
  const mkBox = (label: string, key: string, hDeg: number, vDeg: number) => {
    const placement = wrapBlock(
      new BinaryBuilder()
        .i16(0)
        .i16(0)
        .str('sd-main')
        .vec3(0, 0, 0)
        .vec3(0, 0, 0)
        .str('Driver')
        .str('p1'),
    );
    return wrapBlock(
      new BinaryBuilder()
        .i16(0)
        .i16(1)
        .str(label)
        .str(key)
        .raw(wrapObjectBuffer([placement]))
        .raw(
          wrapBlock(
            wrapBlock(
              new BinaryBuilder().i16(0).i16(0).str('In').str('ic').raw(wrapObjectBuffer([])),
            ),
          ),
        )
        .raw(caseGeom)
        .vec3(0, 0, 0)
        .vec3(0, 0, 0)
        .vec3(0, 0, 0)
        .f64(18)
        .f64(vDeg)
        .f64(hDeg),
    );
  };

  const dbBlock = wrapBlock(
    new BinaryBuilder()
      .i16(0)
      .i16(3)
      .i32(0)
      .i32(0)
      .i32(0)
      .raw(
        wrapObjectBuffer([
          mkBox('LineArray 80x15', 'bx-a', 80, 15),
          mkBox('LineArray 110x20', 'bx-b', 110, 20),
        ]),
      )
      .i32(0)
      .i32(0)
      .i32(0)
      .raw(wrapObjectBuffer([sourceDefItem]))
      .i32(0)
      .raw(wrapObjectBuffer([])),
  );
  const genSystem = wrapBlock(
    new BinaryBuilder()
      .i16(0)
      .i16(1)
      .str(systemName)
      .f64(2.0)
      .str('sys-mb')
      .i32(0)
      .str(manufacturer)
      .str(systemName)
      .str('')
      .str('')
      .str('')
      .str('')
      .i32(0)
      .raw(dbBlock)
      .i32(0),
  );
  const raw = new BinaryBuilder()
    .ascii('EGLL')
    .i32(0)
    .str('EASE_GLL')
    .i16(6)
    .i16(0)
    .raw([1, 2, 3, 4])
    .i32(4)
    .raw([1, 2, 3, 4])
    .raw(genSystem)
    .toUint8Array();
  return Buffer.from(raw).toString('base64');
}

/** Builds a valid `.wss-speaker.json` v1 payload encoded as base64 for subwoofer/top assets. */
export function buildSampleWssSpeakerBase64(options?: {
  readonly id?: string;
  readonly name?: string;
  readonly category?: 'point-source' | 'subwoofer';
  readonly maxSpl?: number;
}): string {
  const category = options?.category ?? 'subwoofer';
  const isSub = category === 'subwoofer';
  const freqs = [31.5, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  const polars = [0, 30, 60, 90, 120, 150, 180];
  const meridians = [0, 90, 180, 270];
  const onAxisMagDb = freqs.map((f) =>
    isSub ? (f <= 100 ? 0 : -24) : f >= 63 && f <= 16000 ? 0 : -12,
  );
  const onAxisPhaseRad = freqs.map(() => 0);
  const attenuationDb: number[] = [];
  for (let fi = 0; fi < freqs.length; fi++) {
    for (let mi = 0; mi < meridians.length; mi++) {
      for (let pi = 0; pi < polars.length; pi++) {
        const p = polars[pi]!;
        attenuationDb.push(isSub ? -Math.min(3, (p / 180) * 2) : -Math.min(24, (p / 180) * 24));
      }
    }
  }
  const spk = {
    format: 'wss-speaker-v1',
    id: options?.id ?? (isSub ? 'cat-sub-18' : 'cat-top-12'),
    name: options?.name ?? (isSub ? 'QSC KS118 Sub' : 'StageTop 12'),
    manufacturer: 'SoundTools Audio',
    category,
    origin: 'json',
    dimensionsMeters: isSub
      ? { width: 0.58, height: 0.64, depth: 0.78 }
      : { width: 0.37, height: 0.62, depth: 0.36 },
    acousticCenterOffset: { x: 0, y: 0, z: 0 },
    nominalDispersionDeg: isSub
      ? { horizontal: 360, vertical: 360 }
      : { horizontal: 90, vertical: 60 },
    passbandHz: isSub ? { low3dB: 35, high3dB: 110 } : { low3dB: 55, high3dB: 20000 },
    sensitivity1W1mDbSpl: isSub ? 99 : 100,
    maxContinuousSpl1mDb: options?.maxSpl ?? (isSub ? 136 : 132),
    balloon: {
      frequenciesHz: freqs,
      symmetry: 'quadrant',
      polarAnglesDeg: polars,
      meridianAnglesDeg: meridians,
      onAxisMagDb,
      onAxisPhaseRad,
      attenuationDb,
    },
  };
  return Buffer.from(JSON.stringify(spk), 'utf8').toString('base64');
}

/** Sample companion Stage Plot descriptor (`40 ft × 28 ft`) for stage dimension matching. */
export const SAMPLE_COMPANION_STAGEPLOT: CompanionDocumentDescriptor = {
  appKind: 'stageplot',
  documentId: 'comp-stageplot-1',
  label: 'Main Stage Plot',
  documentJson: JSON.stringify({
    format: 'stage-plot-v1',
    schemaVersion: 1,
    stage: { widthFt: 40, depthFt: 28 },
  }),
};

/**
 * Intercepts `MOCK_STAGEMANIFEST_HOST_URL` on `page`, mounts a full-viewport host shell
 * embedding `<iframe id="wss-frame">`, and wires the `stagebus/embed` handshake & RPCs.
 */
export async function mountWssMockHost(page: Page, config: MockWssHostConfig): Promise<void> {
  const wssOrigin = config.wssBaseUrl.replace(/\/$/, '');
  const iframeSrc = `${MOCK_SPEAKERSIM_ORIGIN}${config.iframePath ?? '/?embed=1'}`;
  const targetOrigin = MOCK_SPEAKERSIM_ORIGIN;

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
      const body = await resp.body();
      await route.fulfill({
        status: resp.status(),
        headers: resp.headers(),
        body,
      });
    } catch {
      await route.abort().catch(() => undefined);
    }
  });

  const isLight = config.theme === 'light';
  const initialHostStatus =
    config.mode === 'view' ? 'StageManifest · Read-Only' : 'StageManifest · Connected';

  await page.unroute(MOCK_STAGEMANIFEST_HOST_URL);
  await page.route(MOCK_STAGEMANIFEST_HOST_URL, async (route) => {
    const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>StageManifest — Embedded WebSpeakerSim Host</title>
  <style>
    * { box-sizing: border-box; }
    html, body {
      margin: 0; height: 100%;
      background: ${isLight ? '#f6f8fa' : '#0f1218'};
      color: ${isLight ? '#1f2328' : '#e6edf3'};
      font-family: system-ui, sans-serif;
    }
    .sm-host-bar {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      height: 36px; padding: 0 12px;
      background: ${isLight ? '#ffffff' : '#161b22'};
      border-bottom: 1px solid ${isLight ? '#d0d7de' : '#2d333b'};
      font-size: 12px; font-weight: 600;
    }
    .sm-host-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
    .sm-host-pill {
      flex-shrink: 0; padding: 2px 8px; border-radius: 6px;
      border: 1px solid ${isLight ? '#d0d7de' : '#30363d'};
      background: ${isLight ? '#f6f8fa' : 'rgba(255, 255, 255, 0.04)'};
      color: ${isLight ? '#57606a' : '#8b949e'};
      font-size: 11px; font-weight: 500;
    }
    .sm-host-pill[data-tone='warn'] {
      border-color: ${isLight ? '#d97706' : '#f59e0b'};
      background: ${isLight ? '#fef3c7' : 'rgba(245, 158, 11, 0.14)'};
      color: ${isLight ? '#92400e' : '#fbbf24'};
      font-weight: 600;
    }
    .sm-host-pill[data-tone='ok'] {
      border-color: ${isLight ? '#1a7f37' : '#2ea043'};
      background: ${isLight ? '#dafbe1' : 'rgba(46, 160, 67, 0.14)'};
      color: ${isLight ? '#116329' : '#3fb950'};
      font-weight: 600;
    }
    .sm-embed-shell {
      display: block;
      width: 100%;
      height: calc(100% - 36px);
    }
    .sm-embed-shell.is-fullscreen {
      position: fixed;
      inset: 0;
      z-index: 950;
      width: 100%;
      height: 100dvh;
      background: ${isLight ? '#f6f8fa' : '#0f1218'};
    }
    .sm-embed-shell iframe { display: block; width: 100%; height: 100%; border: 0; }
  </style>
</head>
<body>
  <div class="sm-host-bar">
    <span class="sm-host-title" id="sm-host-title">StageManifest · Event: Neon Festival 2026 · Acoustic Sim</span>
    <span class="sm-host-pill" id="sm-host-status">${initialHostStatus}</span>
  </div>
  <div class="sm-embed-shell" id="sm-embed-shell">
    <iframe
      id="wss-frame"
      sandbox="allow-scripts allow-same-origin allow-downloads allow-modals allow-popups allow-popups-to-escape-sandbox"
    ></iframe>
  </div>
  <script>
    window.__HOST_CONFIG__ = ${JSON.stringify({ ...config, iframeSrc, targetOrigin })};
    window.__HOST_LOG__ = { ready: [], dirty: [], fullscreen: 0, rpcs: [], assetRequests: [], documentActions: [] };
    window.__HOST_PORT__ = null;
    let justSaved = false;

    window.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') {
        const shell = document.getElementById('sm-embed-shell');
        if (shell && shell.classList.contains('is-fullscreen')) {
          shell.classList.remove('is-fullscreen');
        }
      }
    });

    function base64ToArrayBuffer(b64) {
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return bytes.buffer;
    }

    async function computeRawSha256Hex(value) {
      const bytes = new TextEncoder().encode(JSON.stringify(value));
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }

    function setHostStatus(text, tone) {
      const el = document.getElementById('sm-host-status');
      if (!el) return;
      if (tone) el.dataset.tone = tone;
      else delete el.dataset.tone;
      el.textContent = text;
    }

    function sendInitForCurrentConfig() {
      const iframe = document.getElementById('wsp-frame') || document.getElementById('wss-frame');
      if (!iframe || !iframe.contentWindow) return;
      const channel = new MessageChannel();
      window.__HOST_PORT__ = channel.port1;
      channel.port1.onmessage = async (portEv) => {
        const msg = portEv.data;
        if (!msg || typeof msg.type !== 'string') return;
        if (msg.type === 'dirty-changed') {
          window.__HOST_LOG__.dirty.push(msg.dirty);
          if (msg.dirty) justSaved = false;
          if (window.__HOST_CONFIG__.mode !== 'view' && (!justSaved || msg.dirty)) {
            setHostStatus(
              msg.dirty ? 'StageManifest · Unsaved Changes' : 'StageManifest · Synced',
              msg.dirty ? 'warn' : 'ok',
            );
          }
        } else if (msg.type === 'toggle-fullscreen') {
          window.__HOST_LOG__.fullscreen += 1;
          const shell = document.getElementById('sm-embed-shell');
          if (shell) shell.classList.toggle('is-fullscreen');
        } else if (msg.type === 'document-action') {
          window.__HOST_LOG__.documentActions.push(msg);
          const cfg = window.__HOST_CONFIG__;
          if (
            msg.action === 'select' &&
            msg.documentId &&
            cfg.siblingDocsById &&
            cfg.siblingDocsById[msg.documentId]
          ) {
            const target = cfg.siblingDocsById[msg.documentId];
            cfg.documentId = msg.documentId;
            cfg.revision = target.revision;
            cfg.documentJson = target.documentJson;
            cfg.documentLabel = target.label;
            const titleEl = document.getElementById('sm-host-title');
            if (titleEl) {
              titleEl.textContent = 'StageManifest · Event: Neon Festival 2026 · Acoustic Sim (' + target.label + ')';
            }
            justSaved = false;
            sendInitForCurrentConfig();
          }
        } else if (msg.type === 'rpc-request') {
          window.__HOST_LOG__.rpcs.push({ method: msg.method, payload: msg.payload });
          if (msg.method === 'request-asset') {
            const assetId = msg.payload && msg.payload.assetId;
            window.__HOST_LOG__.assetRequests.push(assetId);
            const assets = window.__HOST_CONFIG__.assets || {};
            const entry = assets[assetId];
            if (!entry) {
              channel.port1.postMessage({
                type: 'rpc-response',
                requestId: msg.requestId,
                ok: false,
                error: { code: 'NOT_FOUND', message: 'Asset not found: ' + assetId },
              });
              return;
            }
            const buf = base64ToArrayBuffer(entry.bytesBase64);
            channel.port1.postMessage(
              {
                type: 'rpc-response',
                requestId: msg.requestId,
                ok: true,
                result: {
                  assetId,
                  filename: entry.filename,
                  mimeType: entry.mimeType,
                  bytes: buf,
                  ...(entry.sha256 ? { sha256: entry.sha256 } : {}),
                },
              },
              [buf],
            );
          } else if (msg.method === 'update-summary') {
            const sha = await computeRawSha256Hex(msg.payload.summary);
            channel.port1.postMessage({
              type: 'rpc-response',
              requestId: msg.requestId,
              ok: true,
              result: {
                revision: msg.payload.baseRevision,
                summarySha256: sha,
                readiness: { isReady: true, shortfallCount: 0 },
              },
            });
          } else if (msg.method === 'save') {
            const nextRev = (msg.payload.baseRevision || 0) + 1;
            const sha = await computeRawSha256Hex(msg.payload.summary);
            window.__HOST_CONFIG__.revision = nextRev;
            window.__HOST_CONFIG__.documentJson = msg.payload.documentJson;
            if (Array.isArray(window.__HOST_CONFIG__.siblingDocuments)) {
              const activeId = window.__HOST_CONFIG__.documentId || 'doc-wss-embed-1';
              window.__HOST_CONFIG__.siblingDocuments = window.__HOST_CONFIG__.siblingDocuments.map((d) =>
                d.id === activeId ? { ...d, revision: nextRev } : d,
              );
            }
            justSaved = true;
            setHostStatus('StageManifest · Saved Rev ' + nextRev, 'ok');
            channel.port1.postMessage({
              type: 'rpc-response',
              requestId: msg.requestId,
              ok: true,
              result: {
                revision: nextRev,
                updatedAt: '2026-12-25T20:00:00.000Z',
                summarySha256: sha,
                readiness: { isReady: true, shortfallCount: 0 },
              },
            });
          } else if (msg.method === 'apply-model-specs') {
            channel.port1.postMessage({
              type: 'rpc-response',
              requestId: msg.requestId,
              ok: true,
              result: {
                applied: true,
                cachedOnAttachment: Boolean(msg.payload && msg.payload.attachmentId),
              },
            });
          }
        }
      };
      channel.port1.start();

      const cfg = window.__HOST_CONFIG__;
      const activeDocId = cfg.documentId || 'doc-wss-embed-1';
      const activeSibling = Array.isArray(cfg.siblingDocuments)
        ? cfg.siblingDocuments.find((d) => d.id === activeDocId)
        : null;
      const docLabel = cfg.documentLabel || (activeSibling && activeSibling.label) || 'Main Hall Sim';
      const initPayload = {
        type: 'init',
        protocolVersion: 1,
        scope: cfg.scope || 'event',
        documentId: activeDocId,
        revision: cfg.revision || 1,
        mode: cfg.mode,
        theme: cfg.theme || 'dark',
        documentJson: cfg.documentJson,
        storedSummaryMeta: cfg.storedSummaryMeta === undefined ? null : cfg.storedSummaryMeta,
        eventContext: {
          id: 'evt-wss-1',
          name: 'Neon Festival 2026',
          venue: 'Main Arena',
          documentLabel: docLabel,
        },
        catalogContext: cfg.catalogContext || { packedItems: [], catalogModels: [] },
        eventAssets: [],
        companionDocuments: cfg.companionDocuments || [],
        capabilities: { canFullscreen: true },
        ...(cfg.modelContext ? { modelContext: cfg.modelContext } : {}),
      };
      if (cfg.siblingDocuments !== undefined) {
        initPayload.siblingDocuments = cfg.siblingDocuments;
      }
      if (cfg.canManageDocuments !== undefined) {
        initPayload.canManageDocuments = cfg.canManageDocuments;
      }
      iframe.contentWindow.postMessage(initPayload, cfg.targetOrigin, [channel.port2]);
    }

    window.addEventListener('message', (event) => {
      const iframe = document.getElementById('wsp-frame') || document.getElementById('wss-frame');
      if (!iframe || event.source !== iframe.contentWindow) return;
      if (!event.data || event.data.type !== 'ready') return;
      window.__HOST_LOG__.ready.push(event.data);
      sendInitForCurrentConfig();
    });

    document.getElementById('wss-frame').src = window.__HOST_CONFIG__.iframeSrc;
  </script>
</body>
</html>`;
    await route.fulfill({ status: 200, contentType: 'text/html', body: html });
  });

  await page.goto(MOCK_STAGEMANIFEST_HOST_URL);
}
