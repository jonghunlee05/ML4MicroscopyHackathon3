# Video script

391 words: about 2 min 45 s at a calm pace. Slides: `docs/video_deck.pptx` (the same text is in each slide's speaker notes; slide 9 plays the 3D animation). Slides 7–12 are marked with the required output they show.

To record: open the deck in PowerPoint and use Slide Show → Record, reading one block per slide.

| # | time | on screen | say |
|---|---|---|---|
| 1 | 0:00-0:08 | Title slide. | This is our entry for challenge 1.6, multiscale registration of electron tomograms. |
| 2 | 0:08-0:22 | Required outputs table. | The challenge asks for three outputs: automated registration, aligned 2D images and 3D volumes, and a quantitative assessment of accuracy and reliability. We deliver all three, and the slides that follow are marked with the output they cover. |
| 3 | 0:22-0:37 | Data figure: the red box, then panel (c). | We have one medium-magnification tomogram, four and a half micrometres across, and fourteen high-magnification tomograms with about four times the detail. For each we need its 3D position, rotation, scale and depth. |
| 4 | 0:37-0:50 | Architecture: eight boxes, each with real data and its equation. | Here is the architecture. Each box shows what the step sees on real data, and the equation it computes. The top row finds where on the medium image; the bottom row finds depth, tilt and scale, then decides how much to trust each answer. |
| 5 | 0:50-1:12 | Top row of the architecture: input, prepare, 2D search, shared geometry. | In 2D, we resample the high-mag tomogram to forty angstrom and project both through the specimen. We compute three evidence maps: intensity, a membrane filter and MIND. A masked normalised cross-correlation, computed with the FFT, scores every position at once, and the fused score has a single clear peak. All fourteen share one fitted rotation and scale. |
| 6 | 1:12-1:35 | Bottom row: learned check, 3D refinement, label, output. | In 3D, we sweep the depth and refine seven parameters to maximise J: half patch-weighted correlation and half normalised gradient fields, each standardised against wrong poses. A placement is reliable only if the match is strong, the 2D peak clearly beats the runner-up, four restarts agree within four nanometres, and a CNN trained without high-mag data agrees. |
| 7 | 1:35-1:47 | Output 1: footprint map. | Output one, automated registration: nine placements are reliable, four uncertain, mostly in depth, and one unreliable, all found with no manual input. |
| 8 | 1:47-1:57 | Output 2: aligned 2D image. | Output two: the high-mag tomogram resampled into the medium frame. Membranes continue straight across the pasted edge. |
| 9 | 1:57-2:07 | Output 2: rotating 3D view (plays automatically). | In 3D, every tomogram becomes a box in the medium specimen slab, and we export the aligned volumes and a mosaic. |
| 10 | 2:07-2:15 | Output 2: orthogonal cuts. | Three orthogonal cuts confirm the alignment in depth as well as in plane. |
| 11 | 2:15-2:32 | Output 3: benchmark figure. | Output three, accuracy: on synthetic tomograms with a known pose, twenty-three of twenty-four land within one medium voxel, and all twenty-eight that cannot match are labelled unreliable. With warping added, the worst reliable error is five point eight nanometres. |
| 12 | 2:32-2:42 | Output 3: cross-reconstruction figure. | And reliability: on independently processed reconstructions, reliable placements move only zero point four to one point eight nanometres. |
| 13 | 2:42-2:55 | Summary slide. | The main limits are depth and non-rigid warping. Everything runs on CPU and is reproducible from the public repository. Thank you. |
