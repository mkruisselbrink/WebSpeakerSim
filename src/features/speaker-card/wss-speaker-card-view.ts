// Copyright (C) 2026 WebSpeakerSim Contributors
// SPDX-License-Identifier: MIT

/**
 * `<wss-speaker-card-view>` Lit component for `?embed=1&view=speaker-card`, rendering
 * StageManifest equipment model acoustics (`.gll` / `.wss-speaker.json` / built-in fallback),
 * multi-box `.gll` BoxType selector, interactive FR + selectable-frequency H/V polar plots,
 * and admin-gated `"Apply Specs to Model"` RPC.
 */

import { buildFrPolyline, buildPolarPolygon } from 'stagebus/audio-ui/speaker-acoustics-card';
import { buildAcousticProfileSummary, type AcousticProfileSummary } from 'stagebus/contracts/wss';
import type {
  EmbedApplyModelSpecsParams,
  EmbedApplyModelSpecsResult,
  EmbedModelContext,
  EmbedRequestAssetResult,
  EmbedTheme,
  HostAssetDescriptor,
} from 'stagebus/embed/contracts';
import { sbusControlsCss, sbusTokensCss } from 'stagebus/ui/styles';
import { LitElement, html, nothing, svg, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { getBuiltinSpeakerById } from '../../domain/speaker/builtin-speakers.js';
import { toWssSpeakerJson } from '../../domain/speaker/speaker-json-codec.js';
import type { SpeakerDefinition } from '../../domain/speaker/speaker-schema.js';
import {
  orderSpeakerAttachments,
  type WssCatalogAssetCache,
} from '../../embed/wss-catalog-assets.js';
import { speakerCardViewStyles } from './wss-speaker-card-view.css.js';

/** Minimal structural bridge satisfied by `WssEmbedController` for Speaker Card RPCs and state. */
export interface SpeakerCardEmbedBridge {
  readonly modelContext: EmbedModelContext | null;
  readonly theme: EmbedTheme;
  readonly hostOrigin: string | null;
  readonly connected: boolean;
  readonly initError: string | null;
  readonly originRejected: string | null;
  readonly assetCache: WssCatalogAssetCache;
  requestAsset(assetId: string): Promise<EmbedRequestAssetResult>;
  applyModelSpecs(params: EmbedApplyModelSpecsParams): Promise<EmbedApplyModelSpecsResult>;
}

type SpeakerCardSource =
  | {
      readonly key: string;
      readonly kind: 'attachment';
      readonly label: string;
      readonly attachment: HostAssetDescriptor;
    }
  | {
      readonly key: string;
      readonly kind: 'builtin';
      readonly label: string;
      readonly builtinId: string;
    };

const FR_X0 = 36;
const FR_W = 230;
const FR_Y0 = 14;
const FR_H = 100;
const FR_TICKS = [
  { hz: 50, label: '50' },
  { hz: 200, label: '200' },
  { hz: 1000, label: '1k' },
  { hz: 5000, label: '5k' },
  { hz: 20000, label: '20 kHz' },
] as const;

const SYMMETRY_LABELS: Readonly<Record<string, string>> = {
  quadrant: 'H/V Symmetric',
  horizontal: 'H Symmetric',
  vertical: 'V Symmetric',
  axial: 'Axial Symmetric',
  full: 'Full 360°',
  none: 'Asymmetric',
};

function humanizeToken(token: string): string {
  return (
    SYMMETRY_LABELS[token.toLowerCase()] ??
    token.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
  );
}

function freqToX(hz: number): number {
  const minLog = Math.log10(20);
  const maxLog = Math.log10(20000);
  return (
    FR_X0 + ((Math.log10(Math.max(20, Math.min(20000, hz))) - minLog) / (maxLog - minLog)) * FR_W
  );
}

function xToFreq(svgX: number): number {
  const minLog = Math.log10(20);
  const maxLog = Math.log10(20000);
  return Math.pow(10, minLog + Math.max(0, Math.min(1, (svgX - FR_X0) / FR_W)) * (maxLog - minLog));
}

function formatHz(hz: number): string {
  return hz >= 1000 ? `${(hz / 1000).toFixed(hz >= 10000 ? 1 : 2)} kHz` : `${Math.round(hz)} Hz`;
}

function buildSourceList(mc: EmbedModelContext | null): SpeakerCardSource[] {
  if (!mc) return [];
  const sources: SpeakerCardSource[] = orderSpeakerAttachments(mc.attachments).map((att) => ({
    key: `att:${att.assetId}`,
    kind: 'attachment',
    label: `${att.filename} (${att.kind === 'gll_data' ? '.gll' : '.wss-speaker.json'})`,
    attachment: att,
  }));
  const builtinId = mc.wssBuiltinSpeakerId?.trim();
  if (builtinId) {
    const builtin = getBuiltinSpeakerById(builtinId);
    sources.push({
      key: `builtin:${builtinId}`,
      kind: 'builtin',
      label: builtin ? `Built-in: ${builtin.name}` : `Built-in (${builtinId})`,
      builtinId,
    });
  }
  return sources;
}

function buildContextKey(mc: EmbedModelContext | null, hostOrigin: string | null): string {
  if (!mc) return '';
  const atts = mc.attachments.map((a) => `${a.assetId}:${a.kind}:${a.sha256 ?? ''}`).join('|');
  return `${hostOrigin ?? ''}\0${mc.modelId}\0${mc.wssBuiltinSpeakerId ?? ''}\0${atts}`;
}

function defaultPolarFreq(summary: AcousticProfileSummary): number | null {
  if (summary.horizontalPolar.length === 0) return null;
  const exact2k = summary.horizontalPolar.find((c) => c.frequencyHz === 2000);
  return exact2k
    ? exact2k.frequencyHz
    : summary.horizontalPolar[Math.floor(summary.horizontalPolar.length / 2)]!.frequencyHz;
}

@customElement('wss-speaker-card-view')
/** Standalone `?embed=1&view=speaker-card` model acoustics visualizer and admin spec publisher. */
export class WssSpeakerCardView extends LitElement {
  static styles = [sbusTokensCss, sbusControlsCss, speakerCardViewStyles];

  @property({ attribute: false }) public embedCtrl: SpeakerCardEmbedBridge | null = null;
  @property({ attribute: false }) public modelContext: EmbedModelContext | null = null;
  @property({ type: String }) public theme: EmbedTheme = 'dark';
  @property({ type: String }) public initError: string | null = null;
  @property({ type: String }) public originRejected: string | null = null;

  @state() private sources: readonly SpeakerCardSource[] = [];
  @state() private selectedSourceKey = '';
  @state() private parsedBoxes: readonly SpeakerDefinition[] = [];
  @state() private selectedBoxIndex = 0;
  @state() private selectedPolarFreqHz: number | null = null;
  @state() private hoveredFrIndex: number | null = null;
  @state() private loading = false;
  @state() private loadError: string | null = null;
  @state() private applyingSpecs = false;
  @state() private applyStatus: {
    readonly tone: 'success' | 'error';
    readonly text: string;
  } | null = null;

  private lastContextKey = '';
  private loadSeq = 0;

  private get effectiveModelContext(): EmbedModelContext | null {
    return this.modelContext ?? this.embedCtrl?.modelContext ?? null;
  }

  private get activeSummary(): AcousticProfileSummary | null {
    const box = this.parsedBoxes[this.selectedBoxIndex] ?? this.parsedBoxes[0];
    return box ? buildAcousticProfileSummary(toWssSpeakerJson(box)) : null;
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    super.willUpdate(changed);
    const nextKey = buildContextKey(this.effectiveModelContext, this.embedCtrl?.hostOrigin ?? null);
    if (nextKey !== this.lastContextKey) {
      this.lastContextKey = nextKey;
      const sources = buildSourceList(this.effectiveModelContext);
      this.sources = sources;
      this.parsedBoxes = [];
      this.selectedBoxIndex = 0;
      this.selectedPolarFreqHz = null;
      this.hoveredFrIndex = null;
      this.loadError = null;
      this.applyStatus = null;
      this.selectedSourceKey = sources[0]?.key ?? '';
      this.loadSeq += 1;
      if (sources[0]) {
        this.loading = true;
        void this.loadSource(sources[0], this.loadSeq);
      } else {
        this.loading = false;
      }
    }
    if (changed.has('theme') || changed.has('embedCtrl')) {
      this.style.setProperty('--sbus-color-scheme', this.embedCtrl?.theme ?? this.theme);
    }
  }

  private async loadSource(source: SpeakerCardSource, seq = ++this.loadSeq): Promise<void> {
    this.loading = true;
    this.loadError = null;
    this.parsedBoxes = [];
    this.selectedBoxIndex = 0;
    this.hoveredFrIndex = null;
    try {
      let speakers: readonly SpeakerDefinition[];
      if (source.kind === 'builtin') {
        const builtin = getBuiltinSpeakerById(source.builtinId);
        if (!builtin) throw new Error(`Built-in speaker "${source.builtinId}" was not found.`);
        speakers = [builtin];
      } else {
        if (!this.embedCtrl) throw new Error('Embed controller unavailable for asset streaming.');
        const loaded = await this.embedCtrl.assetCache.loadSpeakerFromAsset(
          source.attachment,
          (assetId) => this.embedCtrl!.requestAsset(assetId),
        );
        speakers = loaded.speakers;
      }
      if (seq !== this.loadSeq) return;
      if (speakers.length === 0) throw new Error('No speaker definitions decoded from source.');
      this.parsedBoxes = speakers;
      this.selectedPolarFreqHz = defaultPolarFreq(
        buildAcousticProfileSummary(toWssSpeakerJson(speakers[0]!)),
      );
    } catch (err) {
      if (seq === this.loadSeq) this.loadError = err instanceof Error ? err.message : String(err);
    } finally {
      if (seq === this.loadSeq) this.loading = false;
    }
  }

  private handleFrPointerMove(ev: PointerEvent, summary: AcousticProfileSummary): void {
    const rect = (ev.currentTarget as SVGSVGElement).getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const targetHz = xToFreq(((ev.clientX - rect.left) / rect.width) * 280);
    const freqs = summary.onAxis.frequenciesHz;
    let bestIdx = 0;
    let bestDist = Number.POSITIVE_INFINITY;
    for (let i = 0; i < freqs.length; i++) {
      const d = Math.abs(Math.log2(Math.max(1, freqs[i]!) / targetHz));
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    this.hoveredFrIndex = bestIdx;
  }

  private async handleApplySpecs(): Promise<void> {
    const mc = this.effectiveModelContext;
    const summary = this.activeSummary;
    if (!mc?.canApplySpecs || !summary || !this.embedCtrl || this.applyingSpecs) return;
    const activeSource = this.sources.find((s) => s.key === this.selectedSourceKey);
    this.applyingSpecs = true;
    this.applyStatus = null;
    try {
      const res = await this.embedCtrl.applyModelSpecs({
        modelId: mc.modelId,
        ...(activeSource?.kind === 'attachment'
          ? { attachmentId: activeSource.attachment.assetId }
          : {}),
        summary,
      });
      this.applyStatus = {
        tone: 'success',
        text: res.cachedOnAttachment
          ? 'Applied specs to model · Cached on attachment.'
          : 'Applied specs to model.',
      };
    } catch (err) {
      this.applyStatus = { tone: 'error', text: err instanceof Error ? err.message : String(err) };
    } finally {
      this.applyingSpecs = false;
    }
  }

  private renderFrPlot(summary: AcousticProfileSummary) {
    const { frequenciesHz: freqs, magDb: mags } = summary.onAxis;
    const frPoints = buildFrPolyline(freqs, mags);
    const maxSpl = mags.length > 0 ? Math.max(...mags) : 0;
    const minSpl = maxSpl - 30;
    const hIdx =
      this.hoveredFrIndex !== null && this.hoveredFrIndex < freqs.length
        ? this.hoveredFrIndex
        : null;
    const hx = hIdx !== null ? freqToX(freqs[hIdx]!) : 0;
    const hRel = hIdx !== null ? mags[hIdx]! - maxSpl : 0;
    const hy =
      hIdx !== null
        ? FR_Y0 + FR_H - ((Math.max(minSpl, Math.min(maxSpl, mags[hIdx]!)) - minSpl) / 30) * FR_H
        : 0;

    return html`
      <div class="plot-box">
        <div class="plot-header">
          <p class="plot-title">On-Axis Frequency Response (20 Hz – 20 kHz)</p>
          ${hIdx !== null ? html`<span class="fr-readout" data-testid="speaker-card-fr-readout">${formatHz(freqs[hIdx]!)}: ${hRel >= 0 ? '+' : ''}${hRel.toFixed(1)} dB</span>` : nothing}
        </div>
        <svg
          class="fr-svg"
          viewBox="0 0 280 140"
          role="img"
          aria-label="On-axis frequency response plot"
          @pointermove=${(ev: PointerEvent) => this.handleFrPointerMove(ev, summary)}
          @pointerleave=${() => {
            this.hoveredFrIndex = null;
          }}
        >
          ${svg`
            <rect x="${FR_X0}" y="${FR_Y0}" width="${FR_W}" height="${FR_H}" fill="none" stroke="currentColor" stroke-opacity="0.22" />
            <line x1="${FR_X0}" y1="${FR_Y0 + FR_H / 2}" x2="${FR_X0 + FR_W}" y2="${FR_Y0 + FR_H / 2}" stroke="currentColor" stroke-opacity="0.16" stroke-dasharray="3 3" />
            <text x="${FR_X0 - 4}" y="${FR_Y0 + 3}" text-anchor="end" font-size="8" fill="currentColor" fill-opacity="0.72">0 dB</text>
            <text x="${FR_X0 - 4}" y="${FR_Y0 + FR_H / 2 + 3}" text-anchor="end" font-size="8" fill="currentColor" fill-opacity="0.72">-15</text>
            <text x="${FR_X0 - 4}" y="${FR_Y0 + FR_H + 2}" text-anchor="end" font-size="8" fill="currentColor" fill-opacity="0.72">-30</text>
            ${FR_TICKS.map((t, i) => {
              const x = freqToX(t.hz);
              return svg`<line x1="${x.toFixed(1)}" y1="${FR_Y0}" x2="${x.toFixed(1)}" y2="${FR_Y0 + FR_H}" stroke="currentColor" stroke-opacity="0.11" /><text x="${x.toFixed(1)}" y="${FR_Y0 + FR_H + 13}" text-anchor="${i === FR_TICKS.length - 1 ? 'end' : 'middle'}" font-size="8" fill="currentColor" fill-opacity="0.72">${t.label}</text>`;
            })}
            ${frPoints ? svg`<polyline points="${frPoints}" fill="none" stroke="var(--_sbus-accent-bright)" stroke-width="2" />` : ''}
            ${hIdx !== null ? svg`<line x1="${hx.toFixed(1)}" y1="${FR_Y0}" x2="${hx.toFixed(1)}" y2="${FR_Y0 + FR_H}" stroke="var(--_sbus-accent-bright)" stroke-opacity="0.55" stroke-dasharray="2 2" /><circle cx="${hx.toFixed(1)}" cy="${hy.toFixed(1)}" r="3.2" fill="var(--_sbus-accent-bright)" />` : ''}
          `}
        </svg>
      </div>
    `;
  }

  private renderPolarPlot(summary: AcousticProfileSummary) {
    const selectedFreq = this.selectedPolarFreqHz ?? defaultPolarFreq(summary);
    const hCurve =
      summary.horizontalPolar.find((c) => c.frequencyHz === selectedFreq) ??
      summary.horizontalPolar[0];
    const vCurve =
      summary.verticalPolar.find((c) => c.frequencyHz === (hCurve?.frequencyHz ?? selectedFreq)) ??
      summary.verticalPolar[0];

    return html`
      <div class="plot-box">
        <div class="plot-header">
          <p class="plot-title">Polar Directivity</p>
          <select
            aria-label="Polar Directivity Frequency"
            data-testid="speaker-card-polar-freq-select"
            .value=${String(hCurve?.frequencyHz ?? '')}
            @change=${(ev: Event) => {
              this.selectedPolarFreqHz = Number((ev.target as HTMLSelectElement).value);
            }}
          >
            ${summary.horizontalPolar.map((c) => html`<option value=${String(c.frequencyHz)} ?selected=${c.frequencyHz === hCurve?.frequencyHz}>${formatHz(c.frequencyHz)}</option>`)}
          </select>
        </div>
        <div class="polar-legend">
          <span class="legend-item"
            ><span class="legend-swatch legend-swatch-h" aria-hidden="true"></span>Horizontal
            (solid)</span
          >
          <span class="legend-item"
            ><span class="legend-swatch legend-swatch-v" aria-hidden="true"></span>Vertical
            (dashed)</span
          >
        </div>
        <svg
          viewBox="0 0 176 164"
          role="img"
          aria-label="Horizontal and vertical polar directivity plot"
        >
          ${svg`
            <circle cx="88" cy="82" r="58" fill="none" stroke="currentColor" stroke-opacity="0.22" />
            <circle cx="88" cy="82" r="29" fill="none" stroke="currentColor" stroke-opacity="0.16" stroke-dasharray="2 2" />
            <line x1="88" y1="24" x2="88" y2="140" stroke="currentColor" stroke-opacity="0.15" />
            <line x1="30" y1="82" x2="146" y2="82" stroke="currentColor" stroke-opacity="0.15" />
            <text x="88" y="16" text-anchor="middle" font-size="8" fill="currentColor" fill-opacity="0.72">0°</text>
            <text x="152" y="85" text-anchor="start" font-size="8" fill="currentColor" fill-opacity="0.72">90°</text>
            <text x="88" y="154" text-anchor="middle" font-size="8" fill="currentColor" fill-opacity="0.72">180°</text>
            <text x="24" y="85" text-anchor="end" font-size="8" fill="currentColor" fill-opacity="0.72">-90°</text>
            <text x="111" y="108" text-anchor="start" font-size="7" fill="currentColor" fill-opacity="0.65">-12 dB</text>
            ${hCurve ? svg`<polygon points="${buildPolarPolygon(hCurve)}" fill="var(--_sbus-accent-bright)" fill-opacity="0.18" stroke="var(--_sbus-accent-bright)" stroke-width="1.8" />` : ''}
            ${vCurve ? svg`<polygon points="${buildPolarPolygon(vCurve)}" fill="none" stroke="var(--_sbus-warning)" stroke-width="1.6" stroke-dasharray="4 3" />` : ''}
          `}
        </svg>
      </div>
    `;
  }

  protected override render() {
    const mc = this.effectiveModelContext;
    const rejected = this.originRejected ?? this.embedCtrl?.originRejected ?? null;
    const initErr = this.initError ?? this.embedCtrl?.initError ?? null;
    const summary = this.activeSummary;

    if (rejected || initErr) {
      const msg = rejected ? `Host origin rejected: ${rejected}` : initErr!;
      return html`<div class="card" data-testid="speaker-card-view">
        <div class="status-msg error" role="alert" data-testid="speaker-card-error">${msg}</div>
      </div>`;
    }
    if (!mc) {
      return html`<div class="card" data-testid="speaker-card-view">
        <div class="empty-state" data-testid="speaker-card-empty">
          Waiting for StageManifest speaker model context…
        </div>
      </div>`;
    }

    return html`
      <div
        class="card"
        data-testid="speaker-card-view"
        data-theme=${this.embedCtrl?.theme ?? this.theme}
      >
        <div class="header">
          <div class="title-block">
            <div class="title-row">
              <h2 class="model-name">${mc.modelName}</h2>
              ${summary ? html`<span class="sbus-badge">${humanizeToken(summary.category)}</span><span class="sbus-badge">${humanizeToken(summary.symmetry)}</span>` : nothing}
            </div>
            ${mc.manufacturer || summary?.manufacturer ? html`<div class="manufacturer">${mc.manufacturer || summary?.manufacturer}</div>` : nothing}
          </div>
          ${mc.canApplySpecs ? html`<div class="header-actions"><button type="button" class="sbus-btn sbus-btn-primary" data-testid="btn-apply-model-specs" ?disabled=${this.applyingSpecs || !summary} @click=${() => void this.handleApplySpecs()}>${this.applyingSpecs ? 'Applying…' : 'Apply Specs to Model'}</button></div>` : nothing}
        </div>
        ${
          this.sources.length > 1 || this.parsedBoxes.length > 1
            ? html` <div class="controls-row">
                ${
                  this.sources.length > 1
                    ? html` <label class="control-field"
                        ><span>Source</span>
                        <select
                          data-testid="speaker-card-source-select"
                          .value=${this.selectedSourceKey}
                          @change=${(ev: Event) => {
                            const next = this.sources.find(
                              (s) => s.key === (ev.target as HTMLSelectElement).value,
                            );
                            if (next) {
                              this.selectedSourceKey = next.key;
                              this.applyStatus = null;
                              void this.loadSource(next);
                            }
                          }}
                        >
                          ${this.sources.map((src) => html`<option value=${src.key} ?selected=${src.key === this.selectedSourceKey}>${src.label}</option>`)}
                        </select>
                      </label>`
                    : nothing
                }
                ${
                  this.parsedBoxes.length > 1
                    ? html` <label class="control-field"
                        ><span>GLL BoxType</span>
                        <select
                          data-testid="speaker-card-boxtype-select"
                          .value=${String(this.selectedBoxIndex)}
                          @change=${(ev: Event) => {
                            const idx = Number((ev.target as HTMLSelectElement).value);
                            if (idx >= 0 && idx < this.parsedBoxes.length) {
                              this.selectedBoxIndex = idx;
                              this.hoveredFrIndex = null;
                              const nextSummary = this.activeSummary;
                              if (
                                nextSummary &&
                                !nextSummary.horizontalPolar.some(
                                  (c) => c.frequencyHz === this.selectedPolarFreqHz,
                                )
                              ) {
                                this.selectedPolarFreqHz = defaultPolarFreq(nextSummary);
                              }
                            }
                          }}
                        >
                          ${this.parsedBoxes.map((box, idx) => html`<option value=${String(idx)} ?selected=${idx === this.selectedBoxIndex}>${box.name}</option>`)}
                        </select>
                      </label>`
                    : nothing
                }
              </div>`
            : nothing
        }
        ${this.applyStatus ? html`<div class="status-msg ${this.applyStatus.tone}" role=${this.applyStatus.tone === 'error' ? 'alert' : 'status'} data-testid="speaker-card-apply-status">${this.applyStatus.text}</div>` : nothing}
        ${
          this.loading
            ? html`<div class="empty-state" role="status">Loading loudspeaker acoustic data…</div>`
            : this.loadError
              ? html`<div class="status-msg error" role="alert" data-testid="speaker-card-error">
                  Unable to load acoustic data: ${this.loadError}
                </div>`
              : this.sources.length === 0 || !summary
                ? html`<div class="empty-state" data-testid="speaker-card-empty">
                    No .gll, .wss-speaker.json, or built-in WSS speaker mapped to this model.
                  </div>`
                : html`
                    <div class="metrics-row">
                      <span class="sbus-badge">Max SPL: ${summary.maxContinuousSpl1mDb} dB</span>
                      <span class="sbus-badge">Sens: ${summary.sensitivity1W1mDbSpl} dB</span>
                      <span class="sbus-badge"
                        >Coverage: ${summary.nominalDispersionDeg.horizontal}° ×
                        ${summary.nominalDispersionDeg.vertical}°</span
                      >
                      <span class="sbus-badge"
                        >${summary.passbandHz.low3dB}–${summary.passbandHz.high3dB} Hz</span
                      >
                      <span class="sbus-badge"
                        >${summary.dimensionsMeters.width.toFixed(2)} ×
                        ${summary.dimensionsMeters.height.toFixed(2)} ×
                        ${summary.dimensionsMeters.depth.toFixed(2)} m</span
                      >
                    </div>
                    <div class="plots-grid">
                      ${this.renderFrPlot(summary)}${this.renderPolarPlot(summary)}
                    </div>
                  `
        }
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wss-speaker-card-view': WssSpeakerCardView;
  }
}
