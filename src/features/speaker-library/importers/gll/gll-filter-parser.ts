// Copyright (C) 2026 WebSpeakerSim Contributors
// Ported from gll-tools (https://github.com/cwBudde/gll-tools), Copyright (c) Christian-W. Budde (MIT)
// SPDX-License-Identifier: MIT

/**
 * Binary decoder for GLL `FilterGroups`, `GenericFilterBank`, and `BaseFilter` / IIR records.
 */

import { type GllByteReader, parseBufferItems } from './gll-binary-reader.js';
import type {
  GllBaseFilter,
  GllFilterBank,
  GllFilterGroup,
  GllIirFilterParams,
} from './gll-container-types.js';
import {
  type GllTransferFunction,
  parseCLogSpectrumLP,
  parseTransferFunctionLsPs,
} from './gll-spectrum-parser.js';

function parseBaseFilterHeader(br: GllByteReader, maxOffset: number) {
  const blockSize = br.readInt32();
  if (blockSize <= 0) {
    return { bypass: false, invertPolarity: false, gainDb: 0, delaySec: 0, label: '', key: '' };
  }
  const endOffset = Math.min(maxOffset, br.offset + blockSize - 4);
  try {
    if (br.readInt16() !== 0) {
      return { bypass: false, invertPolarity: false, gainDb: 0, delaySec: 0, label: '', key: '' };
    }
    br.readInt16();
    br.readInt32(); // reserved
    const bypass = br.readInt32() !== 0;
    const invertPolarity = br.readInt32() !== 0;
    const gainDb = br.readFloat64();
    const delaySec = br.readFloat64();
    const label = br.readString();
    const key = br.readString();
    return { bypass, invertPolarity, gainDb, delaySec, label, key };
  } finally {
    br.seek(endOffset);
  }
}

function parseGenericFilterBank(br: GllByteReader, maxOffset: number): GllFilterBank | null {
  if (br.offset >= maxOffset) return null;
  const blockSize = br.readInt32();
  if (blockSize <= 0) return null;
  const endOffset = Math.min(maxOffset, br.offset + blockSize - 4);
  try {
    if (br.readInt16() !== 0) return null;
    const sver = br.readInt16();
    br.readInt32(); // reserved
    const bypass = br.readInt32() !== 0;
    const invertPolarity = br.readInt32() !== 0;
    const gainDb = br.readFloat64();
    const delaySec = br.readFloat64();

    const filters: GllBaseFilter[] = [];
    if (br.offset < endOffset) {
      const bufSize = br.readInt32();
      if (bufSize > 0) {
        const bufEnd = Math.min(endOffset, br.offset + bufSize - 4);
        try {
          if (br.readInt16() === 0) {
            br.readInt16();
            const count = br.readInt32();
            for (let i = 0; i < count && br.offset < bufEnd; i++) {
              const kind = br.readInt32();
              const fSize = br.readInt32();
              if (fSize <= 0) break;
              const fEnd = Math.min(bufEnd, br.offset + fSize - 4);
              try {
                const fVCheck = br.readInt16();
                br.readInt16();
                const base = parseBaseFilterHeader(br, fEnd);
                let logSpectrum: GllTransferFunction | null = null;
                let iirParams: GllIirFilterParams | null = null;
                if (kind === 0 && (fVCheck === 0 || fVCheck === 1) && br.offset < fEnd) {
                  logSpectrum =
                    fVCheck === 0 ? parseCLogSpectrumLP(br) : parseTransferFunctionLsPs(br);
                } else if (kind === 1 && fVCheck === 0 && br.offset < fEnd) {
                  const pSize = br.readInt32();
                  if (pSize > 0) {
                    const pEnd = Math.min(fEnd, br.offset + pSize - 4);
                    try {
                      if (br.readInt16() === 0) {
                        br.readInt16();
                        const filterType = br.readInt32();
                        const filterShape = br.readInt32();
                        const order = br.readInt32();
                        const freqCritHz = br.readFloat64();
                        const alignment = br.readInt32();
                        br.readFloat64(); // reserved
                        const qFactor = br.readFloat64();
                        const parametricGainDb = br.readFloat64();
                        iirParams = {
                          filterType,
                          filterShape,
                          order,
                          freqCritHz,
                          alignment,
                          qFactor,
                          parametricGainDb,
                        };
                      }
                    } finally {
                      br.seek(pEnd);
                    }
                  }
                }
                filters.push({
                  kind,
                  ...base,
                  logSpectrum,
                  iirParams,
                });
              } finally {
                br.seek(fEnd);
              }
            }
          }
        } finally {
          br.seek(bufEnd);
        }
      }
    }

    const muteInput = sver >= 1 && br.offset + 4 <= endOffset ? br.readInt32() !== 0 : false;
    return { bypass, invertPolarity, muteInput, gainDb, delaySec, filters };
  } catch {
    return null;
  } finally {
    br.seek(endOffset);
  }
}

/** Parses the `FilterGroups` table from an `EASE_GLL` database stream. */
export function parseFilterGroups(br: GllByteReader, maxOffset: number): GllFilterGroup[] {
  return parseBufferItems<GllFilterGroup>(br, maxOffset, 0, (r, bufEnd) => {
    const blockSize = r.readInt32();
    if (blockSize <= 0) return null;
    const endOffset = Math.min(bufEnd, r.offset + blockSize - 4);
    try {
      if (r.readInt16() !== 0) return null;
      r.readInt16(); // sver
      const label = r.readString();
      const key = r.readString();
      const defs = parseBufferItems(r, endOffset, 0, (dr, dBufEnd) => {
        const dSize = dr.readInt32();
        if (dSize <= 0) return null;
        const dEnd = Math.min(dBufEnd, dr.offset + dSize - 4);
        try {
          if (dr.readInt16() !== 0) return null;
          dr.readInt16();
          const dLabel = dr.readString();
          const dKey = dr.readString();
          const bank = parseGenericFilterBank(dr, dEnd);
          return { label: dLabel, key: dKey, bank };
        } finally {
          dr.seek(dEnd);
        }
      });
      return { label, key, filters: defs };
    } finally {
      r.seek(endOffset);
    }
  });
}
