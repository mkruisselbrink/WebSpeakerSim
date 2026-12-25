// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/** Vitest configuration for WebSpeakerSim Node and happy-dom test projects. */

import { createSbusVitestConfig } from 'stagebus/vitest';

export default createSbusVitestConfig({
  domIncludes: [
    'src/app/{app-shell,project-file-controller,wss-session-controller}.test.ts',
    'src/embed/wss-embed-controller.test.ts',
    'src/features/{topbar,sidebar,projects,speaker-library,inspectors,event-speakers,speaker-card,start}/**/*.test.ts',
    'src/features/charts/chart-panel.test.ts',
    'src/features/viewport/viewport-panel.test.ts',
  ],
  nodeIncludes: ['src/**/*.test.ts', 'tests/*.test.ts', 'tests/integration/**/*.test.ts'],
});
