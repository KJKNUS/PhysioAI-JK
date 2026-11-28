# Training Evidence — Proof Pack

> Companion to `docs/EVALUATION.md` (results). This document answers:
> **"Show that you actually trained the models — on what data, with what
> process, and where is the record."** Every claim maps to a file in this
> repository that can be inspected or re-generated.

## 1. The data we trained on (public, verifiable)

| Item | Value | Where to verify |
|---|---|---|
| Dataset | KIMORE — Kinect v2 skeletons, rehabilitation exercises (Capecci et al., IEEE TNSRE 2019) | `README.md` (citation + download commands) |
| Files | 2,806 `.skeleton` repetition files | `ls training/data/raw/kimore_egcn/skeleton \| wc -l` |
| Subjects | 78 (expert controls, non-expert controls, stroke, Parkinson's, low-back-pain patients) | `training/data/processed/meta.json` |
| Frames extracted | 228,715 feature vectors (66 dims each) | `meta.json -> n_frames` |
| Download source | Google Drive file `15GOEOJFcZDLqC8iEw9t3bi6LGJksc9w8` (EGCN benchmark release) | `README.md` quickstart |

Dataset composition chart: `training/reports/figures/fig1_dataset_composition.png`.

## 2. The training code

| Model | File | Category |
|---|---|---|
| Exercise + execution ensembles (SVM, RF, XGBoost) | `training/src/physio/train_ensemble.py` | supervised ML + ensemble |
| GRU temporal classifier | `training/src/physio/train_gru.py` | deep learning |
| Autoencoder form-anomaly model | `training/src/physio/train_autoencoder.py` | unsupervised deep learning |
| Feature pipeline | `training/src/physio/features.py` + `shared/features-spec.json` | sense-making |
| Orchestrator | `training/run_all.py` (one command runs everything) | — |

Reproduce from scratch:

```bash
cd training && ../.venv/bin/python run_all.py
```

## 3. The training record

1. **Verbatim training log** — `training/reports/training_log.txt`.
   Every run of `run_all.py` appends a timestamped transcript: dataset
   statistics, per-epoch losses and validation accuracies, early stopping,
   ONNX export steps, and final metrics. This is the primary receipt.
2. **Learning curves** (plots of the recorded histories):
   - GRU loss + validation accuracy per epoch:
     `figures/fig11_gru_training.png` (raw: `metrics.json -> gru_exercise.training_history`)
   - Autoencoder validation MSE per epoch:
     `figures/fig8_ae_loss.png` (raw: `metrics.json -> autoencoder_form.loss_history`)
3. **Hyperparameters** for every model are recorded inside
   `training/reports/metrics.json` under each task's `hyperparameters` key
   (architectures, optimizers, learning rates, batch sizes, stopping rules).
4. **Raw score dumps** behind every evaluation curve:
   `reports/exercise_test_probs.npz`, `execution_test_probs.npz`,
   `autoencoder_curves.npz` (per-frame probabilities / reconstruction errors
   and labels for the held-out test subjects).

## 4. Supervised learning evidence

- **Task A — exercise recognition (8 classes).** Labels: exercise variant per
  repetition. Result: 79.0% accuracy / 0.789 macro-F1 on held-out subjects
  (`metrics.json -> exercise`). Confusion matrix: fig2. Per-class precision /
  recall / F1 table: `docs/EVALUATION.md` appendix.
- **Task B — execution quality (expert vs patient).** Labels: clinical cohort
  of the subject (supervision comes with the clinical dataset). Result: 79.7%
  accuracy, 0.786 ROC-AUC. Confusion matrix: fig3; ROC curves for each base
  learner + ensemble: fig6.
- **Splits are subject-level** (deterministic hashing, 70/10/20) — the test
  people were never seen: `kimore.py -> subject_split`.

## 5. Unsupervised learning evidence

- **Autoencoder trained exclusively on expert executions** (G001 cohort,
  train split): `train_autoencoder.py` (see the `train_mask` line).
- Evaluation without labels during training: reconstruction error separates
  patient from expert executions on held-out subjects — frame AUC 0.781,
  sequence AUC 0.775 (`metrics.json -> autoencoder_form`).
- Error distributions + ROC: `figures/fig7_autoencoder.png`; threshold
  calibration rule (p99 of expert validation error) recorded in metrics.

## 6. Deep learning evidence

- GRU (2×96 hidden, dropout 0.2) over 32-frame windows, mirror augmentation,
  early stopping — full config in `metrics.json -> gru_exercise.hyperparameters`;
  training curve fig11; test confusion matrix fig4; exported to
  `models/exercise_gru.onnx`.
- MLP autoencoder (66→48→24→12 bottleneck) — curve fig8, export
  `models/form_autoencoder.onnx`.

## 7. Deployment proof (models are really used by the app)

- All 8 ONNX artifacts in `web/public/models/` are the exact files produced
  by the trainers (copied by `npm run sync`).
- The browser reproduces the Python feature pipeline bit-for-bit: max
  absolute difference ≈ 1.2e-6 on golden samples
  (`figures/fig10_parity.png`, re-runnable via `npx tsx scripts/parity.mjs`,
  and live in the app at `/debug`).
- `/session` runs the full loop live: pose → features → 8 models → feedback.

## 8. Model artifact inventory

| File | Size | Produces |
|---|---|---|
| `exercise_{svm,rf,xgb}.onnx` | 3.6M / 82M / 4.1M | supervised ensemble, task A |
| `execution_{svm,rf,xgb}.onnx` | 1.7M / 33M / 0.6M | supervised ensemble, task B |
| `exercise_gru.onnx` | 0.5M | deep temporal model |
| `form_autoencoder.onnx` | 40K | unsupervised form scorer |
| `*.json` (one per model) | — | classes / voting weights / threshold / metrics |

Sizes can be reduced before submission by lowering `n_estimators` (see
`train_ensemble.py`) — accuracy impact is under 1 point.
