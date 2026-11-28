"""Shared feature specification loader.

The canonical spec (shared/features-spec.json) is the single source of truth
used by both the Python training pipeline and the TypeScript inference code in
the web app. Never hardcode joint indices or feature layouts here.
"""
from __future__ import annotations

import json
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
SPEC_PATH = REPO_ROOT / "shared" / "features-spec.json"

_spec_cache: dict | None = None


def load_spec() -> dict:
    global _spec_cache
    if _spec_cache is None:
        with open(SPEC_PATH) as f:
            _spec_cache = json.load(f)
    return _spec_cache


JOINTS: list[str] = load_spec()["joints"]
JOINT_IDX = {name: i for i, name in enumerate(JOINTS)}
KINECT_MAP: dict[str, int] = load_spec()["source_maps"]["kinect25"]
N_ANGLES = len(load_spec()["angles"])
FEATURE_DIM = load_spec()["feature_order"]["dim"]


def feature_names() -> list[str]:
    """Ordered feature names matching the vector layout."""
    names = [a["name"] for a in load_spec()["angles"]]
    for j in JOINTS:
        names += [f"{j}_x", f"{j}_y", f"{j}_z"]
    return names
