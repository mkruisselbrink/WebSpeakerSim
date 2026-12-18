// Copyright (C) 2026 WebSpeakerSim Contributors
// Ported from gll-tools (https://github.com/cwBudde/gll-tools), Copyright (c) Christian-W. Budde (MIT)
// SPDX-License-Identifier: MIT

/**
 * TypeScript interfaces and enums for structured `EASE_GLL` v3–v6 binary containers.
 */

import type { GllBalloonData, GllTransferFunction } from './gll-spectrum-parser.js';

/** GLL system architecture kind (`LineArray`, `Cluster`, or `Loudspeaker`). */
export const enum GllSystemType {
  LineArray = 0,
  Cluster = 1,
  Loudspeaker = 2,
}

/** 3D vector in GLL coordinates. */
export interface GllVec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Mapping from a box source placement key to its filter group key. */
export interface GllSourceFilterLink {
  readonly sourceKey: string;
  readonly filterGrpKey: string;
}

/** Single electrical input channel on a GLL box input configuration. */
export interface GllBoxInput {
  readonly label: string;
  readonly ratedImpedanceOhms: number;
  readonly sourceLinks: readonly GllSourceFilterLink[];
}

/** Named input wiring configuration for a GLL loudspeaker enclosure. */
export interface GllBoxInputConfig {
  readonly label: string;
  readonly key: string;
  readonly inputs: readonly GllBoxInput[];
}

/** Mounted acoustic source position and Euler angles within a GLL box. */
export interface GllBoxSourcePlacement {
  readonly label: string;
  readonly key: string;
  readonly sourceDefKey: string;
  readonly position: GllVec3;
  readonly anglesRad: GllVec3;
}

/** Enclosure vertex geometry from a GLL `CaseGeometry` block. */
export interface GllCaseGeometry {
  readonly isSymmetric: boolean;
  readonly symmetryAxis: number;
  readonly vertices: readonly GllVec3[];
}

/** Parsed GLL loudspeaker box type including sources, wiring, and dimensions. */
export interface GllBoxType {
  readonly label: string;
  readonly key: string;
  readonly sourcePlacements: readonly GllBoxSourcePlacement[];
  readonly inputConfig: GllBoxInputConfig | null;
  readonly caseGeometry: GllCaseGeometry | null;
  readonly referencePoint: GllVec3;
  readonly weightKg: number;
  readonly horizontalOpeningDeg: number;
  readonly verticalOpeningDeg: number;
}

/** Individual acoustic driver/horn source definition inside a GLL database. */
export interface GllSourceDefinitionItem {
  readonly key: string;
  readonly label: string;
  readonly companyLabel: string;
  readonly description: string;
  readonly nominalBandwidthFromHz: number;
  readonly nominalBandwidthToHz: number;
  readonly dataType: number;
  readonly balloonData: GllBalloonData | null;
  readonly onAxisLevelDb: number;
  readonly onAxisSpectrum: GllTransferFunction | null;
}

/** IIR filter parameters parsed from a GLL base filter record. */
export interface GllIirFilterParams {
  readonly filterType: number; // 0=LP, 1=HP, 2=AP, 3=Peak, 4=PeakSym, 5=LS, 6=HS
  readonly filterShape: number; // 0=Butterworth, 1=LinkwitzRiley, 2=Bessel, 3=SallenKey
  readonly order: number;
  readonly freqCritHz: number;
  readonly alignment: number;
  readonly qFactor: number;
  readonly parametricGainDb: number;
}

/** Single DSP filter stage (`LogSpectrum`, `IIR`, or `FIR`) in a GLL filter bank. */
export interface GllBaseFilter {
  readonly kind: number; // 0=LogSpectrum, 1=IIR, 2=FIR
  readonly label: string;
  readonly key: string;
  readonly bypass: boolean;
  readonly invertPolarity: boolean;
  readonly gainDb: number;
  readonly delaySec: number;
  readonly logSpectrum: GllTransferFunction | null;
  readonly iirParams: GllIirFilterParams | null;
}

/** Ordered bank of GLL base filters with overall gain, delay, and polarity. */
export interface GllFilterBank {
  readonly bypass: boolean;
  readonly invertPolarity: boolean;
  readonly muteInput: boolean;
  readonly gainDb: number;
  readonly delaySec: number;
  readonly filters: readonly GllBaseFilter[];
}

/** Named GLL filter group containing selectable filter presets. */
export interface GllFilterGroup {
  readonly label: string;
  readonly key: string;
  readonly filters: ReadonlyArray<{
    readonly label: string;
    readonly key: string;
    readonly bank: GllFilterBank | null;
  }>;
}

/** Top-level parsed `EASE_GLL` container holding boxes, sources, and filter groups. */
export interface GllContainer {
  readonly formatVersion: number;
  readonly subVersion: number;
  readonly label: string;
  readonly key: string;
  readonly systemType: GllSystemType;
  readonly company: string;
  readonly infoText: string;
  readonly copyrightText: string;
  readonly websiteText: string;
  readonly enableForSubArrays: boolean;
  readonly boxTypes: readonly GllBoxType[];
  readonly sourceDefinitions: readonly GllSourceDefinitionItem[];
  readonly filterGroups: readonly GllFilterGroup[];
}
