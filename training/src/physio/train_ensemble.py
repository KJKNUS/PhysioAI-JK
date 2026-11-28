"""Ensemble posture classifier (supervised, classical ML).

Trains two soft-voting ensembles on per-frame kinematic features:
  1. exercise  - which of the 8 KIMORE exercises is being performed
  2. execution - healthy-expert vs patient execution (form correctness)

Base learners: RBF-SVM, Random Forest, XGBoost. Voting weights are the
validation macro-F1 of each base model. All three bases are exported to ONNX;
the web app combines them with the same weights (hybrid ensemble aspect).
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from sklearn.metrics import (accuracy_score, classification_report,
                             confusion_matrix, f1_score, roc_auc_score)
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC
from sklearn.ensemble import RandomForestClassifier

from .spec import FEATURE_DIM, REPO_ROOT

PROC = REPO_ROOT / "training" / "data" / "processed"
MODELS = REPO_ROOT / "training" / "models"
REPORTS = REPO_ROOT / "training" / "reports"

CORRECTNESS_GROUPS = {"control_expert": 1, "patient_stroke": 0,
                      "patient_parkinson": 0, "patient_low_back_pain": 0}


def load_tables():
    d = np.load(PROC / "kimore_frames.npz", allow_pickle=True)
    meta = json.load(open(PROC / "meta.json"))
    return d, meta


def split_masks(d):
    fs = d["frame_split"]
    return fs == "train", fs == "val", fs == "test"


def _make_bases(random_state: int, n_classes: int):
    svm = make_pipeline(
        StandardScaler(),
        SVC(kernel="rbf", C=4.0, gamma="scale", probability=True,
            random_state=random_state, cache_size=512),
    )
    rf = RandomForestClassifier(
        n_estimators=300, min_samples_leaf=2, n_jobs=-1,
        random_state=random_state, class_weight="balanced_subsample",
    )
    return {"svm": svm, "rf": rf}


def _fit_xgb(X, y, seed, n_classes):
    import xgboost as xgb
    return xgb.XGBClassifier(
        n_estimators=300, max_depth=6, learning_rate=0.15, subsample=0.8,
        colsample_bytree=0.8, reg_lambda=1.0, tree_method="hist",
        random_state=seed, n_jobs=-1, eval_metric="mlogloss",
    )


def proba(model, X):
    import xgboost as xgb
    if isinstance(model, xgb.XGBClassifier):
        return model.predict_proba(X)
    return model.predict_proba(X)


def export_onnx(models: dict, task: str, n_classes: int):
    """Export each base learner to ONNX. Inputs are RAW (unstandardised)
    features; the SVM pipeline carries its own scaler, RF/XGB are
    scale-invariant trees, so the web app feeds raw features to every model."""
    import onnx
    from skl2onnx import to_onnx
    from skl2onnx.common.data_types import FloatTensorType as SklTensor
    import onnxmltools
    from onnxmltools.convert.common.data_types import FloatTensorType

    init = [("features", FloatTensorType([None, FEATURE_DIM]))]
    paths = {}
    paths["svm"] = MODELS / f"{task}_svm.onnx"
    onnx.save_model(
        to_onnx(models["svm"], initial_types=[("input", SklTensor([None, FEATURE_DIM]))],
                options={id(models["svm"]): {"zipmap": False}}),
        str(paths["svm"]))
    paths["rf"] = MODELS / f"{task}_rf.onnx"
    onnx.save_model(
        to_onnx(models["rf"], initial_types=[("input", SklTensor([None, FEATURE_DIM]))],
                options={id(models["rf"]): {"zipmap": False}}),
        str(paths["rf"]))
    xgb_onnx = onnxmltools.convert_xgboost(models["xgb"], initial_types=init, target_opset=15)
    paths["xgb"] = MODELS / f"{task}_xgb.onnx"
    onnxmltools.save_model(xgb_onnx, str(paths["xgb"]))
    return {k: str(v) for k, v in paths.items()}


def run_task(task: str, X_tr, y_tr, X_va, y_va, X_te, y_te, classes, meta) -> dict:
    seed = 42
    n_classes = len(classes)
    bases = _make_bases(seed, n_classes)
    print(f"[{task}] fitting SVM (RBF) ...", flush=True)
    bases["svm"].fit(X_tr, y_tr)
    print(f"[{task}] fitting Random Forest (300 trees) ...", flush=True)
    bases["rf"].fit(X_tr, y_tr)
    print(f"[{task}] fitting XGBoost ...", flush=True)
    bases["xgb"] = _fit_xgb(X_tr, y_tr, seed, n_classes).fit(X_tr, y_tr)

    weights = {}
    val_probs = {}
    for name, m in bases.items():
        p = proba(m, X_va)
        val_probs[name] = p
        pred = p.argmax(axis=1)
        if n_classes == 2 and p.shape[1] == 2:
            f1 = f1_score(y_va, pred, average="macro")
            auc = roc_auc_score(y_va, p[:, 1])
        else:
            f1 = f1_score(y_va, pred, average="macro")
            auc = None
        weights[name] = float(max(f1, 1e-3))
        acc = accuracy_score(y_va, pred)
        print(f"  {name}: val acc={acc:.3f} macroF1={f1:.3f}" + (f" auc={auc:.3f}" if auc else ""))

    wsum = sum(weights.values())
    wnorm = {k: v / wsum for k, v in weights.items()}
    ens_val = sum(wnorm[k] * val_probs[k] for k in bases)

    te_probs = {k: proba(m, X_te) for k, m in bases.items()}
    ens_te = sum(wnorm[k] * te_probs[k] for k in bases)

    # persist test probabilities for ROC curves in the evaluation report
    REPORTS.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(
        REPORTS / f"{task}_test_probs.npz",
        **{f"probs_{k}": v for k, v in te_probs.items()},
        probs_ensemble=ens_te,
        y_true=y_te,
        base_val_f1=np.array([weights["svm"], weights["rf"], weights["xgb"]]),
    )

    def evaluate(probs, y, split):
        pred = probs.argmax(axis=1)
        rep = classification_report(y, pred, target_names=classes, output_dict=True)
        out = {
            "accuracy": float(accuracy_score(y, pred)),
            "macro_f1": float(f1_score(y, pred, average="macro")),
            "confusion": confusion_matrix(y, pred).tolist(),
            "report": rep,
        }
        if n_classes == 2 and probs.shape[1] == 2:
            out["roc_auc"] = float(roc_auc_score(y, probs[:, 1]))
        print(f"  ensemble {split}: acc={out['accuracy']:.3f} "
              f"macroF1={out['macro_f1']:.3f}")
        return out

    metrics = {
        "classes": classes,
        "n_classes": n_classes,
        "hyperparameters": {
            "svm": "Pipeline(StandardScaler -> SVC rbf, C=4.0, gamma=scale, probability=True)",
            "rf": "RandomForestClassifier(n_estimators=300, min_samples_leaf=2, class_weight=balanced_subsample)",
            "xgb": "XGBClassifier(n_estimators=300, max_depth=6, lr=0.15, subsample=0.8, colsample_bytree=0.8, tree_method=hist)",
            "voting": "soft-voting, weights = validation macro-F1 per base model",
            "features": "66 = 15 joint angles (deg/180) + 17 joints x 3 normalised coords",
            "train_subsample_fraction": 0.22,
        },
        "weights": wnorm,
        "base_val_f1": weights,
        "val": evaluate(ens_val, y_va, "val"),
        "test": evaluate(ens_te, y_te, "test"),
    }
    onnx_paths = export_onnx(bases, task, n_classes)
    print(f"[{task}] exported ONNX: svm, rf, xgb", flush=True)

    model_meta = {
        "task": task,
        "classes": classes,
        "weights": wnorm,
        "onnx": onnx_paths,
        "class_labels": classes,
        "metrics_test": {"accuracy": metrics["test"]["accuracy"],
                         "macro_f1": metrics["test"]["macro_f1"]},
    }
    return {"metrics": metrics, "model_meta": model_meta}


def main():
    MODELS.mkdir(parents=True, exist_ok=True)
    REPORTS.mkdir(parents=True, exist_ok=True)
    d, meta = load_tables()
    tr, va, te = split_masks(d)
    X, y_ex, y_grp = d["X"], d["y_ex"], d["y_grp"]
    ex_classes = [f"{meta['exercise_variants'][c][0]}_{meta['exercise_variants'][c][1]}"
                  for c in meta["exercises"]]

    rng = np.random.default_rng(42)
    tr_sub = rng.choice(tr.nonzero()[0], size=int(tr.sum() * 0.22), replace=False)
    va_sub = rng.choice(va.nonzero()[0], size=int(va.sum() * 0.6), replace=False)
    te_sub = rng.choice(te.nonzero()[0], size=int(te.sum() * 0.4), replace=False)
    print(f"subsampled frames: train={len(tr_sub)} val={len(va_sub)} test={len(te_sub)}")

    results = {}
    results["exercise"] = run_task(
        "exercise",
        X[tr_sub], y_ex[tr_sub], X[va_sub], y_ex[va_sub], X[te_sub], y_ex[te_sub],
        ex_classes, meta,
    )

    grp_names = [meta["group_names"][g] for g in meta["groups"]]
    keep = np.isin(y_grp, [meta["groups"].index(g) for g in
                           ["G001", "G003", "G004", "G005"]])
    # binary target: 1 = healthy expert execution, 0 = patient execution
    y_bin = (y_grp == meta["groups"].index("G001")).astype(np.int64)
    bin_classes = ["patient_execution", "expert_execution"]
    sel = {s: keep & m for s, m in zip(("tr", "va", "te"), (tr, va, te))}
    results["execution"] = run_task(
        "execution",
        X[sel["tr"]], y_bin[sel["tr"]], X[sel["va"]], y_bin[sel["va"]],
        X[sel["te"]], y_bin[sel["te"]],
        bin_classes, meta,
    )

    for task, res in results.items():
        with open(MODELS / f"{task}_ensemble.json", "w") as f:
            json.dump(res["model_meta"], f, indent=1)
    try:
        existing = json.load(open(REPORTS / "metrics.json"))
    except FileNotFoundError:
        existing = {}
    existing.update({t: r["metrics"] for t, r in results.items()})
    with open(REPORTS / "metrics.json", "w") as f:
        json.dump(existing, f, indent=1)
    print("saved metrics + model metadata")


if __name__ == "__main__":
    main()
