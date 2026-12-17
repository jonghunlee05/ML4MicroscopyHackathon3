"""Figures for the README (paper style), the project summary and the video deck, in plain matplotlib
defaults. Writes docs/figures/paper/:

  fig1_data.png          medium tomogram, one region of it, and the high-mag tomogram of that region
  fig2_pipeline.png      the pipeline
  fig3_footprints.png    the 14 placements on the medium tomogram, by label
  fig4_3d.png            the placements as 3D boxes over the medium image, and the depth range of each
  fig5_orthoslices.png   orthogonal cuts through one aligned pair
  fig6_benchmark.png     true error on the known-answer and harder benchmarks
  fig7_crossrec.png      placement change between reconstructions
  rotate3d.mp4           the 3D view turning (for the video)

Usage: python scripts/make_paper_figures.py [--no-video]
"""
from __future__ import annotations

import argparse
import csv
import json
import sys
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import mrcfile
import numpy as np
from matplotlib.patches import FancyArrowPatch, Patch, Polygon, Rectangle
from mpl_toolkits.mplot3d.art3d import Line3DCollection, Poly3DCollection
from scipy.ndimage import gaussian_filter

sys.path.insert(0, str(Path(__file__).parent))
from make_3d_figures import EDGES, FACES, HIGH_SHAPE, MED_SHAPE, SPECIMEN_Z, load, ortho  # noqa: E402

from hackathon_alignment.align import corner_distance  # noqa: E402

OUT = Path("docs/figures/paper")
RES = Path("results/joint_final_isonet")
MEDIUM = "../data/isonet/data/medium_isonet/G04_L15_ts_014_40__00Apx_corrected_iter30.mrc"
HIGH_DIR = Path("../data/isonet/data/high_isonet")
LABELS = ["reliable", "uncertain", "unreliable"]
COLOR = {"reliable": "C2", "uncertain": "C1", "unreliable": "C3"}
DPI = 200


def norm(a, p=(1, 99)):
    lo, hi = np.percentile(a, p)
    return np.clip((a - lo) / (hi - lo + 1e-9), 0, 1)


def flat(img, s):
    return norm(img - gaussian_filter(img, s))


def medium_projection():
    with mrcfile.mmap(MEDIUM, permissive=True) as m:
        return np.asarray(m.data[:SPECIMEN_Z], dtype=np.float32).mean(0)


def save(fig, name):
    fig.savefig(OUT / name, dpi=DPI, bbox_inches="tight")
    plt.close(fig)
    print("wrote", OUT / name)


# ---------------------------------------------------------------------------------------------------
def fig_data(rows, proj, tomo="ts_003"):
    r = next(r for r in rows if r["short"] == tomo)
    C = r["C"]
    y0, y1, x0, x1 = C[:, 1].min(), C[:, 1].max(), C[:, 2].min(), C[:, 2].max()
    with mrcfile.open(HIGH_DIR / f"{r['name']}.mrc", permissive=True) as m:
        high = np.asarray(m.data, dtype=np.float32)
    fig, ax = plt.subplots(1, 3, figsize=(12, 4.2))
    ax[0].imshow(flat(proj, 40), cmap="gray")
    ax[0].add_patch(Rectangle((x0, y0), x1 - x0, y1 - y0, fill=False, ec="C3", lw=1.5))
    ax[0].set_title("(a) Medium magnification, 4.5 µm")
    ax[1].imshow(flat(proj[int(y0):int(y1), int(x0):int(x1)], 10), cmap="gray")
    ax[1].set_title("(b) Red box in (a)")
    nz = high.shape[0]
    ax[2].imshow(flat(high[nz // 2 - 5:nz // 2 + 5].mean(0), 40), cmap="gray")
    ax[2].set_title(f"(c) High magnification ({tomo}), 0.6 µm")
    for a in ax:
        a.set_xticks([]); a.set_yticks([])
    fig.tight_layout()
    save(fig, "fig1_data.png")


# ---------------------------------------------------------------------------------------------------
def fig_pipeline():
    fig, ax = plt.subplots(figsize=(16.9, 4.4))
    ax.set_xlim(0, 16.9); ax.set_ylim(0, 4.4); ax.axis("off")
    fig.subplots_adjust(0, 0, 1, 1)

    def box(x, y, w, h, title, lines, fill="white", dashed=False):
        ax.add_patch(Rectangle((x, y), w, h, fc=fill, ec="black", lw=1, ls="--" if dashed else "-"))
        ax.text(x + 0.1, y + h - 0.12, title, va="top", fontsize=10.5, weight="bold")
        ax.text(x + 0.1, y + h - 0.5, "\n".join(lines), va="top", fontsize=9, linespacing=1.5)

    def arrow(pts):
        for a, b in zip(pts[:-2], pts[1:-1]):
            ax.plot([a[0], b[0]], [a[1], b[1]], color="black", lw=1)
        ax.add_patch(FancyArrowPatch(pts[-2], pts[-1], arrowstyle="-|>", mutation_scale=12, lw=1, color="black"))

    y, h, w, g = 2.15, 2.15, 2.1, 0.3
    xs = [0.1 + k * (w + g) for k in range(7)]
    content = [
        ("Input", ["14 high-mag tomograms", "11 Å voxels, 0.6 µm", "", "1 medium-mag tomogram", "40 Å voxels, 4.5 µm"]),
        ("1  Prepare", ["resample high-mag", "to 40 Å (×0.275)", "", "project both through", "the specimen slab"]),
        ("2  2D search", ["FFT masked NCC over", "all positions, ±3°", "", "intensity, membrane", "and MIND maps,", "z-scored and fused"]),
        ("3  Shared geometry", ["one rotation + scale", "for all 14 tomograms", "", "1.07° ± 0.17°", "×1.035 ± 0.003"]),
        ("4  3D refinement", ["depth sweep, then", "Powell, 7 parameters", "", "½ patch NCC + ½ NGF;", "overhang counts ½"]),
        ("5  Label", ["NCC ≥ 0.2", "depth margin ≥ 4", "4 restarts ≤ 4 nm", "CNN agrees ≤ 16 nm", "", "reliable / uncertain /", "unreliable"]),
        ("Output", ["4×4 transform each", "aligned 3D volumes", "mosaic", "chain to low mag"]),
    ]
    for x, (t, l) in zip(xs, content):
        box(x, y, w, h, t, l)
    for a, b in zip(xs[:-1], xs[1:]):
        arrow([(a + w, y + h / 2), (b, y + h / 2)])
    lx, lw_ = xs[2], 2 * w + g
    box(lx, 0.1, lw_, 1.3, "Learned check (Siamese CNN)",
        ["trained on medium-mag data only;", "finds its own best 2D position,", "which must agree with the placement"], fill="0.92", dashed=True)
    arrow([(xs[1] + w / 2, y), (xs[1] + w / 2, 0.75), (lx, 0.75)])
    arrow([(lx + lw_, 0.75), (xs[5] + w / 2, 0.75), (xs[5] + w / 2, y)])
    save(fig, "fig2_pipeline.png")


def fig_pipeline_slide():
    """Two-row version of the pipeline for a 16:9 slide."""
    fig, ax = plt.subplots(figsize=(10, 3.9))
    ax.set_xlim(0, 10); ax.set_ylim(0, 3.9); ax.axis("off")
    fig.subplots_adjust(0, 0, 1, 1)

    def box(x, y, w, h, title, lines, fill="white", dashed=False):
        ax.add_patch(Rectangle((x, y), w, h, fc=fill, ec="black", lw=1, ls="--" if dashed else "-"))
        ax.text(x + 0.08, y + h - 0.1, title, va="top", fontsize=10, weight="bold")
        ax.text(x + 0.08, y + h - 0.42, "\n".join(lines), va="top", fontsize=8.5, linespacing=1.4)

    def arrow(pts):
        for a, b in zip(pts[:-2], pts[1:-1]):
            ax.plot([a[0], b[0]], [a[1], b[1]], color="black", lw=1)
        ax.add_patch(FancyArrowPatch(pts[-2], pts[-1], arrowstyle="-|>", mutation_scale=11, lw=1, color="black"))

    w, g, h = 2.2, 0.33, 1.3
    xs = [0.08 + k * (w + g) for k in range(4)]
    y1, y2 = 2.5, 0.6
    row1 = [("Input", ["14 high-mag tomograms", "(11 Å, 0.6 µm)", "1 medium-mag tomogram", "(40 Å, 4.5 µm)"]),
            ("1  Prepare", ["resample high-mag to 40 Å", "project both through", "the specimen slab"]),
            ("2  2D search", ["FFT masked NCC, all", "positions, ±3°; intensity,", "membrane, MIND fused"]),
            ("3  Shared geometry", ["one rotation + scale", "for all 14 tomograms", "1.07°, ×1.035"])]
    row2 = [("Learned check", ["Siamese CNN, trained on", "medium-mag data only;", "finds its own position"]),
            ("4  3D refinement", ["depth sweep, then", "Powell, 7 parameters", "½ patch NCC + ½ NGF"]),
            ("5  Label", ["NCC ≥ 0.2, margin ≥ 4,", "restarts ≤ 4 nm,", "CNN agrees ≤ 16 nm"]),
            ("Output", ["4×4 transform + label", "aligned 3D volumes,", "mosaic, chain to low mag"])]
    for x, (t, l) in zip(xs, row1):
        box(x, y1, w, h, t, l)
    for k, (x, (t, l)) in enumerate(zip(xs, row2)):
        box(x, y2, w, h, t, l, fill="0.92" if k == 0 else "white", dashed=k == 0)
    for a, b in zip(xs[:-1], xs[1:]):
        arrow([(a + w, y1 + h / 2), (b, y1 + h / 2)])
    for a, b in zip(xs[1:-1], xs[2:]):
        arrow([(a + w, y2 + h / 2), (b, y2 + h / 2)])
    mid = (y1 + y2 + h) / 2
    arrow([(xs[3] + w / 2, y1), (xs[3] + w / 2, mid), (xs[1] + w / 2, mid), (xs[1] + w / 2, y2 + h)])
    arrow([(xs[1] + 0.3, y1), (xs[1] + 0.3, mid + 0.12), (xs[0] + w / 2, mid + 0.12), (xs[0] + w / 2, y2 + h)])
    arrow([(xs[0] + w / 2, y2), (xs[0] + w / 2, 0.25), (xs[2] + w / 2, 0.25), (xs[2] + w / 2, y2)])
    save(fig, "fig2_pipeline_slide.png")


# ---------------------------------------------------------------------------------------------------
def fig_footprints(rows, proj):
    fig, ax = plt.subplots(figsize=(6.5, 6.5))
    ax.imshow(flat(proj, 40), cmap="gray")
    for r in rows:
        P = r["C"][[0, 1, 3, 2]][:, [2, 1]]
        ax.add_patch(Polygon(P, closed=True, fill=False, ec=COLOR[r["label"]], lw=1.8))
        c = P.mean(0)
        ax.text(c[0], c[1], r["short"][3:], color="white", ha="center", va="center", fontsize=9,
                bbox=dict(fc="black", alpha=0.5, lw=0, pad=1))
    ax.legend(handles=[Patch(fill=False, ec=COLOR[k], lw=1.8, label=f"{k} ({sum(r['label'] == k for r in rows)})") for k in LABELS],
              loc="upper left", bbox_to_anchor=(1.01, 1))
    ax.set_xlabel("x (medium voxels, 4 nm)"); ax.set_ylabel("y (medium voxels, 4 nm)")
    ax.set_title("Placements on the medium tomogram")
    save(fig, "fig3_footprints.png")


# ---------------------------------------------------------------------------------------------------
def draw3d(ax, rows, proj, elev=28, azim=-60, labels=True):
    um = 0.004
    step = 8
    floor = norm((gaussian_filter(proj, 3) - gaussian_filter(proj, 40))[::step, ::step])
    ny, nx = floor.shape
    X, Y = np.meshgrid(np.arange(nx + 1) * step * um, np.arange(ny + 1) * step * um)
    z0 = min(0, min(r["C"][:, 0].min() for r in rows)) * um
    ax.plot_surface(X, Y, np.zeros_like(X) + z0, facecolors=plt.cm.gray(floor), rstride=1, cstride=1,
                    linewidth=0, antialiased=False, shade=False, zorder=0)
    slab = np.array([[x, y, z] for z in (0, SPECIMEN_Z) for y in (0, MED_SHAPE[1]) for x in (0, MED_SHAPE[2])]) * um
    ax.add_collection3d(Line3DCollection([[slab[a], slab[b]] for a, b in EDGES], colors="0.5", lw=0.6, zorder=1))
    for r in rows:
        P = r["C"][:, ::-1] * um
        c = COLOR[r["label"]]
        ax.add_collection3d(Poly3DCollection([[P[k] for k in f] for f in FACES], facecolor=c, alpha=0.5,
                                             edgecolor=c, lw=0.8, zorder=5))
        if labels:
            top = P[[4, 5, 6, 7]].mean(0)
            ax.text(top[0], top[1], P[:, 2].max() + 0.01, r["short"][3:], fontsize=7, ha="center", zorder=20)
    ax.set_xlim(0, MED_SHAPE[2] * um); ax.set_ylim(0, MED_SHAPE[1] * um); ax.set_zlim(z0, SPECIMEN_Z * um)
    ax.set_box_aspect((1, 1, 0.3))
    ax.view_init(elev=elev, azim=azim)
    ax.set_zticks([0, 0.1, 0.2])
    ax.set_xlabel("x (µm)"); ax.set_ylabel("y (µm)"); ax.set_zlabel("z (µm)")


def fig_3d(rows, proj):
    fig = plt.figure(figsize=(13, 5.2))
    ax = fig.add_subplot(1, 2, 1, projection="3d", computed_zorder=False)
    draw3d(ax, rows, proj)
    ax.set_title("(a) Placements in 3D (z stretched ×3)")
    bx = fig.add_subplot(1, 2, 2)
    order = sorted(rows, key=lambda r: r["short"])
    for i, r in enumerate(order):
        lo, hi = r["C"][:, 0].min() * 4, r["C"][:, 0].max() * 4
        bx.barh(i, hi - lo, left=lo, color=COLOR[r["label"]])
    bx.axvline(0, color="k", lw=0.8, ls="--"); bx.axvline(SPECIMEN_Z * 4, color="k", lw=0.8, ls="--")
    bx.set_yticks(range(len(order)), [r["short"] for r in order]); bx.invert_yaxis()
    bx.set_xlabel("depth in the medium tomogram (nm)")
    bx.set_title("(b) Depth range of each tomogram (dashed: specimen slab)")
    bx.legend(handles=[Patch(color=COLOR[k], label=k) for k in LABELS], loc="lower right")
    fig.tight_layout()
    save(fig, "fig4_3d.png")


def video_3d(rows, proj, n=144, fps=24):
    sys.path.insert(0, str(Path(__file__).parent))
    import make_3d_animation as anim
    anim.OUT = OUT
    fig = plt.figure(figsize=(9.6, 5.6), dpi=110)
    frames = []
    for i in range(n):
        fig.clf()
        ax = fig.add_axes([-0.05, -0.08, 1.1, 1.12], projection="3d", computed_zorder=False)
        t = i / n
        draw3d(ax, rows, proj, elev=26 + 12 * np.sin(2 * np.pi * t), azim=-60 + 360 * t)
        ax.set_axis_off()
        fig.legend(handles=[Patch(color=COLOR[k], label=k) for k in LABELS], loc="lower left")
        frames.append(anim.frame_of(fig))
    plt.close(fig)
    anim.write(frames, "rotate3d", fps)


# ---------------------------------------------------------------------------------------------------
def fig_ortho(tomo="ts_003"):
    name = next(p.stem for p in (RES / "aligned" / "low_in_high_frame").glob(f"*{tomo}*.mrc"))
    with mrcfile.open(HIGH_DIR / f"{name}.mrc", permissive=True) as m:
        high = norm(gaussian_filter(np.asarray(m.data, dtype=np.float32), 2.0))
    with mrcfile.open(RES / "aligned" / "low_in_high_frame" / f"{name}.mrc", permissive=True) as m:
        med = norm(np.asarray(m.data, dtype=np.float32))
    nz, ny, nx = high.shape
    yy, xx = np.mgrid[:ny, :nx]
    cb = np.broadcast_to(((yy // 92 + xx // 92) % 2).astype(bool), high.shape) ^ ((np.arange(nz)[:, None, None] // 34) % 2).astype(bool)
    fig, ax = plt.subplots(1, 3, figsize=(13, 4.8))
    for a, v, t in zip(ax, [high, med, np.where(cb, high, med)],
                       ["(a) High-mag tomogram", "(b) Medium tomogram, resampled", "(c) Checkerboard of (a) and (b)"]):
        a.imshow(ortho(v), cmap="gray", vmin=0, vmax=1)
        a.set_title(t); a.set_xticks([]); a.set_yticks([])
    fig.suptitle(f"{tomo}: x–y cut (top left), x–z cut (bottom), y–z cut (right)")
    fig.tight_layout()
    save(fig, "fig5_orthoslices.png")


# ---------------------------------------------------------------------------------------------------
def fig_benchmark():
    std = [r for r in csv.DictReader(open("results/benchmark/benchmark_summary.csv")) if r["kind"] == "synthetic"]
    hard = list(csv.DictReader(open("results/hard_bench_final/benchmark_summary.csv")))
    fig, ax = plt.subplots(1, 2, figsize=(12, 4.2), sharey=True)
    for a, rows, title in [(ax[0], std, "(a) Known-answer benchmark (24)"), (ax[1], hard, "(b) Harder benchmark: warping, dose blur (24)")]:
        for k in LABELS:
            pts = [(i, float(r["true_error_nm"])) for i, r in enumerate(rows) if r["reliability"] == k]
            if pts:
                a.scatter(*zip(*pts), color=COLOR[k], label=f"{k} ({len(pts)})")
        a.axhline(4, color="k", ls="--", lw=0.8)
        a.set_yscale("log"); a.set_xlabel("synthetic tomogram"); a.set_title(title); a.legend()
    ax[0].set_ylabel("true error, worst corner (nm)")
    ax[0].text(0, 4.4, "1 medium voxel (4 nm)", fontsize=9)
    fig.tight_layout()
    save(fig, "fig6_benchmark.png")


def fig_crossrec():
    def load_set(s):
        d = json.loads(Path(f"results/joint_final_{s}/results.json").read_text())
        return {"ts_" + k.split("_ts_")[1][:3]: v for k, v in d.items()}
    iso, raw, dec = load_set("isonet"), load_set("raw"), load_set("deconv")
    names = sorted(iso)
    d_raw = [corner_distance(np.array(raw[n]["matrix"]), np.array(iso[n]["matrix"]), HIGH_SHAPE) * 4 for n in names]
    d_dec = [corner_distance(np.array(dec[n]["matrix"]), np.array(iso[n]["matrix"]), HIGH_SHAPE) * 4 for n in names]
    x = np.arange(len(names))
    fig, ax = plt.subplots(figsize=(10, 4))
    ax.scatter(x, d_raw, label="raw vs IsoNet")
    ax.scatter(x, d_dec, marker="s", label="deconvolved vs IsoNet")
    ax.axhline(4, color="k", ls="--", lw=0.8)
    ax.set_xticks(x, [f"{n[3:]}\n{iso[n]['reliability']}" for n in names], fontsize=8)
    ax.set_yscale("log"); ax.set_ylabel("placement change, worst corner (nm)")
    ax.set_title("Same pipeline on independently processed reconstructions")
    ax.legend()
    fig.tight_layout()
    save(fig, "fig7_crossrec.png")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--no-video", action="store_true")
    a = ap.parse_args()
    plt.rcdefaults()
    OUT.mkdir(parents=True, exist_ok=True)
    rows = load(RES)
    proj = medium_projection()
    fig_data(rows, proj)
    fig_pipeline()
    fig_pipeline_slide()
    fig_footprints(rows, proj)
    fig_3d(rows, proj)
    fig_ortho()
    fig_benchmark()
    fig_crossrec()
    if not a.no_video:
        video_3d(rows, proj)


if __name__ == "__main__":
    main()
