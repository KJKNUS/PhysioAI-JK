# Project Proposal — PhysioAI: An Intelligent Physiotherapy Movement Coach

**Module:** Graduate Certificate in Pattern Recognition Systems — Practice Module
**Team:** PhysioAI (max 5 members)
**Date:** 7 September 2026 (proposal deadline: 15 Sep 2026)

---

## 1. Problem statement

Physiotherapy home-exercise programs suffer from poor adherence and technique
errors: patients commonly perform prescribed exercises with incorrect form,
reducing effectiveness and risking re-injury. Clinicians cannot supervise
every repetition, and generic fitness apps neither understand rehabilitation
movements nor assess movement quality against clinical expectations.

We propose **PhysioAI**: a pattern-recognition system that watches a patient
through any webcam, (1) recognises which rehabilitation exercise is being
performed, (2) counts repetitions automatically, (3) assesses how closely the
execution matches expert kinematics, and (4) delivers immediate corrective
coaching — all running locally in the browser, so no clinical video ever
leaves the patient's device.

## 2. Objectives

1. Recognise 8 rehabilitation exercise variants (5 KIMORE exercises with
   left/right splits) from live webcam pose streams.
2. Count repetitions with an adaptive, per-user-calibrated algorithm.
3. Score movement quality by detecting deviations from expert movement
   patterns (unsupervised anomaly detection) and by classifying expert-like
   vs impaired execution (supervised, trained on clinical cohort labels).
4. Deliver real-time multimodal feedback (visual overlay, cues, audio/speech).
5. Track progress across sessions for patient and clinician review.

## 3. Data resources

| Resource | Role | Status |
|---|---|---|
| **KIMORE** (Capecci et al., IEEE TNSRE 2019) — 78 subjects, 2,806 reps, Kinect v2 skeletons, expert/patient cohorts | Primary training data: exercise labels, cohort labels for execution quality | Public (Google Drive via EGCN benchmark; downloaded) |
| Segmented skeleton release (Yu et al., IJCAI 2022, EGCN) | Repetition-level segmentation, 8 exercise classes | Downloaded (2,806 files) |
| **MediaPipe Pose Landmarker** | Live sensing: 33 3D landmarks at ~30 fps in browser | Free, on-device |
| Self-collected recordings via in-app **Collect Data** page | Fine-tuning on MediaPipe-domain landmarks; team cohort | To be collected (team members) |

Ethics & privacy: all inference is on-device; no cloud APIs; collected data
stays within the team. The public dataset is used under its research licence
with citation.

## 4. Techniques & tools

**Aspect 1 — Supervised + unsupervised learning**
- Supervised: 8-class exercise classification; binary execution-quality
  classification (healthy-expert vs patient cohorts), subject-level splits.
- Unsupervised: autoencoder anomaly detection trained only on expert
  executions; reconstruction error → form deviation score; threshold from
  healthy validation distribution (p99); AUC evaluation expert vs patients.

**Aspect 2 — ML + deep learning**
- Classical ML: RBF-SVM, Random Forest, XGBoost on 66 engineered kinematic
  features (15 joint angles + scale-invariant 3D coordinates).
- Deep learning: 2-layer GRU on 32-frame temporal windows; MLP autoencoder.

**Aspect 3 — Hybrid ML / ensemble**
- Soft-voting ensembles (SVM+RF+XGB) weighted by validation macro-F1;
  identical combination logic reproduced in the browser (ONNX Runtime Web).
- Hybrid pipeline: geometric features → learned models → rule-based coaching.

**Aspect 4 — Intelligent sensing / sense-making**
- Real-time pose sensing (MediaPipe, WASM/GPU), canonical 17-joint frame with
  automatic orientation normalisation, angle extraction, EMA smoothing,
  adaptive hysteresis rep counting, cooldown-limited cue generation, speech
  synthesis.

**Stack:** Python 3.12 (scikit-learn, XGBoost, PyTorch, skl2onnx/onnxmltools),
ONNX Runtime Web, MediaPipe Tasks Vision, Next.js 16 + TypeScript + Tailwind v4.

## 5. System design

```
Webcam → MediaPipe Pose (33 landmarks) → canonical 17-joint frame (auto-oriented)
      → feature extraction (15 angles + 51 coords; parity-checked vs training)
      → [SVM|RF|XGB]×2 ensembles (exercise, execution) + GRU (temporal) + AE (form)
      → EMA smoothing → adaptive rep counter → feedback rule engine → UI/audio
```

Training pipeline (Python): KIMORE parsing → feature tables → trainers →
ONNX export → shared feature-spec + golden parity samples consumed by the web
app. A single feature specification (`shared/features-spec.json`) is the
contract between the two sides.

## 6. Evaluation plan

- Classification: accuracy, macro-F1, per-class confusion matrices on
  held-out subjects (never seen in training).
- Execution quality: accuracy + ROC-AUC (expert vs patient).
- Anomaly detection: frame-level and sequence-level ROC-AUC expert vs patient.
- Rep counting: count accuracy against manual ground truth on team recordings.
- System: inference latency per frame, FPS, on mid-range laptop hardware.
- Usability: team demonstration + structured user trial of cue helpfulness.

## 7. Plan (Days 2–9)

| When | Milestone |
|---|---|
| Week 1 | Data prepared; baseline ensemble + GRU trained; metrics baseline |
| Week 2 | ONNX export + browser engine; live session UI; rep counter + feedback |
| Week 3 | Self-collected data round; fine-tune; progress + about pages; parity tests |
| Final | Report, 10–15 min video, final system package (31 Oct 2026) |

## 8. Expected outcomes & risks

**Outcomes:** a working, privacy-preserving rehabilitation coach demonstrating
all four module aspects with quantified benchmarks on clinical data.

**Risks & mitigations:**
- *Kinect→MediaPipe domain gap:* angle-based invariant features, orientation
  canonicalisation, self-collected fine-tuning data (Collect page).
- *Patient-cohort label noise:* conservative thresholds, sequence-level
  smoothing, calibrated probabilistic outputs.
- *Browser performance:* model quantisation options, lite/full detector
  switch, single-in-flight inference scheduling.

## 9. Contributions

All team members contribute to data preparation, experimentation, the web
system and evaluation; individual roles and reflections will be documented in
the final report per module requirements.
