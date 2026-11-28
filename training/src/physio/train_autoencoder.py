"""Unsupervised form-anomaly detection with a deep autoencoder.

The autoencoder is trained ONLY on frames from the healthy expert cohort
(G001) across all exercises. At inference, the per-frame reconstruction error
acts as an "unusual movement" score: executions that deviate from expert
kinematics (patient cohorts, or a user performing an exercise with poor form)
score high. Threshold = 99th percentile of healthy validation error.

Evaluated as: (a) frame-level ROC-AUC expert-vs-patient, (b) sequence-level
AUC using mean error per sequence. Exported to ONNX (input -> recon output).
"""
from __future__ import annotations

import json

import numpy as np

from .spec import REPO_ROOT

PROC = REPO_ROOT / "training" / "data" / "processed"
MODELS = REPO_ROOT / "training" / "models"
REPORTS = REPO_ROOT / "training" / "reports"


def make_ae(dim: int):
    import torch
    import torch.nn as nn

    class AE(nn.Module):
        def __init__(self):
            super().__init__()
            self.encoder = nn.Sequential(
                nn.Linear(dim, 48), nn.ReLU(),
                nn.Linear(48, 24), nn.ReLU(),
                nn.Linear(24, 12),
            )
            self.decoder = nn.Sequential(
                nn.Linear(12, 24), nn.ReLU(),
                nn.Linear(24, 48), nn.ReLU(),
                nn.Linear(48, dim),
            )

        def forward(self, x):
            return self.decoder(self.encoder(x))

    return AE()


def main():
    import torch
    from sklearn.metrics import roc_auc_score

    torch.manual_seed(42)
    d = np.load(PROC / "kimore_frames.npz", allow_pickle=True)
    meta = json.load(open(PROC / "meta.json"))
    X, y_ex, y_grp, seq_id = d["X"], d["y_ex"], d["y_grp"], d["seq_id"]
    fs = d["frame_split"]

    mean = np.array(meta["feature_mean"], dtype=np.float32)
    std = np.array(meta["feature_std"], dtype=np.float32)
    Xn = ((X - mean) / std).astype(np.float32)

    g_expert = meta["groups"].index("G001")
    patient_groups = [meta["groups"].index(g) for g in ("G003", "G004", "G005")]

    # restrict to every 3rd frame for AE training efficiency
    step = np.arange(0, len(Xn), 3)
    train_mask = (fs == "train") & (y_grp == g_expert)
    val_mask = (fs == "val") & (y_grp == g_expert)
    te_expert = (fs == "test") & (y_grp == g_expert)
    te_patient = (fs == "test") & np.isin(y_grp, patient_groups)

    Xtr = Xn[train_mask][::3]
    Xva = Xn[val_mask][::3]
    print(f"AE train (expert frames): {len(Xtr)}, val: {len(Xva)}")

    device = "mps" if torch.backends.mps.is_available() else "cpu"
    ae = make_ae(Xn.shape[1]).to(device)
    opt = torch.optim.Adam(ae.parameters(), lr=1e-3, weight_decay=1e-5)
    lossf = torch.nn.MSELoss()

    def run_batched(arr, fn):
        outs = []
        with torch.no_grad():
            for i in range(0, len(arr), 2048):
                x = torch.tensor(arr[i : i + 2048]).to(device)
                outs.append(fn(x).cpu().numpy())
        return np.concatenate(outs)

    err_history: list[dict] = []

    def val_loss(epoch: int) -> float:
        ae.eval()
        v = float(run_batched(Xva, lambda x: ((ae(x) - x) ** 2).mean(1)).mean())
        err_history.append({"epoch": epoch, "val_mse": v})
        return v

    best, best_state, patience = 1e9, None, 10
    batch = 1024
    n = len(Xtr)
    for epoch in range(80):
        ae.train()
        perm = np.random.permutation(n)
        tot = 0.0
        for i in range(0, n, batch):
            idx = perm[i : i + batch]
            x = torch.tensor(Xtr[idx]).to(device)
            opt.zero_grad()
            loss = lossf(ae(x), x)
            loss.backward()
            opt.step()
            tot += float(loss) * len(idx)
        vl = val_loss(epoch + 1)
        print(f"epoch {epoch + 1}: train={tot / n:.5f} val={vl:.5f}")
        if vl < best - 1e-6:
            best, patience = vl, 10
            best_state = {k: v.clone() for k, v in ae.state_dict().items()}
        else:
            patience -= 1
            if patience == 0:
                print("early stop")
                break
    if best_state:
        ae.load_state_dict(best_state)

    ae.eval()
    def recon_error(arr):
        return run_batched(arr, lambda x: ((ae(x) - x) ** 2).mean(1))

    err_va = recon_error(Xva)
    threshold = float(np.percentile(err_va, 99))
    print(f"threshold(p99 healthy val)={threshold:.5f}")

    te_mask = te_expert | te_patient
    te_frames = Xn[te_mask][::2]
    te_labels = (y_grp[te_mask][::2] == g_expert).astype(int)  # 1 expert, 0 patient
    err_te = recon_error(te_frames)
    frame_auc = float(roc_auc_score(1 - te_labels, err_te))  # anomaly=patient

    # sequence-level: mean error per test sequence
    seq_aucs = {}
    seq_ids = np.unique(seq_id[fs == "test"])
    seq_err, seq_lab = [], []
    for sid in seq_ids:
        m = (seq_id == sid)
        g = int(y_grp[m][0])
        if g == g_expert:
            lab = 1
        elif g in patient_groups:
            lab = 0
        else:
            continue
        seq_err.append(float(recon_error(Xn[m][::4]).mean()))
        seq_lab.append(lab)
    seq_auc = float(roc_auc_score(1 - np.array(seq_lab), np.array(seq_err)))
    print(f"frame AUC={frame_auc:.3f}  sequence AUC={seq_auc:.3f}")

    metrics = {
        "hyperparameters": {
            "architecture": "Linear(66->48)-ReLU-Linear(48->24)-ReLU-Linear(24->12) | decoder mirrored",
            "training_data": "expert cohort (G001) train-split frames only, all exercises",
            "optimizer": "Adam lr=1e-3, weight_decay=1e-5, MSE loss",
            "batch_size": 1024,
            "max_epochs": 80,
            "early_stop_patience": 10,
            "threshold_rule": "p99 of expert validation reconstruction error",
        },
        "threshold_p99": threshold,
        "frame_auc_expert_vs_patient": frame_auc,
        "sequence_auc_expert_vs_patient": seq_auc,
        "n_train_frames": int(len(Xtr)),
    }

    # curve data for the evaluation report (ROC + error distributions)
    np.savez_compressed(
        REPORTS / "autoencoder_curves.npz",
        err_val_expert=err_va,
        err_test=err_te,
        test_labels=te_labels,  # 1 expert, 0 patient
        seq_err=np.array(seq_err),
        seq_lab=np.array(seq_lab),
        loss_history=json.dumps(err_history),
    )
    metrics["loss_history"] = err_history

    MODELS.mkdir(parents=True, exist_ok=True)
    REPORTS.mkdir(parents=True, exist_ok=True)
    dummy = torch.zeros(1, Xn.shape[1])
    onnx_path = MODELS / "form_autoencoder.onnx"
    torch.onnx.export(
        ae.eval().to("cpu"), dummy, str(onnx_path),
        input_names=["features"], output_names=["reconstruction"],
        dynamic_axes={"features": {0: "batch"}, "reconstruction": {0: "batch"}},
        opset_version=15,
    )
    # inline any external weight files into a single .onnx (browser-friendly)
    import onnx as _onnx
    import os as _os
    m = _onnx.load(str(onnx_path), load_external_data=True)
    _onnx.save_model(m, str(onnx_path) + ".single", save_as_external_data=False)
    _os.replace(str(onnx_path) + ".single", str(onnx_path))
    for stray in MODELS.glob("form_autoencoder.onnx.*"):
        stray.unlink()
    with open(MODELS / "form_autoencoder.json", "w") as f:
        json.dump({
            "threshold": threshold, "dim": int(Xn.shape[1]),
            "metrics": metrics, "onnx": str(onnx_path),
        }, f, indent=1)
    try:
        existing = json.load(open(REPORTS / "metrics.json"))
    except FileNotFoundError:
        existing = {}
    existing["autoencoder_form"] = metrics
    with open(REPORTS / "metrics.json", "w") as f:
        json.dump(existing, f, indent=1)
    print("saved AE model + metrics")


if __name__ == "__main__":
    main()
