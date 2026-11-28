/**
 * Live coaching feedback: rule engine over joint angles + AE anomaly score.
 * Rules carry a cooldown so a single cue is not repeated every frame.
 */
import type { ExerciseDef, FeedbackRule } from "./exercises";

export interface Cue {
  id: string;
  message: string;
  severity: "warn" | "info";
  tMs: number;
}

const COOLDOWN_MS = 4000;

export class FeedbackEngine {
  private lastFired: Record<string, number> = {};
  private active: Array<{ rule: FeedbackRule; tMs: number }> = [];
  onCue?: (cue: Cue) => void;

  constructor(private ex: ExerciseDef) {}

  setExercise(ex: ExerciseDef) {
    this.ex = ex;
    this.active = [];
  }

  update(angles: Record<string, number>, tMs: number): Cue[] {
    const fired: Cue[] = [];
    for (const rule of this.ex.feedback) {
      const v = angles[rule.angle];
      if (v === undefined) continue;
      const hit = rule.op === ">" ? v > rule.value : v < rule.value;
      if (hit && tMs - (this.lastFired[rule.message] ?? -1e9) > COOLDOWN_MS) {
        this.lastFired[rule.message] = tMs;
        const cue: Cue = { id: rule.message, message: rule.message, severity: rule.severity, tMs };
        fired.push(cue);
      }
    }
    this.active = this.active.filter((a) => tMs - a.tMs < 6000);
    for (const r of fired) {
      this.active.push({ rule: this.ex.feedback.find((f) => f.message === r.message)!, tMs: r.tMs });
    }
    return fired;
  }

  get activeCues(): Cue[] {
    return this.active
      .map((a) => ({ id: a.rule.message, message: a.rule.message, severity: a.rule.severity, tMs: a.tMs }))
      .sort((a, b) => b.tMs - a.tMs);
  }
}

/** Convert AE reconstruction error into a 0-100 "form score". */
export function formScore(reconErr: number, threshold: number): number {
  if (threshold <= 0) return 100;
  const ratio = reconErr / threshold; // 0 = perfectly expert-like
  const score = 100 * Math.exp(-1.1 * Math.max(0, ratio - 0.55) * 3);
  return Math.round(Math.min(100, Math.max(0, score)));
}
