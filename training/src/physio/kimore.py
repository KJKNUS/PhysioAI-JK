"""KIMORE dataset parsing.

Reads Kinect v2 ``.skeleton`` files (segmented repetition set released with the
EGCN benchmark) into canonical joint sequences.

Filename convention: ``G{group:3}S{subject:3}E{exercise:3}R{rep:3}.skeleton``

Groups (clinical cohorts, per the KIMORE paper):
  G001 CG-E   control expert (physiotherapy students)
  G002 CG-NE  control non-expert
  G003 GPP-S  patients - stroke
  G004 GPP-P  patients - Parkinson's disease
  G005 GPP-B  patients - low back pain

Exercises E002..E009 are the 5 KIMORE exercises with the lateral ones split
into left/right variants (segmentation by the EGCN authors).

Reference: Capecci et al., "The KIMORE Dataset", IEEE TNSRE 2019.
Data source: https://github.com/bruceyo/EGCN (segmented skeletons).
"""
from __future__ import annotations

import hashlib
import re
from pathlib import Path

import numpy as np

from .spec import JOINTS, KINECT_MAP

GROUPS = {
    "G001": "control_expert",
    "G002": "control_non_expert",
    "G003": "patient_stroke",
    "G004": "patient_parkinson",
    "G005": "patient_low_back_pain",
}

# E-code -> (slug, side). Identities verified from skeleton kinematics (see
# prepare.py profile + wrist trajectory analysis in the project report):
#   E002 both-shoulder elevation 28-160 deg, straight elbows -> arm elevation
#   E003/E004 one-shoulder elevation + trunk lateral lean      -> trunk lean
#   E005/E006 horizontal arms, elbow swing ~30 deg             -> trunk rotation
#   E007/E008 wrists push forward/back from chest, alternating -> forward push
#   E009 knee 80 deg + hip 70 deg amplitude                    -> squat
EXERCISES = {
    "E002": ("double_arm_elevation", "center"),
    "E003": ("trunk_lean_reach", "left"),
    "E004": ("trunk_lean_reach", "right"),
    "E005": ("trunk_rotation", "left"),
    "E006": ("trunk_rotation", "right"),
    "E007": ("forward_push", "left"),
    "E008": ("forward_push", "right"),
    "E009": ("squat", "center"),
}

FNAME_RE = re.compile(r"G(\d+)S(\d+)E(\d+)R(\d+)\.skeleton", re.IGNORECASE)


def parse_skeleton(path: Path) -> np.ndarray:
    """Parse one .skeleton file -> (num_frames, len(JOINTS), 3) float32 array."""
    with open(path) as f:
        n_frames = int(f.readline())
        out = np.zeros((n_frames, len(JOINTS), 3), dtype=np.float32)
        for t in range(n_frames):
            n_bodies = int(f.readline())
            if n_bodies < 1:
                raise ValueError(f"{path.name}: frame {t} has no body")
            f.readline()  # body info line (timestamp, tracking states, ...)
            n_joints = int(f.readline())
            joints = np.zeros((n_joints, 3), dtype=np.float32)
            for j in range(n_joints):
                parts = f.readline().split()
                joints[j] = (float(parts[0]), float(parts[1]), float(parts[2]))
            for name, kinect_idx in KINECT_MAP.items():
                out[t, JOINTS.index(name)] = joints[kinect_idx]
    return out


def filename_meta(path: Path) -> dict:
    m = FNAME_RE.match(path.name)
    if not m:
        raise ValueError(f"unrecognised kimore filename: {path.name}")
    group, subject, exercise, rep = m.groups()
    return {
        "file": path.name,
        "group": f"G{group}",
        "subject": f"{group}-{subject}",  # subject ids restart within groups
        "exercise": f"E{exercise}",
        "rep": int(rep),
    }


def subject_split(subjects: list[str], seed: int = 42) -> dict[str, list[str]]:
    """Deterministic subject-level split: 70% train / 10% val / 20% test.

    Splitting by subject (not by repetition) proves the system generalises to
    people it has never seen.
    """
    def bucket(s: str) -> int:
        h = hashlib.sha256(f"{seed}:{s}".encode()).hexdigest()
        v = int(h[:8], 16) / 0xFFFFFFFF
        if v < 0.70:
            return 0
        if v < 0.80:
            return 1
        return 2

    splits: list[list[str]] = [[], [], []]
    for s in subjects:
        splits[bucket(s)].append(s)
    return {"train": splits[0], "val": splits[1], "test": splits[2]}


def load_all(skeleton_dir: Path, cache: Path | None = None) -> list[dict]:
    """Load every sequence. Returns list of dicts with meta + (T, J, 3) array.

    Results are cached as a single npz for fast reruns.
    """
    if cache is not None and cache.exists():
        data = np.load(cache, allow_pickle=True)
        return list(data["sequences"])

    sequences = []
    files = sorted(skeleton_dir.glob("*.skeleton"))
    for p in files:
        try:
            arr = parse_skeleton(p)
        except (ValueError, IndexError):
            continue
        if arr.shape[0] < 16:  # drop degenerate segments
            continue
        meta = filename_meta(p)
        meta["n_frames"] = int(arr.shape[0])
        meta["joints"] = arr
        sequences.append(meta)
    print(f"kimore: loaded {len(sequences)} sequences from {len(files)} files")

    if cache is not None:
        cache.parent.mkdir(parents=True, exist_ok=True)
        np.savez_compressed(cache, sequences=np.array(sequences, dtype=object))
    return sequences
