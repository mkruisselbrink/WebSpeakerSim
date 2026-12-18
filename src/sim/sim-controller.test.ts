// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { createClubCardioidPaScene } from '../presets/club-cardioid-pa.js';
import { ProjectStore } from '../state/project-store.js';
import { SimulationController } from './sim-controller.js';

describe('SimulationController.whenIdle', () => {
  it('resolves after async fallback engine initialization and waits across interactive refine', async () => {
    vi.useFakeTimers();
    try {
      const store = new ProjectStore(createClubCardioidPaScene());
      const controller = new SimulationController(store, false);

      await controller.whenIdle();
      expect(controller.isIdle).toBe(true);
      await expect(controller.whenIdle()).resolves.toBeUndefined();

      // Trigger interactive evaluation (schedules 95 ms fine refinement timer)
      controller.scheduleEvaluation(true);
      expect(controller.isIdle).toBe(false);

      let settled = false;
      const idlePromise = controller.whenIdle().then(() => {
        settled = true;
      });

      await Promise.resolve();
      expect(settled).toBe(false);

      await vi.advanceTimersByTimeAsync(100);
      await idlePromise;
      expect(settled).toBe(true);
      expect(controller.isIdle).toBe(true);

      controller.dispose();
    } finally {
      vi.useRealTimers();
    }
  });
});
