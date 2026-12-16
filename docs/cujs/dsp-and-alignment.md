<!-- Generated from co-located CUJ specs in docs/scripts/ via `npm run docs:cujs:render`. Do not edit by hand. -->

# DSP Processor Groups, Virtual Microphones & Auto Time-Alignment

Verifies DSP group crossovers, 8-band Parametric EQ limits, Magnitude spans, last-group delete guard, Virtual Mic same-group alignment guard, before/after Phase alignment, Arrivals stem plots, Group Delay, and predicted .FRD export.

- **Back to index:** [CUJ Index](README.md)
- **Executable spec:** [`docs/scripts/cuj-dsp-and-alignment.ts`](../../docs/scripts/cuj-dsp-and-alignment.ts)
- **Coverage:** 2 journeys · 8 Retina screenshots

---

## CUJ-5 — DSP Processor Group Crossovers, 8-Band Parametric EQ, Magnitude Spans & Last-Group Guard (/?preset=club-cardioid-pa)

1. Select Main PA DSP group, configure LR24 HPF (90 Hz) and 3 Parametric EQ bands (peaking, high-shelf, notch) with on-chart EQ1–EQ3 handles.
2. Compare Magnitude spans (auto-30 vs. auto-80) and add bands up to the 8-band cap verifying btn-add-eq-band disables at 8.
3. Add a secondary DSP group, then delete groups down to the last remaining group verifying the Delete button disables.

![DSP Group Inspector with LR24 HPF, 3 EQ bands, and on-chart EQ handles](images/cuj05-dsp-crossover-3band-eq.png)

![8-band EQ cap reached with auto-80 Magnitude span](images/cuj05-dsp-8band-cap-auto80.png)

![Added secondary DSP group and verified delete guard on final group](images/cuj05-dsp-add-and-delete-guard.png)

---

## CUJ-6 — Virtual Microphone Inspection, Same-Group Guard, Auto Time-Alignment, Arrivals/Group Delay & .FRD Export (/?preset=theater-raked-balcony & /?preset=festival-endfire-delays)

1. In Raked Auditorium, select mic-balcony and set Reference = Target = grp-proscenium verifying the same-group guidance message and hidden Apply button.
2. Set Reference = grp-proscenium and Target = grp-balcony-fills, capturing Phase (°) before and after one-click Auto Time-Alignment.
3. Switch to Outdoor Festival, inspect mic-rear Arrivals stem plot (direct + ground-reflection taps) and Group Delay tab, align grp-delays, and verify exported .FRD content.

![Auto Time-Alignment same-group guidance state with Apply hidden](images/cuj06-align-same-group-guard.png)

![Upper Balcony Virtual Mic Phase (°) before auto-alignment](images/cuj06-balcony-phase-before.png)

![Upper Balcony Virtual Mic Phase (°) after one-click Auto Time-Alignment](images/cuj06-balcony-phase-after.png)

![Festival delay-ring Arrivals stem plot showing direct and ground-reflection taps](images/cuj06-festival-arrivals-stems.png)

![Festival Group Delay plot and verified .FRD export](images/cuj06-festival-group-delay-frd.png)
