// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import type { EmbedRequestAssetResult, HostCatalogContext } from 'stagebus/embed/contracts';
import { IdbAssetStore } from 'stagebus/session';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEmptyProjectScene } from '../../domain/scene/default-scene.js';
import { serializeSpeakerToJson } from '../../domain/speaker/speaker-json-codec.js';
import { buildSpeakerFromSpec } from '../../domain/speaker/spec-builder.js';
import { WssCatalogAssetCache } from '../../embed/wss-catalog-assets.js';
import { createWssSessionIdbRepository } from '../../persistence/idb-repository.js';
import { ProjectStore } from '../../state/project-store.js';
import './event-speakers-panel.js';
import type { WssEventSpeakersPanel } from './event-speakers-panel.js';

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
      .str('FullRange Driver')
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
          mkBox('LA-90x15 Top', 'bx-1', 90, 15),
          mkBox('LA-120x20 Wide', 'bx-2', 120, 20),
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
      .str('LA-System')
      .f64(2.0)
      .str('sys-la')
      .i32(0)
      .str('SoundTools Pro')
      .str('Dual BoxType Line Array')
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

describe('<wss-event-speakers-panel> (happy-dom)', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('filters speaker models, updates live placed/packed counters (including muted), places 1 cabinet, and selects multi-box GLL BoxTypes', async () => {
    const repo = createWssSessionIdbRepository({ fallbackMode: 'memory', indexedDbFactory: null });
    const assetCache = new WssCatalogAssetCache(new IdbAssetStore(repo));
    const store = new ProjectStore(createEmptyProjectScene());

    const subJson = serializeSpeakerToJson(
      buildSpeakerFromSpec({
        id: 'cat-sub-src',
        name: 'S18 Sub',
        manufacturer: 'SoundTools',
        category: 'subwoofer',
        horizontalDispersionDeg: 360,
        verticalDispersionDeg: 360,
        low3dBHz: 34,
        high3dBHz: 110,
        maxContinuousSpl1mDb: 136,
      }),
    );
    const multiBoxGll = buildMultiBoxGll();

    const requestAsset = vi.fn(async (assetId: string): Promise<EmbedRequestAssetResult> => {
      if (assetId === 'ast-sub') {
        return {
          assetId,
          filename: 's18.wss-speaker.json',
          mimeType: 'application/json',
          bytes: toArrayBuffer(new TextEncoder().encode(subJson)),
          sha256: 'sha-sub',
        };
      }
      return {
        assetId,
        filename: 'la-system.gll',
        mimeType: 'application/octet-stream',
        bytes: toArrayBuffer(multiBoxGll),
        sha256: 'sha-gll',
      };
    });

    const catalogContext: HostCatalogContext = {
      packedItems: [
        {
          modelId: 'mod-mic',
          modelName: 'SM58',
          categoryName: 'Microphones',
          packedQuantity: 4,
          availableQuantity: 8,
        },
        {
          modelId: 'mod-k12',
          modelName: 'Builtin Top 12',
          categoryName: 'PA Speakers',
          packedQuantity: 2,
          availableQuantity: 4,
          wssBuiltinSpeakerId: 'builtin-top-12-90x60',
        },
        {
          modelId: 'mod-sub',
          modelName: 'S18 Sub',
          categoryName: 'Subwoofers',
          packedQuantity: 1,
          availableQuantity: 4,
          attachments: [
            {
              assetId: 'ast-sub',
              kind: 'wss_speaker',
              filename: 's18.wss-speaker.json',
              mimeType: 'application/json',
              byteLength: subJson.length,
              sha256: 'sha-sub',
            },
          ],
        },
      ],
      catalogModels: [
        {
          modelId: 'mod-k12',
          modelName: 'Builtin Top 12',
          categoryName: 'PA Speakers',
          availableQuantity: 4,
          wssBuiltinSpeakerId: 'builtin-top-12-90x60',
        },
        {
          modelId: 'mod-la',
          modelName: 'LA System',
          categoryName: 'PA Speakers',
          availableQuantity: 8,
          attachments: [
            {
              assetId: 'ast-gll',
              kind: 'gll_data',
              filename: 'la-system.gll',
              mimeType: 'application/octet-stream',
              byteLength: multiBoxGll.byteLength,
              sha256: 'sha-gll',
            },
          ],
        },
      ],
    };

    const panel = document.createElement('wss-event-speakers-panel') as WssEventSpeakersPanel;
    panel.store = store;
    panel.catalogContext = catalogContext;
    panel.assetCache = assetCache;
    panel.requestAsset = requestAsset;
    panel.companionStageDimensions = { widthM: 12, depthM: 6, label: 'Main Stage' };
    document.body.appendChild(panel);
    await panel.updateComplete;

    const root = panel.renderRoot;
    expect(root.querySelector('[data-testid="event-speaker-item-mod-mic"]')).toBeNull();
    expect(root.querySelector('[data-testid="event-speaker-item-mod-k12"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="event-speaker-item-mod-la"]')).not.toBeNull();

    // Initial counter: 0 / 2 (short)
    const k12Counter = root.querySelector('[data-testid="packed-counter-mod-k12"]')!;
    expect(k12Counter.textContent?.trim()).toBe('0 / 2');
    expect(k12Counter.getAttribute('data-status')).toBe('short');

    // Place built-in top -> places 1 cabinet (mirrorLeftRight: false) with catalogRef
    (
      root.querySelector('[data-testid="btn-place-catalog-speaker-mod-k12"]') as HTMLButtonElement
    ).click();
    await panel.updateComplete;
    expect(store.scene.pointSources).toHaveLength(1);
    expect(store.scene.pointSources[0]?.mirrorLeftRight).toBe(false);
    expect(store.scene.pointSources[0]?.catalogRef?.modelId).toBe('mod-k12');
    expect(k12Counter.textContent?.trim()).toBe('1 / 2');

    // Enabling mirror + muting still counts as 2 cabinets (matched)
    store.entities.updatePointSource(store.scene.pointSources[0]!.id, {
      mirrorLeftRight: true,
      muted: true,
    });
    await panel.updateComplete;
    expect(k12Counter.textContent?.trim()).toBe('2 / 2');
    expect(k12Counter.getAttribute('data-status')).toBe('matched');

    // Place .wss-speaker.json sub -> places 1 boxCount: 1 SubArray with catalogRef
    (
      root.querySelector('[data-testid="btn-place-catalog-speaker-mod-sub"]') as HTMLButtonElement
    ).click();
    await vi.waitFor(() => expect(store.scene.subArrays).toHaveLength(1));
    await panel.updateComplete;
    expect(store.scene.subArrays[0]?.boxCount).toBe(1);
    expect(store.scene.subArrays[0]?.catalogRef?.assetId).toBe('ast-sub');

    const subCounter = root.querySelector('[data-testid="packed-counter-mod-sub"]')!;
    expect(subCounter.textContent?.trim()).toBe('1 / 1');
    store.entities.updateSubArray(store.scene.subArrays[0]!.id, { boxCount: 3, muted: true });
    await panel.updateComplete;
    expect(subCounter.textContent?.trim()).toBe('3 / 1');
    expect(subCounter.getAttribute('data-status')).toBe('over');

    // Multi-box .gll opens BoxType modal and records chosen boxTypeIndex
    (
      root.querySelector('[data-testid="btn-place-catalog-speaker-mod-la"]') as HTMLButtonElement
    ).click();
    await vi.waitFor(() => {
      const modal = root.querySelector('sbus-modal') as { open?: boolean } | null;
      expect(modal?.open).toBe(true);
      expect(root.querySelector('[data-testid="gll-boxtype-option-1"] input')).not.toBeNull();
    });
    await panel.updateComplete;

    const option1 = root.querySelector(
      '[data-testid="gll-boxtype-option-1"] input',
    ) as HTMLInputElement;
    option1.checked = true;
    option1.dispatchEvent(new Event('change'));
    await panel.updateComplete;

    (root.querySelector('[data-testid="btn-confirm-gll-boxtype"]') as HTMLButtonElement).click();
    await panel.updateComplete;
    expect(store.scene.pointSources).toHaveLength(2);
    expect(store.scene.pointSources[1]?.catalogRef?.boxTypeIndex).toBe(1);

    // Match Stage Dimensions CTA updates stage surface
    (root.querySelector('[data-testid="btn-match-stage-dimensions"]') as HTMLButtonElement).click();
    await panel.updateComplete;
    const stageSurf = store.scene.surfaces.find((s) => s.role === 'stage');
    expect(stageSurf?.widthStart).toBe(12);
    expect(stageSurf?.xStart).toBe(-6);
  });
});
