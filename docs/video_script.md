# Video script

401 words: about 2:59 at a calm pace. Slides: `docs/video_deck.pptx` (the same text is in each slide's speaker notes; slides 9 and 10 play videos). Slides 7–13 are marked with the required output they show.

To record: open the deck in PowerPoint and use Slide Show → Record, reading one block per slide.

| # | time | on screen | say |
|---|---|---|---|
| 1 | 0:00-0:06 | Title slide. | This is our entry for challenge 1.6, multiscale registration of electron tomograms. |
| 2 | 0:06-0:20 | Required outputs table. | The challenge asks for three outputs: automated registration, aligned 2D images and 3D volumes, and a quantitative assessment of accuracy and reliability. Each later slide is marked with the one it shows. |
| 3 | 0:20-0:34 | Data figure: the red box, then panel (c). | We have one medium-magnification tomogram, four and a half micrometres across, and fourteen high-magnification tomograms with about four times the detail. For each we need its 3D position, rotation, scale and depth. |
| 4 | 0:34-0:53 | Architecture: eight boxes, each with real data and its equation. | Each box of the architecture shows what the step sees on real data, and the equation it computes. The top row finds where on the medium image; the bottom row finds depth, tilt and scale, then decides how much to trust each answer. |
| 5 | 0:53-1:18 | Top row of the architecture: input, prepare, 2D search, shared geometry. | In 2D, we resample the high-mag tomogram to forty angstrom and project both through the specimen. We compute three evidence maps: intensity, a membrane filter and MIND. A masked normalised cross-correlation, computed with the FFT, scores every position at once, and the fused score has a single clear peak. All fourteen share one fitted rotation and scale. |
| 6 | 1:18-1:41 | Bottom row: learned check, 3D refinement, label, output. | In 3D, we sweep the depth and refine seven parameters to maximise J: half patch-weighted correlation and half normalised gradient fields. A placement is reliable only if the match is strong, the 2D peak clearly beats the runner-up, four restarts agree within four nanometres, and a CNN trained without high-mag data agrees. |
| 7 | 1:41-1:51 | Output 1: footprint map. | Output one, automated registration: nine placements are reliable, four uncertain, mostly in depth, and one unreliable, all found with no manual input. |
| 8 | 1:51-1:58 | Output 2: aligned 2D image. | Output two: the high-mag tomogram resampled into the medium frame. Membranes continue straight across the pasted edge. |
| 9 | 1:58-2:08 | Output 2: rotating 3D view (plays automatically). | In 3D, every tomogram becomes a box in the medium specimen slab, and we export the aligned volumes and a mosaic. |
| 10 | 2:08-2:18 | Output 2: depth sweep video through ts_003 (plays automatically). | Sweeping down through one placement, the high-mag tomogram appears at the fitted depth and its membranes join those of the medium tomogram. |
| 11 | 2:18-2:24 | Output 2: orthogonal cuts. | Three orthogonal cuts confirm the alignment in depth as well as in plane. |
| 12 | 2:24-2:41 | Output 3: benchmark figure. | Output three, accuracy: on synthetic tomograms with a known pose, twenty-three of twenty-four land within one medium voxel, and all twenty-eight that cannot match are labelled unreliable. With warping added, the worst reliable error is five point eight nanometres. |
| 13 | 2:41-2:50 | Output 3: cross-reconstruction figure. | And reliability: on independently processed reconstructions, reliable placements move only zero point four to one point eight nanometres. |
| 14 | 2:50-2:59 | Summary slide. | The main limits are depth and non-rigid warping. Everything runs on CPU and is reproducible from the public repository. Thank you. |
