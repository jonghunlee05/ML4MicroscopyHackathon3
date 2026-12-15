# Multiscale Registration for Electron Tomograms — setup notes

## Layout
- `ML4MicroscopyHackathon3/` — clone of the RFI starter repo; venv at `.venv` (`pip install -e .`)
- `scripts/stream_index.sh` — streams a Zenodo `.tar.zst` without saving it: writes a full listing
  and extracts only small metadata (mdoc/star/xml/...). Usage: `scripts/stream_index.sh <rec> <file> <outdir>`
- `data/<set>/listing.txt` + `data/<set>/meta/` — output of the above

## Activate
    source ML4MicroscopyHackathon3/.venv/bin/activate
    jupyter lab ML4MicroscopyHackathon3/example.ipynb   # needs %matplotlib widget (ipympl)

## Dataset (Zenodo community vcc01, CC-BY-4.0, murine cells)
| record   | content                    | size     |
|----------|----------------------------|----------|
| 24986409 | Isonet HighMag (.tar.zst)  | 41.1 GB  |
| 24981332 | Isonet MediumMag (.tar.zst)| 23.2 GB  |
| 24980867 | Isonet LowMag (.tar.zst)   | 37.7 GB  |
| 24967910 | WARP all mags (.tar.xz)    | 116.7 GB |

URL: `https://zenodo.org/records/<rec>/files/<file>?download=1` (~3.7 MB/s measured).
Archive layout (MediumMag): `MediumMag/warp_tiltseries/reconstruction/{deconv/,...}/*.mrc`, ~755 MB per tomogram.

**Disk: only ~13 GB free.** Never download whole archives. Once listings are in, extract only the
chosen tomograms by streaming: `curl ... | zstd -dc | tar -xf - --include '<path>'`.
Priority is high↔medium registration (14 high-mag tomograms vs 1 medium).

## Starter-code findings
- No `align` function exists yet: only scoring (`compare.py`) and IO helpers (`utils.py`).
- 3D scoring (`check_correlations_3d`) works on mock data: SSIM 0.81 at the true transform, dropping with shift.
- Convention: matrices are scipy `affine_transform` *pull* matrices in (z, y, x) order mapping
  high-mag voxel -> low-mag voxel (scale = pixel_high/pixel_low, translation = offset in low-mag voxels).
- **Bug in example 2D cell:** 3D->2D conversion takes `M[:2,3]` (z,y translation) instead of `M[1:3,3]` (y,x),
  and the `M[:2,:2]` block instead of `M[1:3,1:3]`. With the fix the true transform scores best (0.36 full-Z
  projection, 0.59 when projecting only the matching Z slab).
- `compare_structural_similarity_2d` normalises its inputs in place (`-=`, `/=`): pass copies / float arrays.
- `pyproject` setuptools_scm writes `src/et_tools/_version.py` (stale name, harmless).

## Initial geometry (from metadata, to fill in)
Use mdoc `StagePosition`/`ImageShift`/`PixelSpacing` (`utils.get_mdoc_info`) + MRC voxel size for an initial
scale+translation guess, then refine (e.g. phase correlation on projections → 3D intensity-based refinement).

## Getting the data (Colab → Google Drive)
Laptop is too slow/small for the archives, so `colab/download_data.ipynb` streams MediumMag + HighMag on a Colab
machine, keeps only `*/reconstruction/*` + metadata, and copies them to `My Drive/ET_hackathon/isonet/`
(plus full `*_listing.txt` of each archive). Set `INCLUDE_LOWMAG = True` in cell 1 to add LowMag.
Known so far: HighMag tomos 11 Å/px, ~83 MB each (ts_001…015, 14 total); MediumMag ts_014 at 40 Å/px, 755 MB
(`corrected_tomos/*_iter30.mrc` = final Isonet output). Initial high→medium scale ≈ 11/40 = 0.275.

**Chosen route: Kaggle** — `kaggle/download_data_kaggle.ipynb` (Internet On, Accelerator None, Save & Run All).
Unpacks to scratch, then saves to `/kaggle/working/isonet` in priority order under 19 GB:
metadata → high-mag tomos → medium `corrected_iter30` → other medium/low → deconv → masks.
Turn the output into a Kaggle Dataset to attach it to the alignment notebooks. No GPU needed for download or (likely) alignment.

## Alignment code (in ML4MicroscopyHackathon3/)
- `src/hackathon_alignment/align.py` — `align_volumes(low, high, scale)` / `align_mrc(low_path, high_path)`.
  Returns a 4x4 matrix (high voxel → low voxel, z,y,x; same convention as `check_correlations_3d`) plus quality
  numbers: final NCC, coarse PSR + angle contrast (is the match unique?), stability from perturbed restarts (nm).
  Steps: resample high onto low grid → 2D masked NCC over all in-plane angles → z sweep → 3D refine
  (in-plane angle, 2 tilts, shift, scale), coarse-to-fine. `flips=` option tests mirrored handedness.
- `src/hackathon_alignment/synthetic.py` — synthetic pairs with known transform; `tests/test_align.py` (pytest, 5 pass).
  Recovers 37°/211°/120° rotations + tilts to ~0.1 low voxel (~0.4 nm at 40 Å).
- `src/hackathon_alignment/report.py` — overlay PNG (footprint on low projection, high vs warped low, checkerboard).
- `scripts/run_alignment.py --low <medium.mrc> --high "<glob>" --out <dir>` — batch run → results.json,
  summary.csv, PNGs, organiser SSIM. ~6 s per volume on synthetic data (CPU).
- Fixed the 2D axis bug in `example.ipynb` (uses the y/x block now).
- Not yet handled: 2D tilt-series/micrograph registration; non-rigid distortion; medium↔low (same code should work).

## Download result (2026-12-15, Kaggle `et-multiscale-download` v2)
Both IsoNet archives streamed fully (~75 min at ~4.5 MB/s/stream). Reconstruction folders held 110k files / 72 GB
(mostly IsoNet training subtomograms + model .h5). Saved 19 GB by priority; all tomograms kept.
Per high-mag ts (14, ts_001…015): `HighMag/warp_tiltseries/reconstruction/{G04_L15_ts_XXX_11__00Apx.mrc, deconv/…,
corrected_tomos/…_corrected_iter{10,20,30}.mrc, isonet_mask/…}` (83 MB each); duplicates under `warp_selected_tiltseries/`.
Medium: `MediumMag/warp_tiltseries/reconstruction/{deconv/, corrected_tomos/…_iter{10,20,30}}` ts_014 (755 MB).
**No .mdoc/.xml/.star metadata in the IsoNet archives** (probably only in the WARP archive).
Gotcha: `kaggle kernels output --file-pattern` only searches the first page of output files → unusable with 110k files.
→ Alignment runs on Kaggle: `kaggle/align_v5/` (notebook `et-multiscale-align`, reads the download output as input,
writes a clean `/kaggle/working/data` copy + `results/isonet_high_to_medium/`).

**Update (17:30):** the download notebook's output can't be reused. When attached to another notebook it's mounted via
gcsfuse, which can't reach files 6+ folders deep (0/118 tomograms readable). New approach, in `kaggle/align_v5/` (v5):
the alignment notebook streams Zenodo itself and **stops early**, because all needed files sit at the start of the
archives (high: IsoNet iter30 by 7.3 GB, raw/deconv by 2.3 GB of 46 GB; medium: iter30 by 1.9 GB of 26 GB).
Saves flat folders `/kaggle/working/data/{high_isonet,high_raw,high_deconv,medium_isonet,medium_deconv}` (~5 GB),
then aligns high_isonet → medium_isonet.

## v5 free-fit results (2026-12-15) → results/v5_free_isonet/ (in this repo)
- Early-stop streaming worked: all 44 tomograms in ~28 min (7.3 GB read of 72 GB). Alignment ~2 h CPU.
- 9/14 consistent: in-plane ~1°, relative scale ~1.034, small tilts, NCC 0.34–0.50.
  Confident (restarts agree): 003, 004, 009, 011, 012, 013, 015. Unstable: 001, 005, 010.
  Failed (wrong angle 82–303°, NCC ≤0.27): 002, 006, 007, 008.
- Organiser SSIM is low everywhere (0.07–0.25) and ranks failed ts_002 highest → not usable alone.

## Joint fit (kaggle/jointfit/, Kaggle et-multiscale-jointfit)
- `shared_parameters()` in align.py: median rotation/tilt/scale of confident free fits
  (leave-one-out per tomogram). From v5: angle 1.07 ± 0.17°, scale 1.035 ± 0.003.
- `align_volumes_constrained()`: angle ±3°, tilts ±4°, scale ±1.5% around the prior;
  top-6 positions from the 2D search refined in 3D; margin = NCC gap best vs runner-up.
- `scripts/run_joint_fit.py`: labels each tomogram reliable / uncertain / unreliable
  (NCC ≥ 0.2, margin ≥ 0.03, restart median ≤ 1 vox) and reports free-vs-joint distance.
- Notebook reads tomograms from the v5 output (falls back to Zenodo streaming), 4 CPU processes.
- Regenerate notebook: `.venv/bin/python kaggle/jointfit/make_notebook.py`
