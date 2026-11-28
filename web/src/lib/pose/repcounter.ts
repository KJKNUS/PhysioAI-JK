/**
 * Adaptive repetition counter.
 *
 * Hysteresis state machine over the exercise's primary angle signal:
 *   down -> up when signal > lo + 0.7 * (hi - lo)
 *   up   -> down (count 1 rep) when signal < lo + 0.25 * (hi - lo)
 * where lo/hi adapt to the user's own range (EMA) starting from the
 * exercise's dataset-derived expected range. A minimum cycle time rejects
 * tracking noise.
 */
import type { ExerciseDef } from "./exercises";

const MIN_CYCLE_MS = 700;
const EMA = 0.04;

export class RepCounter {
  private lo: number;
  private hi: number;
  private state: "down" | "up" = "down";
  private lastTransition = 0;
  private inRepSince = 0;
  reps = 0;
  /** Signal history for the UI sparkline (last ~10s). */
  history: Array<{ t: number; v: number }> = [];

  constructor(private ex: ExerciseDef) {
    this.lo = ex.repRange[0];
    this.hi = ex.repRange[1];
  }

  reset() {
    this.reps = 0;
    this.state = "down";
    this.history = [];
    this.lo = this.ex.repRange[0];
    this.hi = this.ex.repRange[1];
  }

  update(signalDeg: number, tMs: number): { counted: boolean; phase: "up" | "down" } {
    this.history.push({ t: tMs, v: signalDeg });
    if (this.history.length > 600) this.history.splice(0, this.history.length - 600);

    // adaptive range with clamped drift around the expected dataset range
    const [expLo, expHi] = this.ex.repRange;
    this.lo = Math.min(
      expLo + (expHi - expLo) * 0.25,
      Math.max(expLo - 10, this.lo + EMA * (signalDeg - this.lo)),
    );
    this.hi = Math.max(
      expLo + (expHi - expLo) * 0.6,
      Math.min(expHi + 10, this.hi + EMA * (signalDeg - this.hi)),
    );

    const upThr = this.lo + 0.7 * (this.hi - this.lo);
    const downThr = this.lo + 0.25 * (this.hi - this.lo);

    let counted = false;
    if (this.state === "down" && signalDeg > upThr) {
      this.state = "up";
      this.lastTransition = tMs;
      this.inRepSince = tMs;
    } else if (this.state === "up" && signalDeg < downThr) {
      this.state = "down";
      this.lastTransition = tMs;
      if (tMs - this.inRepSince > MIN_CYCLE_MS) {
        this.reps += 1;
        counted = true;
      }
    }
    return { counted, phase: this.state };
  }

  get thresholds() {
    return {
      up: this.lo + 0.7 * (this.hi - this.lo),
      down: this.lo + 0.25 * (this.hi - this.lo),
      range: [this.lo, this.hi] as [number, number],
    };
  }
}
