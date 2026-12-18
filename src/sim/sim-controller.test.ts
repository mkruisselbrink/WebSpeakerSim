// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { buildSpeakerFromSpec } from '../domain/speaker/spec-builder.js';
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

  it('falls back to SimulationWorkerEngine and publishes a snapshot if worker.onerror fires', async () => {
    const instances: Array<{
      onmessage: ((ev: MessageEvent) => void) | null;
      onerror: ((ev: Event) => void) | null;
      postMessage: ReturnType<typeof vi.fn>;
      terminate: ReturnType<typeof vi.fn>;
    }> = [];

    class FailingWorkerMock {
      public onmessage: ((ev: MessageEvent) => void) | null = null;
      public onerror: ((ev: Event) => void) | null = null;
      public postMessage = vi.fn();
      public terminate = vi.fn();
      constructor() {
        instances.push(this);
      }
    }

    vi.stubGlobal('Worker', FailingWorkerMock);
    try {
      const store = new ProjectStore(createClubCardioidPaScene());
      const controller = new SimulationController(store, true);
      expect(instances).toHaveLength(1);
      const mockWorker = instances[0];
      expect(mockWorker.postMessage).toHaveBeenCalled();

      // Simulate asynchronous module worker script load failure
      mockWorker.onerror?.(new Event('error'));
      expect(mockWorker.terminate).toHaveBeenCalledTimes(1);

      await controller.whenIdle();
      expect(controller.isIdle).toBe(true);
      expect(controller.snapshot.planGrid).not.toBeNull();
      expect(controller.snapshot.virtualMics.length).toBeGreaterThan(0);

      controller.dispose();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('replays pending interactive evaluations and custom speakers cleanly when worker.onerror fires mid-flight', async () => {
    const instances: FailingWorkerMock[] = [];
    class FailingWorkerMock {
      public onmessage: ((ev: MessageEvent) => void) | null = null;
      public onerror: ((ev: Event) => void) | null = null;
      public postMessage = vi.fn();
      public terminate = vi.fn();
      constructor() {
        instances.push(this);
      }
    }

    vi.stubGlobal('Worker', FailingWorkerMock);
    try {
      const store = new ProjectStore(createClubCardioidPaScene());
      const custom = buildSpeakerFromSpec({
        id: 'custom-onerror-probe',
        name: 'Custom Probe 12',
        manufacturer: 'Probe',
        category: 'point-source',
        horizontalDispersionDeg: 90,
        verticalDispersionDeg: 60,
        low3dBHz: 55,
        high3dBHz: 18000,
        maxContinuousSpl1mDb: 130,
      });
      store.speakers.upsert(custom);

      const controller = new SimulationController(store, true);
      expect(instances).toHaveLength(1);
      const latestWorker = instances[0];

      // Enqueue an interactive edit while the initial worker request is still inFlight
      store.entities.updatePointSource(
        store.scene.pointSources[0].id,
        { speakerId: custom.id },
        'drag-probe',
      );
      expect(controller.isIdle).toBe(false);

      // Worker fails before answering either request
      latestWorker.onerror?.(new Event('error'));
      expect(latestWorker.terminate).toHaveBeenCalledTimes(1);

      await controller.whenIdle();
      expect(controller.isIdle).toBe(true);
      expect(controller.snapshot.planGrid).not.toBeNull();
      expect(controller.snapshot.planGrid!.stats.meanAudienceSplDb).toBeGreaterThan(80);

      controller.dispose();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
