/**
 * Feature extraction - TypeScript mirror of training/src/physio/features.py.
 * Both implementations are validated against shared/golden.json (see /debug).
 *
 * Output vector layout (FEATURE_DIM = 66):
 *   [0..14]   15 joint angles in degrees / 180
 *   [15..65]  17 canonical joints x 3, centred on spine_base, scaled by
 *             torso length (spine_base -> neck)
 */
import { SPEC, JOINTS, JOINT_IDX, N_ANGLES } from "./spec";
import type { CanonicalFrame } from "./sources";

const NORM = SPEC.normalization;

function angleAt(j: CanonicalFrame, a: number, b: number, c: number): number {
  const v1x = j[a * 3] - j[b * 3], v1y = j[a * 3 + 1] - j[b * 3 + 1], v1z = j[a * 3 + 2] - j[b * 3 + 2];
  const v2x = j[c * 3] - j[b * 3], v2y = j[c * 3 + 1] - j[b * 3 + 1], v2z = j[c * 3 + 2] - j[b * 3 + 2];
  const n1 = Math.hypot(v1x, v1y, v1z);
  const n2 = Math.hypot(v2x, v2y, v2z);
  const cos = Math.min(1, Math.max(-1, (v1x * v2x + v1y * v2y + v1z * v2z) / Math.max(n1 * n2, 1e-8)));
  return (Math.acos(cos) * 180) / Math.PI;
}

/** Angle of projected segment vs a reference direction, unsigned degrees. */
function projectAngle(
  vx: number, vy: number, _vz: number,
  plane: string,
  ref?: [number, number],
): number {
  let px: number, py: number, rx: number, ry: number;
  if (plane === "sagittal_vs_vertical") {
    px = vy; py = _vz; rx = 1; ry = 0; // (y,z) plane, up = +y
  } else if (plane === "sagittal_vs_segment") {
    px = vy; py = _vz; [rx, ry] = ref!; // (y,z) plane
  } else if (plane === "frontal_vs_vertical") {
    px = vx; py = vy; rx = 0; ry = 1; // (x,y) plane, up = +y
  } else if (plane === "frontal_vs_vertical_down") {
    px = vx; py = vy; rx = 0; ry = -1;
  } else if (plane === "frontal_vs_horizontal") {
    px = vx; py = vy; rx = 1; ry = 0;
  } else {
    throw new Error(`unknown plane ${plane}`);
  }
  const n1 = Math.hypot(px, py);
  const n2 = Math.hypot(rx, ry);
  const cos = Math.min(1, Math.max(-1, (px * rx + py * ry) / Math.max(n1 * n2, 1e-8)));
  return (Math.acos(cos) * 180) / Math.PI;
}

/**
 * Enforce frame orientation per spec: head above hips (y up), right shoulder
 * right of left shoulder (x = subject right). Makes coordinate features
 * consistent across Kinect training data and MediaPipe inference.
 */
export function autoOrient(j: CanonicalFrame): CanonicalFrame {
  const out = Float64Array.from(j);
  const ji = JOINT_IDX;
  if (out[ji.head * 3 + 1] < out[ji.spine_base * 3 + 1]) {
    for (let i = 0; i < JOINTS.length; i++) out[i * 3 + 1] *= -1;
  }
  if (out[ji.shoulder_r * 3] < out[ji.shoulder_l * 3]) {
    for (let i = 0; i < JOINTS.length; i++) out[i * 3] *= -1;
  }
  return out;
}

export function computeFeatures(raw: CanonicalFrame): Float64Array {
  const j = autoOrient(raw);
  const out = new Float64Array(SPEC.feature_order.dim);

  SPEC.angles.forEach((a, k) => {
    let deg: number;
    if (a.triplet) {
      deg = angleAt(j, JOINT_IDX[a.triplet[0]], JOINT_IDX[a.triplet[1]], JOINT_IDX[a.triplet[2]]);
    } else {
      const [p, q] = a.segment!;
      const pi = JOINT_IDX[p], qi = JOINT_IDX[q];
      const vx = j[qi * 3] - j[pi * 3];
      const vy = j[qi * 3 + 1] - j[pi * 3 + 1];
      const vz = j[qi * 3 + 2] - j[pi * 3 + 2];
      let ref: [number, number] | undefined;
      if (a.reference) {
        const [rp, rq] = a.reference;
        const ri = JOINT_IDX[rp], rj = JOINT_IDX[rq];
        ref = [j[rj * 3 + 1] - j[ri * 3 + 1], j[rj * 3 + 2] - j[ri * 3 + 2]];
      }
      deg = projectAngle(vx, vy, vz, a.plane!, ref);
    }
    out[k] = deg / NORM.angle_scale;
  });

  const ci = JOINT_IDX[NORM.center_joint];
  const cx = j[ci * 3], cy = j[ci * 3 + 1], cz = j[ci * 3 + 2];
  const [s0n, s1n] = NORM.scale_segment;
  const s0 = JOINT_IDX[s0n], s1 = JOINT_IDX[s1n];
  const torso = Math.max(
    Math.hypot(j[s1 * 3] - j[s0 * 3], j[s1 * 3 + 1] - j[s0 * 3 + 1], j[s1 * 3 + 2] - j[s0 * 3 + 2]),
    1e-6,
  );
  JOINTS.forEach((name, n) => {
    const i = JOINT_IDX[name];
    out[N_ANGLES + n * 3] = (j[i * 3] - cx) / torso;
    out[N_ANGLES + n * 3 + 1] = (j[i * 3 + 1] - cy) / torso;
    out[N_ANGLES + n * 3 + 2] = (j[i * 3 + 2] - cz) / torso;
  });
  return out;
}

/** Degrees for UI display from a feature vector (angle block only). */
export function featuresToDegrees(f: Float64Array): Record<string, number> {
  const out: Record<string, number> = {};
  SPEC.angles.forEach((a, k) => (out[a.name] = f[k] * NORM.angle_scale));
  return out;
}
