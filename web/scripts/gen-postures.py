"""Generate posture reference illustrations for the exercise library.

Draws two-panel stick figures (start pose -> active pose) per exercise so
users can see exactly which posture the system recognises. Clean light style
matching the app theme: indigo figure, zinc joints, emerald movement arrow.

Run: ../.venv/bin/python scripts/gen-postures.py   (from web/)
Output: public/exercises/<exercise_id>.png
"""
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyArrowPatch, Circle

OUT = Path(__file__).resolve().parents[1] / "public" / "exercises"
INDIGO = "#4f46e5"
INDIGO_SOFT = "#6366f1"
ZINC = "#71717a"
EMERALD = "#059669"
BORDER = "#e4e4e7"
TXT = "#3f3f46"

# joints: head neck sh_l sh_r el_l el_r wr_l wr_r hip_l hip_r kn_l kn_r an_l an_r (14 pts)
LIMBS = [
    ("neck", "sh_l"), ("neck", "sh_r"),
    ("sh_l", "el_l"), ("el_l", "wr_l"),
    ("sh_r", "el_r"), ("el_r", "wr_r"),
    ("sh_l", "hip_l"), ("sh_r", "hip_r"),
    ("hip_l", "kn_l"), ("kn_l", "an_l"),
    ("hip_r", "kn_r"), ("kn_r", "an_r"),
]


def draw(fig_ax, J, arrow=None, ghost=None):
    ax = fig_ax
    if ghost:  # faded previous pose for motion context
        for a, b in LIMBS:
            if a in ghost and b in ghost:
                ax.plot([ghost[a][0], ghost[b][0]], [ghost[a][1], ghost[b][1]],
                        color=INDIGO, alpha=0.18, lw=3.5, solid_capstyle="round")
    for a, b in LIMBS:
        if a in J and b in J:
            ax.plot([J[a][0], J[b][0]], [J[a][1], J[b][1]],
                    color=INDIGO, lw=4.2, solid_capstyle="round")
    # torso polygon
    if "sh_l" in J and "sh_r" in J and "hip_r" in J and "hip_l" in J:
        ax.fill([J["sh_l"][0], J["sh_r"][0], J["hip_r"][0], J["hip_l"][0]],
                [J["sh_l"][1], J["sh_r"][1], J["hip_r"][1], J["hip_l"][1]],
                color=INDIGO, alpha=0.12)
    # head
    hd = J.get("head_c", (J["neck"][0], J["neck"][1] + 0.14))
    ax.add_patch(Circle(hd, 0.105, facecolor="white", edgecolor=INDIGO, lw=3, zorder=5))
    for name in J:
        if name in ("head_c", "mid"):
            continue
        ax.add_patch(Circle(J[name], 0.022, color=ZINC, zorder=6))
    if arrow:
        (x1, y1), (x2, y2) = arrow
        ax.add_patch(FancyArrowPatch((x1, y1), (x2, y2), arrowstyle="-|>",
                                     mutation_scale=16, color=EMERALD, lw=2.2,
                                     linestyle=(0, (4, 3)), zorder=7))


def panel(W, H, poses, titles, fname, arrows=None, note=None):
    fig, axes = plt.subplots(1, len(poses), figsize=(4.2 * len(poses), 4.9),
                             facecolor="white")
    if len(poses) == 1:
        axes = [axes]
    for i, (ax, J, title) in enumerate(zip(axes, poses, titles)):
        ax.set_xlim(-1.15, 1.15)
        ax.set_ylim(-0.12, 2.25)
        ax.set_aspect("equal")
        ax.axis("off")
        ax.set_title(title, color=TXT, fontsize=11, fontweight="bold", pad=10)
        draw(ax, J, arrow=(arrows[i] if arrows else None),
             ghost=(poses[i - 1] if i > 0 and len(poses) > 1 else None))
    if note:
        fig.text(0.5, 0.015, note, ha="center", fontsize=8.5, color=ZINC)
    fig.subplots_adjust(bottom=0.06, top=0.9, wspace=0.05)
    OUT.mkdir(parents=True, exist_ok=True)
    fig.savefig(OUT / fname, dpi=160, facecolor="white", bbox_inches="tight")
    plt.close(fig)
    print("posture:", fname)


def T(j, deg, pivot):
    """Rotate joints dict around pivot by deg degrees (for trunk lean)."""
    import math
    r = math.radians(deg)
    ox, oy = pivot
    out = {}
    for k, (x, y) in j.items():
        dx, dy = x - ox, y - oy
        out[k] = (ox + dx * math.cos(r) - dy * math.sin(r),
                  oy + dx * math.sin(r) + dy * math.cos(r))
    return out


def stand(**over):
    J = {
        "neck": (0, 1.44), "sh_l": (-0.22, 1.38), "sh_r": (0.22, 1.38),
        "el_l": (-0.25, 1.12), "el_r": (0.25, 1.12),
        "wr_l": (-0.27, 0.86), "wr_r": (0.27, 0.86),
        "hip_l": (-0.11, 0.92), "hip_r": (0.11, 0.92),
        "kn_l": (-0.13, 0.48), "kn_r": (0.13, 0.48),
        "an_l": (-0.14, 0.05), "an_r": (0.14, 0.05),
        "mid": (0, 1.15), "head_c": (0, 1.63),
    }
    J.update(over)
    return J


# ---------------- poses ----------------

# 1. double arm elevation
s = stand()
up = stand(el_l=(-0.20, 1.72), el_r=(0.20, 1.72), wr_l=(-0.10, 2.02), wr_r=(0.10, 2.02))
panel(0, 0, [s, up], ["start — arms down", "raise both arms overhead"],
      "double_arm_elevation_center.png",
      arrows=[None, ((-0.45, 1.6), (-0.16, 1.95))], note="Es1 · keep elbows straight, reach tall")

# 2/3. trunk lean reach (side-specific): bend LEFT = lean to viewer's left
# Start: stand upright with reaching arm raised overhead
# Active: lateral trunk flexion with reaching arm extending overhead in a curve, feet planted
s_lean_left = stand(el_r=(0.22, 1.52), wr_r=(0.18, 1.88))
reach_left = stand(
    hip_l=(-0.15, 0.90), hip_r=(0.07, 0.93),
    neck=(-0.16, 1.32), head_c=(-0.24, 1.50),
    sh_l=(-0.36, 1.20), sh_r=(0.04, 1.38),
    el_l=(-0.38, 0.94), wr_l=(-0.38, 0.68),
    el_r=(-0.02, 1.70), wr_r=(-0.24, 1.96),
)
panel(0, 0, [s_lean_left, reach_left], ["start — arm up", "bend left, reach"],
      "trunk_lean_reach_left.png",
      arrows=[None, ((0.16, 1.82), (-0.18, 1.94))],
      note="Es2-L · bend left, right arm reaches overhead")

s_lean_right = stand(el_l=(-0.22, 1.52), wr_l=(-0.18, 1.88))
reach_right = stand(
    hip_l=(-0.07, 0.93), hip_r=(0.15, 0.90),
    neck=(0.16, 1.32), head_c=(0.24, 1.50),
    sh_r=(0.36, 1.20), sh_l=(-0.04, 1.38),
    el_r=(0.38, 0.94), wr_r=(0.38, 0.68),
    el_l=(0.02, 1.70), wr_l=(0.24, 1.96),
)
panel(0, 0, [s_lean_right, reach_right], ["start — arm up", "bend right, reach"],
      "trunk_lean_reach_right.png",
      arrows=[None, ((-0.16, 1.82), (0.18, 1.94))],
      note="Es2-R · bend right, left arm reaches overhead")

# 4/5. trunk rotation — frontal, horizontal arms + rotation arrow
s3 = stand(el_l=(-0.48, 1.38), el_r=(0.48, 1.38), wr_l=(-0.74, 1.38), wr_r=(0.74, 1.38))
rot_left = stand(
    sh_l=(-0.15, 1.38), sh_r=(0.15, 1.38),
    el_l=(-0.35, 1.38), wr_l=(-0.55, 1.40),
    el_r=(0.05, 1.38), wr_r=(-0.35, 1.38),
)
panel(0, 0, [s3, rot_left], ["start — arms out", "rotate left"], "trunk_rotation_left.png",
      arrows=[None, ((0.30, 1.50), (-0.25, 1.50))],
      note="Es3-L · rotate torso to left, arms stay horizontal")

rot_right = stand(
    sh_l=(-0.15, 1.38), sh_r=(0.15, 1.38),
    el_r=(0.35, 1.38), wr_r=(0.55, 1.40),
    el_l=(-0.05, 1.38), wr_l=(0.35, 1.38),
)
panel(0, 0, [s3, rot_right], ["start — arms out", "rotate right"], "trunk_rotation_right.png",
      arrows=[None, ((-0.30, 1.50), (0.25, 1.50))],
      note="Es3-R · rotate torso to right, arms stay horizontal")

# 6/7. forward push (punch/push forward from chest)
s_push = stand(el_l=(-0.24, 1.14), wr_l=(-0.12, 1.28), el_r=(0.24, 1.14), wr_r=(0.12, 1.28))
push_l = stand(
    el_l=(-0.36, 1.34), wr_l=(-0.56, 1.36),
    el_r=(0.24, 1.14), wr_r=(0.12, 1.28),
)
panel(0, 0, [s_push, push_l], ["start — hands at chest", "push forward (left arm)"], "forward_push_left.png",
      arrows=[None, ((-0.12, 1.30), (-0.50, 1.36))],
      note="Es4-L · left arm pushes forward from chest")

push_r = stand(
    el_r=(0.36, 1.34), wr_r=(0.56, 1.36),
    el_l=(-0.24, 1.14), wr_l=(-0.12, 1.28),
)
panel(0, 0, [s_push, push_r], ["start — hands at chest", "push forward (right arm)"], "forward_push_right.png",
      arrows=[None, ((0.12, 1.30), (0.50, 1.36))],
      note="Es4-R · right arm pushes forward from chest")

# 8. squat
s5 = stand()
sq = stand(hip_l=(-0.11, 0.62), hip_r=(0.11, 0.62), mid=(0, 0.88), neck=(0, 1.16),
           sh_l=(-0.22, 1.10), sh_r=(0.22, 1.10), head_c=(0, 1.36),
           el_l=(-0.4, 1.06), el_r=(0.4, 1.06), wr_l=(-0.58, 1.02), wr_r=(0.58, 1.02),
           kn_l=(-0.24, 0.42), kn_r=(0.24, 0.42), an_l=(-0.14, 0.05), an_r=(0.14, 0.05))
panel(0, 0, [s5, sq], ["start — stand tall", "squat to depth, arms forward"],
      "squat_center.png", arrows=[None, ((0.0, 0.75), (0.0, 0.35))],
      note="Es5 · knees track over feet, chest up")

# 9. biceps curl (extra)
s6 = stand()
curl = stand(el_l=(-0.25, 1.12), el_r=(0.25, 1.12), wr_l=(-0.30, 1.44), wr_r=(0.30, 1.44))
panel(0, 0, [s6, curl], ["start — arms down", "curl hands to shoulders"],
      "biceps_curl_left.png", arrows=[None, ((-0.42, 1.1), (-0.34, 1.42))],
      note="Rule-based extra · elbow pinned to your side")

# 10. lateral raise (extra)
s7 = stand()
lr = stand(el_l=(-0.5, 1.32), el_r=(0.5, 1.32), wr_l=(-0.74, 1.40), wr_r=(0.74, 1.40))
panel(0, 0, [s7, lr], ["start — arms down", "raise to shoulder height"],
      "lateral_raise_left.png", arrows=[None, ((-0.5, 0.95), (-0.68, 1.28))],
      note="Rule-based extra · lead with the elbows")

print("done ->", OUT)
