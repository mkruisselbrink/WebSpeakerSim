// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { sbusLocalDevPlugin, sbusPwaPlugin } from 'stagebus/pwa/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [
    sbusLocalDevPlugin(),
    sbusPwaPlugin({
      cachePrefix: 'wss-precache-',
      cacheVersion: 'v3',
      crossOriginIsolation: false,
      staticPaths: [
        '/index.html',
        '/manifest.webmanifest',
        '/icons/icon.svg',
        '/icons/icon-192.png',
        '/icons/icon-512.png',
        '/screenshots/01-plan-and-section-spl-prediction.png',
        '/screenshots/02-cardioid-subwoofer-array-63hz.png',
        '/screenshots/03-virtual-mic-alignment-and-library.png',
      ],
    }),
  ],
  optimizeDeps: {
    entries: ['index.html'],
    include: [
      'lit',
      'lit/decorators.js',
      'lit/directives/keyed.js',
      'lit/directives/live.js',
      'lit/directives/style-map.js',
      'stagebus/acoustics',
      'stagebus/audio-ui/dsp-chain-editor',
      'stagebus/audio-ui/speaker-acoustics-card',
      'stagebus/canvas',
      'stagebus/charts',
      'stagebus/contracts/wss',
      'stagebus/contracts/wss/validate-project',
      'stagebus/define/sbus-confirm-dialog',
      'stagebus/define/sbus-dsp-chain-editor',
      'stagebus/define/sbus-help-modal',
      'stagebus/define/sbus-modal',
      'stagebus/define/sbus-session-conflict-dialog',
      'stagebus/define/sbus-speaker-acoustics-card',
      'stagebus/define/sbus-status-banner',
      'stagebus/define/sbus-toast',
      'stagebus/dsp',
      'stagebus/embed',
      'stagebus/embed/contracts',
      'stagebus/pwa/client',
      'stagebus/session',
      'stagebus/session/browser',
      'stagebus/state',
      'stagebus/ui/controllers',
      'stagebus/ui/embed-doc-switcher',
      'stagebus/ui/entity-tree',
      'stagebus/ui/help-modal',
      'stagebus/ui/icons',
      'stagebus/ui/inspector',
      'stagebus/ui/keyboard',
      'stagebus/ui/popover',
      'stagebus/ui/styles',
      'stagebus/ui/toast-controller',
      'stagebus/utils',
    ],
  },
  worker: {
    format: 'es',
  },
});
