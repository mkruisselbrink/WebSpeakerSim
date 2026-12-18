// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Exports predicted Virtual Microphone complex transfer functions as `.frd` text.
 */

import { serializeFrdText } from 'stagebus/acoustics';
import type { VirtualMicResponse } from './sim-types.js';

/**
 * Exports a `VirtualMicResponse` as standard 3-column `.frd` text (`FreqHz\tMagDb\tPhaseDeg`)
 * so predicted responses can be imported directly into WebSoundMeter as Stored Traces.
 */
export function exportVirtualMicToFrd(micResponse: VirtualMicResponse): string {
  return serializeFrdText(
    micResponse.frequenciesHz,
    micResponse.magnitudeDbSpl,
    micResponse.phaseDeg,
    `WebSpeakerSim Predicted Response — ${micResponse.micName} (ref arrival ${micResponse.referenceDelayMs.toFixed(2)} ms, ${micResponse.broadbandSplADb.toFixed(1)} dBA)`,
  );
}
