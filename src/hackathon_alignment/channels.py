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
