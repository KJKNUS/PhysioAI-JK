"""Run the full training pipeline: prepare -> train all models -> golden.

Every run appends a timestamped, verbatim log to training/reports/training_log.txt
so the training process itself is preserved as evidence (epochs, convergence,
export steps, final metrics).

Usage: ../.venv/bin/python run_all.py [--skip-prepare] [--only=NAME]
"""
from __future__ import annotations

import subprocess
import sys
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).parent
PY = sys.executable
LOG = HERE / "reports" / "training_log.txt"

STEPS = [
    ("prepare dataset", ["-m", "src.physio.prepare"]),
    ("train ensembles (SVM/RF/XGB)", ["-m", "src.physio.train_ensemble"]),
    ("train GRU", ["-m", "src.physio.train_gru"]),
    ("train autoencoder", ["-m", "src.physio.train_autoencoder"]),
    ("figures + report", ["-m", "src.physio.plots"]),
    ("golden samples", ["-m", "src.physio.golden"]),
]


def tee(line: str):
    print(line, flush=True)
    with open(LOG, "a") as f:
        f.write(line + "\n")


def main():
    skip_prepare = "--skip-prepare" in sys.argv
    only = None
    for arg in sys.argv[1:]:
        if arg.startswith("--only="):
            only = arg.split("=", 1)[1]

    LOG.parent.mkdir(parents=True, exist_ok=True)
    tee(f"\n{'=' * 70}\nRUN started {datetime.now().isoformat()}  (python {sys.version.split()[0]})\n{'=' * 70}")
    for name, cmd in STEPS:
        if skip_prepare and "prepare" in name:
            continue
        if only and only not in name:
            continue
        tee(f"\n>>> {name}\n---")
        r = subprocess.run([PY, *cmd], cwd=HERE, capture_output=True, text=True)
        out = (r.stdout + r.stderr).strip()
        for line in out.splitlines():
            tee(line)
        if r.returncode != 0:
            tee(f"FAILED: {name} (exit {r.returncode})")
            sys.exit(r.returncode)
    tee(f"\nRUN completed {datetime.now().isoformat()}\n")
    print("\nAll training steps completed. Log appended to reports/training_log.txt")


if __name__ == "__main__":
    main()
