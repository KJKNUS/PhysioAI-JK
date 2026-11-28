/**
 * PhysioAI practice-module presentation deck (16:9, Novio lilac/indigo theme).
 * Run from web/:  node scripts/build-deck.cjs
 * Output: ../PhysioAI-Presentation.pptx
 */
const path = require("path");
const fs = require("fs");
const pptxgen = require("pptxgenjs");

const ROOT = path.resolve(__dirname, "..", "..");
const FIG = (n) => path.join(ROOT, "training", "reports", "figures", n);
const SHOTS = (n) => path.join("/tmp", "slide-assets", n);
const POST = (n) => path.join(ROOT, "web", "public", "exercises", n);

// ---------- palette (matches the app's jd_3wm-derived theme) ----------
const INK = "1E1B4B";        // indigo-950 — dark slides
const PRIMARY = "4F46E5";    // indigo-600
const VIOLET = "7C3AED";
const LILAC = "F6F5FB";      // light canvas
const CARD = "FFFFFF";
const TEXT = "27272A";
const MUTED = "71717A";
const BORDER = "E4E4E7";
const EMERALD = "059669";
const AMBER = "D97706";

const W = 13.33, H = 7.5;
const FONT = "Calibri";

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE";
pres.author = "PhysioAI Team";
pres.title = "PhysioAI — Intelligent Physiotherapy Movement Coach";

const shadow = () => ({ type: "outer", color: "1E1B4B", blur: 7, offset: 2, angle: 45, opacity: 0.13 });

function baseLight(slide, title, kicker) {
  slide.background = { color: LILAC };
  if (kicker) {
    slide.addText(kicker.toUpperCase(), {
      x: 0.55, y: 0.32, w: 9, h: 0.3, fontSize: 11, bold: true,
      color: PRIMARY, charSpacing: 3, fontFace: FONT, margin: 0,
    });
  }
  slide.addText(title, {
    x: 0.55, y: 0.58, w: 12.2, h: 0.62, fontSize: 30, bold: true,
    color: TEXT, fontFace: FONT, margin: 0,
  });
}

function card(slide, x, y, w, h, fill = CARD) {
  slide.addShape(pres.shapes.ROUNDED_RECTANGLE, {
    x, y, w, h, fill: { color: fill }, rectRadius: 0.09,
    line: { color: BORDER, width: 1 }, shadow: shadow(),
  });
}

function numDot(slide, x, y, n, color = PRIMARY, size = 0.42) {
  slide.addShape(pres.shapes.OVAL, { x, y, w: size, h: size, fill: { color } });
  slide.addText(String(n), {
    x: x - 0.06, y: y - 0.02, w: size + 0.12, h: size + 0.04, align: "center",
    valign: "middle", fontSize: size * 32, bold: true, color: "FFFFFF",
    fontFace: FONT, margin: 0,
  });
}

function stat(slide, x, y, w, value, label, color = PRIMARY, valueSize = 40) {
  slide.addText(value, {
    x, y, w, h: 0.72, fontSize: valueSize, bold: true, color,
    fontFace: FONT, align: "center", margin: 0,
  });
  slide.addText(label, {
    x, y: y + 0.68, w, h: 0.55, fontSize: 10.5, color: MUTED,
    fontFace: FONT, align: "center", margin: 0,
  });
}

// ================= 1 · TITLE =================
{
  const s = pres.addSlide();
  s.background = { color: INK };
  s.addShape(pres.shapes.OVAL, { x: 9.4, y: -2.3, w: 6.4, h: 6.4, fill: { color: PRIMARY, transparency: 82 } });
  s.addShape(pres.shapes.OVAL, { x: -1.9, y: 4.6, w: 5.4, h: 5.4, fill: { color: VIOLET, transparency: 84 } });
  s.addShape(pres.shapes.OVAL, { x: 11.9, y: 5.3, w: 2.2, h: 2.2, fill: { color: VIOLET, transparency: 70 } });
  s.addText("PhysioAI", {
    x: 0.9, y: 1.7, w: 11.5, h: 1.3, fontSize: 66, bold: true, color: "FFFFFF",
    fontFace: FONT, margin: 0,
  });
  s.addText("An Intelligent Physiotherapy Movement Coach", {
    x: 0.95, y: 3.05, w: 11.5, h: 0.6, fontSize: 24, color: "C7D2FE", fontFace: FONT, margin: 0,
  });
  s.addText("Real-time posture recognition · repetition counting · form assessment · corrective coaching — entirely on-device", {
    x: 0.95, y: 3.75, w: 10.8, h: 0.45, fontSize: 14, color: "A5B4FC", fontFace: FONT, italic: true, margin: 0,
  });
  s.addText([
    { text: "Practice Module · ", options: { color: "818CF8" } },
    { text: "Graduate Certificate in Pattern Recognition Systems", options: { color: "E0E7FF", bold: true } },
    { text: "   ·   NUS-ISS   ·   September 2026", options: { color: "818CF8" } },
  ], { x: 0.95, y: 5.9, w: 11.5, h: 0.4, fontSize: 13, fontFace: FONT, margin: 0 });
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, {
    x: 0.95, y: 5.15, w: 3.5, h: 0.52, fill: { color: PRIMARY }, rectRadius: 0.26,
  });
  s.addText("All 4 module aspects covered", {
    x: 0.95, y: 5.15, w: 3.5, h: 0.52, align: "center", valign: "middle",
    fontSize: 13, bold: true, color: "FFFFFF", fontFace: FONT, margin: 0,
  });
}

// ================= 2 · PROBLEM & OBJECTIVES =================
{
  const s = pres.addSlide();
  baseLight(s, "Why this project", "Problem & objectives");
  card(s, 0.55, 1.5, 5.6, 5.4);
  s.addText("The problem", { x: 0.9, y: 1.8, w: 4.9, h: 0.4, fontSize: 17, bold: true, color: TEXT, fontFace: FONT, margin: 0 });
  const paras = [
    "Physiotherapy home-exercise programs suffer from poor adherence and unchecked technique errors.",
    "Patients routinely perform prescribed exercises with incorrect form — reducing effectiveness and risking re-injury.",
    "Clinicians cannot supervise every repetition, and generic fitness apps neither understand rehabilitation movements nor assess quality against clinical expectations.",
  ];
  s.addText(paras.map((t, i) => ({ text: t, options: { breakLine: true, paraSpaceAfter: 12 } })), {
    x: 0.9, y: 2.3, w: 4.9, h: 4.3, fontSize: 13.5, color: TEXT, fontFace: FONT, valign: "top", margin: 0,
  });

  const objectives = [
    "Recognise 8 rehabilitation exercise variants live from a webcam",
    "Count repetitions with per-user adaptive calibration",
    "Score form by detecting deviations from expert kinematics",
    "Deliver real-time corrective coaching (visual + audio)",
    "Run fully on-device — no clinical video ever leaves the machine",
  ];
  card(s, 6.45, 1.5, 6.3, 5.4);
  s.addText("Objectives", { x: 6.8, y: 1.8, w: 5.6, h: 0.4, fontSize: 17, bold: true, color: TEXT, fontFace: FONT, margin: 0 });
  objectives.forEach((o, i) => {
    const y = 2.42 + i * 0.86;
    numDot(s, 6.85, y, i + 1, i === 4 ? VIOLET : PRIMARY);
    s.addText(o, { x: 7.45, y: y - 0.08, w: 5.05, h: 0.68, fontSize: 13.5, color: TEXT, fontFace: FONT, valign: "middle", margin: 0 });
  });
}

// ================= 3 · DATASET =================
{
  const s = pres.addSlide();
  baseLight(s, "KIMORE — a public clinical dataset", "Dataset");
  const stats = [
    ["78", "subjects", PRIMARY],
    ["2,806", "repetitions", VIOLET],
    ["8", "exercise variants", EMERALD],
    ["5", "clinical cohorts", AMBER],
  ];
  stats.forEach(([v, l, c], i) => {
    const x = 0.55 + i * 3.12;
    card(s, x, 1.45, 2.92, 1.55);
    stat(s, x, 1.68, 2.92, v, l, c, 38);
  });
  card(s, 0.55, 3.25, 7.4, 3.65);
  s.addImage({ path: FIG("fig1_dataset_composition.png"), x: 0.75, y: 3.42, w: 7.0, h: 3.3, sizing: { type: "contain", w: 7.0, h: 3.3 } });
  card(s, 8.2, 3.25, 4.55, 3.65);
  s.addText("Cohorts (labels included)", { x: 8.5, y: 3.5, w: 4, h: 0.35, fontSize: 14, bold: true, color: TEXT, fontFace: FONT, margin: 0 });
  const rows = [
    ["Control — expert", "reference kinematics for form scoring", EMERALD],
    ["Control — non-expert", "intermediate quality", PRIMARY],
    ["Stroke patients", "execution-quality supervision", VIOLET],
    ["Parkinson's patients", "execution-quality supervision", VIOLET],
    ["Low-back-pain patients", "the target rehabilitation population", VIOLET],
  ];
  rows.forEach(([a, b, c], i) => {
    const y = 4.0 + i * 0.56;
    s.addShape(pres.shapes.OVAL, { x: 8.55, y: y + 0.07, w: 0.16, h: 0.16, fill: { color: c } });
    s.addText([
      { text: a + " — ", options: { bold: true, color: TEXT } },
      { text: b, options: { color: MUTED } },
    ], { x: 8.85, y: y - 0.05, w: 3.75, h: 0.45, fontSize: 11.5, fontFace: FONT, margin: 0 });
  });
  s.addText("Capecci et al., IEEE TNSRE 2019 · segmented release from the EGCN benchmark (IJCAI 2022)", {
    x: 0.55, y: 7.02, w: 12, h: 0.3, fontSize: 10, color: MUTED, fontFace: FONT, italic: true, margin: 0,
  });
}

// ================= 4 · ARCHITECTURE =================
{
  const s = pres.addSlide();
  baseLight(s, "From pixels to coaching in six steps", "System architecture");
  const steps = [
    ["Webcam stream", "getUserMedia · ~30 fps · mirrored preview"],
    ["Pose sensing", "MediaPipe Pose Landmarker — 33 on-device 3D landmarks (WASM/GPU)"],
    ["Canonicalisation", "17-joint canonical frame · auto-orientation (y-up, subject-right)"],
    ["Feature extraction", "15 joint angles + 51 normalised coords — parity-checked vs training"],
    ["Model inference", "ONNX Runtime Web: 2×(SVM+RF+XGB) + GRU + autoencoder"],
    ["Sense-making", "EMA smoothing · adaptive rep counter · rule engine · speech cues"],
  ];
  steps.forEach(([t, d], i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const x = 0.55 + col * 4.18, y = 1.65 + row * 2.6;
    card(s, x, y, 3.94, 2.3);
    numDot(s, x + 0.3, y + 0.3, i + 1, row === 0 ? PRIMARY : VIOLET);
    s.addText(t, { x: x + 0.3, y: y + 0.85, w: 3.35, h: 0.4, fontSize: 15.5, bold: true, color: TEXT, fontFace: FONT, margin: 0 });
    s.addText(d, { x: x + 0.3, y: y + 1.28, w: 3.35, h: 0.9, fontSize: 11, color: MUTED, fontFace: FONT, margin: 0 });
  });
  s.addText("Trained in Python (scikit-learn · XGBoost · PyTorch) → exported to ONNX → served identically in the browser", {
    x: 0.55, y: 6.85, w: 12.2, h: 0.35, fontSize: 12, italic: true, color: PRIMARY, fontFace: FONT, align: "center", margin: 0,
  });
}

// ================= 5 · ASPECTS OVERVIEW =================
{
  const s = pres.addSlide();
  baseLight(s, "Module requirements — all four aspects demonstrated", "Coverage");
  const aspects = [
    ["Supervised + unsupervised", "8-class exercise ensemble · expert-vs-patient ensemble · expert-only autoencoder", "79.0% / 79.7% acc · 0.78 anomaly AUC", PRIMARY],
    ["Machine learning + deep learning", "SVM, Random Forest, XGBoost on 66 kinematic features · GRU + MLP autoencoder", "GRU 67.1% · AE AUC 0.78–0.78", VIOLET],
    ["Hybrid ML / ensemble", "Soft-voting ensembles, validation-F1 weights, identical logic in Python and browser", "Ensemble ≥ every base learner", EMERALD],
    ["Intelligent sensing / sense-making", "Live 3D pose sensing · canonical features · adaptive rep counting · cue engine", "Python↔TS parity 1.2e-6 · ~30 fps", AMBER],
  ];
  aspects.forEach(([t, d, r, c], i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const x = 0.55 + col * 6.25, y = 1.6 + row * 2.62;
    card(s, x, y, 6.0, 2.35);
    numDot(s, x + 0.3, y + 0.3, i + 1, c);
    s.addText(t, { x: x + 0.92, y: y + 0.26, w: 4.9, h: 0.5, fontSize: 15.5, bold: true, color: TEXT, fontFace: FONT, margin: 0 });
    s.addText(d, { x: x + 0.3, y: y + 0.95, w: 5.4, h: 0.75, fontSize: 11.5, color: MUTED, fontFace: FONT, margin: 0 });
    s.addText(r, { x: x + 0.3, y: y + 1.78, w: 5.4, h: 0.4, fontSize: 12.5, bold: true, color: c, fontFace: FONT, margin: 0 });
  });
}

// ================= 6 · ASPECT 1a SUPERVISED =================
{
  const s = pres.addSlide();
  baseLight(s, "Supervised learning on clinical labels", "Aspect 1 · supervised");
  card(s, 0.55, 1.5, 4.5, 5.3);
  s.addText("Exercise recognition", { x: 0.85, y: 1.75, w: 4, h: 0.35, fontSize: 14, bold: true, color: TEXT, fontFace: FONT, margin: 0 });
  stat(s, 0.85, 2.15, 1.95, "79.0%", "accuracy · 8 classes", PRIMARY, 30);
  stat(s, 2.85, 2.15, 1.95, "0.789", "macro F1", PRIMARY, 30);
  s.addText("Execution quality", { x: 0.85, y: 3.75, w: 4, h: 0.35, fontSize: 14, bold: true, color: TEXT, fontFace: FONT, margin: 0 });
  stat(s, 0.85, 4.15, 1.95, "79.7%", "accuracy · expert vs patient", VIOLET, 30);
  stat(s, 2.85, 4.15, 1.95, "0.786", "ROC-AUC", VIOLET, 30);
  s.addText("Labels come with the clinical dataset: exercise variant + subject cohort. Evaluated on subjects never seen in training.", {
    x: 0.85, y: 5.6, w: 3.9, h: 1.1, fontSize: 11, color: MUTED, fontFace: FONT, margin: 0,
  });
  card(s, 5.3, 1.5, 7.45, 5.3);
  s.addImage({ path: FIG("fig2_confusion_exercise.png"), x: 5.55, y: 1.68, w: 6.95, h: 4.95, sizing: { type: "contain", w: 6.95, h: 4.95 } });
}

// ================= 7 · ASPECT 1b UNSUPERVISED =================
{
  const s = pres.addSlide();
  baseLight(s, "Unsupervised form assessment — trained on experts only", "Aspect 1 · unsupervised");
  card(s, 0.55, 1.5, 7.6, 5.3);
  s.addImage({ path: FIG("fig7_autoencoder.png"), x: 0.75, y: 1.72, w: 7.2, h: 4.9, sizing: { type: "contain", w: 7.2, h: 4.9 } });
  card(s, 8.4, 1.5, 4.35, 5.3);
  s.addText("Deep autoencoder", { x: 8.7, y: 1.75, w: 3.8, h: 0.4, fontSize: 15, bold: true, color: TEXT, fontFace: FONT, margin: 0 });
  s.addText("Trained exclusively on expert executions. Reconstruction error = deviation from expert kinematics — no patient labels during training.", {
    x: 8.7, y: 2.2, w: 3.8, h: 1.0, fontSize: 11.5, color: MUTED, fontFace: FONT, margin: 0 });
  stat(s, 8.7, 3.35, 1.85, "0.781", "frame-level AUC", EMERALD, 28);
  stat(s, 10.7, 3.35, 1.85, "0.775", "sequence-level AUC", EMERALD, 28);
  s.addText([
    { text: "Finding: ", options: { bold: true, color: TEXT } },
    { text: "movement quality is recoverable from kinematics alone — the model separates clinical cohorts it was never labelled for.", options: { color: MUTED } },
  ], { x: 8.7, y: 4.75, w: 3.8, h: 1.6, fontSize: 11.5, fontFace: FONT, margin: 0 });
}

// ================= 8 · ASPECT 2 ML + DL =================
{
  const s = pres.addSlide();
  baseLight(s, "Classical ML and deep learning side by side", "Aspect 2 · ML + deep learning");
  card(s, 0.55, 1.5, 6.05, 5.3);
  s.addText("Base learners vs soft-voting ensemble", { x: 0.85, y: 1.7, w: 5.5, h: 0.35, fontSize: 13.5, bold: true, color: TEXT, fontFace: FONT, margin: 0 });
  s.addImage({ path: FIG("fig5_base_vs_ensemble.png"), x: 0.75, y: 2.1, w: 5.65, h: 4.5, sizing: { type: "contain", w: 5.65, h: 4.5 } });
  card(s, 6.85, 1.5, 5.9, 5.3);
  s.addText("GRU training process (per epoch)", { x: 7.15, y: 1.7, w: 5.3, h: 0.35, fontSize: 13.5, bold: true, color: TEXT, fontFace: FONT, margin: 0 });
  s.addImage({ path: FIG("fig11_gru_training.png"), x: 7.05, y: 2.1, w: 5.55, h: 3.25, sizing: { type: "contain", w: 5.55, h: 3.25 } });
  s.addText([
    { text: "GRU 67.1% window accuracy", options: { bold: true, color: VIOLET } },
    { text: " — the frame ensemble (79%) is stronger on this small-sequence dataset; the GRU adds temporal context and sequence-level voting in the app.", options: { color: MUTED } },
  ], { x: 7.15, y: 5.5, w: 5.3, h: 1.1, fontSize: 11.5, fontFace: FONT, margin: 0 });
}

// ================= 9 · ASPECT 3 ENSEMBLE =================
{
  const s = pres.addSlide();
  baseLight(s, "Hybrid ensemble — the voting itself ships to the browser", "Aspect 3 · hybrid / ensemble");
  card(s, 0.55, 1.5, 4.6, 5.3);
  s.addText("Soft-voting ensemble", { x: 0.85, y: 1.75, w: 4, h: 0.4, fontSize: 15, bold: true, color: TEXT, fontFace: FONT, margin: 0 });
  const weights = [["SVM (RBF)", 0.329], ["Random Forest", 0.331], ["XGBoost", 0.340]];
  weights.forEach(([n, v], i) => {
    const y = 2.35 + i * 0.62;
    s.addText(n, { x: 0.85, y, w: 1.8, h: 0.4, fontSize: 12, color: TEXT, fontFace: FONT, margin: 0, valign: "middle" });
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 2.7, y: y + 0.08, w: 1.6, h: 0.26, fill: { color: BORDER }, rectRadius: 0.13 });
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 2.7, y: y + 0.08, w: Math.max(0.3, v * 2.8), h: 0.26, fill: { color: PRIMARY }, rectRadius: 0.13 });
    s.addText(v.toFixed(3), { x: 4.35, y, w: 0.7, h: 0.4, fontSize: 12, bold: true, color: PRIMARY, fontFace: FONT, margin: 0, valign: "middle" });
  });
  s.addText("Weights = each model's validation macro-F1. The same three ONNX base models and the same weighted combination run in the browser — the ensemble is a system component, not a training trick.", {
    x: 0.85, y: 4.45, w: 3.95, h: 2.1, fontSize: 11.5, color: MUTED, fontFace: FONT, margin: 0,
  });
  card(s, 5.4, 1.5, 7.35, 5.3);
  s.addText("Execution-quality ROC — base models vs ensemble", { x: 5.7, y: 1.7, w: 6.7, h: 0.35, fontSize: 13.5, bold: true, color: TEXT, fontFace: FONT, margin: 0 });
  s.addImage({ path: FIG("fig6_roc_execution.png"), x: 5.85, y: 2.1, w: 6.5, h: 4.55, sizing: { type: "contain", w: 6.5, h: 4.55 } });
}

// ================= 10 · ASPECT 4 SENSING =================
{
  const s = pres.addSlide();
  baseLight(s, "Intelligent sensing with a verified feature contract", "Aspect 4 · sensing & sense-making");
  card(s, 0.55, 1.5, 6.3, 5.3);
  s.addText("Python ↔ TypeScript feature parity", { x: 0.85, y: 1.75, w: 5.6, h: 0.35, fontSize: 13.5, bold: true, color: TEXT, fontFace: FONT, margin: 0 });
  s.addImage({ path: FIG("fig10_parity.png"), x: 0.95, y: 2.2, w: 5.5, h: 2.5, sizing: { type: "contain", w: 5.5, h: 2.5 } });
  s.addText("One shared spec (features-spec.json) drives both sides. Golden samples prove the browser feed is numerically identical to training — the backbone of Kinect→MediaPipe transfer. Re-verified live at /debug.", {
    x: 0.85, y: 4.85, w: 5.7, h: 1.6, fontSize: 11.5, color: MUTED, fontFace: FONT, margin: 0,
  });
  card(s, 7.1, 1.5, 5.65, 5.3);
  s.addText("Exercise library with posture references", { x: 7.4, y: 1.75, w: 5.1, h: 0.35, fontSize: 13.5, bold: true, color: TEXT, fontFace: FONT, margin: 0 });
  s.addImage({ path: POST("double_arm_elevation_center.png"), x: 7.35, y: 2.2, w: 5.15, h: 3.0, sizing: { type: "contain", w: 5.15, h: 3.0 } });
  s.addText([
    { text: "Sense-making stack: ", options: { bold: true, color: TEXT } },
    { text: "adaptive hysteresis rep counter (per-user calibration), rule-based coaching with cooldowns, audio + speech cues — ~30 fps end to end.", options: { color: MUTED } },
  ], { x: 7.4, y: 5.35, w: 5.1, h: 1.2, fontSize: 11.5, fontFace: FONT, margin: 0 });
}

// ================= 11 · LIVE SYSTEM =================
{
  const s = pres.addSlide();
  baseLight(s, "The running system — Next.js 16 · TypeScript · Tailwind v4", "Live demo");
  const shots = [
    [SHOTS("dashboard.png"), "Dashboard — live benchmarks"],
    [SHOTS("session.png"), "Live session — overlay, reps, form score, cues"],
    [SHOTS("library.png"), "Exercise library with posture references"],
    [SHOTS("about.png"), "Evidence pack — all four aspects"],
  ];
  shots.forEach(([p, label], i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const x = 0.55 + col * 6.25, y = 1.5 + row * 2.68;
    card(s, x, y, 6.0, 2.42);
    s.addImage({ path: p, x: x + 0.14, y: y + 0.12, w: 5.72, h: 1.92, sizing: { type: "cover", w: 5.72, h: 1.92 } });
    s.addText(label, { x: x + 0.18, y: y + 2.06, w: 5.6, h: 0.3, fontSize: 10.5, color: MUTED, fontFace: FONT, margin: 0 });
  });
}

// ================= 12 · EVALUATION SUMMARY =================
{
  const s = pres.addSlide();
  baseLight(s, "Evaluation summary — held-out subjects only", "Results");
  const header = [
    { text: "Model" }, { text: "Task" }, { text: "Accuracy" }, { text: "Macro F1" }, { text: "AUC" },
  ].map((c) => ({ ...c, options: { fill: { color: INK }, color: "FFFFFF", bold: true, fontSize: 12.5 } }));
  const mk = (cells) => cells.map((t) => ({ text: t, options: { fontSize: 12 } }));
  const rows = [
    header,
    [...mk(["SVM + RF + XGB ensemble", "Exercise classification (8 classes)"]), { text: "79.0%", options: { bold: true, color: PRIMARY, fontSize: 12 } }, ...mk(["0.789", "—"])],
    [...mk(["SVM + RF + XGB ensemble", "Execution quality (expert vs patient)"]), { text: "79.7%", options: { bold: true, color: PRIMARY, fontSize: 12 } }, ...mk(["0.662", "0.786"])],
    [...mk(["GRU (temporal, deep)"]), { text: "Exercise recognition (windows)", options: { fontSize: 12 } }, { text: "67.1%", options: { bold: true, color: VIOLET, fontSize: 12 } }, ...mk(["0.626", "—"])],
    [...mk(["MLP autoencoder (unsupervised)"]), { text: "Form anomaly detection", options: { fontSize: 12 } }, ...mk(["—", "—"]), { text: "0.781 / 0.775", options: { bold: true, color: EMERALD, fontSize: 12 } }],
  ];
  s.addTable(rows, {
    x: 0.55, y: 1.65, w: 12.2, colW: [3.4, 4.1, 1.7, 1.5, 1.5],
    border: { pt: 0.75, color: BORDER }, color: TEXT, fontFace: FONT,
    fill: { color: CARD }, rowH: 0.52, valign: "middle", margin: 0.08,
  });
  card(s, 0.55, 5.0, 12.2, 1.15, "EEF2FF");
  s.addText([
    { text: "Splits are subject-level (70/10/20, deterministic) — every number above is measured on people the models have never seen. ", options: { color: TEXT, bold: true } },
    { text: "Autoencoder AUCs: frame-level / sequence-level, expert vs patient. Full report: docs/EVALUATION.md · training log: reports/training_log.txt", options: { color: MUTED } },
  ], { x: 0.9, y: 5.2, w: 11.6, h: 0.8, fontSize: 11.5, fontFace: FONT, margin: 0, valign: "middle" });
  s.addText("Confusion matrices, ROC curves, learning curves and per-class reports are in the evidence pack (About page → figures).", {
    x: 0.55, y: 6.5, w: 12.2, h: 0.35, fontSize: 11, italic: true, color: MUTED, fontFace: FONT, margin: 0,
  });
}

// ================= 13 · TIMELINE =================
{
  const s = pres.addSlide();
  baseLight(s, "Project plan and deliverables", "Timeline");
  const items = [
    ["15 Sep 2026", "Project proposal submitted", "docs/PROPOSAL.md — ready", EMERALD],
    ["30 Sep 2026", "First presentation", "this deck + live system walkthrough", EMERALD],
    ["Oct 2026", "Self-collected data round + fine-tune", "in-app Collect page exports training-ready labels", PRIMARY],
    ["31 Oct 2026", "Final deliverables", "runnable system · dataset · report · video · slides", VIOLET],
  ];
  items.forEach(([d, t, sub, c], i) => {
    const y = 1.75 + i * 1.28;
    card(s, 0.55, y, 12.2, 1.05);
    s.addText(d, { x: 0.9, y: y + 0.12, w: 2.1, h: 0.8, fontSize: 15, bold: true, color: c, fontFace: FONT, valign: "middle", margin: 0 });
    s.addText(t, { x: 3.1, y: y + 0.14, w: 9.3, h: 0.42, fontSize: 14.5, bold: true, color: TEXT, fontFace: FONT, margin: 0 });
    s.addText(sub, { x: 3.1, y: y + 0.56, w: 9.3, h: 0.38, fontSize: 11, color: MUTED, fontFace: FONT, margin: 0 });
  });
  s.addText("Deliverables today: runnable pattern-recognition system (web app) · public dataset pipeline · trained models + metrics · evaluation + training-evidence reports", {
    x: 0.55, y: 6.95, w: 12.2, h: 0.35, fontSize: 11, italic: true, color: PRIMARY, fontFace: FONT, align: "center", margin: 0,
  });
}

// ================= 14 · CLOSING =================
{
  const s = pres.addSlide();
  s.background = { color: INK };
  s.addShape(pres.shapes.OVAL, { x: -2.1, y: -2.6, w: 6.6, h: 6.6, fill: { color: PRIMARY, transparency: 84 } });
  s.addShape(pres.shapes.OVAL, { x: 10.6, y: 4.4, w: 4.8, h: 4.8, fill: { color: VIOLET, transparency: 78 } });
  s.addText("All four aspects. One system.", {
    x: 0.9, y: 1.55, w: 11.5, h: 0.9, fontSize: 40, bold: true, color: "FFFFFF", fontFace: FONT, margin: 0,
  });
  const takeaways = [
    "Clinical-grade supervision from a webcam — recognise, count, assess, coach",
    "79% exercise recognition · 0.79 execution-quality AUC on unseen subjects",
    "Unsupervised form scoring recovers clinical signal without patient labels",
    "Everything runs on-device — privacy by architecture",
  ];
  takeaways.forEach((t, i) => {
    const y = 2.85 + i * 0.72;
    s.addShape(pres.shapes.OVAL, { x: 1.0, y: y + 0.09, w: 0.18, h: 0.18, fill: { color: "A5B4FC" } });
    s.addText(t, { x: 1.4, y, w: 10.9, h: 0.55, fontSize: 15, color: "E0E7FF", fontFace: FONT, margin: 0 });
  });
  s.addText("Thank you — questions welcome", {
    x: 0.9, y: 6.15, w: 11.5, h: 0.5, fontSize: 18, bold: true, color: "818CF8", fontFace: FONT, margin: 0,
  });
  s.addText("PhysioAI · NUS-ISS Pattern Recognition Systems · Practice Module 2026", {
    x: 0.9, y: 6.7, w: 11.5, h: 0.35, fontSize: 11, color: "6366F1", fontFace: FONT, margin: 0,
  });
}

pres.writeFile({ fileName: path.join(ROOT, "PhysioAI-Presentation.pptx") })
  .then(() => console.log("wrote", path.join(ROOT, "PhysioAI-Presentation.pptx")));
