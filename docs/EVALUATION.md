# Evaluation Report — PhysioAI

**NUS-ISS Pattern Recognition Systems — Practice Module (2026)**
Generated automatically from `training/reports/metrics.json` by `physio.plots`.

## Executive summary

| # | Module aspect | Deliverable | Headline result |
|---|---|---|---|
| 1 | Supervised + unsupervised learning | 8-class exercise ensemble · expert-vs-patient ensemble · expert-only autoencoder | 79.0% acc / 0.789 macro-F1 · 79.7% acc / AUC 0.786 · seq AUC 0.777 |
| 2 | ML + deep learning | SVM/RF/XGBoost (classical) · GRU + MLP autoencoder (deep) | GRU 67.1% acc / 0.626 macro-F1 |
| 3 | Hybrid ML / ensemble | Soft-voting ensembles (validation-F1 weights) reproduced identically in Python and browser | ensemble outperforms or matches every base learner |
| 4 | Intelligent sensing / sense-making | MediaPipe 3D pose sensing · canonical feature pipeline · adaptive rep counting · live cue engine | feature parity verified; ~30 fps live sensing |

All metrics are computed on **held-out subjects never seen during training**
(subject-level 70/10/20 split, deterministic).

## Training evidence (proof of training)

| Evidence | Where |
|---|---|
| Verbatim training log (every epoch, every run, timestamped) | `training/reports/training_log.txt` |
| GRU learning curves (loss + validation accuracy per epoch) | fig11 below; raw history in `metrics.json -> gru_exercise.training_history` |
| Autoencoder learning curve (validation MSE per epoch) | fig8; raw in `metrics.json -> autoencoder_form.loss_history` |
| Hyperparameters for every model | `metrics.json -> <task>.hyperparameters` (reproduced in this report) |
| Full training code | `training/src/physio/train_*.py` (run with `run_all.py`) |
| Raw test probabilities behind ROC curves | `reports/*_test_probs.npz`, `reports/autoencoder_curves.npz` |
| Dataset (public) | 2,806 Kinect skeleton files in `training/data/raw/`; source + provenance in README |
| Python<->TypeScript feature parity (deployment correctness) | fig10; re-run via `npx tsx scripts/parity.mjs` |
| In-browser runtime verification | app `/debug` page |

## Dataset

KIMORE (Capecci et al., IEEE TNSRE 2019) — 78 subjects, 2,806 repetitions,
Kinect v2 skeletons, five low-back-pain rehabilitation exercises (lateral ones
split left/right → 8 variants), segmented release from EGCN (IJCAI 2022).

![Dataset composition](../training/reports/figures/fig1_dataset_composition.png)

## Aspect 1 — Supervised + unsupervised learning

**Supervised.** Frame-level exercise classification across 8 variants:

- accuracy **79.0%**, macro-F1 **0.789** on test subjects.

![Exercise confusion matrix](../training/reports/figures/fig2_confusion_exercise.png)

Supervised execution-quality classification (labels from clinical cohorts:
expert control vs stroke / Parkinson's / low-back-pain patients):

- accuracy **79.7%**, macro-F1 **0.662**, ROC-AUC **0.786**.

![Execution confusion matrix](../training/reports/figures/fig3_confusion_execution.png)

**Unsupervised.** A deep autoencoder trained **only on expert executions**
(66-dim kinematic features) treats reconstruction error as a form-anomaly
score. Threshold calibrated at the 99th percentile of expert validation error.

- frame-level AUC (expert vs patient): **0.788**
- sequence-level AUC: **0.777**

![Autoencoder anomaly detection](../training/reports/figures/fig7_autoencoder.png)

Interpretation: movement quality information is present in kinematics alone —
the model separates cohorts it was never given labels for during training.

## Aspect 2 — Machine learning + deep learning

**Classical ML:** RBF-SVM, Random Forest, XGBoost over 66 engineered features
(15 joint angles + 51 normalised coordinates), all exported to ONNX and served
in the browser.

**Deep learning:** 2-layer GRU (96 hidden) over 32-frame windows for temporal
recognition; MLP autoencoder (66→48→24→12→24→48→66) for anomaly detection.

![GRU confusion matrix](../training/reports/figures/fig4_confusion_gru.png)

GRU training process (epoch-by-epoch, from the verbatim training log):

![GRU training curves](../training/reports/figures/fig11_gru_training.png)

![Autoencoder training curve](../training/reports/figures/fig8_ae_loss.png)

## Aspect 3 — Hybrid machine learning / ensemble

Soft-voting ensemble of the three base learners; weights proportional to each
base model's validation macro-F1
(SVM 0.329 · RF 0.331 · XGB 0.340).
The same combination logic runs in Python (training) and TypeScript (browser)
over the same ONNX base models — the ensemble itself is a system component,
not just a training trick. Geometric feature engineering → learned models →
rule-based coaching completes the hybrid pipeline.

![Base vs ensemble](../training/reports/figures/fig5_base_vs_ensemble.png)

![Execution ROC](../training/reports/figures/fig6_roc_execution.png)

## Aspect 4 — Intelligent sensing / sense-making

- Real-time 3D pose sensing (MediaPipe Pose Landmarker, on-device WASM/GPU).
- Canonical 17-joint frame with automatic orientation normalisation makes
  Kinect-trained models applicable to MediaPipe landmarks.
- 15 joint-angle features are sensor-invariant by construction.
- Adaptive hysteresis rep counting with per-user calibration; rule-based cue
  engine with cooldowns; speech synthesis output.

![Kinematic sense-making](../training/reports/figures/fig9_kinematic_heatmap.png)

### Feature-parity verification (TypeScript in-browser vs Python training)

| Golden sample | max abs difference | verdict |
|---|---|---|
| `G001S001E002R001.skeleton` | 1.26e-06 | PASS |
| `G001S001E009R001.skeleton` | 1.22e-06 | PASS |
| `G001S001E005R002.skeleton` | 1.21e-06 | PASS |

![Feature parity](../training/reports/figures/fig10_parity.png)

## Appendix — per-class exercise classification report (test subjects)

| class | precision | recall | F1 | frames |
|---|---|---|---|---|
| es1_center | 0.828 | 0.873 | 0.850 | 3736 |
| es2_left | 0.906 | 0.868 | 0.886 | 2133 |
| es2_right | 0.925 | 0.874 | 0.899 | 2143 |
| es3_left | 0.883 | 0.861 | 0.872 | 2251 |
| es3_right | 0.926 | 0.863 | 0.893 | 2003 |
| es4_left | 0.473 | 0.475 | 0.474 | 2135 |
| es4_right | 0.557 | 0.573 | 0.565 | 2496 |
| es5_center | 0.852 | 0.891 | 0.872 | 2405 |

## Reproducing

```bash
cd training
../.venv/bin/python run_all.py            # prepare + train everything
../.venv/bin/python -m src.physio.plots   # regenerate figures + this report
cd ../web && npx tsx scripts/parity.mjs   # regenerate parity.json from the browser code
../.venv/bin/python -m src.physio.plots   # re-run to include the parity figure
```
