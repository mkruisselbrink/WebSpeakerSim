// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * Lit `ReactiveController` owning the `SimulationController` worker lifecycle
 * and publishing the latest `SimulationSnapshot` to the shell host.
 */

import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { SimulationController, type SimulationSnapshot } from '../sim/sim-controller.js';
import type { ProjectStore } from '../state/project-store.js';

/** Host interface required by `SimulationRunner`. */
export interface SimulationRunnerHost extends ReactiveControllerHost {
  readonly isConnected: boolean;
}

/** Configuration options for `SimulationRunner`. */
export interface SimulationRunnerOptions {
  readonly store: ProjectStore;
  readonly deferInitialStart?: boolean;
}

/** Reactive controller managing simulation worker creation, snapshot subscription, and disposal. */
export class SimulationRunner implements ReactiveController {
  public simController: SimulationController | null = null;
  public snapshot: SimulationSnapshot | null = null;

  private readonly host: SimulationRunnerHost;
  private readonly store: ProjectStore;
  private deferInitialStart: boolean;
  private unsubSim: (() => void) | null = null;

  constructor(host: SimulationRunnerHost, opts: SimulationRunnerOptions) {
    this.host = host;
    this.store = opts.store;
    this.deferInitialStart = Boolean(opts.deferInitialStart);
    this.host.addController(this);
  }

  public hostConnected(): void {
    if (!this.deferInitialStart) {
      this.start();
    }
  }

  public hostDisconnected(): void {
    this.unsubSim?.();
    this.unsubSim = null;
    this.simController?.dispose();
    this.simController = null;
  }

  /** Starts the simulation worker if not already active and the host is connected. */
  public start(): void {
    this.deferInitialStart = false;
    if (this.simController || !this.host.isConnected) return;
    this.simController = new SimulationController(this.store);
    this.unsubSim = this.simController.subscribe((snap) => {
      this.snapshot = snap;
      this.host.requestUpdate();
    });
  }

  /** Retries simulation initialization/evaluation after a worker or fallback load failure. */
  public retry(): void {
    this.simController?.retry();
  }
}
