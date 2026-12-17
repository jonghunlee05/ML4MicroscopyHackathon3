"""Learned channel as a reliability check (placements unchanged).

For every fit in a joint-fit results.json, score the 2D floor plan with the learned model alone
(same angles, flip and slab as the fit) and compare its best peak with the placed box centre.
The fit may stay "reliable" only if the two agree (within --tol medium voxels); a reliable fit
the learned model disagrees with becomes "uncertain". The check can only demote, never move a
placement.

    python scripts/learned_check.py --low medium.mrc --results results/joint_final_isonet/results.json \
        --high "data/high_isonet/*.mrc" --model results/improvements/learned_synthetic/learned_synthetic.pt \
        --out results/learned_check/isonet.json

--assign file.tsv (path<TAB>model per line) gives each high-mag file its own model (benchmark:
the half-image model that never saw the region).
"""

from __future__ import annotations

import argparse
import glob
import json
from pathlib import Path

import numpy as np

from hackathon_alignment.align import downsample, voxel_size_zyx
from hackathon_alignment.channels import project
from hackathon_alignment.learned import learned_score_map, load_model, prep
from hackathon_alignment.utils import get_mrc_stack

TOL_VOX = 4.0  # agreement radius, medium voxels (16 nm); the hit criterion of learned_channel.py


def learned_peaks(model, L, high, scale, prior, flip, angle_halfwidth=3.0, angle_step=0.5, highpass_sigma=10.0):
    """Best two learned-map peaks (y, x) in the medium frame and their z-score gap."""
    from hackathon_alignment.channels import zscore_map

    angles = prior["angle"] + np.arange(-angle_halfwidth, angle_halfwidth + 1e-9, angle_step)
    t2d = project(downsample(high, scale * prior["rel_scale"]))
    t2l = t2d[::int(flip[1]), ::int(flip[2])]
    lmap, r = learned_score_map(model, prep(L, highpass_sigma), prep(t2l, highpass_sigma), angles)
    z = np.where(np.isfinite(lmap), zscore_map(lmap), -np.inf)
    out = []
    for _ in range(2):
        iy, ix = np.unravel_index(int(np.argmax(z)), z.shape)
        out.append((np.array([iy + r, ix + r], float), float(z[iy, ix])))
        z[max(0, iy - r):iy + r + 1, max(0, ix - r):ix + r + 1] = -np.inf
    return out[0][0], out[0][1] - out[1][1]


def relabel(label: str, agree: bool) -> str:
    return "uncertain" if label == "reliable" and not agree else label


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--low", required=True)
    p.add_argument("--results", required=True, nargs="+", help="joint-fit results.json file(s)")
    p.add_argument("--high", required=True, nargs="+", help="high-mag files or globs (matched by file name)")
    p.add_argument("--model", help="learned model for every file")
    p.add_argument("--assign", help="TSV: high-mag path, model path (overrides --model per file)")
    p.add_argument("--slab", type=int, nargs=2, default=(0, 50))
    p.add_argument("--tol", type=float, default=TOL_VOX)
    p.add_argument("--out", required=True)
    args = p.parse_args()

    results = {}
    for f in args.results:
        results |= json.loads(Path(f).read_text())
    highs = {Path(h).stem: h for pat in args.high for h in (glob.glob(pat) or [pat])}
    assign = {}
    if args.assign:
        for line in Path(args.assign).read_text().splitlines():
            if line.strip():
                h, m = line.split("\t")
                assign[Path(h).stem] = m
    low = np.asarray(get_mrc_stack(args.low), np.float32)
    L = project(low, tuple(args.slab))
    v_low = voxel_size_zyx(args.low)
    models = {}
    out = {}
    for name, d in sorted(results.items()):
        if name not in highs:
            print("skip (no high-mag file):", name)
            continue
        mp = assign.get(name, args.model)
        if mp not in models:
            models[mp] = load_model(mp)
        high = np.asarray(get_mrc_stack(highs[name]), np.float32)
        prior = d["extra"]["prior"]
        peak, lmargin = learned_peaks(models[mp], L, high, voxel_size_zyx(highs[name]) / v_low, prior, d["flip"])
        c = (np.asarray(high.shape, float) - 1) / 2
        placed = (np.asarray(d["matrix"]) @ np.r_[c, 1.0])[1:3]
        dist = float(np.hypot(*(peak - placed)))
        agree = dist <= args.tol
        out[name] = {"label": d["reliability"], "label_checked": relabel(d["reliability"], agree),
                     "learned_peak_yx": peak.tolist(), "placed_yx": placed.tolist(), "dist_vox": dist,
                     "agree": bool(agree), "learned_margin_z": lmargin, "model": Path(mp).parent.name,
                     "vs_reference_nm": d.get("vs_reference_nm")}
        print(f"{name}: {d['reliability']:>10} -> {out[name]['label_checked']:<10} learned peak "
              f"{peak.round(0)} vs placed {placed.round(0)}: {dist:.1f} vox, margin {lmargin:.1f} z")
        Path(args.out).parent.mkdir(parents=True, exist_ok=True)
        Path(args.out).write_text(json.dumps(out, indent=2))


if __name__ == "__main__":
    main()
