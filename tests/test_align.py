"""Alignment must recover a known transform on synthetic data (run: pytest tests/)."""

import numpy as np
import pytest

from hackathon_alignment.align import align_volumes, corner_distance, coarse_search_2d, rotation_zyx
from hackathon_alignment.synthetic import make_synthetic_pair


def test_rotation_is_orthonormal():
    R = rotation_zyx(37, 4, -3)
    assert np.allclose(R @ R.T, np.eye(3))
    assert np.isclose(np.linalg.det(R), 1)


def test_coarse_search_finds_rotated_patch():
    rng = np.random.default_rng(1)
    from scipy.ndimage import affine_transform, gaussian_filter

    from hackathon_alignment.align import rot2d

    img = gaussian_filter(rng.standard_normal((200, 220)), 2)
    R, center = rot2d(50), np.array([90.0, 120.0])
    c = np.array([31.5, 31.5])
    patch = affine_transform(img, R, offset=center - R @ c, output_shape=(64, 64), order=1)
    out = coarse_search_2d(img, patch, np.arange(0, 360, 2))
    assert abs(out["angle"] - 50) <= 2
    assert np.linalg.norm(out["center_yx"] - center) <= 1.5


@pytest.mark.parametrize(
    "kwargs",
    [
        dict(seed=0),
        dict(seed=3, angle_deg=211.0, tilt_deg=(-2.0, 2.5), center_low=(20.0, 90.0, 75.0)),
    ],
)
def test_align_recovers_known_transform(kwargs):
    low, high, M_true = make_synthetic_pair(**kwargs)
    res = align_volumes(low, high, 0.275, n_restarts=3, verbose=False)
    err = corner_distance(res.matrix, M_true, high.shape)
    assert err < 1.0, f"corner error {err:.2f} low voxels"
    assert res.ncc > 0.5
    assert res.stability_max_vox < 1.0


def test_matrix_works_with_organiser_scoring():
    """Our matrix must score better than a shifted one in the starter-code metric."""
    from hackathon_alignment.compare import check_correlations_3d

    low, high, _ = make_synthetic_pair(seed=0)
    res = align_volumes(low, high, 0.275, n_restarts=0, verbose=False)
    good, _ = check_correlations_3d(low.copy(), (high.copy(), res.matrix))
    shifted = res.matrix.copy()
    shifted[:3, 3] += (0, 5, 5)
    bad, _ = check_correlations_3d(low.copy(), (high.copy(), shifted))
    assert good > bad


def test_constrained_alignment_recovers_known_transform():
    """With a rough prior on rotation/scale, the position search must find the truth."""
    from hackathon_alignment.align import align_volumes_constrained

    low, high, M_true = make_synthetic_pair(seed=5, scale=0.275 * 1.03, angle_deg=1.0,
                                            tilt_deg=(0.5, -0.5), center_low=(22.0, 95.0, 60.0))
    prior = {"angle": 2.0, "tilt_y": 0.0, "tilt_x": 0.0, "rel_scale": 1.025}
    res = align_volumes_constrained(low, high, 0.275, prior, n_restarts=2, verbose=False)
    err = corner_distance(res.matrix, M_true, high.shape)
    assert err < 1.0, f"corner error {err:.2f} low voxels"
    assert abs(res.relative_scale - 1.03) < 0.01
    assert res.extra["candidate_margin"] > 0.05


def test_shared_parameters_ignores_unstable_and_outlier_fits():
    from hackathon_alignment.align import shared_parameters

    def fit(angle, scale, stab=0.1, conv=1.0):
        return dict(in_plane_angle_deg=angle, relative_scale=scale, tilt_y_deg=0.3, tilt_x_deg=-0.2,
                    stability_median_vox=stab, converged_fraction=conv)

    results = {"a": fit(359.5, 1.03), "b": fit(0.5, 1.035), "c": fit(1.0, 1.034),
               "outlier": fit(90.0, 1.03), "unstable": fit(200.0, 0.9, stab=5, conv=0.0)}
    p = shared_parameters(results)
    assert sorted(p["used"]) == ["a", "b", "c"]
    assert p["rejected_as_outliers"] == ["outlier"]
    assert min(p["angle"], 360 - p["angle"]) < 1.0
    assert abs(p["rel_scale"] - 1.034) < 1e-9
    assert shared_parameters(results, exclude="c")["used"] == ["a", "b"]


def test_exported_volumes_line_up(tmp_path):
    """Exports with the true matrix must match their counterparts; a shifted matrix must not."""
    import mrcfile

    from hackathon_alignment.align import bandpass, ncc
    from hackathon_alignment.export import Mosaic, high_in_low_frame, low_in_high_frame, physical_transform, write_mrc

    low, high, M = make_synthetic_pair(seed=0)
    bad = M.copy()
    bad[:3, 3] += (0, 4, 4)

    def score_low_in_high(Mx):
        return ncc(bandpass(low_in_high_frame(low, high.shape, Mx), 4, 20), bandpass(high, 4, 20))

    def score_high_in_low(Mx):
        crop, s = high_in_low_frame(high, Mx, low.shape)
        ref = low[s[0]:s[0] + crop.shape[0], s[1]:s[1] + crop.shape[1], s[2]:s[2] + crop.shape[2]]
        ok = np.isfinite(crop)
        return ncc(crop[ok], ref[ok])

    assert score_low_in_high(M) > 0.5 > score_low_in_high(bad)
    assert score_high_in_low(M) > 0.5 > score_high_in_low(bad)

    crop, start = high_in_low_frame(high, M, low.shape)
    mos = Mosaic(low)
    mos.add(crop, start, 1)
    assert mos.labels.sum() > 0 and np.isfinite(mos.result()).all()

    write_mrc(tmp_path / "x.mrc", crop.astype(np.float32), 40.0, (start * 40.0)[::-1])
    with mrcfile.open(tmp_path / "x.mrc") as m:
        assert float(m.voxel_size.x) == 40.0 and float(m.header.origin.x) == start[2] * 40.0

    P = np.asarray(physical_transform(M, [11.0] * 3, [40.0] * 3)["angstrom_zyx"])
    p_high = np.array([10.0, 20.0, 30.0])  # voxel
    assert np.allclose(P[:3, :3] @ (p_high * 11) + P[:3, 3], (M[:3, :3] @ p_high + M[:3, 3]) * 40)


def test_occupied_area_excludes_position():
    """With the true position marked occupied, the fused search must place it elsewhere."""
    from hackathon_alignment.align import align_volumes_constrained

    low, high, M_true = make_synthetic_pair(seed=5, scale=0.275 * 1.03, angle_deg=1.0, tilt_deg=(0.5, -0.5),
                                            center_low=(22.0, 95.0, 60.0))
    prior = {"angle": 1.0, "tilt_y": 0.0, "tilt_x": 0.0, "rel_scale": 1.03}
    free = align_volumes_constrained(low, high, 0.275, prior, n_restarts=0, verbose=False, evidence="fused")
    assert corner_distance(free.matrix, M_true, high.shape) < 1.0
    true_yx = (M_true @ np.r_[(np.asarray(high.shape) - 1) / 2, 1])[1:3]
    blocked = align_volumes_constrained(low, high, 0.275, prior, n_restarts=0, verbose=False, evidence="fused",
                                        occupied_yx=[true_yx])
    assert corner_distance(blocked.matrix, M_true, high.shape) > 5.0
