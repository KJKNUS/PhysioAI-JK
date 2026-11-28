# PhysioAI — An Intelligent Physiotherapy Movement Coach

**NUS-ISS · Graduate Certificate in Pattern Recognition Systems · Practice Module 2026**

PhysioAI turns any webcam into a rehabilitation coach: it **recognises the exercise** being
performed, **counts repetitions**, **assesses movement quality** against expert kinematics,
and **delivers live corrective coaching** — with every model running on-device in the
browser. No video, landmarks, or predictions ever leave the user's machine.

> **Verified results (held-out subjects, never seen in training):** 79.0% exercise
> recognition (8 classes) · 79.7% expert-vs-patient execution quality (AUC 0.786) ·
> 0.781/0.775 unsupervised form-anomaly AUC (frame/sequence) · browser↔training feature
> parity to 1.2×10⁻⁶.

---

## 1. Module requirement coverage — all four aspects

The practice module requires at least three of four aspects; PhysioAI demonstrates **all
four**, each with verifiable evidence:

| # | Aspect | What we built | Result | Evidence |
|---|--------|---------------|--------|----------|
| 1 | **Supervised + unsupervised learning** | 8-class exercise ensemble · expert-vs-patient ensemble (clinical cohort labels) · autoencoder trained **only on expert executions** | 79.0% / 79.7% acc · 0.781 frame-AUC | fig2/fig3/fig7, `training_log.txt` |
| 2 | **Machine learning + deep learning** | SVM, Random Forest, XGBoost on 66 kinematic features · 2-layer GRU (temporal) · MLP autoencoder | GRU 67.1% (learning curves) | fig5/fig11/fig8 + per-epoch histories in `metrics.json` |
| 3 | **Hybrid ML / ensemble** | Soft-voting ensembles (weights = validation macro-F1) — the *same* three ONNX base models and weighted vote run in Python **and** in the browser | Ensemble ≥ every base learner | fig5/fig6, weights in `metrics.json` |
| 4 | **Intelligent sensing / sense-making** | MediaPipe 3D pose sensing (on-device) · canonical 17-joint frame with auto-orientation · adaptive hysteresis rep counter · rule-based cue engine · speech output | ~30 fps live · parity 1.2×10⁻⁶ | fig10, live `/debug`, `shared/features-spec.json` |

## 2. Headline results

All metrics from `training/reports/metrics.json`, computed on **subject-level held-out
splits** (deterministic 70/10/20 — test people were never seen during training or
threshold calibration).

| Model | Task | Accuracy | Macro F1 | AUC |
|-------|------|---------:|---------:|----:|
| SVM + RF + XGBoost ensemble | Exercise classification (8 classes) | **0.790** | 0.789 | — |
| SVM + RF + XGBoost ensemble | Execution quality (expert vs patient) | **0.797** | 0.662 | **0.786** |
| GRU (deep, 32-frame windows) | Temporal exercise recognition | 0.671 | 0.626 | — |
| MLP autoencoder (unsupervised) | Form anomaly detection | — | — | **0.781 / 0.775** (frame/seq) |

**Key findings** (discussed in `docs/EVALUATION.md`):
- Movement quality is recoverable from kinematics alone — the autoencoder, trained only on
  experts, separates stroke/Parkinson's/low-back-pain cohorts it was never labelled for.
- The frame-level ensemble outperforms the GRU on this dataset (repetitions are short and
  frame features highly discriminative); the GRU contributes temporal context and stable
  sequence-level voting in the live app.
- Cross-sensor transfer (Kinect training → MediaPipe inference) works via a canonical
  joint frame + sensor-invariant angle features, guarded by a bit-level parity check.

## 3. Proof-of-training pack

Every claim maps to an inspectable artifact (indexed in `docs/TRAINING_EVIDENCE.md`):

| Evidence | Location |
|----------|----------|
| Verbatim training log — every epoch, early stops, exports, timestamps | `training/reports/training_log.txt` |
| Learning curves (GRU loss/accuracy, autoencoder MSE) — raw histories kept | `metrics.json` → `training_history` / `loss_history` |
| All 11 evaluation figures (confusion matrices, ROC, distributions, parity) | `training/reports/figures/` (also in-app **About** page) |
| Hyperparameters for every model | `metrics.json` → `<task>.hyperparameters` |
| Raw test probabilities / reconstruction errors behind every curve | `reports/*_test_probs.npz`, `reports/autoencoder_curves.npz` |
| Full training code (one command reruns everything) | `training/src/physio/`, `training/run_all.py` |
| Python ↔ TypeScript feature parity (golden samples, CLI + in-app) | `shared/golden.json`, `web/scripts/parity.mjs`, `/debug` |

## 4. Dataset

**KIMORE** — *KInematic assessment of MOvement and clinical scores for REhabilitation*
(Capecci et al., IEEE TNSRE 2019): 78 subjects (44 healthy, 34 patients — stroke,
Parkinson's, low-back pain), 2,806 repetitions of 5 physician-selected rehabilitation
exercises recorded with Kinect v2, plus clinical cohort labels. We use the segmented
skeleton release from the EGCN benchmark (Yu et al., IJCAI 2022), which splits the lateral
exercises into left/right variants → **8 classes**. Exercise identities were re-verified
from kinematic profiling during this project (fig9).

| Class (from data) | Kinematic signature (median amplitude) |
|-------------------|------------------------------------------|
| Double arm elevation | both shoulders 28°→160°, straight elbows |
| Trunk lean reach (L/R) | single-arm overhead reach + trunk lateral bend |
| Trunk rotation (L/R) | horizontal arms, elbow swing with rotation |
| Forward push (L/R) | wrists push ~0.2 torso-lengths from chest, alternating |
| Bodyweight squat | knee flexion ~80°, hip ~70° |

Pipeline totals: 2,806 sequences → **228,715 feature frames** (66-dim each).

## 5. System architecture

```
Webcam → MediaPipe Pose Landmarker (33 on-device 3D landmarks, WASM/GPU)
       → canonical 17-joint frame (auto-oriented: y-up, subject-right)
       → features: 15 joint angles + 51 normalised coords   [shared/features-spec.json]
       → ONNX Runtime Web (8 models, in-browser):
            exercise ensemble (SVM+RF+XGB)   execution ensemble (SVM+RF+XGB)
            GRU (32-frame windows)           autoencoder (form anomaly)
       → EMA smoothing → adaptive hysteresis rep counter → rule-based cue engine → UI/audio
```

Training side (Python 3.12): scikit-learn · XGBoost · PyTorch → exported with
skl2onnx/onnxmltools/torch.onnx → single shared feature spec is the contract between the
two sides, verified by golden-sample parity tests.

**Web app** (Next.js 16 · TypeScript · Tailwind v4 · ONNX Runtime Web · Recharts):
Dashboard (live benchmarks) · Live Session (skeleton overlay, auto exercise detection,
rep counter, form gauge, coaching cues with audio, GRU window, adaptive threshold
sparkline) · Exercise Library (posture reference illustrations) · Progress (history,
charts) · Collect Data (labelled self-recording in training-ready format) · Diagnostics
(live parity check) · About (aspect mapping + evidence figures).

## 6. Quickstart

### Train (or skip — committed model artifacts included)

```bash
cd Physio
python3.12 -m venv .venv && .venv/bin/pip install -r training/requirements.txt
brew install libomp                                   # macOS only (xgboost runtime)

# dataset (~138 MB): segmented KIMORE skeletons
.venv/bin/gdown 15GOEOJFcZDLqC8iEw9t3bi6LGJksc9w8 -O training/data/raw/kimore_egcn/kimore_segmented.zip
cd training/data/raw/kimore_egcn && unzip -q kimore_segmented.zip && cd ../../../..

cd training && ../.venv/bin/python run_all.py         # prepare + all models + golden
../.venv/bin/python -m src.physio.plots               # figures + docs/EVALUATION.md
```

### Run

```bash
cd web
npm install
npm run sync        # copy ONNX models, wasm runtimes, figures, spec into the app
npm run build && npm run start     # → http://localhost:3000
```

Open **Live Session**, allow the camera, and stand ~2 m back so hips and ankles are
visible. Check **/debug** for the live Python↔TypeScript parity proof.

## 7. Repository map

```
web/                  Next.js app — UI, browser inference engine, rep counter, cue engine
training/             Python pipeline — dataset, features, 4 trainers, ONNX export, plots
  └─ models/          8 ONNX artifacts + metadata (committed; regenerate with run_all.py)
  └─ reports/         metrics.json · training_log.txt · figures/ · raw score dumps
shared/               features-spec.json (single source of truth) · golden.json
docs/                 PROPOSAL.md · EVALUATION.md (auto-generated) · TRAINING_EVIDENCE.md ·
                      FINAL_REPORT.md (draft) · PhysioAI-Presentation.pptx (root)
```

## 8. Reproducibility & ethics

- Splits, sampling and all seeds are deterministic — reruns reproduce the reported numbers.
- All inference is local; the in-app data-collection mode stores recordings only in the
  browser until explicitly exported.
- KIMORE is used under its research licence with citation; MediaPipe, ONNX Runtime,
  Next.js, scikit-learn, XGBoost and PyTorch are the credited toolchain.

## 9. Status vs module timeline

| Milestone | Date | Status |
|-----------|------|--------|
| Project proposal | 15 Sep 2026 | ✅ ready (`docs/PROPOSAL.md`) |
| First presentation | 30 Sep 2026 | ✅ deck + live system ready |
| Self-collected data round + fine-tune | Oct 2026 | 🔜 in-app Collect page ships with export |
| Final deliverables (system · dataset · report · video) | 31 Oct 2026 | 🟡 system + reports done; report draft in `docs/FINAL_REPORT.md` |

---

*Team PhysioAI — NUS-ISS Practice Module 2026. Questions and code review welcome.*
