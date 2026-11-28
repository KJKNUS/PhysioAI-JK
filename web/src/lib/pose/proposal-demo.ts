import { EXERCISE_BY_ID } from "./exercises";
import { RepCounter } from "./repcounter";
import type { FramePose } from "./pose-camera";

export const DEMO_EXERCISE = EXERCISE_BY_ID.double_arm_elevation_center;

// Require the joints used by this exercise to be visible and inside the image.
export function hasDemoTracking(pose: FramePose): boolean {
  return [0, 11, 12, 13, 14, 15, 16, 23, 24].every((i) => {
    const p = pose.image[i];
    const w = pose.world[i];
    return p && w && [p.x, p.y, w.x, w.y, w.z].every(Number.isFinite)
      && (p.visibility ?? 0) >= 0.6
      && p.x > 0.02 && p.x < 0.98 && p.y > 0.02 && p.y < 0.98;
  });
}

/** Reuse the adaptive counter, but require a visible resting pose after a gap. */
export class DemoCounter {
  private counter = new RepCounter(DEMO_EXERCISE);
  private armed = false;
  private previousTime: number | null = null;
  reps = 0;

  interrupt() {
    this.counter = new RepCounter(DEMO_EXERCISE);
    this.armed = false;
    this.previousTime = null;
  }

  reset() {
    this.reps = 0;
    this.interrupt();
  }

  update(left: number, right: number, timestamp: number) {
    if (![left, right, timestamp].every(Number.isFinite)) {
      this.interrupt();
      return { reps: this.reps, instruction: "Waiting for reliable tracking" };
    }
    if (this.previousTime !== null && timestamp - this.previousTime > 500) this.interrupt();
    this.previousTime = timestamp;
    if (!this.armed) {
      this.armed = left < 45 && right < 45;
      return { reps: this.reps, instruction: this.armed ? "Raise both arms slowly" : "Lower both arms to begin" };
    }
    // Both arms must rise; both must return before the shared counter can count.
    const signal = Math.min(left, right);
    const safeSignal = signal < this.counter.thresholds.down
      && Math.max(left, right) >= this.counter.thresholds.down
      ? this.counter.thresholds.down : signal;
    const result = this.counter.update(safeSignal, timestamp);
    if (result.counted) this.reps += 1;
    return {
      reps: this.reps,
      instruction: result.counted ? "Repetition complete" : result.phase === "up" ? "Lower both arms slowly" : "Raise both arms slowly",
    };
  }
}
