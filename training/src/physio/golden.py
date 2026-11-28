"""Golden samples for Python <-> TypeScript feature parity testing.

Picks frames from three different exercises, stores canonical joints and the
Python-computed features. The web app's /debug page recomputes features from
the same joints and compares, catching any drift between implementations.
"""
from __future__ import annotations

import json

import numpy as np

from .features import sequence_features
from .kimore import load_all
from .spec import REPO_ROOT

PROC = REPO_ROOT / "training" / "data" / "processed"
SHARED = REPO_ROOT / "shared"


def main():
    seqs = load_all(PROC.parent / "raw" / "kimore_egcn" / "skeleton",
                    cache=PROC / "kimore_cache.npz")
    picks = []
    for ex, t in [("E002", 100), ("E009", 100), ("E005", 60)]:
        s = next(x for x in seqs if x["exercise"] == ex and x["n_frames"] > t + 1
                 and x["group"] == "G001")
        joints = s["joints"][t]
        feats = sequence_features(joints[None])[0]
        picks.append({
            "source": s["file"],
            "frame": t,
            "joints": np.round(joints, 6).tolist(),
            "features": np.round(feats, 6).tolist(),
        })
    out = {"spec_version": 1, "samples": picks}
    with open(SHARED / "golden.json", "w") as f:
        json.dump(out, f, indent=1)
    print(f"wrote {len(picks)} golden samples to shared/golden.json")


if __name__ == "__main__":
    main()
