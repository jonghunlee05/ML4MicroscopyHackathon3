# Video script

353 words: about 2 min 40 s at a calm pace. Slides: `docs/video_deck.pptx` (the same text is in each slide's speaker notes; slide 5 plays the 3D animation).

To record: open the deck in PowerPoint and use Slide Show → Record, reading one block per slide.

| # | time | on screen | say |
|---|---|---|---|
| 1 | 0:00-0:10 | Title slide. | This is our entry for challenge 1.6: automatic multiscale registration of electron tomograms, with a reliability label on every result. |
| 2 | 0:10-0:30 | Data figure: point at the red box, then at panel (c). | We have one medium-magnification tomogram, four and a half micrometres across, and fourteen high-magnification tomograms with about four times the detail, each covering a region like the red box. The task is to find where each one sits in 3D: position, rotation, scale and depth. |
| 3 | 0:30-1:05 | Pipeline diagram, left to right, then the learned-check box. | We first resample the high-mag tomogram to the medium voxel size and project both through the specimen. An FFT search then scores every position and angle at once, on intensity, a membrane filter and MIND descriptors. All fourteen come from one session, so they share one fitted rotation and scale. In 3D we sweep the depth and refine seven parameters with patch-wise correlation and gradient-direction agreement. Each result is then labelled. Reliable needs a strong match, a unique depth, agreement between four restarts, and agreement from a small CNN trained without any high-mag data. |
| 4 | 1:05-1:20 | Footprint map. | This is the result on the medium tomogram. Nine placements are reliable, four are uncertain, mostly because the depth is not pinned down, and one, ts_008, we do not claim. |
| 5 | 1:20-1:35 | Rotating 3D view (plays automatically). | In 3D, every high-mag tomogram becomes a box inside the medium specimen slab, here drawn over the medium image with the depth stretched three times. |
| 6 | 1:35-1:50 | Orthogonal cuts: point at matching membranes in (a) and (b), then the checkerboard. | Here is one aligned pair in three orthogonal cuts. The membranes in the high-mag tomogram line up with the resampled medium tomogram, and run straight across the tiles of the checkerboard. |
| 7 | 1:50-2:10 | Benchmark figure, left panel then right panel. | To measure accuracy we made synthetic tomograms with a known pose. Twenty-three of twenty-four land within one medium voxel, four nanometres, and twenty-eight tomograms that cannot match are all labelled unreliable. With warping and dose blur added, two of twenty-one reliable placements are four to six nanometres off. |
| 8 | 2:10-2:25 | Cross-reconstruction figure. | On the real data, rerunning the whole pipeline on independently processed reconstructions moves the reliable placements by only zero point four to one point eight nanometres. |
| 9 | 2:25-2:45 | Summary slide. | The main limits are depth and non-rigid warping. We tested three further fixes against rules set in advance, and none passed. Everything runs on CPU and is reproducible from the public repository. Thank you. |
