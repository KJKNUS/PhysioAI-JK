/**
 * Exercise catalog. `id` values match the trained model's class labels.
 * Angles reference spec angle names; thresholds derive from the KIMORE
 * kinematic profiling (see training reports / project report).
 */
export interface FeedbackRule {
  angle: string;
  op: ">" | "<";
  value: number;
  message: string;
  severity: "warn" | "info";
}

export interface ExerciseDef {
  id: string;
  name: string;
  short: string;
  description: string;
  cues: string[];
  repSignal: string; // angle name driving the rep counter
  repRange: [number, number]; // expected min/max of the signal over a full rep
  feedback: FeedbackRule[];
  source: "dataset" | "extra";
}

export const EXERCISES: ExerciseDef[] = [
  {
    id: "double_arm_elevation_center",
    name: "Double Arm Elevation",
    short: "Raise both arms overhead",
    description:
      "Standing tall, elevate both arms laterally from your sides to fully overhead, keeping elbows straight. KIMORE Es1. Dataset profile: both shoulders travel 28°-160° elevation with near-straight elbows.",
    cues: ["Keep elbows straight", "Reach tall, don't shrug", "Slow controlled descent"],
    repSignal: "shoulder_elev_r",
    repRange: [20, 165],
    feedback: [
      { angle: "trunk_lean_frontal", op: ">", value: 12, message: "Keep your trunk upright - avoid leaning sideways", severity: "warn" },
      { angle: "trunk_flex_sagittal", op: ">", value: 25, message: "Avoid arching forward - stay tall through the spine", severity: "warn" },
      { angle: "shoulder_tilt", op: ">", value: 20, message: "Raise both arms evenly", severity: "info" },
    ],
    source: "dataset",
  },
  {
    id: "trunk_lean_reach_left",
    name: "Trunk Lateral Lean (Left)",
    short: "Bend trunk to the left, arm overhead",
    description:
      "Reach one arm overhead and bend the trunk sideways to the left, then return. KIMORE Es2 (left side). Dataset profile: single-shoulder elevation up to ~174° with trunk lateral lean up to ~24°.",
    cues: ["Reach long over the head", "Bend in the frontal plane", "Equal weight on both feet"],
    repSignal: "trunk_lean_frontal",
    repRange: [2, 22],
    feedback: [
      { angle: "trunk_flex_sagittal", op: ">", value: 20, message: "Bend sideways, not forward", severity: "warn" },
      { angle: "pelvis_tilt", op: ">", value: 15, message: "Keep pelvis level - don't drop into the hip", severity: "info" },
    ],
    source: "dataset",
  },
  {
    id: "trunk_lean_reach_right",
    name: "Trunk Lateral Lean (Right)",
    short: "Bend trunk to the right, arm overhead",
    description:
      "Mirror of the left version: reach overhead and bend the trunk to the right. KIMORE Es2 (right side).",
    cues: ["Reach long over the head", "Bend in the frontal plane", "Equal weight on both feet"],
    repSignal: "trunk_lean_frontal",
    repRange: [2, 22],
    feedback: [
      { angle: "trunk_flex_sagittal", op: ">", value: 20, message: "Bend sideways, not forward", severity: "warn" },
      { angle: "pelvis_tilt", op: ">", value: 15, message: "Keep pelvis level - don't drop into the hip", severity: "info" },
    ],
    source: "dataset",
  },
  {
    id: "trunk_rotation_left",
    name: "Trunk Rotation (Left)",
    short: "Rotate trunk left, arms horizontal",
    description:
      "Hold both arms horizontal and rotate the trunk to the left around a tall spine. KIMORE Es3 (left). Dataset profile: arms held near 90° elevation while elbows swing ~30° with rotation.",
    cues: ["Rotate from the ribs", "Keep hips facing forward", "Arms stay horizontal"],
    repSignal: "elbow_r",
    repRange: [125, 175],
    feedback: [
      { angle: "trunk_flex_sagittal", op: ">", value: 20, message: "Stay tall - avoid rounding forward while rotating", severity: "warn" },
      { angle: "shoulder_elev_l", op: "<", value: 60, message: "Keep arms lifted to horizontal", severity: "info" },
    ],
    source: "dataset",
  },
  {
    id: "trunk_rotation_right",
    name: "Trunk Rotation (Right)",
    short: "Rotate trunk right, arms horizontal",
    description: "Mirror of the left version: horizontal arms, rotate trunk right. KIMORE Es3 (right).",
    cues: ["Rotate from the ribs", "Keep hips facing forward", "Arms stay horizontal"],
    repSignal: "elbow_l",
    repRange: [125, 175],
    feedback: [
      { angle: "trunk_flex_sagittal", op: ">", value: 20, message: "Stay tall - avoid rounding forward while rotating", severity: "warn" },
      { angle: "shoulder_elev_r", op: "<", value: 60, message: "Keep arms lifted to horizontal", severity: "info" },
    ],
    source: "dataset",
  },
  {
    id: "forward_push_left",
    name: "Forward Push (Left)",
    short: "Alternate forward push, left leads",
    description:
      "From hands at chest, push forward and draw back with the left arm leading while the trunk stays tall. KIMORE Es4 (left). Dataset profile: wrists travel ~0.2 torso-lengths forward with elbows cycling 90°-160°.",
    cues: ["Push straight ahead", "Elbows close to ribs on return", "Avoid trunk swing"],
    repSignal: "elbow_l",
    repRange: [90, 162],
    feedback: [
      { angle: "trunk_flex_sagittal", op: ">", value: 25, message: "Less trunk lean - move the arm, not the spine", severity: "warn" },
      { angle: "trunk_lean_frontal", op: ">", value: 12, message: "Keep shoulders square to the front", severity: "info" },
    ],
    source: "dataset",
  },
  {
    id: "forward_push_right",
    name: "Forward Push (Right)",
    short: "Alternate forward push, right leads",
    description: "Mirror of the left version: right arm leads the forward push. KIMORE Es4 (right).",
    cues: ["Push straight ahead", "Elbows close to ribs on return", "Avoid trunk swing"],
    repSignal: "elbow_r",
    repRange: [90, 162],
    feedback: [
      { angle: "trunk_flex_sagittal", op: ">", value: 25, message: "Less trunk lean - move the arm, not the spine", severity: "warn" },
      { angle: "trunk_lean_frontal", op: ">", value: 12, message: "Keep shoulders square to the front", severity: "info" },
    ],
    source: "dataset",
  },
  {
    id: "squat_center",
    name: "Bodyweight Squat",
    short: "Squat to depth, stand tall",
    description:
      "Hip hinge into a squat with arms forward, knees tracking over feet, then stand fully. KIMORE Es5. Dataset profile: knee flexion amplitude ~80°, hip ~70°, trunk stays under ~35° flexion.",
    cues: ["Weight mid-foot", "Knees track over toes", "Chest up on the way down"],
    repSignal: "knee_r",
    repRange: [110, 175],
    feedback: [
      { angle: "trunk_flex_sagittal", op: ">", value: 40, message: "Chest up - you're leaning too far forward", severity: "warn" },
      { angle: "knee_r", op: "<", value: 85, message: "Good depth!", severity: "info" },
      { angle: "hip_abd_l", op: ">", value: 30, message: "Keep knees tracking over your feet", severity: "warn" },
    ],
    source: "dataset",
  },
  {
    id: "biceps_curl_left",
    name: "Biceps Curl (Left)",
    short: "Rule-based extra exercise",
    description:
      "Extra exercise (not in the training data) demonstrating platform extensibility: curl is counted and coached purely by joint-angle rules.",
    cues: ["Elbow pinned to your side", "Full lockout at the bottom"],
    repSignal: "elbow_l",
    repRange: [30, 170],
    feedback: [
      { angle: "trunk_lean_frontal", op: ">", value: 12, message: "Stop swinging - stay upright", severity: "warn" },
    ],
    source: "extra",
  },
  {
    id: "lateral_raise_left",
    name: "Lateral Raise (Left)",
    short: "Rule-based extra exercise",
    description:
      "Extra rule-based exercise: raise the left arm to the side to shoulder height and lower under control.",
    cues: ["Lead with the elbow", "Pause at the top"],
    repSignal: "shoulder_elev_l",
    repRange: [10, 95],
    feedback: [
      { angle: "trunk_lean_frontal", op: ">", value: 12, message: "No body English - keep the trunk still", severity: "warn" },
    ],
    source: "extra",
  },
];

export const EXERCISE_BY_ID = Object.fromEntries(EXERCISES.map((e) => [e.id, e]));
export const DATASET_EXERCISES = EXERCISES.filter((e) => e.source === "dataset");

/**
 * Raw exercise-ensemble class labels (es1_center...es5_center, from
 * model-meta/exercise_ensemble.json) to catalog ids above. KIMORE Es# order
 * matches the `EXERCISES` declaration order (Es1=double arm elevation,
 * Es2=trunk lean reach, Es3=trunk rotation, Es4=forward push, Es5=squat).
 */
export const RAW_LABEL_TO_EXERCISE_ID: Record<string, string> = {
  es1_center: "double_arm_elevation_center",
  es2_left: "trunk_lean_reach_left",
  es2_right: "trunk_lean_reach_right",
  es3_left: "trunk_rotation_left",
  es3_right: "trunk_rotation_right",
  es4_left: "forward_push_left",
  es4_right: "forward_push_right",
  es5_center: "squat_center",
};
