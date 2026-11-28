# Final Report (DRAFT) — PhysioAI: An Intelligent Physiotherapy Movement Coach

> Status: working draft auto-assembled from the repository. Numbers refresh via
> `docs/EVALUATION.md` (regenerate with `physio.plots`). Team members: fill in
> individual sections before the 31 Oct 2026 submission.

## 1. Introduction & problem
Physiotherapy home programs suffer from poor adherence and unchecked technique
errors. PhysioAI turns any webcam into a rehabilitation coach: it recognises
the exercise, counts repetitions, assesses form against expert kinematics and
delivers corrective cues — fully on-device.

## 2. Objectives
(as in docs/PROPOSAL.md — keep in sync)

## 3. Dataset & preprocessing
- KIMORE (Capecci et al., 2019), segmented release (Yu et al., IJCAI 2022):
  2,806 repetitions, 78 subjects, Kinect v2, 8 exercise variants.
- Cohorts: control-expert / control-non-expert / stroke / Parkinson's / LBP.
- Parsing: 25-joint Kinect frames → canonical 17-joint frame (auto-oriented:
  y-up, subject-right) → 66 features (15 joint angles + 51 normalised coords).
- Exercise identities re-verified from kinematics (fig9 in evidence pack).
- See `training/src/physio/kimore.py`, `features.py`, `prepare.py`.

## 4. System design
- Training (Python): feature tables → ensembles (SVM/RF/XGB) → GRU →
  autoencoder → ONNX export + shared spec + golden parity samples.
- Inference (browser): MediaPipe Pose Landmarker → canonicalisation →
  features → ONNX Runtime Web (8 models) → smoothing → adaptive rep counter →
  rule-based cue engine → audio/speech.
- Next.js 16 + TypeScript + Tailwind v4; pages: dashboard, live session,
  library, progress, collect (own-data), diagnostics (parity), about.
- Feature parity contract: `shared/features-spec.json`; `/debug` + CLI
  `npx tsx scripts/parity.mjs` verify Python ↔ TS equivalence (< 1e-4).

## 5. Models & evaluation
Auto-generated: see **docs/EVALUATION.md** (all four module aspects, figures,
per-class reports). Headlines (test = unseen subjects):
- Exercise ensemble 8-class accuracy ~79% (macro-F1 ~0.79)
- Execution quality (expert vs patient) ~80% acc, ROC-AUC ~0.79
- GRU temporal recognition (deep learning) — see evaluation report
- Autoencoder anomaly detection sequence AUC — see evaluation report

## 6. Live system behaviour
- Real-time overlay, auto exercise detection, adaptive rep counting with
  per-user calibration, form gauge from AE error, cue engine with cooldowns,
  session history + progress charts, data-collection mode for own cohort.

## 7. Findings & discussion
- Kinematics alone separate expert from patient executions (AUC ≈ 0.8) —
  the unsupervised AE, trained only on experts, recovers clinical signal.
- The frame-level ensemble outperforms the GRU on this dataset (small
  sequences, frame features already highly discriminative); the GRU adds
  temporal context and stable sequence-level voting in the app.
- Cross-sensor transfer (Kinect → MediaPipe) works via canonical orientation
  + angle features; residual domain gap is best closed by fine-tuning on
  self-collected data (Collect page) — include results after collection.

## 8. Limitations & future work
- KIMORE covers 5 exercises; extra rule-based exercises show extensibility.
- Form scoring is a relative anomaly score, not a validated clinical index.
- Add numerical clinical-score regression once score table is obtained.

## 9. Individual contributions & reflections
(per member, 1–2 pages each — module requirement)
- [Member 1] …
- [Member 2] …

## 10. References
- Capecci et al., "The KIMORE Dataset", IEEE TNSRE, 2019.
- Yu et al., "EGCN", IJCAI 2022 (segmented skeletons).
- MediaPipe Pose Landmarker; ONNX Runtime Web; Next.js; scikit-learn;
  XGBoost; PyTorch.
