// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { validateEmbeddedDerivedExports } from 'stagebus/embed/contracts';
import { describe, expect, it } from 'vitest';
import { getBuiltinSpeakerMap } from '../domain/speaker/builtin-speakers.js';
import { createClubCardioidPaScene } from '../presets/club-cardioid-pa.js';
import { buildWssSummarySvgs } from './wss-summary-svg.js';

describe('wss-summary-svg', () => {
  it('generates print_color and print_bw SVGs passing stagebus validateEmbeddedDerivedExports in Node', () => {
    const scene = createClubCardioidPaScene();
    const plotSvgs = buildWssSummarySvgs({
      scene,
      speakerMap: getBuiltinSpeakerMap(),
      coverageStats: {
        audienceSampleCount: 120,
        meanAudienceSplDb: 101.4,
        minAudienceSplDb: 97.2,
        maxAudienceSplDb: 104.8,
        stdDevAudienceDb: 1.8,
        homogeneityPlusMinus3DbPercent: 86.5,
        stageSampleCount: 24,
        meanStageSplDb: 82.1,
        audienceToStageRejectionDb: 19.3,
      },
    });

    expect(plotSvgs).toHaveLength(2);
    expect(plotSvgs.map((p) => p.colorMode)).toEqual(['print_color', 'print_bw']);

    for (const entry of plotSvgs) {
      expect(entry.actId).toBe(scene.id);
      expect(entry.actName).toBe(scene.name);
      expect(entry.svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
      expect(entry.svg).not.toContain('<?xml');
      expect(entry.svg).toContain('Main L');
      expect(entry.svg).toContain('Main R');
      expect(entry.svg).toContain('Center Cardioid Subs [4× CSA]');
      expect(entry.svg).toContain('101.4 dB');
      expect(entry.svg).toContain('87%');
      expect(entry.svg).toContain('19.3 dB');
    }

    const validation = validateEmbeddedDerivedExports({
      schemaVersion: 1,
      plotSvgs,
    });
    expect(validation.valid).toBe(true);
  });

  it('XML-escapes adversarial scene/entity names and renders clean fallbacks without coverageStats', () => {
    const baseScene = createClubCardioidPaScene();
    const adversarialName = `Test <script>alert("xss")</script> & 'Venue' onload=alert(1)`;
    const scene = {
      ...baseScene,
      id: '   ',
      name: adversarialName,
      pointSources: [
        {
          ...baseScene.pointSources[0],
          name: 'Top <img src=x onerror=alert(1)>',
          orientation: { azimuthDeg: 0, tiltDeg: -10, rollDeg: 90 },
          muted: true,
        },
      ],
      virtualMics: [
        {
          ...baseScene.virtualMics[0],
          name: 'Mic & <Probe>',
        },
      ],
    };

    const plotSvgs = buildWssSummarySvgs({
      scene,
      speakerMap: getBuiltinSpeakerMap(),
    });

    expect(plotSvgs[0].actId).toBe('venue');
    expect(plotSvgs[0].actName).toBe(adversarialName);
    expect(plotSvgs[0].svg).not.toContain('<script>');
    expect(plotSvgs[0].svg).not.toContain('<img');
    expect(plotSvgs[0].svg).toContain('(M)');
    expect(plotSvgs[0].svg).toContain('—');

    const validation = validateEmbeddedDerivedExports({
      schemaVersion: 1,
      plotSvgs,
    });
    expect(validation.valid).toBe(true);
  });

  it('scales grid step above 50 m for extreme synthetic planBounds without exceeding export byte limits', () => {
    const baseScene = createClubCardioidPaScene();
    const scene = {
      ...baseScene,
      planBounds: {
        xMin: -100_000,
        xMax: 100_000,
        yMin: -100_000,
        yMax: 100_000,
      },
    };

    const plotSvgs = buildWssSummarySvgs({
      scene,
      speakerMap: getBuiltinSpeakerMap(),
    });

    expect(plotSvgs).toHaveLength(2);
    const validation = validateEmbeddedDerivedExports({
      schemaVersion: 1,
      plotSvgs,
    });
    expect(validation.valid).toBe(true);
  });
});
