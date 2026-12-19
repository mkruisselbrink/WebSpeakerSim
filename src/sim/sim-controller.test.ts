// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { buildSpeakerFromSpec } from '../domain/speaker/spec-builder.js';
import { createClubCardioidPaScene } from '../presets/club-cardioid-pa.js';
import { ProjectStore } from '../state/project-store.js';
import { SimulationController } from './sim-controller.js';
import type * as SimWorkerCoreModule from './worker/sim-worker-core.js';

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

  it('respawns worker once after hasWorkerReplied, re-syncs custom speakers, replays pending eval, and falls back on second crash', async () => {
    interface MockWorkerInstance {
      onmessage: ((ev: MessageEvent) => void) | null;
      onerror: ((ev: Event) => void) | null;
      postMessage: ReturnType<typeof vi.fn>;
      terminate: ReturnType<typeof vi.fn>;
    }
    const instances: MockWorkerInstance[] = [];

    class RespawnWorkerMock implements MockWorkerInstance {
      public onmessage: ((ev: MessageEvent) => void) | null = null;
      public onerror: ((ev: Event) => void) | null = null;
      public postMessage = vi.fn();
      public terminate = vi.fn();
      constructor() {
        instances.push(this);
      }
    }

    vi.stubGlobal('Worker', RespawnWorkerMock);
    try {
      const store = new ProjectStore(createClubCardioidPaScene());
      const custom = buildSpeakerFromSpec({
        id: 'custom-respawn-12',
        name: 'Respawn Probe 12',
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
      const worker1 = instances[0];

      // Simulate first worker replying once so hasWorkerReplied === true
      const evalCall1 = worker1.postMessage.mock.calls.find(
        (c) => (c[0] as { type: string }).type === 'EVALUATE_SCENE',
      );
      expect(evalCall1).toBeDefined();
      worker1.onmessage?.({
        data: {
          requestId: (evalCall1![0] as { requestId: number }).requestId,
          planGrid: null,
          sectionGrid: null,
          virtualMics: [],
          computeTimeMs: 2,
        },
      } as MessageEvent);

      // Enqueue a new scene evaluation that remains inFlight when worker1 crashes
      store.entities.updatePointSource(
        store.scene.pointSources[0].id,
        { speakerId: custom.id },
        'respawn-probe',
      );
      expect(controller.isIdle).toBe(false);

      // First crash after reply -> respawns worker #2, re-syncs custom speakers, replays eval
      worker1.onerror?.(new Event('error'));
      expect(worker1.terminate).toHaveBeenCalledTimes(1);
      expect(instances).toHaveLength(2);

      const worker2 = instances[1];
      const postedTypes = worker2.postMessage.mock.calls.map(
        (c) => (c[0] as { type: string }).type,
      );
      expect(postedTypes).toContain('UPSERT_SPEAKERS');
      expect(postedTypes).toContain('EVALUATE_SCENE');
      const upsertCall = worker2.postMessage.mock.calls.find(
        (c) => (c[0] as { type: string }).type === 'UPSERT_SPEAKERS',
      );
      expect(
        (upsertCall![0] as { speakers: Array<{ id: string }> }).speakers.some(
          (s) => s.id === custom.id,
        ),
      ).toBe(true);

      // Second crash (even if worker2 replied) exhausts respawn budget (1) and falls back to main thread
      const evalCall2 = worker2.postMessage.mock.calls.find(
        (c) => (c[0] as { type: string }).type === 'EVALUATE_SCENE',
      );
      worker2.onmessage?.({
        data: {
          requestId: (evalCall2![0] as { requestId: number }).requestId,
          planGrid: null,
          sectionGrid: null,
          virtualMics: [],
          computeTimeMs: 2,
        },
      } as MessageEvent);
      store.entities.updatePointSource(store.scene.pointSources[0].id, { trimGainDb: -1 });
      worker2.onerror?.(new Event('error'));

      expect(worker2.terminate).toHaveBeenCalledTimes(1);
      expect(instances).toHaveLength(2);

      await controller.whenIdle();
      expect(controller.isIdle).toBe(true);
      expect(controller.snapshot.error).toBeNull();
      expect(controller.snapshot.planGrid).not.toBeNull();
      expect(controller.snapshot.planGrid!.stats.meanAudienceSplDb).toBeGreaterThan(80);

      controller.dispose();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('settles snapshot.error and whenIdle() when both worker and fallback engine fail, suppresses edit retries, and recovers on retry()', async () => {
    vi.resetModules();
    let shouldFailFallback = true;
    const loadAttemptSpy = vi.fn();
    const actualCore = await vi.importActual<typeof SimWorkerCoreModule>(
      './worker/sim-worker-core.js',
    );

    vi.doMock('./worker/sim-worker-core.js', () => ({
      createFallbackEngine: () => {
        loadAttemptSpy();
        if (shouldFailFallback) {
          throw new Error('sim-worker-core chunk 404');
        }
        return actualCore.createFallbackEngine();
      },
    }));

    class CrashingWorkerMock {
      public onmessage: ((ev: MessageEvent) => void) | null = null;
      public onerror: ((ev: Event) => void) | null = null;
      public postMessage = vi.fn();
      public terminate = vi.fn();
    }

    vi.stubGlobal('Worker', CrashingWorkerMock);
    try {
      const { SimulationController: IsolatedSimController } = await import('./sim-controller.js');
      const store = new ProjectStore(createClubCardioidPaScene());

      // Test worker.onerror -> fallback failure -> no edit retry -> retry() recovery
      const trackedWorkers: CrashingWorkerMock[] = [];
      class TrackedWorkerMock extends CrashingWorkerMock {
        constructor() {
          super();
          trackedWorkers.push(this);
        }
      }
      vi.stubGlobal('Worker', TrackedWorkerMock);

      const controller = new IsolatedSimController(store, true);
      const errorSnapshots: Array<string | null> = [];
      controller.subscribe((snap) => {
        errorSnapshots.push(snap.error);
      });

      trackedWorkers[0]?.onerror?.(new Event('error'));

      await controller.whenIdle();
      expect(controller.isIdle).toBe(true);
      expect(controller.snapshot.error).toBe('sim-worker-core chunk 404');
      expect(errorSnapshots).toContain('sim-worker-core chunk 404');
      expect(loadAttemptSpy).toHaveBeenCalledTimes(1);

      // Editing scene while settled in error must NOT re-attempt failed fallback engine
      store.venue.setProjectName('Edited While Failed');
      await Promise.resolve();
      expect(loadAttemptSpy).toHaveBeenCalledTimes(1);
      expect(controller.isIdle).toBe(true);

      // Fix fallback engine and call retry() -> clears error, loads engine, computes grid
      shouldFailFallback = false;
      vi.stubGlobal('Worker', function () {
        throw new Error('Worker blocked');
      });
      controller.retry();
      expect(controller.snapshot.error).toBeNull();

      await controller.whenIdle();
      expect(controller.isIdle).toBe(true);
      expect(controller.snapshot.error).toBeNull();
      expect(controller.snapshot.planGrid).not.toBeNull();
      expect(controller.snapshot.virtualMics.length).toBeGreaterThan(0);

      controller.dispose();
    } finally {
      vi.unstubAllGlobals();
      vi.doUnmock('./worker/sim-worker-core.js');
      vi.resetModules();
    }
  });
});
