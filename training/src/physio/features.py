"""Canonical feature extraction.

Converts a (T, J, 3) canonical-joint sequence into per-frame feature vectors
following the shared spec: 15 joint angles (deg/180) + 17 normalized joints x 3.

The TypeScript mirror of this module lives in web/src/lib/pose/features.ts and
must produce bit-compatible output (verified via shared/golden.json).
"""
from __future__ import annotations

import numpy as np

from .spec import FEATURE_DIM, JOINT_IDX, load_spec

_spec = load_spec()
_ANGLES = _spec["angles"]
_NORM = _spec["normalization"]


def _v(a: np.ndarray, b: np.ndarray, c: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    return a - b, c - b


def angle_at(v1: np.ndarray, v2: np.ndarray) -> float:
    """Unsigned angle in degrees between two vectors (batched or single)."""
    n1 = np.linalg.norm(v1, axis=-1)
    n2 = np.linalg.norm(v2, axis=-1)
    denom = np.maximum(n1 * n2, 1e-8)
    cos = np.clip(np.sum(v1 * v2, axis=-1) / denom, -1.0, 1.0)
    return np.degrees(np.arccos(cos))


def plane_angle(v: np.ndarray, plane: str, ref: np.ndarray | None = None) -> float:
    """Angle of a segment vector within a plane, against a reference direction.

    sagittal (y,z) vs vertical up (0,1,0); frontal (x,y) vs vertical up or
    down; frontal vs horizontal axis (1,0,0). All unsigned, degrees.
    """
    if plane == "sagittal_vs_vertical":
        p = np.array([v[..., 1], v[..., 2]]).T
        r = np.array([1.0, 0.0])  # (y, z) projection: vertical up is +y
    elif plane == "frontal_vs_vertical":
        p = np.array([v[..., 0], v[..., 1]]).T
        r = np.array([0.0, 1.0])
    elif plane == "frontal_vs_vertical_down":
        p = np.array([v[..., 0], v[..., 1]]).T
        r = np.array([0.0, -1.0])
    elif plane == "frontal_vs_horizontal":
        p = np.array([v[..., 0], v[..., 1]]).T
        r = np.array([1.0, 0.0])
    elif plane == "sagittal_vs_segment":
        p = np.array([v[..., 1], v[..., 2]]).T
        r = np.array([ref[..., 1], ref[..., 2]]).T  # type: ignore[index]
    else:
        raise ValueError(f"unknown plane: {plane}")
    n1 = np.linalg.norm(p, axis=-1)
    n2 = np.linalg.norm(r)
    denom = np.maximum(n1 * n2, 1e-8)
    cos = np.clip(np.sum(p * r, axis=-1) / denom, -1.0, 1.0)
    return np.degrees(np.arccos(cos))


def auto_orient(seq: np.ndarray) -> np.ndarray:
    """Make axes consistent by construction: y up, x = subject right.

    Kinect camera space is already y-up; MediaPipe world space is y-down, but
    rather than trusting static flips we enforce the convention per frame.
    """
    out = seq.copy()
    ji = JOINT_IDX
    dy = out[:, ji["head"], 1] - out[:, ji["spine_base"], 1]
    out[dy < 0] *= np.array([1.0, -1.0, 1.0])  # flip y where head is below hips
    dx = out[:, ji["shoulder_r"], 0] - out[:, ji["shoulder_l"], 0]
    out[dx < 0] *= np.array([-1.0, 1.0, 1.0])  # flip x where right shoulder is left
    return out


def sequence_features(seq: np.ndarray) -> np.ndarray:
    """(T, J, 3) canonical joints -> (T, FEATURE_DIM) features."""
    seq = np.atleast_3d(np.asarray(seq, dtype=np.float64))
    T = seq.shape[0]
    ji = JOINT_IDX
    feats = np.zeros((T, FEATURE_DIM), dtype=np.float64)

    # --- angles ---
    for k, spec in enumerate(_ANGLES):
        if "triplet" in spec:
            a, b, c = (seq[:, ji[j]] for j in spec["triplet"])
            v1, v2 = _v(a, b, c)
            feats[:, k] = angle_at(v1, v2)
        else:
            p, q = (seq[:, ji[j]] for j in spec["segment"])
            v = q - p
            ref = None
            if "reference" in spec:
                rp, rq = (seq[:, ji[j]] for j in spec["reference"])
                ref = rq - rp
            feats[:, k] = plane_angle(v, spec["plane"], ref)
    feats[:, :len(_ANGLES)] /= _NORM["angle_scale"]

    # --- normalized coordinates ---
    center = seq[:, ji[_NORM["center_joint"]]]
    s0, s1 = (ji[j] for j in _NORM["scale_segment"])
    torso = np.maximum(np.linalg.norm(seq[:, s1] - seq[:, s0], axis=-1), 1e-6)
    for n, joint in enumerate(JOINT_IDX):
        coords = (seq[:, ji[joint]] - center) / torso[:, None]
        feats[:, len(_ANGLES) + 3 * n : len(_ANGLES) + 3 * n + 3] = coords
    return feats


LEFT_RIGHT_ANGLE_SWAP = {
    "elbow_l": "elbow_r",
    "elbow_r": "elbow_l",
    "shoulder_elev_l": "shoulder_elev_r",
    "shoulder_elev_r": "shoulder_elev_l",
    "hip_l": "hip_r",
    "hip_r": "hip_l",
    "knee_l": "knee_r",
    "knee_r": "knee_l",
    "hip_abd_l": "hip_abd_r",
    "hip_abd_r": "hip_abd_l",
}
LEFT_RIGHT_JOINT_SWAP = {j: j.replace("_l", "_r") if j.endswith("_l")
                         else j.replace("_r", "_l") if j.endswith("_r") else j
                         for j in JOINT_IDX}


def mirror_features(feats: np.ndarray) -> np.ndarray:
    """Left-right mirror augmentation on feature vectors (angles swap, x flip)."""
    out = feats.copy()
    n_ang = len(_ANGLES)
    ang_names = [a["name"] for a in _ANGLES]
    for a, b in LEFT_RIGHT_ANGLE_SWAP.items():
        out[:, ang_names.index(b)] = feats[:, ang_names.index(a)]
        out[:, ang_names.index(a)] = feats[:, ang_names.index(b)]
    for n, joint in enumerate(JOINT_IDX):
        src = JOINT_IDX[LEFT_RIGHT_JOINT_SWAP[joint]]
        base = n_ang + 3 * n
        sbase = n_ang + 3 * src
        out[:, base] = -feats[:, sbase]
        out[:, base + 1] = feats[:, sbase + 1]
        out[:, base + 2] = feats[:, sbase + 2]
    return out
