/**
 * Source adapters: raw pose detector output -> canonical 17-joint frame.
 *
 * Canonical frame (see shared/features-spec.json): metres, origin at
 * spine_base, x = subject right, y = up, z = away from camera.
 * MediaPipe world landmarks are y-down, so we flip y statically; the
 * per-frame auto-orientation in features.ts enforces the rest.
 */
import { JOINTS } from "./spec";

export type Vec3 = [number, number, number];
export type CanonicalFrame = Float64Array; // length = JOINTS.length * 3

export interface Landmark {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export function mediapipeToCanonical(world: Landmark[]): CanonicalFrame {
  const flip = { x: 1, y: -1, z: 1 };
  const p: Record<string, Vec3> = {};

  const raw = (name: string): Vec3 => {
    const idx = MP_RAW[name];
    const lm = world[idx] ?? { x: 0, y: 0, z: 0 };
    return [lm.x * flip.x, lm.y * flip.y, lm.z * flip.z];
  };
  const mid = (a: Vec3, b: Vec3): Vec3 => [
    (a[0] + b[0]) / 2,
    (a[1] + b[1]) / 2,
    (a[2] + b[2]) / 2,
  ];
  const lerp = (a: Vec3, b: Vec3, t: number): Vec3 => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];

  const hip_l = raw("hip_l");
  const hip_r = raw("hip_r");
  const shoulder_l = raw("shoulder_l");
  const shoulder_r = raw("shoulder_r");
  const head = raw("head");
  const spine_base = mid(hip_l, hip_r);
  const spine_shoulder = mid(shoulder_l, shoulder_r);
  const spine_mid = lerp(spine_base, spine_shoulder, 0.5);
  const neck = lerp(spine_shoulder, head, 0.3);

  const map: Record<string, Vec3> = {
    head,
    neck,
    spine_shoulder,
    spine_mid,
    spine_base,
    shoulder_l,
    shoulder_r,
    elbow_l: raw("elbow_l"),
    elbow_r: raw("elbow_r"),
    wrist_l: raw("wrist_l"),
    wrist_r: raw("wrist_r"),
    hip_l,
    hip_r,
    knee_l: raw("knee_l"),
    knee_r: raw("knee_r"),
    ankle_l: raw("ankle_l"),
    ankle_r: raw("ankle_r"),
  };

  const out = new Float64Array(JOINTS.length * 3);
  JOINTS.forEach((name, i) => {
    const v = map[name];
    out[i * 3] = v[0];
    out[i * 3 + 1] = v[1];
    out[i * 3 + 2] = v[2];
  });
  return out;
}

const MP_RAW: Record<string, number> = {
  head: 0, // nose
  shoulder_l: 11,
  shoulder_r: 12,
  elbow_l: 13,
  elbow_r: 14,
  wrist_l: 15,
  wrist_r: 16,
  hip_l: 23,
  hip_r: 24,
  knee_l: 25,
  knee_r: 26,
  ankle_l: 27,
  ankle_r: 28,
};

/** Skeleton connection pairs (canonical names) for overlay drawing. */
export const SKELETON_EDGES: Array<[number, number]> = (
  [
    ["head", "neck"],
    ["neck", "spine_shoulder"],
    ["spine_shoulder", "spine_mid"],
    ["spine_mid", "spine_base"],
    ["spine_shoulder", "shoulder_l"],
    ["spine_shoulder", "shoulder_r"],
    ["shoulder_l", "elbow_l"],
    ["elbow_l", "wrist_l"],
    ["shoulder_r", "elbow_r"],
    ["elbow_r", "wrist_r"],
    ["spine_base", "hip_l"],
    ["spine_base", "hip_r"],
    ["hip_l", "knee_l"],
    ["knee_l", "ankle_l"],
    ["hip_r", "knee_r"],
    ["knee_r", "ankle_r"],
  ] as Array<[string, string]>
).map(([a, b]) => [JOINTS.indexOf(a), JOINTS.indexOf(b)]);
