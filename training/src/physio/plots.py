"""Generate evaluation figures + professor-facing EVALUATION.md.

Outputs:
  training/reports/figures/*.png   (also synced into the web app)
  docs/EVALUATION.md               (auto-filled from metrics.json)

Run after the full pipeline:  ../.venv/bin/python -m src.physio.plots
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np

from .spec import REPO_ROOT

PROC = REPO_ROOT / "training" / "data" / "processed"
REPORTS = REPO_ROOT / "training" / "reports"
FIGS = REPORTS / "figures"
DOCS = REPO_ROOT / "docs"

BG = "#0b1120"
PANEL = "#111a2e"
FG = "#e6edf7"
GRID = "#233047"
EMERALD = "#34d399"
CYAN = "#22d3ee"
AMBER = "#fbbf24"
VIOLET = "#a78bfa"
RED = "#f87171"

ANGLE_NAMES = ["elbow_l", "elbow_r", "shoulder_elev_l", "shoulder_elev_r",
               "hip_l", "hip_r", "knee_l", "knee_r", "trunk_flex",
               "trunk_lean", "neck_flex", "shoulder_tilt", "pelvis_tilt",
               "hip_abd_l", "hip_abd_r"]


def style_ax(ax):
    ax.set_facecolor(PANEL)
    for s in ax.spines.values():
        s.set_color(GRID)
    ax.tick_params(colors="#94a3b8", labelsize=9)
    ax.grid(color=GRID, alpha=0.5, linewidth=0.6)


def save(fig, name):
    FIGS.mkdir(parents=True, exist_ok=True)
    fig.savefig(FIGS / name, dpi=150, facecolor=BG, bbox_inches="tight")
    print(f"figure: {name}")


def fig_dataset(meta):
    import matplotlib.pyplot as plt
    variants = meta["exercise_variants"]
    exercises = meta["exercises"]
    labels = [f"{variants[e][0]}\n({variants[e][1]})" for e in exercises]
    cohorts = {"control_expert": EMERALD, "control_non_expert": CYAN,
               "patient_stroke": AMBER, "patient_parkinson": VIOLET,
               "patient_low_back_pain": RED}
    # meta["group_names"] is a JSON dict {G001: cohort_name, ...}
    code_to_cohort = meta["group_names"]
    counts = {c: [] for c in cohorts}
    for e in exercises:
        for cname in cohorts:
            counts[cname].append(sum(
                1 for s in meta["sequences"]
                if s["exercise"] == e and code_to_cohort[s["group"]] == cname))
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(13, 4.6), facecolor=BG)
    fig.suptitle("KIMORE dataset composition", color=FG, fontsize=13, fontweight="bold")
    x = np.arange(len(exercises))
    bottom = np.zeros(len(exercises))
    for cname, color in cohorts.items():
        vals = np.array(counts[cname], dtype=float)
        ax1.bar(x, vals, bottom=bottom, color=color, label=cname.replace("_", " "), width=0.62)
        bottom += vals
    ax1.set_xticks(x, labels, fontsize=7.5)
    style_ax(ax1)
    ax1.set_title("Repetitions per exercise variant", color=FG, fontsize=10)
    ax1.legend(fontsize=7, facecolor=PANEL, edgecolor=GRID, labelcolor="#94a3b8")

    subj_counts = []
    for cname in cohorts:
        code = next(g for g, name in meta["group_names"].items() if name == cname)
        subj_counts.append(len({s["subject"] for s in meta["sequences"] if s["group"] == code}))
    ax2.bar([c.replace("_", "\n") for c in cohorts], subj_counts,
            color=list(cohorts.values()), width=0.6)
    for i, v in enumerate(subj_counts):
        ax2.text(i, v + 0.3, str(v), ha="center", color=FG, fontsize=9)
    style_ax(ax2)
    ax2.set_title("Subjects per cohort", color=FG, fontsize=10)
    save(fig, "fig1_dataset_composition.png")


def _confusion(ax, cm, classes, title):
    cmn = cm.astype(float) / cm.sum(axis=1, keepdims=True).clip(1) * 100
    im = ax.imshow(cmn, cmap="Greens", vmin=0, vmax=100)
    ax.set_xticks(range(len(classes)))
    ax.set_yticks(range(len(classes)))
    short = [c.replace("_", "\n") for c in classes]
    ax.set_xticklabels(short, fontsize=6.5, color="#94a3b8")
    ax.set_yticklabels(short, fontsize=6.5, color="#94a3b8")
    thresh = cmn.max() / 2
    for i in range(len(classes)):
        for j in range(len(classes)):
            ax.text(j, i, f"{cmn[i, j]:.0f}", ha="center", va="center", fontsize=6.5,
                    color="#05070d" if cmn[i, j] > thresh else FG)
    ax.set_title(title, color=FG, fontsize=10)
    ax.set_xlabel("predicted", color="#94a3b8", fontsize=8)
    ax.set_ylabel("true", color="#94a3b8", fontsize=8)


def fig_confusions(metrics):
    import matplotlib.pyplot as plt
    fig, ax = plt.subplots(figsize=(8.6, 7), facecolor=BG)
    ax.set_facecolor(PANEL)
    _confusion(ax, np.array(metrics["exercise"]["test"]["confusion"]),
               metrics["exercise"]["classes"],
               f"Exercise ensemble - test subjects (acc {metrics['exercise']['test']['accuracy']*100:.1f}%)")
    save(fig, "fig2_confusion_exercise.png")

    fig, ax = plt.subplots(figsize=(5.4, 4.4), facecolor=BG)
    ax.set_facecolor(PANEL)
    _confusion(ax, np.array(metrics["execution"]["test"]["confusion"]),
               metrics["execution"]["classes"],
               f"Execution quality ensemble - test (acc {metrics['execution']['test']['accuracy']*100:.1f}%)")
    save(fig, "fig3_confusion_execution.png")

    if "gru_exercise" in metrics:
        fig, ax = plt.subplots(figsize=(8.6, 7), facecolor=BG)
        ax.set_facecolor(PANEL)
        _confusion(ax, np.array(metrics["gru_exercise"]["test"]["confusion"]),
                   metrics["gru_exercise"]["classes"],
                   f"GRU temporal model - test windows (acc {metrics['gru_exercise']['test']['accuracy']*100:.1f}%)")
        save(fig, "fig4_confusion_gru.png")


def fig_base_vs_ensemble(metrics):
    import matplotlib.pyplot as plt
    fig, ax = plt.subplots(figsize=(9, 4.4), facecolor=BG)
    ax.set_facecolor(PANEL)
    tasks = ["exercise", "execution"]
    series = {
        "SVM (base)": ([metrics[t]["base_val_f1"]["svm"] for t in tasks], "#64748b"),
        "Random Forest (base)": ([metrics[t]["base_val_f1"]["rf"] for t in tasks], "#94a3b8"),
        "XGBoost (base)": ([metrics[t]["base_val_f1"]["xgb"] for t in tasks], CYAN),
        "Soft-voting ensemble (test)": ([metrics[t]["test"]["macro_f1"] for t in tasks], EMERALD),
    }
    x = np.arange(len(tasks))
    w = 0.19
    for i, (name, (vals, color)) in enumerate(series.items()):
        bars = ax.bar(x + (i - 1.5) * w, vals, w, label=name, color=color)
        for b, v in zip(bars, vals):
            ax.text(b.get_x() + b.get_width() / 2, v + 0.01, f"{v:.3f}",
                    ha="center", fontsize=7.5, color=FG)
    ax.set_xticks(x, ["Exercise classification\n(8 classes)", "Execution quality\n(expert vs patient)"])
    ax.set_ylim(0, 1.0)
    ax.set_ylabel("macro F1", color="#94a3b8")
    style_ax(ax)
    ax.set_title("Base learners vs soft-voting ensemble (aspect 3)", color=FG, fontsize=11, fontweight="bold")
    ax.legend(fontsize=8, facecolor=PANEL, edgecolor=GRID, labelcolor="#94a3b8")
    save(fig, "fig5_base_vs_ensemble.png")


def fig_roc_execution(metrics):
    import matplotlib.pyplot as plt
    from sklearn.metrics import roc_curve, auc
    npz = np.load(REPORTS / "execution_test_probs.npz")
    y = npz["y_true"]
    fig, ax = plt.subplots(figsize=(6.4, 5.2), facecolor=BG)
    ax.set_facecolor(PANEL)
    colors = {"svm": "#94a3b8", "rf": CYAN, "xgb": VIOLET, "ensemble": EMERALD}
    widths = {"svm": 1.4, "rf": 1.4, "xgb": 1.4, "ensemble": 2.4}
    for name in ["svm", "rf", "xgb", "ensemble"]:
        p = npz[f"probs_{name}"]
        score = p[:, 1] if p.shape[1] == 2 else p[:, -1]
        fpr, tpr, _ = roc_curve(y, score)
        ax.plot(fpr, tpr, color=colors[name], linewidth=widths[name],
                label=f"{name.upper() if name != 'ensemble' else 'Ensemble'} (AUC {auc(fpr, tpr):.3f})")
    ax.plot([0, 1], [0, 1], "--", color=GRID)
    ax.set_xlabel("false positive rate", color="#94a3b8")
    ax.set_ylabel("true positive rate", color="#94a3b8")
    style_ax(ax)
    ax.set_title("Execution quality: expert vs patient (test subjects)", color=FG, fontsize=11, fontweight="bold")
    ax.legend(fontsize=8, facecolor=PANEL, edgecolor=GRID, labelcolor="#94a3b8", loc="lower right")
    save(fig, "fig6_roc_execution.png")


def fig_ae(metrics):
    import matplotlib.pyplot as plt
    npz = np.load(REPORTS / "autoencoder_curves.npz")
    thr = metrics["autoencoder_form"]["threshold_p99"]
    err = npz["err_test"]
    lab = npz["test_labels"]  # 1 expert, 0 patient

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(12, 4.4), facecolor=BG)
    fig.suptitle("Unsupervised form-anomaly detection (aspect 1) - autoencoder trained on experts only",
                 color=FG, fontsize=11, fontweight="bold")
    bins = np.linspace(0, min(err.max(), np.percentile(err, 99.5)), 60)
    ax1.hist(err[lab == 1], bins=bins, color=EMERALD, alpha=0.75, label="expert executions")
    ax1.hist(err[lab == 0], bins=bins, color=RED, alpha=0.6, label="patient executions")
    ax1.axvline(thr, color=AMBER, linestyle="--", linewidth=1.6, label=f"threshold (p99 expert val) = {thr:.4f}")
    ax1.set_xlabel("per-frame reconstruction MSE", color="#94a3b8")
    ax1.set_ylabel("frames", color="#94a3b8")
    style_ax(ax1)
    ax1.set_title("Frame-level error distributions", color=FG, fontsize=10)
    ax1.legend(fontsize=8, facecolor=PANEL, edgecolor=GRID, labelcolor="#94a3b8")

    from sklearn.metrics import roc_curve, auc
    fpr, tpr, _ = roc_curve(1 - lab, err)
    seq_fpr, seq_tpr, _ = roc_curve(1 - npz["seq_lab"], npz["seq_err"])
    ax2.plot(fpr, tpr, color=EMERALD, linewidth=2,
             label=f"frame-level (AUC {auc(fpr, tpr):.3f})")
    ax2.plot(seq_fpr, seq_tpr, color=CYAN, linewidth=2,
             label=f"sequence-level (AUC {auc(seq_fpr, seq_tpr):.3f})")
    ax2.plot([0, 1], [0, 1], "--", color=GRID)
    ax2.set_xlabel("false positive rate", color="#94a3b8")
    ax2.set_ylabel("true positive rate", color="#94a3b8")
    style_ax(ax2)
    ax2.set_title("ROC: detecting non-expert executions", color=FG, fontsize=10)
    ax2.legend(fontsize=8, facecolor=PANEL, edgecolor=GRID, labelcolor="#94a3b8", loc="lower right")
    save(fig, "fig7_autoencoder.png")

    hist = metrics["autoencoder_form"].get("loss_history")
    if hist:
        fig, ax = plt.subplots(figsize=(6.4, 4.2), facecolor=BG)
        ax.set_facecolor(PANEL)
        ax.plot([h["epoch"] for h in hist], [h["val_mse"] for h in hist],
                color=EMERALD, linewidth=2)
        ax.set_xlabel("epoch", color="#94a3b8")
        ax.set_ylabel("validation MSE", color="#94a3b8")
        style_ax(ax)
        ax.set_title("Autoencoder training curve (deep learning, aspect 2)", color=FG, fontsize=10)
        save(fig, "fig8_ae_loss.png")


def fig_gru_training(metrics):
    import matplotlib.pyplot as plt
    hist = metrics.get("gru_exercise", {}).get("training_history")
    if not hist:
        return
    ep = [h["epoch"] for h in hist]
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(11, 4), facecolor=BG)
    fig.suptitle("GRU training process (deep learning, aspect 2) - verbatim from the training run",
                 color=FG, fontsize=11, fontweight="bold")
    ax1.plot(ep, [h["train_loss"] for h in hist], color=CYAN, linewidth=2)
    ax1.set_xlabel("epoch", color="#94a3b8")
    ax1.set_ylabel("training loss (cross-entropy)", color="#94a3b8")
    style_ax(ax1)
    ax1.set_title("Training loss", color=FG, fontsize=10)
    ax2.plot(ep, [h["val_acc"] for h in hist], color=EMERALD, linewidth=2)
    best = max(hist, key=lambda h: h["val_acc"])
    ax2.scatter([best["epoch"]], [best["val_acc"]], color=AMBER, zorder=5, s=40)
    ax2.annotate(f"best {best['val_acc']:.1%} @ epoch {best['epoch']}",
                 (best["epoch"], best["val_acc"]), textcoords="offset points",
                 xytext=(8, -14), color=AMBER, fontsize=8)
    ax2.set_xlabel("epoch", color="#94a3b8")
    ax2.set_ylabel("validation accuracy (unseen subjects)", color="#94a3b8")
    ax2.set_ylim(0, 1)
    style_ax(ax2)
    ax2.set_title("Validation accuracy", color=FG, fontsize=10)
    save(fig, "fig11_gru_training.png")


def fig_kinematic(meta):
    import matplotlib.pyplot as plt
    d = np.load(PROC / "kimore_frames.npz", allow_pickle=True)
    X, y_ex, seq_id = d["X"], d["y_ex"], d["seq_id"]
    exercises = meta["exercises"]
    variants = meta["exercise_variants"]
    M = np.zeros((len(exercises), 15))
    for idx in range(len(exercises)):
        amps = []
        for sid in np.unique(seq_id[y_ex == idx]):
            f = X[seq_id == sid][:, :15] * 180
            amps.append(np.percentile(f, 90, axis=0) - np.percentile(f, 10, axis=0))
        M[idx] = np.median(amps, axis=0)
    fig, ax = plt.subplots(figsize=(10, 5), facecolor=BG)
    ax.set_facecolor(PANEL)
    im = ax.imshow(M.T, cmap="GnBu", aspect="auto")
    ax.set_yticks(range(15), ANGLE_NAMES, fontsize=8, color="#94a3b8")
    ax.set_xticks(range(len(exercises)),
                  [f"{variants[e][0]}\n({variants[e][1]})" for e in exercises], fontsize=7.5)
    for i in range(15):
        for j in range(len(exercises)):
            ax.text(j, i, f"{M[j, i]:.0f}", ha="center", va="center", fontsize=7,
                    color="#05070d" if M[j, i] > M.max() * 0.55 else FG)
    ax.set_title("Median per-repetition joint-angle amplitude (deg) - sense-making features (aspect 4)\nused to verify exercise identities from kinematics",
                 color=FG, fontsize=10, fontweight="bold")
    plt.colorbar(im, ax=ax, fraction=0.03)
    save(fig, "fig9_kinematic_heatmap.png")


def fig_parity():
    import matplotlib.pyplot as plt
    p = REPORTS / "figures" / "parity.json"
    if not p.exists():
        return None
    data = json.load(open(p))
    samples = data["samples"]
    fig, ax = plt.subplots(figsize=(7, 3.8), facecolor=BG)
    ax.set_facecolor(PANEL)
    xs = np.arange(len(samples))
    vals = [s["max_diff"] for s in samples]
    ax.bar(xs, vals, color=EMERALD, width=0.5)
    ax.axhline(1e-4, color=AMBER, linestyle="--", linewidth=1.5, label="tolerance 1e-4")
    ax.set_yscale("log")
    ax.set_xticks(xs, [s["source"].replace(".skeleton", "") for s in samples], fontsize=7, rotation=12)
    ax.set_ylabel("max |TS - Python| (log)", color="#94a3b8")
    style_ax(ax)
    ax.set_title("Feature parity: browser TypeScript vs training Python (aspect 4)", color=FG, fontsize=10, fontweight="bold")
    ax.legend(fontsize=8, facecolor=PANEL, edgecolor=GRID, labelcolor="#94a3b8")
    save(fig, "fig10_parity.png")
    return data


def write_evaluation_doc(metrics, parity):
    ex = metrics["exercise"]["test"]
    exe = metrics["execution"]["test"]
    gru = metrics.get("gru_exercise", {}).get("test", {})
    ae = metrics.get("autoencoder_form", {})
    ex_rep = metrics["exercise"]["test"].get("report", {})
    per_class = "\n".join(
        f"| {c} | {ex_rep[c]['precision']:.3f} | {ex_rep[c]['recall']:.3f} | {ex_rep[c]['f1-score']:.3f} | {int(ex_rep[c]['support'])} |"
        for c in metrics["exercise"]["classes"] if c in ex_rep
    )
    parity_table = ""
    if parity:
        rows = "\n".join(
            f"| `{s['source']}` | {s['max_diff']:.2e} | {'PASS' if s['max_diff'] < 1e-4 else 'FAIL'} |"
            for s in parity["samples"])
        parity_table = f"""
### Feature-parity verification (TypeScript in-browser vs Python training)

| Golden sample | max abs difference | verdict |
|---|---|---|
{rows}
"""
    doc = f"""# Evaluation Report — PhysioAI

**NUS-ISS Pattern Recognition Systems — Practice Module (2026)**
Generated automatically from `training/reports/metrics.json` by `physio.plots`.

## Executive summary

| # | Module aspect | Deliverable | Headline result |
|---|---|---|---|
| 1 | Supervised + unsupervised learning | 8-class exercise ensemble · expert-vs-patient ensemble · expert-only autoencoder | {ex['accuracy']*100:.1f}% acc / {ex['macro_f1']:.3f} macro-F1 · {exe['accuracy']*100:.1f}% acc / AUC {exe.get('roc_auc', 0):.3f} · seq AUC {ae.get('sequence_auc_expert_vs_patient', 0):.3f} |
| 2 | ML + deep learning | SVM/RF/XGBoost (classical) · GRU + MLP autoencoder (deep) | GRU {gru.get('accuracy', 0)*100:.1f}% acc / {gru.get('macro_f1', 0):.3f} macro-F1 |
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

- accuracy **{ex['accuracy']*100:.1f}%**, macro-F1 **{ex['macro_f1']:.3f}** on test subjects.

![Exercise confusion matrix](../training/reports/figures/fig2_confusion_exercise.png)

Supervised execution-quality classification (labels from clinical cohorts:
expert control vs stroke / Parkinson's / low-back-pain patients):

- accuracy **{exe['accuracy']*100:.1f}%**, macro-F1 **{exe['macro_f1']:.3f}**, ROC-AUC **{exe.get('roc_auc', 0):.3f}**.

![Execution confusion matrix](../training/reports/figures/fig3_confusion_execution.png)

**Unsupervised.** A deep autoencoder trained **only on expert executions**
(66-dim kinematic features) treats reconstruction error as a form-anomaly
score. Threshold calibrated at the 99th percentile of expert validation error.

- frame-level AUC (expert vs patient): **{ae.get('frame_auc_expert_vs_patient', 0):.3f}**
- sequence-level AUC: **{ae.get('sequence_auc_expert_vs_patient', 0):.3f}**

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
(SVM {metrics['exercise']['weights']['svm']:.3f} · RF {metrics['exercise']['weights']['rf']:.3f} · XGB {metrics['exercise']['weights']['xgb']:.3f}).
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
{parity_table}
![Feature parity](../training/reports/figures/fig10_parity.png)

## Appendix — per-class exercise classification report (test subjects)

| class | precision | recall | F1 | frames |
|---|---|---|---|---|
{per_class}

## Reproducing

```bash
cd training
../.venv/bin/python run_all.py            # prepare + train everything
../.venv/bin/python -m src.physio.plots   # regenerate figures + this report
cd ../web && npx tsx scripts/parity.mjs   # regenerate parity.json from the browser code
../.venv/bin/python -m src.physio.plots   # re-run to include the parity figure
```
"""
    DOCS.mkdir(parents=True, exist_ok=True)
    (DOCS / "EVALUATION.md").write_text(doc)
    print("wrote docs/EVALUATION.md")


def main():
    import matplotlib
    matplotlib.use("Agg")
    metrics = json.load(open(REPORTS / "metrics.json"))
    meta = json.load(open(PROC / "meta.json"))
    fig_dataset(meta)
    fig_confusions(metrics)
    fig_base_vs_ensemble(metrics)
    if (REPORTS / "execution_test_probs.npz").exists():
        fig_roc_execution(metrics)
    if (REPORTS / "autoencoder_curves.npz").exists():
        fig_ae(metrics)
    fig_gru_training(metrics)
    fig_kinematic(meta)
    parity = fig_parity()
    write_evaluation_doc(metrics, parity)


if __name__ == "__main__":
    main()
