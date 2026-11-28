"""Temporal exercise recognition with a GRU (deep learning).

Sliding windows of W standardised feature frames -> 8-way exercise
classification. Windows are sampled from sequences (never split across the
train/val/test subject boundary), with mirror augmentation doubling the
training windows. Exported to ONNX with dynamic batch for browser inference.
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np

from .spec import REPO_ROOT

PROC = REPO_ROOT / "training" / "data" / "processed"
MODELS = REPO_ROOT / "training" / "models"
REPORTS = REPO_ROOT / "training" / "reports"

WINDOW = 32
STRIDE_TRAIN = 4
STRIDE_EVAL = 8


def build_windows(meta, d, augment_train=True, seed=42):
    X, y_ex, seq_id = d["X"], d["y_ex"], d["seq_id"]
    frame_split = d["frame_split"]
    mean = np.array(meta["feature_mean"], dtype=np.float32)
    std = np.array(meta["feature_std"], dtype=np.float32)
    Xn = (X - mean) / std
    n_seq = int(seq_id.max()) + 1
    seq_split = {}
    seq_label = {}
    for sid in range(n_seq):
        m = seq_id == sid
        seq_split[sid] = str(frame_split[m][0])
        seq_label[sid] = int(y_ex[m][0])

    from .features import mirror_features

    def windows_for(split, stride, mirror=False):
        xs, ys = [], []
        for sid in range(n_seq):
            if seq_split[sid] != split:
                continue
            f = Xn[seq_id == sid]
            if mirror:
                f = np.vstack([f, mirror_features(f)])
            if len(f) < WINDOW:
                pad = np.repeat(f[-1:], WINDOW - len(f), axis=0)
                f = np.vstack([f, pad])
            for s in range(0, len(f) - WINDOW + 1, stride):
                xs.append(f[s : s + WINDOW])
                ys.append(seq_label[sid])
        return (np.array(xs, dtype=np.float32), np.array(ys, dtype=np.int64))

    tr = windows_for("train", STRIDE_TRAIN, mirror=augment_train)
    va = windows_for("val", STRIDE_EVAL)
    te = windows_for("test", STRIDE_EVAL)
    return tr, va, te


class GRUClassifier:
    """GRU over a feature window; kept as a plain callable for torch.onnx."""

    def __init__(self, dim_in: int, n_classes: int, hidden=64):
        import torch.nn as nn
        self.rnn = nn.GRU(dim_in, hidden, num_layers=2, batch_first=True,
                          dropout=0.2)
        self.head = nn.Sequential(nn.LayerNorm(hidden), nn.Linear(hidden, n_classes))

    def parameters(self):
        return list(self.rnn.parameters()) + list(self.head.parameters())

    def __call__(self, x):
        out, _ = self.rnn(x)
        return self.head(out[:, -1])


def main():
    import torch
    from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, f1_score

    torch.manual_seed(42)
    d = np.load(PROC / "kimore_frames.npz", allow_pickle=True)
    meta = json.load(open(PROC / "meta.json"))
    ex_classes = [f"{meta['exercise_variants'][c][0]}_{meta['exercise_variants'][c][1]}"
                  for c in meta["exercises"]]

    (Xtr, ytr), (Xva, yva), (Xte, yte) = build_windows(meta, d)
    print(f"windows: train={len(Xtr)} val={len(Xva)} test={len(Xte)}")

    dim_in, n_classes = Xtr.shape[2], len(ex_classes)
    model = GRUClassifier(dim_in, n_classes, hidden=96)
    opt = torch.optim.Adam(model.parameters(), lr=5e-4, weight_decay=1e-3)
    lossf = torch.nn.CrossEntropyLoss(
        weight=torch.tensor(
            len(ytr) / (n_classes * np.bincount(ytr, minlength=n_classes)),
            dtype=torch.float32,
        ),
    )

    device = "mps" if torch.backends.mps.is_available() else "cpu"
    tr_tensor = torch.tensor(Xtr)
    tr_labels = torch.tensor(ytr)
    model.rnn.to(device)
    model.head.to(device)
    lossf.to(device)

    best_val, best_state, patience = 0.0, None, 12
    history: list[dict] = []
    batch = 256
    n = len(Xtr)
    for epoch in range(60):
        model.rnn.train()
        model.head.train()
        perm = torch.randperm(n)
        tot = 0.0
        for i in range(0, n, batch):
            idx = perm[i : i + batch]
            x = tr_tensor[idx].to(device)
            y = tr_labels[idx].to(device)
            opt.zero_grad()
            loss = lossf(model(x), y)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 5.0)
            opt.step()
            tot += float(loss.detach()) * len(idx)
        model.rnn.eval()
        model.head.eval()
        with torch.no_grad():
            pv = []
            for i in range(0, len(Xva), 512):
                x = torch.tensor(Xva[i : i + 512]).to(device)
                pv.append(model(x).argmax(1).cpu().numpy())
            va_acc = accuracy_score(yva, np.concatenate(pv))
        train_loss = tot / n
        history.append({"epoch": epoch + 1, "train_loss": round(train_loss, 5),
                        "val_acc": round(float(va_acc), 4)})
        print(f"epoch {epoch + 1}: train_loss={train_loss:.4f} val_acc={va_acc:.4f}")
        if va_acc > best_val:
            best_val, best_state, patience = va_acc, {
                "rnn": {k: v.clone() for k, v in model.rnn.state_dict().items()},
                "head": {k: v.clone() for k, v in model.head.state_dict().items()},
            }, 8
        else:
            patience -= 1
            if patience == 0:
                print("early stop")
                break
    if best_state:
        model.rnn.load_state_dict(best_state["rnn"])
        model.head.load_state_dict(best_state["head"])

    model.rnn.eval()
    model.head.eval()
    def predict(arr):
        outs = []
        with torch.no_grad():
            for i in range(0, len(arr), 512):
                x = torch.tensor(arr[i : i + 512]).to(device)
                outs.append(torch.softmax(model(x), 1).cpu().numpy())
        return np.vstack(outs)

    probs = predict(Xte)
    pred = probs.argmax(1)
    metrics = {
        "classes": ex_classes,
        "window": WINDOW,
        "hyperparameters": {
            "architecture": "GRU(66->96, 2 layers, dropout 0.2) -> LayerNorm -> Linear(96->8)",
            "optimizer": "Adam lr=5e-4, weight_decay=1e-3, clip 5.0",
            "batch_size": 256,
            "window_frames": WINDOW,
            "train_stride": STRIDE_TRAIN,
            "mirror_augmentation": True,
            "max_epochs": 60,
            "early_stop_patience": 12,
            "loss": "cross-entropy, inverse-frequency class weights",
        },
        "training_history": history,
        "best_val_acc": best_val,
        "test": {
            "accuracy": float(accuracy_score(yte, pred)),
            "macro_f1": float(f1_score(yte, pred, average="macro")),
            "confusion": confusion_matrix(yte, pred).tolist(),
            "report": classification_report(yte, pred, target_names=ex_classes,
                                            output_dict=True),
        },
    }
    print(f"GRU test: acc={metrics['test']['accuracy']:.3f} "
          f"macroF1={metrics['test']['macro_f1']:.3f}")
    metrics["test"]["note"] = "window-level metrics; sequence-level voting implemented in app"

    MODELS.mkdir(parents=True, exist_ok=True)
    REPORTS.mkdir(parents=True, exist_ok=True)

    class Wrapped(torch.nn.Module):
        def __init__(self, rnn, head):
            super().__init__()
            self.rnn, self.head = rnn, head

        def forward(self, x):
            out, _ = self.rnn(x)
            return self.head(out[:, -1])

    wrapped = Wrapped(model.rnn, model.head).eval().to("cpu")
    dummy = torch.zeros(1, WINDOW, dim_in)
    onnx_path = MODELS / "exercise_gru.onnx"
    torch.onnx.export(
        wrapped, dummy, str(onnx_path),
        input_names=["features_window"], output_names=["logits"],
        dynamic_axes={"features_window": {0: "batch"}, "logits": {0: "batch"}},
        opset_version=15,
    )
    # torch's new exporter splits weights into external files; rebundle into a
    # single .onnx so onnxruntime-web can load it with one URL
    import onnx
    m = onnx.load(str(onnx_path), load_external_data=True)
    onnx.save_model(m, str(onnx_path) + ".single", save_as_external_data=False)
    onnx_path = onnx_path.with_name(onnx_path.name)
    import os
    os.replace(str(onnx_path) + ".single", str(onnx_path))
    for stray in MODELS.glob("exercise_gru.onnx.*"):
        stray.unlink()
    with open(MODELS / "exercise_gru.json", "w") as f:
        json.dump({
            "classes": ex_classes, "window": WINDOW, "dim": dim_in,
            "metrics_test": {"accuracy": metrics["test"]["accuracy"],
                             "macro_f1": metrics["test"]["macro_f1"]},
            "onnx": str(onnx_path),
        }, f, indent=1)
    try:
        existing = json.load(open(REPORTS / "metrics.json"))
    except FileNotFoundError:
        existing = {}
    existing["gru_exercise"] = metrics
    with open(REPORTS / "metrics.json", "w") as f:
        json.dump(existing, f, indent=1)
    print("saved GRU model + metrics")


if __name__ == "__main__":
    main()
