// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import type {
  EmbedApplyModelSpecsParams,
  EmbedApplyModelSpecsResult,
  EmbedModelContext,
  EmbedRequestAssetResult,
} from 'stagebus/embed/contracts';
import { IdbAssetStore } from 'stagebus/session';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { serializeSpeakerToJson } from '../../domain/speaker/speaker-json-codec.js';
import { buildSpeakerFromSpec } from '../../domain/speaker/spec-builder.js';
import { WssCatalogAssetCache } from '../../embed/wss-catalog-assets.js';
import { createWssSessionIdbRepository } from '../../persistence/idb-repository.js';
import './wss-speaker-card-view.js';
import type { SpeakerCardEmbedBridge, WssSpeakerCardView } from './wss-speaker-card-view.js';

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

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
    for (let i = 0; i < arr.length; i++) this.bytes.push(arr[i] & 0xff);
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

function buildTransferFunctionLsPs(levelDb: readonly number[]): Uint8Array {
  const lvl16 = Int16Array.from(levelDb.map((v) => Math.round(v / 0.01)));
  const ph16 = new Int16Array(levelDb.length);
  const seq = wrapBlock(
    new BinaryBuilder().i16(0).i16(0).raw(buildRecordBlock(lvl16)).raw(buildRecordBlock(ph16)),
  );
  return wrapBlock(
    new BinaryBuilder().i16(0).i16(0).i32(1).f64(125).i32(levelDb.length).raw(seq).f64(0.0),
  );
}

function buildMultiBoxGll(): Uint8Array {
  const resBlock = wrapBlock(new BinaryBuilder().i16(0).i16(0).i32(1).i32(0).f64(45).f64(45));
  const responses: Uint8Array[] = [];
  for (let i = 0; i < 11; i++) {
    responses.push(buildTransferFunctionLsPs([0, -2, -4, -6, -8]));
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
  const onAxisTf = buildTransferFunctionLsPs([99, 99, 99, 99, 99]);
  const defBlock = wrapBlock(
    new BinaryBuilder()
      .i16(4)
      .i16(0)
      .str('Driver')
      .str('SoundTools Pro')
      .str('Driver')
      .f64(60)
      .f64(18000)
      .i32(1)
      .raw(balloon)
      .i32(0)
      .f64(99)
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
          mkBox('BoxA 80x15', 'bx-a', 80, 15),
          mkBox('BoxB 110x20', 'bx-b', 110, 20),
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
      .str('MultiBox')
      .f64(2.0)
      .str('sys-mb')
      .i32(0)
      .str('SoundTools Pro')
      .str('MultiBox')
      .str('')
      .str('')
      .str('')
      .str('')
      .i32(0)
      .raw(dbBlock)
      .i32(0),
  );
  return new BinaryBuilder()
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
}

function createBridge(
  modelContext: EmbedModelContext | null,
  requestAssetFn: (assetId: string) => Promise<EmbedRequestAssetResult>,
  applyModelSpecsFn: (
    params: EmbedApplyModelSpecsParams,
  ) => Promise<EmbedApplyModelSpecsResult> = vi.fn(async () => ({
    applied: true,
    cachedOnAttachment: true,
  })),
): SpeakerCardEmbedBridge {
  const repo = createWssSessionIdbRepository({ fallbackMode: 'memory', indexedDbFactory: null });
  return {
    modelContext,
    theme: 'dark',
    hostOrigin: 'https://manifest.mkrsound.com',
    connected: true,
    initError: null,
    originRejected: null,
    assetCache: new WssCatalogAssetCache(new IdbAssetStore(repo)),
    requestAsset: requestAssetFn,
    applyModelSpecs: applyModelSpecsFn,
  };
}

describe('<wss-speaker-card-view> (happy-dom)', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('prioritizes gll_data over wss_speaker, supports source + multi-box GLL BoxType + polar freq selectors, and sends admin applyModelSpecs', async () => {
    const multiGll = buildMultiBoxGll();
    const jsonSpk = serializeSpeakerToJson(
      buildSpeakerFromSpec({
        id: 'json-top',
        name: 'JSON Backup Top',
        manufacturer: 'SoundTools',
        category: 'point-source',
        horizontalDispersionDeg: 75,
        verticalDispersionDeg: 55,
        low3dBHz: 55,
        high3dBHz: 20000,
        maxContinuousSpl1mDb: 130,
      }),
    );

    const requestAsset = vi.fn(async (assetId: string): Promise<EmbedRequestAssetResult> => {
      if (assetId === 'ast-gll') {
        return {
          assetId,
          filename: 'multibox.gll',
          mimeType: 'application/octet-stream',
          bytes: toArrayBuffer(multiGll),
          sha256: 'sha-gll',
        };
      }
      return {
        assetId,
        filename: 'backup.wss-speaker.json',
        mimeType: 'application/json',
        bytes: toArrayBuffer(new TextEncoder().encode(jsonSpk)),
        sha256: 'sha-json',
      };
    });
    const applySpy = vi.fn(async (_params: EmbedApplyModelSpecsParams) => ({
      applied: true,
      cachedOnAttachment: true,
    }));

    const mc: EmbedModelContext = {
      modelId: 'mod-1',
      modelName: 'SoundTools MultiBox',
      manufacturer: 'SoundTools Pro',
      wssBuiltinSpeakerId: 'builtin-top-12-90x60',
      canApplySpecs: true,
      attachments: [
        {
          assetId: 'ast-json',
          kind: 'wss_speaker',
          filename: 'backup.wss-speaker.json',
          mimeType: 'application/json',
          byteLength: jsonSpk.length,
          sha256: 'sha-json',
        },
        {
          assetId: 'ast-gll',
          kind: 'gll_data',
          filename: 'multibox.gll',
          mimeType: 'application/octet-stream',
          byteLength: multiGll.byteLength,
          sha256: 'sha-gll',
        },
      ],
    };

    const bridge = createBridge(mc, requestAsset, applySpy);
    const el = document.createElement('wss-speaker-card-view') as WssSpeakerCardView;
    el.embedCtrl = bridge;
    el.modelContext = mc;
    document.body.appendChild(el);

    await vi.waitFor(() => {
      const boxSel = el.renderRoot.querySelector(
        '[data-testid="speaker-card-boxtype-select"]',
      ) as HTMLSelectElement | null;
      expect(boxSel).not.toBeNull();
    });
    await el.updateComplete;

    // Primary source is gll_data before wss_speaker
    const srcSel = el.renderRoot.querySelector(
      '[data-testid="speaker-card-source-select"]',
    ) as HTMLSelectElement;
    expect(srcSel.value).toBe('att:ast-gll');
    expect(srcSel.options).toHaveLength(3); // gll_data + wss_speaker + builtin

    // Default BoxType 0 (80° × 15°)
    expect(el.renderRoot.textContent).toContain('80° ×');
    const boxSel = el.renderRoot.querySelector(
      '[data-testid="speaker-card-boxtype-select"]',
    ) as HTMLSelectElement;
    boxSel.value = '1';
    boxSel.dispatchEvent(new Event('change'));
    await el.updateComplete;
    expect(el.renderRoot.textContent).toContain('110° ×');

    // Selectable polar frequency
    const freqSel = el.renderRoot.querySelector(
      '[data-testid="speaker-card-polar-freq-select"]',
    ) as HTMLSelectElement;
    expect(freqSel.options.length).toBeGreaterThanOrEqual(2);
    const altFreq = freqSel.options[0]!.value;
    freqSel.value = altFreq;
    freqSel.dispatchEvent(new Event('change'));
    await el.updateComplete;
    expect(freqSel.value).toBe(altFreq);

    // Admin "Apply Specs to Model" button
    const applyBtn = el.renderRoot.querySelector(
      '[data-testid="btn-apply-model-specs"]',
    ) as HTMLButtonElement;
    applyBtn.click();
    await vi.waitFor(() => {
      expect(applySpy).toHaveBeenCalledTimes(1);
    });
    expect(applySpy.mock.calls[0]?.[0].modelId).toBe('mod-1');
    expect(applySpy.mock.calls[0]?.[0].attachmentId).toBe('ast-gll');
    expect(applySpy.mock.calls[0]?.[0].summary.nominalDispersionDeg.horizontal).toBe(110);
    await el.updateComplete;
    expect(
      el.renderRoot.querySelector('[data-testid="speaker-card-apply-status"]')?.textContent,
    ).toContain('Cached on attachment');
  });

  it('supports built-in fallback, hides admin apply button when canApplySpecs=false, and handles empty/error states', async () => {
    const requestAsset = vi.fn(async (id: string) => {
      throw new Error(`Asset ${id} unavailable`);
    });

    // 1. Built-in fallback + non-admin
    const builtinMc: EmbedModelContext = {
      modelId: 'mod-bi',
      modelName: 'Club 12',
      wssBuiltinSpeakerId: 'builtin-top-12-90x60',
      canApplySpecs: false,
      attachments: [],
    };
    const el = document.createElement('wss-speaker-card-view') as WssSpeakerCardView;
    el.embedCtrl = createBridge(builtinMc, requestAsset);
    el.modelContext = builtinMc;
    document.body.appendChild(el);
    await vi.waitFor(() => {
      expect(
        el.renderRoot.querySelector('[data-testid="speaker-card-polar-freq-select"]'),
      ).not.toBeNull();
    });
    expect(el.renderRoot.querySelector('[data-testid="btn-apply-model-specs"]')).toBeNull();

    // 2. Empty state when no attachments and no builtin
    const emptyMc: EmbedModelContext = {
      modelId: 'mod-empty',
      modelName: 'Cable',
      canApplySpecs: true,
      attachments: [],
    };
    el.modelContext = emptyMc;
    await el.updateComplete;
    expect(el.renderRoot.querySelector('[data-testid="speaker-card-empty"]')).not.toBeNull();

    // 3. Error state when attachment fetch fails
    const errMc: EmbedModelContext = {
      modelId: 'mod-err',
      modelName: 'Broken GLL',
      canApplySpecs: true,
      attachments: [
        {
          assetId: 'ast-missing',
          kind: 'gll_data',
          filename: 'broken.gll',
          mimeType: 'application/octet-stream',
          byteLength: 100,
        },
      ],
    };
    el.modelContext = errMc;
    await vi.waitFor(() => {
      expect(el.renderRoot.querySelector('[data-testid="speaker-card-error"]')).not.toBeNull();
    });
  });
});
