# Multiscale registration for electron tomograms

ML4Microscopy Hackathon 3, challenge 1.6 (Rosalind Franklin Institute). This branch adds an automated
pipeline that places tomograms taken at higher magnification inside one taken at lower magnification.
It works for 14 high-mag tomograms → 1 medium-mag tomogram, and for the medium-mag → low-mag tomogram.
Every placement gets a reliability label and an accuracy estimate.

![summary](results/final_summary_figure.png)

## Results at a glance

> **Final result (high → medium, IsoNet reconstruction): 9 reliable, 4 uncertain, 1 unreliable.**
> 13 of 14 tomograms are placed (9 reliable, 4 uncertain); the 1 *unreliable* one (ts_008) is reported as a
> candidate position only.
>
> Other counts in this README are not the result: the re-runs on the raw and deconvolved reconstructions
> (11 / 1 / 2 and 10 / 3 / 1) are the consistency check; the variants that reach 10 or more *reliable* were
> tested and rejected because a "reliable" placement then moved 8–89 nm between reconstructions (tables below);
> 9 / 3 / 2 is the pipeline before patch-robust NCC and 8 / 4 / 2 the one before the overhang term.

| reconstruction | reliable | uncertain | unreliable | role |
|---|---|---|---|---|
| **IsoNet** | **9** | **4** | **1** | **the reported result** |
| raw | 11 | 1 | 2 | consistency check |
| deconvolved | 10 | 3 | 1 | consistency check |

- All tomograms share one rotation and scale relative to the medium-mag tomogram: 1.07° ± 0.17° and ×1.035 ± 0.003.
- The reliable placements agree within **0.4–1.8 nm** (all under half a 4 nm medium-mag voxel) when the whole
  pipeline is rerun on the raw and the deconvolved reconstructions instead of IsoNet.
- The final pipeline adds MIND (a local-structure descriptor) to the 2D search and NGF (gradient-direction
  agreement) to the 3D objective. NGF roughly halved the disagreement between reconstructions (table below).
  The 3D score also counts the part of a box that hangs outside the medium volume as half a mismatch
  (*partial outside penalty*, weight 0.5). It was the only one of seven tested changes that passed every check
  set before the runs, and it made ts_001 *reliable*.
- **Patch-robust NCC (latest change):** the NCC in the 3D score is computed in 4 × 4 in-plane patches and
  averaged with weights from how much structure each patch of the high-mag tomogram holds, so empty or badly
  reconstructed patches count less. It was the only one of six depth-focused changes that passed every check:
  the worst reliable disagreement between reconstructions fell from 3.8 to 1.8 nm, ts_010 from 45 to 5.9 nm and
  ts_006 from 8.0 to 4.1 nm (it rises from *unreliable* to *uncertain*), with the benchmark unchanged.
- **Ground-truth benchmark:** on 24 synthetic high-mag tomograms with a known pose, 23 are placed within one
  voxel. All 22 labelled *reliable* are within 2.4 nm of the truth (max 2.33, median 0.8 nm). On 28 tomograms that cannot
  match (real ones mirrored or rotated), the pipeline labels all 28 *unreliable* (details below).
- **Learned check in the label:** a CNN trained without any high-mag data must confirm each *reliable*
  placement (its own best 2D peak within 4 medium voxels), or the label drops to *uncertain*. It confirms all
  14 placements on all three reconstructions and all 24 synthetic ones, and confirms none of the 28 null
  tomograms, so no label changes here; it guards against placements with no real match.
- **Harder benchmark:** 24 more synthetic tomograms with smooth warping, dose blur and shallow depths. 19 of
  the 21 labelled *reliable* are within 4 nm of the truth, but two are 4.1 and 5.8 nm off: under warping the
  *reliable* label can be off by up to ~1.5 voxels (see Limits).
- Pasting the placed tomograms into the medium-mag volume gives a seamless mosaic: membranes run continuously
  across the edges (`results/joint_final_isonet/aligned/mosaic_preview.png`).

**Medium → low.** Rotation 2.1°, scale ×0.987, NCC 0.54, restart spread 0.3 nm. The medium tomogram and all
14 high-mag tomograms (chained, M_h→l = M_m→l · M_h→m) are exported into the low-mag frame
(`results/low_frame/`, preview below).

| tomogram | label | NCC | why |
|---|---|---|---|
| 001, 003, 004, 007, 009, 011, 012, 013, 015 | reliable | 0.34–0.46 | clear winner, restarts agree to ≤ 3.7 nm, reconstructions agree to 0.4–1.8 nm |
| 002, 005, 010 | uncertain | 0.32–0.50 | in-plane position is clear, the depth is not: restarts spread 4.3–25.5 nm, reconstructions 5.9–10.6 nm apart; the depth has one broad peak (see the depth posterior below) |
| 006 | uncertain | 0.11 | restarts and reconstructions now agree (2.3 / 4.1 nm), but the 3D match is weak (NCC < 0.2) |
| 008 | unreliable | 0.16 | weak 3D match and no clear 2D winner (margin 2.8 z); candidate position only |

## Method

![architecture](docs/figures/kd/architecture.png)

In one sentence: **2D finds where on the floor plan, 3D finds which floor.** Think of the medium tomogram as a
building and each high-mag tomogram as one small room. Both are flattened into top-down pictures and the
room is searched for on the floor plan (x, y, rotation); no depth is chosen there. The 3D step then holds that
spot, slides the box up and down to find the depth, fine-tunes tilt and scale, and checks the answer.

The matrix convention follows the starter code: a 4×4 scipy `affine_transform` *pull* matrix in (z, y, x) order,
mapping a high-mag voxel to a low-mag voxel. `transforms.json` gives it in voxel and in physical (Å) units.

1. **Search every position at once (2D).** The high-mag tomogram is resampled to the low-mag voxel size. The
   low-mag volume is projected through the specimen slab (summed over z 0–50, the slices holding the cell).
   A masked normalised cross-correlation then scores every position for every in-plane angle. It is computed
   with the FFT (correlation = one multiplication in frequency space, N log N instead of N² for all ~1 million
   positions), so there is no starting guess to get wrong.
2. **Refine in 3D.** A depth sweep, then a 7-parameter Powell refinement: in-plane angle, two tilts, 3D shift
   and scale. The objective is J = ½·z(NCC_patch) + ½·z(NGF). Each term is z-scored against 16 deliberately wrong
   poses of the same tomogram, so the two are on the same scale. NCC_patch is the NCC of each of 4 × 4 in-plane
   patches (full depth), averaged with weights from the variance of that patch of the high-mag tomogram, capped
   at twice the median so that no patch dominates (patches less than half inside the volume are skipped). NGF (normalised gradient fields) measures
   whether edges point the same way in both volumes, so it does not care about contrast differences.
   A box may hang partly above or below the medium volume; that part counts as no match at half weight
   (NCC × √(E_in / (E_in + ½E_out)), NGF × f / (f + ½(1 − f)), with E the template energy and f the fraction
   inside). Ignoring it favoured shallow boxes sticking out of the top; counting it in full broke synthetic
   tests whose true box really does overhang.
3. **Joint fit.** All high-mag tomograms come from the same session, so rotation and scale are shared. They are
   estimated from the confident free fits, leaving each tomogram out of its own estimate, and then held near
   that value, so each tomogram only needs a position search. This took the free fit from 9/14 to 12/14 placed.
4. **Several kinds of evidence.** The position is chosen from the average of z-scored maps for intensity,
   for membranes (a ridge filter) and for MIND (a 4-channel self-similarity descriptor, Heinrich 2012).
   The 3D step only polishes it, within ±3 voxels. Margin = how many standard deviations the winner stands
   above the best competitor more than 20 px away (2D comparison script):

   | evidence | mean margin (z) |
   |---|---|
   | intensity, whole volume | 8.7 |
   | intensity, specimen slab | 12.0 |
   | membrane, specimen slab | 15.4 |
   | MIND, specimen slab | 12.6 |
   | intensity + membrane | 17.8 |
   | **intensity + membrane + MIND (used)** | **22.6** |
   | learned (Siamese CNN), held out | 6.6 |

   Every evidence type finds the same position for all 12 placed tomograms. Fusion only makes the answer
   stand out more clearly. In the full joint fit (which excludes one template radius, not 20 px) MIND
   moves the mean margin only from 14.9 to 15.4 z and leaves every placement unchanged.

   **What NGF changed** (worst corner disagreement between IsoNet, raw and deconvolved placements, median per
   group; `docs/figures/poster_ngf_effect.png`):

   | group | before (NCC only) | after (NCC + NGF) |
   |---|---|---|
   | reliable (8 at that stage) | 3.3 nm (max 6.9) | **1.6 nm (max 3.8)** |
   | uncertain (4 at that stage) | 37 nm (max 61) | **8.9 nm (max 27)** |
   | unreliable (2) | 52 nm | 34 nm |

   At that stage the labels on IsoNet stayed at 8 / 4 / 2 (the overhang term later made ts_001 reliable: 9 / 3 / 2). The earlier NCC-only results are kept in `results/joint_fused_*`.

   We also tested a learned evidence channel: a small Siamese CNN trained on our own reliable placements
   (`scripts/learned_channel.py`, 63 min on a Kaggle GPU). It was tested only on tomograms it never trained
   on: leave-one-out for the 8 that were reliable at the time, and the 4 then uncertain were never used for training.
   - It finds the right position for all 12.
   - But its margins are weaker than the classical channels, and adding it to the fusion doesn't help
     (17.5 vs 17.8 in that run), so the final pipeline doesn't use it. Results: `results/learned/`.

   **Learned channel, version 2: trained without any high-mag data** (`--synthetic-source`). Training pairs
   are the medium tomogram against a second reconstruction of itself (deconvolved instead of IsoNet), plus
   three degraded copies, so all 14 real tomograms are unseen test data (3.8 h on a GitHub CPU runner). It finds
   the same spot for all 12 placed tomograms, with a mean margin of 23.2 z alone and 26.7 z fused with intensity
   and membrane, against 17.8 z for those two. It helps most where they are weakest (ts_002, ts_007, ts_015). For
   ts_006 and ts_008 its top peak is their current candidate position. Results:
   `results/improvements/learned_synthetic/`.
   - *In the fused 2D score* (`learned-fusion.yml`): **not adopted.** Margins rise by 3–5 z and the benchmark
     is as good as the pipeline at that stage (23/24, reliable max 2.37 nm, 28/28 null), but ts_009 stays *reliable*
     while moving 52.8 nm between reconstructions: on raw and deconvolved data the learned channel pulls it to
     a spot with a worse 3D match. Results: `results/learned_fusion_*`, `results/variants_learned/`.
   - *As a reliability check* (`learned-check.yml`, `scripts/learned_check.py`): **adopted** (see the labels below).

   ![learned check](docs/figures/kd/learned_check.png)
5. **Global layout.** An area is not imaged twice at high magnification, so a candidate that overlaps an
   already-placed tomogram by more than 25% is ruled out. On this dataset this changes nothing; it is a safeguard.

**Reliability labels.**

- *reliable*: all three of NCC ≥ 0.2, a clear margin over the runner-up position, and perturbed restarts
  agreeing within 1 low-mag voxel, **and** the learned model confirms the position.
- *uncertain*: two of the three hold, or all three hold but the learned model puts its best peak more than
  4 medium voxels (16 nm) away.
- *unreliable*: fewer than two hold.

The learned check never moves a placement; it can only turn *reliable* into *uncertain*. The rule was fixed
before testing it: no real reliable tomogram that agrees across reconstructions may be demoted, and at most
one correct reliable synthetic case. Result on the final pipeline: nothing demoted (real 14/14 agree on every
reconstruction, at most 2.5 voxels; synthetic 24/24, median 0.7 voxels), and 0 of 28 null tomograms agree
(106 voxels or more apart), so a placement with no real match would be caught. It does not catch a look-alike spot that fools
both: the one synthetic miss (261 nm off, *unreliable* anyway) is also the learned model's best peak. It
needs torch; without it `run_joint_fit.py` warns and labels with the three tests only (`--no-learned-check`).
Results: `results/learned_check/`; `learned_agree` and `learned_dist_vox` in each `summary.csv`.

**Accuracy without ground truth.** There are no fiducials, so accuracy is measured as self-consistency. The
pipeline is rerun on three independent reconstructions of the same data (IsoNet, raw, deconvolved), and the
worst corner of each placed box is compared between them. Restart spread gives a second, per-run measure.

**Ground-truth benchmark and null test** (`scripts/make_benchmark.py`, `.github/workflows/benchmark.yml`).
To measure true error, synthetic high-mag tomograms are cut from the *deconvolved* medium tomogram at known
poses and aligned against the *IsoNet* one with the final pipeline. Each one is built like this:

- position, depth, rotation, tilt and scale are drawn from the real shared geometry;
- sub-40 Å detail is added, with the share of fine-scale variance measured on a real high-mag tomogram (72%);
- a ±60° missing wedge is applied;
- independent noise is added at 1 and 3 medium voxels. Its level is set per tomogram so that the NCC at the
  true pose is 0.45, 0.35 or 0.25 (8 each); the real placements have 0.34–0.49.

The null set is every real tomogram mirrored in x, and rotated by 90° (the fit neither mirrors nor searches
that far in angle), so none of them can match.

| test | result |
|---|---|
| synthetic, within 1 voxel (4 nm) of the truth | 23 / 24 (true-pose NCC 0.45: 8/8; 0.35: 8/8; 0.25: 7/8) |
| synthetic labelled *reliable* (22) | true error median 0.8 nm, max 2.33 nm, all within 1 voxel |
| the one miss (NCC 0.25 level) | labelled *unreliable* (fitted NCC 0.05) |
| null set (28) | all *unreliable*; margin median 0.2 z, max 1.4 z (threshold 4 z); NCC ≤ 0.12 |

So the 4 z threshold, chosen after seeing the data, sits well above anything a non-matching tomogram reached.
The real ts_006 (5.9 z) and ts_008 (2.8 z) both beat every null margin. Their 2D candidates are therefore
probably real, and it is the 3D match that is too weak to claim them. The synthetic tomograms are easier than
the real ones: apart from the one failure, none shows the restart spread of the real uncertain tomograms.
![benchmark](docs/figures/benchmark.png)

**Harder benchmark** (`make_benchmark.py --distort 3 --dose 1.5 --z-range 0 12 --prefix hard`). To probe the
cases that are uncertain on the real data, 24 more synthetic tomograms add a smooth displacement field (up to
3 voxels), a dose-like blur with ±15% contrast drift, and shallow depths (z 0–12, where the real uncertain ones
sit). With the final pipeline (patch NCC; results/hard_bench_final) 21 are labelled *reliable*, median 1.7 nm
from the truth, 19 of them within 4 nm; two are 4.1 and 5.8 nm off. One is *uncertain* (6.3 nm) and two are lost
(65 and 549 nm) and labelled *unreliable*. Before patch NCC the same set gave 19 *reliable*, all within 3.0 nm,
and 5 *uncertain* (4 of them 13–29 nm off). Patch NCC places three of those hard cases much better (21 → 6.3,
13.5 → 5.8, 21 → 4.1 nm) but labels two of them *reliable*, and loses one case that was right (1.4 → 549 nm):
smaller patches follow local warping more than the whole-box score does. Patch NCC is kept because it is
clearly better on the real data and the standard benchmark. Two label checks meant to catch these cases were
tested and failed (see the third round below).

![hard benchmark](docs/figures/kd/hard_benchmark.png)

**Depth posterior** (`scripts/depth_posterior.py`, `make_posterior_figure.py`). The depth scan scores each
fitted box along the depth axis. Turned into probabilities, p(z) ∝ exp((J(z) − max J) / T), with the temperature
T chosen as the smallest for which the 90% interval on IsoNet covers the raw and deconvolved depths of the
reliable tomograms (16/16). ts_001's depth is sharp. A re-scan along each final pose's own depth axis
(`results/depth_ideas/depth_posterior`) gives one peak for every tomogram (p ≥ 0.88): the uncertain ones have a
broad peak (90% interval 12–16 nm, against 4–8 nm for the reliable ones), not two depths. The second depth
seen for ts_005 and ts_010 in the figure belongs to a different pose (another tilt and position, from the
earlier variant fits), which is why they stay *uncertain*. The curves in the figure come from scans of the
earlier fits, with the box overhang either ignored or counted in full.

![depth posterior](docs/figures/kd/depth_posterior.png)

**Tested: wedge-aware scoring, a multistart optimiser, outside penalties, a depth-profile term and an affine polish**
(first round), **then six changes aimed at the depth** (second round, below).
Each was compared with the same checks, fixed before the runs: worst cross-reconstruction disagreement of a
reliable tomogram ≤ 4 nm, ≥ 23/24 synthetic within 4 nm, largest synthetic error among *reliable* no worse than
before, and all 28 null tomograms *unreliable*. In the first round only the partial outside penalty at weight 0.5
passed; in the second only patch-robust NCC.

- *Wedge-aware scoring* (`--wedge-tilt 55`) compares the volumes only on the Fourier region both tilt series
  measured. The tilt axis is y, and the power falls off past about 50–60° at both magnifications.
- *Multistart* (`--optimizer multistart`) uses 6 Powell starts per candidate, and its stability restarts
  run the same coarse-to-fine schedule as the fit.
- *Outside penalty* (`--outside-penalty`) targets the depth ambiguity. The 3D score normally uses only the
  voxels inside the medium volume, so a box may hang up to 40% outside it, and several fits sit exactly at that
  limit (`scripts/depth_scan.py`, `docs/figures/depth_scan.png`). With the penalty, the part outside counts as
  no match; the partial version (`--outside-weight`) counts it at a weight between 0 and 1.
- *Depth profile* added a term comparing how much structure each slice holds, top to bottom.
- *Affine polish* let the last refinement also fit two stretches and three shears (±2%).

First round. The bold row was the pipeline after it; every other row was tested and rejected, even where it
labels more tomograms *reliable*.

| variant | IsoNet labels (rel/unc/unrel) | worst cross-reconstruction, reliable | synthetic within 4 nm | min / tomogram |
|---|---|---|---|---|
| previous (MIND + NGF) | 8 / 4 / 2 | 3.8 nm | 23 / 24 | 3.7 |
| + wedge | 9 / 3 / 2 | 92 nm | 23 / 24 | 6.3 |
| + multistart | 9 / 4 / 1 | 88 nm | 23 / 24 | 10.6 |
| + both | 10 / 2 / 2 | 89 nm | 23 / 24 | 15.0 |
| + outside penalty (full) | 10 / 3 / 1 | 10 nm | 19 / 24 | 7.0 |
| + partial outside penalty 0.25 | 9 / 3 / 2 | 10 nm | 23 / 24 | 5.6 |
| **+ partial outside penalty 0.5 (kept)** | **9 / 3 / 2** | **3.8 nm** | **23 / 24** | 7.7 |
| + depth profile | 7 / 5 / 2 | 5.3 nm | 22 / 24 | 6.6 |
| + affine polish ±2% | 5 / 8 / 1 | 5.5 nm | 23 / 24 | 14.8 |
| + learned channel in the 2D score | 10 / 3 / 1 | 53 nm | 23 / 24 | 6.3 |

Wedge-aware scoring and multistart make the restarts agree, so more tomograms pass as *reliable*. But for
ts_005 and ts_010 the reconstructions then disagree by 55–90 nm. In every variant and reconstruction the in-plane position agrees
within a voxel; what flips is the depth, between two solutions about 15 medium voxels apart. That ambiguity
is real, and the current label of *uncertain* reports it honestly, so the defaults stay as they are.
The outside penalty failed for a different reason: it broke 4 synthetic tests whose true box really does
overhang the volume by 1–5 voxels (reliable max error 2.4 → 4.8 nm), and it labelled ts_005 *reliable* while
ts_005 still moves 10 nm between reconstructions.
At half weight, all checks pass: ts_001 becomes *reliable* (restarts agree to 1.1 nm instead of 11 nm,
reconstructions to 1.2 nm instead of 6.1 nm), the largest synthetic error among *reliable* falls from 2.44 to
2.37 nm, and all 28 null tomograms stay *unreliable*. The cost: it is about twice as slow, ts_005 and ts_010
(still *uncertain*) differ more between reconstructions (10 and 45 nm), and ts_007 and ts_015 stay *reliable*
with restarts agreeing to 3.4–3.7 nm instead of 0.6–1.6 nm. The depth profile and affine polish made things
worse and were removed from the code.
Details: `results/variants/`, `results/improvements/` (with `morning_report.md`), `scripts/compare_variants.py`.

**Second round: the depth** (`.github/workflows/depth-ideas.yml`, run 50077335503, `src/hackathon_alignment/depth_ideas.py`).
Across reconstructions the in-plane position of every tomogram agrees within about 3 nm; what moves is the
depth (ts_010: 20 nm in z). Each change below was added to the pipeline above and run on all three
reconstructions and the full benchmark. Only the bold row is the pipeline now.

| variant | IsoNet labels (rel/unc/unrel) | worst cross-reconstruction, reliable | synthetic within 4 nm | synthetic reliable max | min / tomogram |
|---|---|---|---|---|---|
| before (partial outside 0.5) | 9 / 3 / 2 | 3.8 nm | 23 / 24 | 2.37 nm | 7.7 |
| **+ patch-robust NCC (final)** | **9 / 4 / 1** | **1.8 nm** | **23 / 24** | **2.33 nm** | 6.1 |
| + multi-slab 2.5D 2D evidence | 10 / 3 / 1 | 10.4 nm | 23 / 24 | 2.37 nm | 6.3 |
| + physics transfer (fitted blur + missing wedge) | 10 / 3 / 1 | 8.0 nm | 23 / 24 | 3.37 nm | 6.9 |
| + specimen mask | 9 / 4 / 1 | 6.5 nm | 24 / 24 | 2.96 nm | 9.6 |
| + 3D MIND in the 3D score | 8 / 5 / 1 | 51 nm | 23 / 24 | 3.53 nm | 22.2 |

- The variants that reach 10 *reliable* again make ts_005 look certain while it still moves 8–10 nm between
  reconstructions.
- The physics fit finds only mild blur (about 0.6 voxel, the same in-plane and in depth) and a narrow missing
  cone (±70–80°) in the medium tomogram, so z-blur does not explain the depth problem.
- *Joint registration across reconstructions* (IsoNet, raw and deconvolved scored together at one pose) gives
  11 / 2 / 1 and keeps every reliable tomogram within 3.7 nm of its final place, but it cannot be checked: the
  cross-reconstruction test is no longer independent and the benchmark has only one reconstruction. Not adopted.
- The Zenodo archives, as far as they could be listed (8–14 GB of each), hold reconstructions and IsoNet files
  but no tilt series, so a tilt-series (parallax) approach is not possible with this data.
- Report: `results/depth_ideas/depth_report.md`, table `results/variants_depth/`.

**Third round: catching the warped cases in the label** (`patch-check.yml`, `uncertainty-check.yml`). The harder
benchmark leaves two *reliable* placements 4.1 and 5.8 nm off. Two label checks that could only demote were
tested against rules fixed beforehand (on the harder benchmark no *reliable* placement more than 4 nm off may
remain; on the standard benchmark at most one correct *reliable* placement demoted; no *reliable* IsoNet
tomogram demoted). Neither passed, and neither is used.

- *Patch agreement* (`scripts/patch_check.py`): each of the 4 × 4 patches finds its own best local shift at the
  fitted pose; the patches should agree. On real data they disagree by 5–10 nm (mostly in depth) even for
  tomograms that reproduce to 0.4 nm, against 0.8–3.2 nm on synthetic data, and the 4.1 nm hard case shows only
  2.0 nm. All three rule variants (total ≤ 4 nm, in-plane ≤ 4 nm, threshold calibrated on the standard
  benchmark) fail. Results: `results/patch_check/`.
- *Calibrated error bars* (`scripts/uncertainty_check.py`, `scripts/analyse_uncertainty.py`): a Laplace
  approximation from the curvature of the 3D score, calibrated so the 90% bar covers the true error of 90% of
  the standard benchmark. It does not track the true error (correlation about −0.2), gives the two warped hard
  cases narrow bars (2.1 and 1.4 nm), and would demote 5 of the 9 reliable IsoNet tomograms. Curvature measures
  how repeatable a fit is, not whether it is biased. Report: `results/uncertainty/report.md`.
- Both also show that the synthetic benchmark is cleaner than the real data, so thresholds set on it do not
  carry over.

The organiser's SSIM score is computed too, but it is low everywhere (0.07–0.25) and once ranked a clearly
wrong fit highest, so it is not used for decisions.

## Outputs

| path | content |
|---|---|
| `results/joint_final_isonet/` | final high→medium fit: `results.json`, `summary.csv`, one overlay PNG per tomogram |
| `results/joint_final_isonet/aligned/transforms.json` | matrices (voxel zyx, Å zyx and xyz), labels, footprint boxes |
| `results/joint_final_{raw,deconv}/` | the same fit on the other reconstructions (accuracy check) |
| `results/joint_prepatch_*` | the pipeline before patch-robust NCC (9 / 3 / 2), for comparison |
| `results/depth_ideas/`, `results/variants_depth/` | second-round (depth) variants, joint registration, physics fit, depth re-scan, archive listing; `depth_report.md` |
| `results/joint_mind_ngf_*`, `results/joint_mind_*`, `results/joint_fused_*` | the previous fit (no outside term), MIND without NGF, and the NCC-only fit (for comparison) |
| `results/improvements/` | overnight variant tests, harder benchmark, depth posterior, layout check, learned channel v2; `morning_report.md` |
| `results/free_medium_to_low/` | medium→low fit |
| `results/low_frame/` | medium and high-mag tomograms in the low-mag frame: `transforms_low_frame.json` (voxel and Å, full frame and crop), `mosaic_preview.png`; MRC volumes not in git |
| `results/benchmark/` | ground-truth benchmark and null test: `benchmark_summary.csv`, `benchmark_report.json`, per-shard fits |
| `results/variants/`, `results/v2_*`, `results/v3_outside_*` | variant comparison (wedge, multistart, outside penalties, depth profile, affine) |
| `results/depth_scan_*` | depth scan of every fitted pose (score vs depth, all three reconstructions) |
| `docs/figures/kd/anim/` | `rotate3d.mp4/.gif` (the 14 boxes in the medium volume, turning) and `depth_sweep.mp4/.gif` (a sweep down through ts_003 with the high-mag tomogram pasted in) |
| `docs/key_documentation.docx`, `docs/presentation.pptx`, `docs/overview.pptx`, `docs/technical_writeup.docx` | key documentation (15 pages, with a plain-language start page and glossary), talk, plain-language deck (14 slides), full write-up |
| `results/ablation/` | evidence-type comparison |
| `results/learned/` | learned-channel results, log and trained model (250 KB) |
| `results/learned_check/` | learned reliability check on the final fits (real and benchmark) |
| `results/learned_fusion_*`, `results/variants_learned/`, `results/learned_fusion_models/` | learned channel in the 2D score (not adopted); half-image models for the benchmark |
| `results/final_summary_figure.png` | the figure above |
| `docs/slides_outline.md`, `docs/literature_review.md` | presentation outline, related work |

The aligned volumes (MRC, about 2 GB) are not in git. To rebuild them, run `export_aligned.py` (below). It writes:

- each high-mag tomogram in the medium-mag frame;
- the medium-mag volume on each high-mag grid;
- a mosaic volume, plus a label map of which tomogram fills each voxel.

**In 3D.** Left: all 14 boxes at their fitted depth and tilt on the real medium image. Right: a sweep down
through ts_003; membranes run straight across the pasted edge at every depth, which only happens if the depth
and tilt are right.

<img src="docs/figures/kd/anim/rotate3d.gif" width="49%"> <img src="docs/figures/kd/anim/depth_sweep.gif" width="49%">

![low frame](results/low_frame/mosaic_preview.png)
*All three magnifications in the low-mag frame: the medium tomogram (blue) and the 12 placed high-mag tomograms
(green: reliable, amber: uncertain), sampled along the tilted specimen plane.*

## Starter-code setup (from the organisers)

The datasets are large and may take a while to download, so we recommend downloading the data before beginning this setup.

If you are familiar with uv, a uv.lock file is also provided and can be used to simplify setup.

1. Create python environment:
   ```
   # Create using conda (miniforge recommended):
   conda create -p ./.venv python=3.14

   # Create using venv:
   python -m venv .venv
   ```
2. Install package:
   ```
   python -m pip install .
   ```
3. Check example.ipynb:
    - The 3D example shows how a 3D alignment would be checked, using generated noise as example data using `check_correlations_3d`.
    - The 2D example shows how a 2D alignment would be checked between 2D and 3D data using `check_correlations_2d`.
    - `create_mock_data` shows how an affine matrix is created to represent the alignment between volumes. An affine matrix is expected per higher magnification volume.
4. Check inspect src/hackathon_alignment/utils.py for useful functions.

## Reproduce

```bash
pip install -e ".[test,learned]"    # Python ≥3.11; CPU only. torch is for the learned check (optional)
# 1. data: streams the Zenodo archives and stops early (needs ~5 GB, not the 40–117 GB archives)
python scripts/fetch_zenodo.py --sets medium_isonet high_isonet --out data
LOW=$(ls data/medium_isonet/*.mrc)
# 2. free fit (also gives the shared rotation/scale)
python scripts/run_alignment.py --low "$LOW" --high "data/high_isonet/*.mrc" --out results/free
# 3. joint fit: intensity + membrane + MIND, patch NCC + NGF in 3D, overhang at half weight (the defaults with --evidence fused)
python scripts/run_joint_fit.py --low "$LOW" --high data/high_isonet/*.mrc \
    --free-results results/free/results.json --evidence fused --slab 0 50 --out results/joint_final
# 4. aligned volumes and mosaic
python scripts/export_aligned.py --low "$LOW" --high "data/high_isonet/*.mrc" \
    --results results/joint_final/results.json --out results/joint_final/aligned
# medium → low
python scripts/fetch_zenodo.py --sets low_isonet --out data --max-gb 40
python scripts/run_alignment.py --low data/low_isonet/*.mrc --high "$LOW" --out results/medium_to_low
python scripts/chain_to_low.py --low data/low_isonet/*.mrc --medium "$LOW" --high "data/high_isonet/*.mrc" \
    --m2l results/medium_to_low/results.json --h2m results/joint_final/results.json --out results/low_frame
# ground-truth benchmark (needs the deconvolved medium tomogram: --sets medium_deconv)
python scripts/make_benchmark.py --source data/medium_deconv/*.mrc --target "$LOW" \
    --high-real "data/high_isonet/*.mrc" --free-results results/free/results.json --out bench
python scripts/run_joint_fit.py --low "$LOW" --high bench/tomograms/*.mrc --free-results results/free/results.json \
    --reference bench/truth_shard0.json --evidence fused --slab 0 50 --out results/benchmark/run
python scripts/analyse_benchmark.py --runs results/benchmark/run --out results/benchmark
```

The joint fit takes about 3–5 minutes per tomogram on a GitHub Actions CPU runner. The GitHub Actions workflows in
`.github/workflows/` run the same steps: `joint-fit.yml`, `joint-fit-robust.yml` (raw/deconv), `joint-fit-mind.yml` (MIND ± NGF on all three
reconstructions), `low-medium.yml`, `benchmark.yml` (benchmark, null test, low-frame export) and
`joint-fit-v2.yml` (wedge / multistart comparison), `depth-scan.yml` and `joint-fit-v3.yml` (depth diagnosis and the outside penalty), `improvements.yml` (partial penalty, depth profile, affine polish, harder benchmark, learned channel v2), `learned-fusion.yml` (learned channel in the fused 2D score, low-frame chain), `learned-check.yml` (learned reliability check) and `clean-copy.yml` (fresh install, tests, README joint fit vs committed results).

Tests: `pytest tests/` (about 2 min; checked on a fresh clone with Python 3.13 by `.github/workflows/clean-copy.yml`, README install with torch: 27/27 pass, and the README joint fit on ts_003 and ts_012 reproduces the committed final (patch NCC) placements exactly (0.000 nm) with the same labels, NCC and learned check; run 50118710772). They cover recovery of known transforms on synthetic data, the joint fit, the export
line-up, the occupied-area exclusion, MIND, NGF, the wedge mask, the multistart, the outside-penalty and partial-penalty options, the learned check, the depth-round variants and the patch-agreement check (27 tests).

## Code

- `src/hackathon_alignment/align.py`: search, refinement (patch NCC + NGF objective), joint fit, stability.
- `depth_ideas.py`: patch-robust NCC (used) and the tested depth variants (multi-slab, physics transfer, 3D MIND, specimen mask).
- `channels.py`: evidence maps (intensity, membrane, MIND) and fusion.
- `learned.py`: Siamese CNN channel and the learned reliability check.
- `export.py`: resampling and mosaic.
- `scripts/make_benchmark.py`, `analyse_benchmark.py`: ground-truth benchmark and null test.
- `scripts/chain_to_low.py`: export into the low-mag frame.
- `report.py`: overlay figures.
- `scripts/depth_scan.py`, `analyse_depth_scan.py`: score vs depth for every fitted pose.
- `scripts/make_3d_figures.py`, `make_3d_animation.py`, `make_architecture.py`, `make_kd_figures.py`: figures and animations for the docs.
- `compare.py`, `utils.py`: starter code (scoring, IO).

## Limits

- 006 and 008 have candidate positions that the three reconstructions roughly agree on (4.1 and 8.5 nm), and
  that fit the layout. Their margins (5.9 and 2.8 z) beat all 28 null tomograms (max 1.4 z), and the learned
  channel picks the same positions, but their 3D match is weak (NCC 0.11 and 0.16): 006 is *uncertain*, 008
  is not claimed.
- ts_002, ts_005 and ts_010 have a solid in-plane position but a broad depth: restarts spread 4.3–25.5 nm and
  the reconstructions disagree by 5.9–10.6 nm, so they stay *uncertain*.
- Rigid and affine-scale only; no non-rigid distortion. On the harder (warped) benchmark two of 21 *reliable*
  placements are 4.1 and 5.8 nm off, so under warping *reliable* can be off by up to ~1.5 medium voxels.
- The cross-reconstruction figures are consistency, not distance to ground truth. The benchmark supplies true
  error, but on synthetic tomograms derived from the medium volume, which are easier than real high-mag data.

Data: Zenodo community vcc01 (CC-BY-4.0).
