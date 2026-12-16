"""Evidence channels: different 2D representations of a tomogram to match across scales.

Each channel turns a z-projection into an image in which the same place should look alike at
both magnifications. The FFT search (``coarse_search_2d``) runs on any channel, and score maps
from several channels can be fused (``fuse``).

* intensity: band-passed projection (what the pipeline used so far)
* membrane:  ridge filter for thin dark sheets (membranes), which survive the change of scale
             better than raw texture
"""

from __future__ import annotations

import typing

import numpy as np

from hackathon_alignment.align import bandpass, standardize

if typing.TYPE_CHECKING:
    from collections.abc import Sequence

    from numpy.typing import NDArray


def project(vol: NDArray, z_range: tuple[int, int] | None = None) -> NDArray[np.float32]:
    """Mean over z (optionally only a slab), as float32."""
    v = vol if z_range is None else vol[z_range[0]:z_range[1]]
    return np.asarray(v, np.float32).mean(axis=0)


def intensity(img2d: NDArray, highpass_sigma: float = 10.0) -> NDArray[np.float32]:
    return standardize(bandpass(img2d, 1.0, highpass_sigma))


def membrane(img2d: NDArray, sigmas: Sequence[float] = (1.0, 1.5, 2.0), highpass_sigma: float = 10.0) -> NDArray[np.float32]:
    """Ridge strength for dark thin structures (Sato filter on the band-passed image)."""
    from skimage.filters import sato

    img = bandpass(img2d, 0.5, highpass_sigma)
    return standardize(sato(img, sigmas=sigmas, black_ridges=True))


CHANNELS = {"intensity": intensity, "membrane": membrane}


def zscore_map(m: NDArray) -> NDArray[np.float64]:
    """Score map in units of its own spread (NaN-aware), so maps from different channels add up."""
    m = np.asarray(m, float)
    return (m - np.nanmean(m)) / (np.nanstd(m) + 1e-12)


def fuse(maps: Sequence[NDArray], weights: Sequence[float] | None = None) -> NDArray[np.float64]:
    """Weighted mean of z-scored score maps (same shape)."""
    w = np.ones(len(maps)) if weights is None else np.asarray(weights, float)
    return sum(wi * zscore_map(m) for wi, m in zip(w, maps)) / w.sum()


def evaluate_map(m: NDArray, radius: int, ref_yx: NDArray | None, exclude: float = 20.0, tol: float = 4.0) -> dict:
    """How clearly a score map singles out a reference position.

    best_y/x: best peak (low-mag px). With a reference: dist_px (best peak to reference),
    z_true (reference peak, z-scored map), margin_z (reference peak minus best peak more than
    `exclude` px away; > 0 = the reference wins).
    """
    z = zscore_map(m)
    yy, xx = np.indices(z.shape)
    zf = np.where(np.isfinite(z), z, -np.inf)
    iy, ix = np.unravel_index(int(np.argmax(zf)), z.shape)
    best = np.array([iy + radius, ix + radius], float)
    out = {"best_y": best[0], "best_x": best[1]}
    if ref_yx is None:
        return out
    d = np.hypot(yy + radius - ref_yx[0], xx + radius - ref_yx[1])
    z_true = float(np.max(zf[d <= tol]))
    z_other = float(np.max(zf[d > exclude]))
    return out | {"dist_px": float(np.hypot(*(best - ref_yx))), "z_true": z_true, "margin_z": z_true - z_other}
