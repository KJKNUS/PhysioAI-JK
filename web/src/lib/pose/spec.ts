import specJson from "@/lib/generated/features-spec.json";

export interface FeaturesSpec {
  version: number;
  joints: string[];
  source_maps: { kinect25: Record<string, number>; mediapipe33: Record<string, number> };
  derived_joints_mediapipe: Record<string, [string, string, string, number?] | [string, string, string]>;
  mediapipe_axis_flip: { x: number; y: number; z: number };
  angles: Array<{ name: string; triplet?: [string, string, string]; plane?: string; segment?: [string, string]; reference?: [string, string] }>;
  normalization: { center_joint: string; scale_segment: [string, string]; angle_scale: number };
  feature_order: { n_angles: number; n_coords: number; dim: number };
}

export const SPEC = specJson as unknown as FeaturesSpec;
export const JOINTS = SPEC.joints;
export const JOINT_IDX: Record<string, number> = Object.fromEntries(
  JOINTS.map((j, i) => [j, i]),
);
export const N_ANGLES = SPEC.angles.length;
export const FEATURE_DIM = SPEC.feature_order.dim;
export const ANGLE_NAMES = SPEC.angles.map((a) => a.name);

/** Human-readable angle metadata for the UI (gauges, feedback). */
export const ANGLE_LABELS: Record<string, string> = {
  elbow_l: "Left elbow",
  elbow_r: "Right elbow",
  shoulder_elev_l: "Left shoulder elevation",
  shoulder_elev_r: "Right shoulder elevation",
  hip_l: "Left hip",
  hip_r: "Right hip",
  knee_l: "Left knee",
  knee_r: "Right knee",
  trunk_flex_sagittal: "Trunk flexion",
  trunk_lean_frontal: "Trunk lateral lean",
  neck_flex: "Neck flexion",
  shoulder_tilt: "Shoulder tilt",
  pelvis_tilt: "Pelvis tilt",
  hip_abd_l: "Left hip abduction",
  hip_abd_r: "Right hip abduction",
};
