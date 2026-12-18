// Copyright (C) 2026 WebSpeakerSim Contributors
// Ported from gll-tools (https://github.com/cwBudde/gll-tools), Copyright (c) Christian-W. Budde (MIT)
// SPDX-License-Identifier: MIT

/**
 * Structured `EGLL` (`EASE_GLL` v3–v6) binary container parser (`Header`, `GenSystem`,
 * `Database`, `BoxTypes`, `CaseGeometry`, `BoxInputConfig`, `SourceDefinitions`, `FilterGroups`).
 */

import { GLL_FORMAT_ID, GLL_MAGIC, GllByteReader, parseBufferItems } from './gll-binary-reader.js';
import type {
  GllBoxInput,
  GllBoxInputConfig,
  GllBoxSourcePlacement,
  GllBoxType,
  GllCaseGeometry,
  GllContainer,
  GllFilterGroup,
  GllSourceDefinitionItem,
  GllSourceFilterLink,
  GllSystemType,
  GllVec3,
} from './gll-container-types.js';
import { parseFilterGroups } from './gll-filter-parser.js';
import {
  type GllTransferFunction,
  parseBalloonData,
  parseCLogSpectrumLP,
  parseTransferFunctionLsPs,
} from './gll-spectrum-parser.js';

function parseDataFileBuffer(br: GllByteReader, maxOffset: number): void {
  if (br.offset >= maxOffset) return;
  const count = br.readInt32();
  if (count <= 0) return;
  for (let i = 0; i < count; i++) {
    if (br.offset >= maxOffset) break;
    const entrySize = br.readInt32();
    if (entrySize <= 0) break;
    br.seek(Math.min(maxOffset, br.offset + entrySize - 4));
  }
}

function parseBoxInputConfig(br: GllByteReader, maxOffset: number): GllBoxInputConfig | null {
  if (br.offset >= maxOffset) return null;
  const outerSize = br.readInt32();
  if (outerSize <= 0) return null;
  const outerEnd = Math.min(maxOffset, br.offset + outerSize - 4);
  try {
    const cfgSize = br.readInt32();
    if (cfgSize <= 0) return null;
    const cfgEnd = Math.min(outerEnd, br.offset + cfgSize - 4);
    try {
      if (br.readInt16() !== 0) return null;
      br.readInt16(); // sver
      const label = br.readString();
      const key = br.readString();
      const inputs = parseBufferItems<GllBoxInput>(br, cfgEnd, 0, (r, bufEnd) => {
        const blk = r.readInt32();
        if (blk <= 0) return null;
        const end = Math.min(bufEnd, r.offset + blk - 4);
        try {
          if (r.readInt16() !== 0) return null;
          const sver = r.readInt16();
          const inLabel = r.readString();
          const linkCount = r.readInt32();
          const sourceLinks: GllSourceFilterLink[] = [];
          for (let i = 0; i < linkCount && i < 1000; i++) {
            sourceLinks.push({
              sourceKey: r.readString(),
              filterGrpKey: r.readString(),
            });
          }
          const ratedImpedanceOhms = sver >= 1 && r.offset + 8 <= end ? r.readFloat64() : 8.0;
          return { label: inLabel, ratedImpedanceOhms, sourceLinks };
        } finally {
          r.seek(end);
        }
      });
      return { label, key, inputs };
    } finally {
      br.seek(cfgEnd);
    }
  } finally {
    br.seek(outerEnd);
  }
}

function parseCaseGeometry(br: GllByteReader, maxOffset: number): GllCaseGeometry | null {
  if (br.offset >= maxOffset) return null;
  const blockSize = br.readInt32();
  if (blockSize <= 0) return null;
  const endOffset = Math.min(maxOffset, br.offset + blockSize - 4);
  try {
    if (br.readInt16() !== 0) return null;
    br.readInt16(); // subVersion
    const isSymmetric = br.readInt32() !== 0;
    const symmetryAxis = br.readFloat64();
    const vertices = parseBufferItems<GllVec3>(br, endOffset, 0, (r, bufEnd) => {
      const vSize = r.readInt32();
      if (vSize <= 0) return null;
      const vEnd = Math.min(bufEnd, r.offset + vSize - 4);
      try {
        if (r.readInt16() !== 0) return null;
        r.readInt16();
        r.readInt32(); // color
        return r.readVector3D();
      } finally {
        r.seek(vEnd);
      }
    });
    return { isSymmetric, symmetryAxis, vertices };
  } catch {
    return null;
  } finally {
    br.seek(endOffset);
  }
}

function parseBoxTypes(br: GllByteReader, maxOffset: number): GllBoxType[] {
  return parseBufferItems<GllBoxType>(br, maxOffset, 0, (r, bufEnd) => {
    const blockSize = r.readInt32();
    if (blockSize <= 0) return null;
    const endOffset = Math.min(bufEnd, r.offset + blockSize - 4);
    try {
      if (r.readInt16() !== 0) return null;
      const subVersion = r.readInt16();
      const label = r.readString();
      const key = r.readString();

      const sourcePlacements = parseBufferItems<GllBoxSourcePlacement>(
        r,
        endOffset,
        0,
        (sr, sBufEnd) => {
          const sSize = sr.readInt32();
          if (sSize <= 0) return null;
          const sEnd = Math.min(sBufEnd, sr.offset + sSize - 4);
          try {
            if (sr.readInt16() !== 0) return null;
            sr.readInt16();
            const sourceDefKey = sr.readString();
            const position = sr.readVector3D();
            const anglesRad = sr.readVector3D();
            const sLabel = sr.readString();
            const sKey = sr.readString();
            return { label: sLabel, key: sKey, sourceDefKey, position, anglesRad };
          } finally {
            sr.seek(sEnd);
          }
        },
      );

      const inputConfig = parseBoxInputConfig(r, endOffset);
      const caseGeometry = parseCaseGeometry(r, endOffset);
      const _nextPivot = r.offset + 24 <= endOffset ? r.readVector3D() : { x: 0, y: 0, z: 0 };
      void _nextPivot;
      const referencePoint = r.offset + 24 <= endOffset ? r.readVector3D() : { x: 0, y: 0, z: 0 };
      const _com = r.offset + 24 <= endOffset ? r.readVector3D() : { x: 0, y: 0, z: 0 };
      void _com;
      const weightKg = r.offset + 8 <= endOffset ? r.readFloat64() : 0;

      let verticalOpeningDeg = 0;
      let horizontalOpeningDeg = 0;
      if (subVersion >= 1 && r.offset + 16 <= endOffset) {
        verticalOpeningDeg = r.readFloat64();
        horizontalOpeningDeg = r.readFloat64();
      }

      return {
        label,
        key,
        sourcePlacements,
        inputConfig,
        caseGeometry,
        referencePoint,
        weightKg,
        horizontalOpeningDeg,
        verticalOpeningDeg,
      };
    } finally {
      r.seek(endOffset);
    }
  });
}

function parseSourceDefinitions(br: GllByteReader, maxOffset: number): GllSourceDefinitionItem[] {
  return parseBufferItems<GllSourceDefinitionItem>(br, maxOffset, 0, (r, bufEnd) => {
    const itemSize = r.readInt32();
    if (itemSize <= 0) return null;
    const itemEnd = Math.min(bufEnd, r.offset + itemSize - 4);
    try {
      if (r.readInt16() !== 0) return null;
      r.readInt16(); // item sver
      const key = r.readString();

      const defSize = r.readInt32();
      if (defSize <= 0) return null;
      const defEnd = Math.min(itemEnd, r.offset + defSize - 4);
      try {
        const versionCheck = r.readInt16();
        if (versionCheck < 0 || versionCheck > 5) return null;
        r.readInt16(); // def sver
        const label = r.readString();
        const companyLabel = r.readString();
        const description = r.readString();
        const nominalBandwidthFromHz = r.readFloat64();
        const nominalBandwidthToHz = r.readFloat64();
        const dataType = r.readInt32();

        const balloonData = parseBalloonData(r, defEnd);

        let onAxisLevelDb = 0;
        let onAxisSpectrum: GllTransferFunction | null = null;
        if (r.offset + 12 <= defEnd) {
          try {
            const onAxisFlags = r.readInt32();
            onAxisLevelDb = r.readFloat64();
            if ((onAxisFlags & 1) !== 0) {
              r.skipBlock(defEnd);
            }
            if (r.offset + 4 <= defEnd) {
              onAxisSpectrum =
                versionCheck < 4 ? parseCLogSpectrumLP(r) : parseTransferFunctionLsPs(r);
            }
          } catch {
            // Optional on-axis spectrum absent or truncated
          }
        }

        return {
          key,
          label,
          companyLabel,
          description,
          nominalBandwidthFromHz,
          nominalBandwidthToHz,
          dataType,
          balloonData,
          onAxisLevelDb,
          onAxisSpectrum,
        };
      } finally {
        r.seek(defEnd);
      }
    } finally {
      r.seek(itemEnd);
    }
  });
}

/**
 * Parses a structured `EASE_GLL` (`EGLL` v3–v6) binary container, or returns `null` if the
 * buffer does not carry the standard `EASE_GLL` header + `GenSystem` envelope.
 */
export function parseGllContainer(buffer: ArrayBuffer | Uint8Array): GllContainer | null {
  const br = new GllByteReader(buffer);
  if (br.remaining < 20) return null;

  const magic = br.readAscii(4);
  if (magic !== GLL_MAGIC) return null;

  try {
    br.readInt32(); // reserved (0)
    const formatId = br.readString();
    if (formatId !== GLL_FORMAT_ID) return null;

    const formatVersion = br.readInt16();
    if (formatVersion < 3 || formatVersion > 6) return null;
    const subVersion = br.readInt16();

    if (formatVersion >= 4) {
      br.readBytes(4); // checksum
    }
    if (formatVersion >= 6) {
      const hashLen = br.readInt32();
      if (hashLen < 0 || hashLen > 32) return null;
      br.readBytes(hashLen);
    }

    // GenSystem block
    const sysSize = br.readInt32();
    if (sysSize <= 0) return null;
    const sysStart = br.offset;
    const sysEnd = Math.min(br.length, sysStart + sysSize - 4);

    if (br.readInt16() !== 0) return null;
    const sysSubVersion = br.readInt16();
    const label = br.readString();
    br.readFloat64(); // version
    const key = br.readString();
    const systemType = br.readInt32() as GllSystemType;
    const company = br.readString();
    const infoText = br.readString();
    const copyrightText = br.readString();
    br.readString(); // supportText
    const websiteText = br.readString();
    br.readString(); // emailText
    br.readInt32(); // backgroundColor

    let boxTypes: GllBoxType[] = [];
    let sourceDefinitions: GllSourceDefinitionItem[] = [];
    let filterGroups: GllFilterGroup[] = [];

    if (br.offset + 4 <= sysEnd) {
      const dbSize = br.readInt32();
      if (dbSize > 0) {
        const dbEnd = Math.min(sysEnd, br.offset + dbSize - 4);
        try {
          if (br.readInt16() === 0) {
            br.readInt16(); // dbSubVersion
            br.readInt32(); // header field 1
            br.readInt32(); // header field 2

            parseDataFileBuffer(br, dbEnd); // 1. DataFiles
            boxTypes = parseBoxTypes(br, dbEnd); // 2. BoxTypes
            br.skipBlock(dbEnd); // 3. Frames
            br.skipBlock(dbEnd); // 4. Connectors
            br.skipBlock(dbEnd); // 5. Limits
            sourceDefinitions = parseSourceDefinitions(br, dbEnd); // 6. SourceDefinitions
            br.skipBlock(dbEnd); // 7. Warnings
            filterGroups = parseFilterGroups(br, dbEnd); // 8. FilterGroups
          }
        } finally {
          br.seek(dbEnd);
        }
      }
    }

    let enableForSubArrays = false;
    if (sysSubVersion >= 1 && br.offset + 4 <= sysEnd) {
      const flags = br.readInt32();
      enableForSubArrays = (flags & 0x02) !== 0;
    }

    return {
      formatVersion,
      subVersion,
      label,
      key,
      systemType,
      company,
      infoText,
      copyrightText,
      websiteText,
      enableForSubArrays,
      boxTypes,
      sourceDefinitions,
      filterGroups,
    };
  } catch {
    return null;
  }
}
