"""Build the ML dataset tables from raw KIMORE sequences.

Outputs (training/data/processed/):
  kimore_frames.npz  - per-frame features + labels + provenance
  meta.json          - classes, splits, standardisation stats, kinematics profile
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np

from . import kimore
from .features import sequence_features
from .spec import FEATURE_DIM, REPO_ROOT

DATA_DIR = REPO_ROOT / "training" / "data"
RAW_DIR = DATA_DIR / "raw" / "kimore_egcn" / "skeleton"
PROC_DIR = DATA_DIR / "processed"


def build() -> dict:
    sequences = kimore.load_all(RAW_DIR, cache=PROC_DIR / "kimore_cache.npz")
    exercise_codes = sorted({s["exercise"] for s in sequences})
    group_codes = sorted({s["group"] for s in sequences})
    subjects = sorted({s["subject"] for s in sequences})
    splits = kimore.subject_split(subjects)

    ex_to_idx = {c: i for i, c in enumerate(exercise_codes)}
    grp_to_idx = {c: i for i, c in enumerate(group_codes)}

    X = np.zeros((0, FEATURE_DIM), dtype=np.float32)
    y_ex: list[int] = []
    y_grp: list[int] = []
    seq_id: list[int] = []
    subject_ids: list[str] = []
    frame_idx: list[int] = []
    seq_arrays: list[np.ndarray] = []
    seq_records: list[dict] = []

    for i, s in enumerate(sequences):
        feats = sequence_features(s["joints"])
        seq_arrays.append(feats.astype(np.float32))
        X = np.vstack([X, feats.astype(np.float32)])
        y_ex += [ex_to_idx[s["exercise"]]] * feats.shape[0]
        y_grp += [grp_to_idx[s["group"]]] * feats.shape[0]
        seq_id += [i] * feats.shape[0]
        subject_ids += [s["subject"]] * feats.shape[0]
        frame_idx += list(range(feats.shape[0]))
        seq_records.append({
            "id": i, "file": s["file"], "exercise": s["exercise"],
            "group": s["group"], "subject": s["subject"],
            "n_frames": int(feats.shape[0]),
        })

    split_of_subject = {}
    for name, lst in splits.items():
        for sub in lst:
            split_of_subject[sub] = name
    frame_split = np.array([split_of_subject[s] for s in subject_ids])

    train_mask = frame_split == "train"
    mean = X[train_mask].mean(axis=0)
    std = X[train_mask].std(axis=0)
    std[std < 1e-6] = 1.0

    # Kinematics profile per exercise (angle ranges in degrees) - used to
    # verify exercise identities and to author feedback rules.
    angle_names = ["elbow_l", "elbow_r", "shoulder_elev_l", "shoulder_elev_r",
                   "hip_l", "hip_r", "knee_l", "knee_r", "trunk_flex_sagittal",
                   "trunk_lean_frontal", "neck_flex", "shoulder_tilt",
                   "pelvis_tilt", "hip_abd_l", "hip_abd_r"]
    profile = {}
    for code, idx in ex_to_idx.items():
        m = np.array(y_ex) == idx
        ang = X[m, :15] * 180.0
        p2, p50, p98 = np.percentile(ang, [2, 50, 98], axis=0)
        rng = p98 - p2
        top = np.argsort(rng)[::-1][:4]
        profile[code] = {
            "n_sequences": sum(1 for r in seq_records if r["exercise"] == code),
            "n_frames": int(m.sum()),
            "most_mobile_angles": [
                {"angle": angle_names[i], "p2": round(float(p2[i]), 1),
                 "p50": round(float(p50[i]), 1), "p98": round(float(p98[i]), 1),
                 "range": round(float(rng[i]), 1)}
                for i in top
            ],
        }

    meta = {
        "n_sequences": len(sequences),
        "n_frames": int(X.shape[0]),
        "n_subjects": len(subjects),
        "exercises": exercise_codes,
        "groups": group_codes,
        "group_names": kimore.GROUPS,
        "exercise_variants": kimore.EXERCISES,
        "splits": {k: sorted(v) for k, v in splits.items()},
        "split_counts": {k: int((frame_split == k).sum()) for k in ("train", "val", "test")},
        "feature_mean": mean.tolist(),
        "feature_std": std.tolist(),
        "feature_dim": FEATURE_DIM,
        "kinematic_profile": profile,
        "sequences": seq_records,
    }

    PROC_DIR.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(
        PROC_DIR / "kimore_frames.npz",
        X=X,
        y_ex=np.array(y_ex, dtype=np.int64),
        y_grp=np.array(y_grp, dtype=np.int64),
        seq_id=np.array(seq_id, dtype=np.int64),
        frame_idx=np.array(frame_idx, dtype=np.int64),
        frame_split=frame_split,
    )
    with open(PROC_DIR / "meta.json", "w") as f:
        json.dump(meta, f, indent=1)

    print(f"frames: {X.shape[0]}, subjects: {len(subjects)}, "
          f"splits: {meta['split_counts']}")
    for code, p in profile.items():
        top = ", ".join(f"{a['angle']}(p2={a['p2']:.0f},p98={a['p98']:.0f})"
                        for a in p["most_mobile_angles"][:3])
        print(f"  {code}: {p['n_sequences']} seqs, mobile: {top}")
    return meta


if __name__ == "__main__":
    build()
