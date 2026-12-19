// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Main-thread Simulation Controller (`src/sim/sim-controller.ts`) coordinating
 * coarse-to-fine progressive worker evaluation with zero-backlog request coalescing.
 */

import type { SpeakerDefinition } from '../domain/speaker/speaker-schema.js';
import type { ProjectScene } from '../domain/scene/project-types.js';
import type {
  PlanGridResult,
  SectionGridResult,
  VirtualMicResponse,
} from '../domain/acoustics/sim-types.js';
import type {
  SimulationWorkerEngine,
  SimulationWorkerRequest,
  SimulationWorkerResponse,
} from './worker/sim-worker-core.js';

/** Structural store interface consumed by `SimulationController` (avoids state-layer coupling). */
export interface SimulationStoreSource {
  readonly scene: ProjectScene;
  readonly speakers: { getCustom(): readonly SpeakerDefinition[] };
  subscribe(
    listener: (
      changeKind: 'scene' | 'selection' | 'colormap' | 'speakers' | 'alignment',
      isInteractive: boolean,
    ) => void,
  ): () => void;
}

/** Latest evaluated plan grid, side section grid, virtual mic responses, and timing metadata. */
export interface SimulationSnapshot {
  readonly planGrid: PlanGridResult | null;
  readonly sectionGrid: SectionGridResult | null;
  readonly virtualMics: readonly VirtualMicResponse[];
  readonly computeTimeMs: number;
  readonly isRefining: boolean;
  readonly error: string | null;
}

const MAX_WORKER_RESPAWNS = 1;

/** Callback invoked whenever `SimulationController` publishes a new `SimulationSnapshot`. */
export type SimulationSnapshotListener = (snapshot: SimulationSnapshot) => void;

/** Coordinates coarse-to-fine simulation worker evaluation with request coalescing for `SimulationStoreSource`. */
export class SimulationController {
  private readonly store: SimulationStoreSource;
  private readonly preferWebWorker: boolean;
  private worker: Worker | null = null;
  private hasWorkerReplied = false;
  private workerRespawnCount = 0;
  private fallbackEngine: SimulationWorkerEngine | null = null;
  private fallbackPromise: Promise<void> | null = null;
  private fallbackFailed = false;
  private queuedFallbackEval: SimulationWorkerRequest | null = null;
  private disposed = false;
  private unsubscribeStore: (() => void) | null = null;
  private readonly listeners = new Set<SimulationSnapshotListener>();

  private nextRequestId = 1;
  private inFlight = false;
  private pendingQuality: 'coarse' | 'fine' | null = null;
  private refineTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly idleWaiters = new Set<() => void>();

  private latestSnapshot: SimulationSnapshot = {
    planGrid: null,
    sectionGrid: null,
    virtualMics: [],
    computeTimeMs: 0,
    isRefining: false,
    error: null,
  };

  constructor(store: SimulationStoreSource, preferWebWorker: boolean = true) {
    this.store = store;
    this.preferWebWorker = preferWebWorker;

    if (!this.createWorker()) {
      this.ensureFallbackEngine();
    }

    this.syncCustomSpeakers();

    this.unsubscribeStore = this.store.subscribe((changeKind, isInteractive) => {
      if (changeKind === 'speakers') {
        this.syncCustomSpeakers();
        this.scheduleEvaluation(false);
      } else if (changeKind === 'scene') {
        this.scheduleEvaluation(isInteractive);
      }
    });

    // Initial evaluation
    this.scheduleEvaluation(false);
  }

  private createWorker(): boolean {
    if (!this.preferWebWorker || typeof Worker === 'undefined' || this.disposed) {
      return false;
    }
    try {
      this.worker = new Worker(new URL('./worker/sim.worker.ts', import.meta.url), {
        type: 'module',
      });
      this.worker.onmessage = (ev: MessageEvent<SimulationWorkerResponse>) => {
        this.hasWorkerReplied = true;
        this.onWorkerResult(ev.data);
      };
      this.worker.onerror = () => {
        this.handleWorkerError();
      };
      return true;
    } catch {
      this.worker = null;
      return false;
    }
  }

  public get snapshot(): SimulationSnapshot {
    return this.latestSnapshot;
  }

  public get isIdle(): boolean {
    return (
      !this.inFlight &&
      this.pendingQuality === null &&
      this.refineTimer === null &&
      (this.latestSnapshot.planGrid !== null || this.latestSnapshot.error !== null)
    );
  }

  public whenIdle(): Promise<void> {
    if (this.isIdle) {
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      this.idleWaiters.add(resolve);
    });
  }

  private flushIdleWaitersIfIdle(): void {
    if (!this.isIdle || this.idleWaiters.size === 0) return;
    const waiters = Array.from(this.idleWaiters);
    this.idleWaiters.clear();
    for (const resolve of waiters) {
      resolve();
    }
  }

  public subscribe(listener: SimulationSnapshotListener): () => void {
    this.listeners.add(listener);
    if (this.latestSnapshot.planGrid || this.latestSnapshot.error !== null) {
      listener(this.latestSnapshot);
    }
    return () => {
      this.listeners.delete(listener);
    };
  }

  public dispose(): void {
    this.disposed = true;
    this.queuedFallbackEval = null;
    if (this.refineTimer !== null) {
      clearTimeout(this.refineTimer);
      this.refineTimer = null;
    }
    if (this.unsubscribeStore) {
      this.unsubscribeStore();
      this.unsubscribeStore = null;
    }
    if (this.worker) {
      this.worker.onmessage = null;
      this.worker.onerror = null;
      this.worker.terminate();
      this.worker = null;
    }
    const waiters = Array.from(this.idleWaiters);
    this.idleWaiters.clear();
    for (const resolve of waiters) {
      resolve();
    }
  }

  /** Clears a settled worker/fallback failure and re-attempts simulation evaluation. */
  public retry(): void {
    if (this.disposed) return;
    this.fallbackFailed = false;
    this.queuedFallbackEval = null;
    this.inFlight = false;
    this.pendingQuality = null;
    if (this.refineTimer !== null) {
      clearTimeout(this.refineTimer);
      this.refineTimer = null;
    }
    this.workerRespawnCount = 0;
    this.hasWorkerReplied = false;

    if (this.latestSnapshot.error !== null) {
      this.latestSnapshot = {
        ...this.latestSnapshot,
        error: null,
      };
      for (const fn of this.listeners) {
        fn(this.latestSnapshot);
      }
    }

    if (!this.worker && !this.fallbackEngine && !this.createWorker()) {
      this.ensureFallbackEngine();
    }

    this.syncCustomSpeakers();
    this.scheduleEvaluation(false);
  }

  private settleEngineError(err: unknown): void {
    if (this.disposed) return;
    this.fallbackFailed = true;
    this.queuedFallbackEval = null;
    this.inFlight = false;
    this.pendingQuality = null;
    if (this.refineTimer !== null) {
      clearTimeout(this.refineTimer);
      this.refineTimer = null;
    }
    const rawMsg = err instanceof Error ? err.message : String(err ?? '');
    const message = rawMsg || 'Failed to load acoustic simulation engine.';
    this.latestSnapshot = {
      ...this.latestSnapshot,
      isRefining: false,
      error: message,
    };
    for (const fn of this.listeners) {
      fn(this.latestSnapshot);
    }
    this.flushIdleWaitersIfIdle();
  }

  private handleWorkerError(): void {
    if (this.disposed || !this.worker) return;
    this.worker.onmessage = null;
    this.worker.onerror = null;
    this.worker.terminate();
    this.worker = null;
    const hadInFlight = this.inFlight;
    this.inFlight = false;

    if (this.hasWorkerReplied && this.workerRespawnCount < MAX_WORKER_RESPAWNS) {
      this.workerRespawnCount += 1;
      this.hasWorkerReplied = false;
      if (this.createWorker()) {
        this.syncCustomSpeakers();
        if (hadInFlight || this.pendingQuality !== null || this.latestSnapshot.planGrid === null) {
          const replayQuality = this.pendingQuality ?? 'fine';
          this.pendingQuality = null;
          this.dispatchNow(replayQuality);
        }
        return;
      }
    }

    this.ensureFallbackEngine();
    if (hadInFlight || this.pendingQuality !== null || this.latestSnapshot.planGrid === null) {
      const replayQuality = this.pendingQuality ?? 'fine';
      this.pendingQuality = null;
      this.dispatchNow(replayQuality);
    }
  }

  private ensureFallbackEngine(): void {
    if (this.fallbackEngine || this.fallbackPromise || this.fallbackFailed || this.disposed) {
      return;
    }
    const loadPromise = import('./worker/sim-worker-core.js')
      .then((mod) => {
        if (this.fallbackPromise === loadPromise) {
          this.fallbackPromise = null;
        }
        if (this.disposed) return;
        this.fallbackFailed = false;
        this.fallbackEngine = mod.createFallbackEngine();
        const allCustom = this.store.speakers.getCustom();
        if (allCustom.length > 0) {
          this.fallbackEngine.handleMessage({
            type: 'UPSERT_SPEAKERS',
            speakers: allCustom,
          });
        }
        const queuedEval = this.queuedFallbackEval;
        this.queuedFallbackEval = null;
        if (queuedEval) {
          const res = this.fallbackEngine.handleMessage(queuedEval);
          if (res) {
            this.onWorkerResult(res);
          } else {
            this.inFlight = false;
            this.flushIdleWaitersIfIdle();
          }
        } else if (this.inFlight) {
          this.inFlight = false;
          this.flushIdleWaitersIfIdle();
        }
      })
      .catch((err: unknown) => {
        if (this.fallbackPromise === loadPromise) {
          this.fallbackPromise = null;
        }
        this.settleEngineError(err);
      });
    this.fallbackPromise = loadPromise;
  }

  private postToEngine(msg: SimulationWorkerRequest): void {
    if (this.worker) {
      this.worker.postMessage(msg);
    } else if (this.fallbackEngine) {
      try {
        const res = this.fallbackEngine.handleMessage(msg);
        if (res) {
          this.onWorkerResult(res);
        }
      } catch (err) {
        this.settleEngineError(err);
      }
    } else if (this.fallbackFailed) {
      this.inFlight = false;
      this.queuedFallbackEval = null;
    } else {
      if (msg.type === 'EVALUATE_SCENE') {
        this.queuedFallbackEval = msg;
      }
      this.ensureFallbackEngine();
    }
  }

  private syncCustomSpeakers(): void {
    if (this.fallbackFailed) return;
    const allCustom = this.store.speakers.getCustom();
    if (allCustom.length > 0) {
      this.postToEngine({
        type: 'UPSERT_SPEAKERS',
        speakers: allCustom,
      });
    }
  }

  public scheduleEvaluation(isInteractive: boolean): void {
    if (this.refineTimer !== null) {
      clearTimeout(this.refineTimer);
      this.refineTimer = null;
    }
    if (this.disposed || this.fallbackFailed) {
      return;
    }

    const quality: 'coarse' | 'fine' = isInteractive ? 'coarse' : 'fine';
    this.requestQuality(quality);

    if (isInteractive) {
      this.refineTimer = setTimeout(() => {
        this.refineTimer = null;
        this.requestQuality('fine');
      }, 95);
    }
  }

  private requestQuality(quality: 'coarse' | 'fine'): void {
    if (this.inFlight) {
      // Upgrade pending quality to 'fine' if requested, otherwise keep 'coarse'
      if (this.pendingQuality !== 'fine') {
        this.pendingQuality = quality;
      }
      return;
    }
    this.dispatchNow(quality);
  }

  private dispatchNow(quality: 'coarse' | 'fine'): void {
    if (this.disposed || this.fallbackFailed) {
      this.inFlight = false;
      this.pendingQuality = null;
      return;
    }
    const scene = this.store.scene;
    const xSpan = Math.max(5, scene.planBounds.xMax - scene.planBounds.xMin);
    const ySpan = Math.max(5, scene.planBounds.yMax - scene.planBounds.yMin);
    const maxPlanSpan = Math.max(xSpan, ySpan);

    // Target ~48 cells on coarse pass (< 8 ms) and ~96 cells on fine pass (< 25 ms)
    const planStepM =
      quality === 'coarse' ? Math.max(0.45, maxPlanSpan / 46) : Math.max(0.22, maxPlanSpan / 96);

    const secSpan = Math.max(5, scene.sectionBounds.xMax - scene.sectionBounds.xMin);
    const sectionStepM =
      quality === 'coarse' ? Math.max(0.4, secSpan / 46) : Math.max(0.2, secSpan / 92);

    this.inFlight = true;
    const requestId = this.nextRequestId++;

    this.postToEngine({
      type: 'EVALUATE_SCENE',
      requestId,
      scene,
      planStepM,
      sectionStepM,
    });
  }

  private onWorkerResult(res: SimulationWorkerResponse): void {
    this.inFlight = false;
    const willRefine = this.pendingQuality !== null || this.refineTimer !== null;

    this.latestSnapshot = {
      planGrid: res.planGrid ?? this.latestSnapshot.planGrid,
      sectionGrid: res.sectionGrid ?? this.latestSnapshot.sectionGrid,
      virtualMics: res.virtualMics,
      computeTimeMs: res.computeTimeMs,
      isRefining: willRefine,
      error: null,
    };

    for (const fn of this.listeners) {
      fn(this.latestSnapshot);
    }

    if (this.pendingQuality !== null) {
      const nextQ = this.pendingQuality;
      this.pendingQuality = null;
      this.dispatchNow(nextQ);
    } else {
      this.flushIdleWaitersIfIdle();
    }
  }
}
