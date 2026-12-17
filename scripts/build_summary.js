// Two-page project summary for the submission. Run: NODE_PATH=<node_modules> node scripts/build_summary.js
const fs = require("fs");
const {
  Document, Packer, Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, WidthType, ShadingType,
  AlignmentType, HeadingLevel, LevelFormat, BorderStyle, ExternalHyperlink,
} = require("docx");

const REPO = "/Users/justin/Desktop/MIC Hackathon/Multiscale Registration for Electron Tomograms/ML4MicroscopyHackathon3";
const FIG = REPO + "/docs/figures/";
const OUT = REPO + "/docs/project_summary.docx";
const URL = "https://github.com/jonghunlee05/ML4MicroscopyHackathon3";

const FONT = "Calibri";
const W = 9746; // A4 text width at 0.75 in margins (DXA)
const PX = W / 1440 * 96; // text width in pixels for ImageRun

const t = (text, o = {}) => new TextRun({ text, ...o });
const p = (runs, o = {}) => new Paragraph({ children: Array.isArray(runs) ? runs : [t(runs)], spacing: { after: 80 }, ...o });
const h = (text, o = {}) => new Paragraph({ heading: HeadingLevel.HEADING_1, spacing: { before: 140, after: 60 }, keepNext: true, children: [t(text, { font: "Cambria", size: 25, bold: true, color: "1F2A36" })], ...o });
const bullet = (runs) => new Paragraph({ numbering: { reference: "b", level: 0 }, spacing: { after: 40 }, children: Array.isArray(runs) ? runs : [t(runs)] });
const num = (runs) => new Paragraph({ numbering: { reference: "n", level: 0 }, spacing: { after: 40 }, children: Array.isArray(runs) ? runs : [t(runs)] });
const fig = (file, wpx, hpx, scale, alt) => new Paragraph({
  alignment: AlignmentType.CENTER, spacing: { before: 60, after: 20 },
  children: [new ImageRun({ type: "png", data: fs.readFileSync(FIG + file), transformation: { width: Math.round(PX * scale), height: Math.round(PX * scale * hpx / wpx) }, altText: { title: alt, description: alt, name: alt } })],
});
const cap = (text) => new Paragraph({ spacing: { after: 100 }, children: [t(text, { italics: true, size: 18, color: "5C5C5C" })] });

const border = { style: BorderStyle.SINGLE, size: 4, color: "C8CDD2" };
const borders = { top: border, bottom: border, left: border, right: border };
const cols = [2300, 1100, 1250, 1350, 3746];
const cell = (text, i, head = false) => new TableCell({
  borders, width: { size: cols[i], type: WidthType.DXA },
  shading: head ? { fill: "E9EDF1", type: ShadingType.CLEAR, color: "auto" } : undefined,
  margins: { top: 40, bottom: 40, left: 90, right: 90 },
  children: [new Paragraph({ children: [t(text, { bold: head, size: 20 })] })],
});
const row = (vals, head = false) => new TableRow({ children: vals.map((v, i) => cell(v, i, head)) });

const doc = new Document({
  creator: "ML4Microscopy Hackathon 3, challenge 1.6",
  title: "Multiscale registration for electron tomograms: project summary",
  styles: {
    default: { document: { run: { font: FONT, size: 22 } } },
    paragraphStyles: [
      { id: "Title", name: "Title", basedOn: "Normal", run: { font: "Cambria", size: 36, bold: true, color: "1F2A36" }, paragraph: { spacing: { before: 0, after: 60 }, keepNext: true } },
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: "Cambria", size: 25, bold: true, color: "1F2A36" }, paragraph: { spacing: { before: 140, after: 60 }, keepNext: true, outlineLevel: 0 } },
    ],
  },
  numbering: { config: [
    { reference: "b", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 360, hanging: 240 } } } }] },
    { reference: "n", levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 360, hanging: 300 } } } }] },
  ] },
  sections: [{
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1080, bottom: 1080, left: 1080, right: 1080 } } },
    children: [
      new Paragraph({ heading: HeadingLevel.TITLE, spacing: { before: 0, after: 60 }, children: [t("Multiscale Registration for Electron Tomograms", { font: "Cambria", size: 36, bold: true, color: "1F2A36" })] }),
      p([t("ML4Microscopy Hackathon 3 · Challenge 1.6 · Team: Jonghun Lee, Dithik Ilapperuma, Alexander Bluff · Code: ", { color: "5C5C5C" }),
        new ExternalHyperlink({ link: URL, children: [t("github.com/jonghunlee05/ML4MicroscopyHackathon3", { style: "Hyperlink" })] })], { spacing: { after: 120 } }),

      h("Problem and data"),
      p("A cell is imaged by cryo-electron tomography at several magnifications. The goal is to place each higher-magnification tomogram inside the lower-magnification one automatically: its 3D position, rotation, scale and depth. We registered 14 high-mag tomograms (68 × 552 × 552 voxels at 11 Å, 0.6 µm wide) into one medium-mag tomogram (150 × 1122 × 1122 at 40 Å, 4.5 µm wide), and the medium-mag tomogram into the low-mag one. The two scales differ in contrast, noise and missing-wedge artefacts, the specimen occupies only slices 0–50 of the medium volume, and some high-mag tomograms overhang its edge."),

      h("Approach"),
      p("A classical, physics-aware pipeline with one learned component, run on CPU only:"),
      num([t("2D search. ", { bold: true }), t("Each high-mag tomogram is resampled to the medium voxel size (×0.275) and both volumes are flattened through the specimen slab. An FFT masked cross-correlation [1] scores every position over a ±3° angle window on three evidence maps (intensity, a membrane ridge filter [2] and MIND local-structure descriptors [3]), which are z-scored and fused.")]),
      num([t("Shared geometry. ", { bold: true }), t("All 14 tomograms come from one session, so one rotation and scale are fitted jointly (1.07° ± 0.17°, ×1.035 ± 0.003), with leave-one-out so no tomogram sets its own window.")]),
      num([t("3D refinement. ", { bold: true }), t("A depth sweep, then Powell optimisation [4] of seven parameters (in-plane angle, two tilts, x, y, depth, scale) maximising ½ z(patch-robust NCC) + ½ z(normalised gradient fields [5]); voxels hanging outside the medium volume count as half a mismatch.")]),
      num([t("Trust label. ", { bold: true }), t("A placement is reliable only if the 3D match is strong (NCC ≥ 0.2), the 2D position is unambiguous (fused score ≥ 4 z above the runner-up position), four perturbed restarts agree within 4 nm, and a Siamese CNN [6] trained only on medium-mag data independently finds the same spot within 16 nm. Otherwise it is uncertain or unreliable.")]),
      num([t("Outputs. ", { bold: true }), t("A 4×4 transform per tomogram (voxel and Å units), resampled 3D volumes, a mosaic, and the chain M(high→low) = M(medium→low) · M(high→medium) into the low-mag frame.")]),
      fig("paper/fig2_architecture.png", 3240, 1960, 1.0, "Architecture"),
      cap("Figure 1. Architecture, each step on real data (ts_003) with its equation. Top: 2D search on three evidence maps and the shared geometry. Bottom: 3D refinement, the reliability label, and the learned check (dashed), which must agree."),

      h("Results"),
      new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: cols, rows: [
        row(["Reconstruction", "Reliable", "Uncertain", "Unreliable", "Role"], true),
        row(["IsoNet", "9", "4", "1", "Reported result"]),
        row(["Raw", "11", "1", "2", "Consistency check"]),
        row(["Deconvolved", "10", "3", "1", "Consistency check"]),
      ] }),
      p("", { spacing: { after: 40 } }),
      bullet([t("Reliable (9): ", { bold: true }), t("001, 003, 004, 007, 009, 011, 012, 013, 015. ")]),
      bullet([t("Uncertain (4): ", { bold: true }), t("002, 005, 010 have a clear in-plane position but a broad depth; 006 agrees across reconstructions but its 3D match is weak (NCC 0.11).")]),
      bullet([t("Unreliable (1): ", { bold: true }), t("008, reported as a candidate position only.")]),
      bullet([t("Medium → low: ", { bold: true }), t("rotation 2.1°, scale ×0.987, NCC 0.54, restart spread 0.3 nm; all tomograms exported into the low-mag frame.")]),
      fig("paper/fig4_3d.png", 2439, 1018, 0.64, "3D placement of all tomograms"),
      cap("Figure 2. (a) Placements as 3D boxes over the medium image (z ×3). (b) Depth range of each tomogram; dashed lines: specimen slab."),

      h("Accuracy and reliability assessment"),
      bullet([t("Known-answer benchmark. ", { bold: true }), t("24 synthetic high-mag tomograms with a known pose: 23 placed within one medium voxel (4 nm); all 22 labelled reliable are within 2.33 nm (median 0.8 nm).")]),
      bullet([t("Null test. ", { bold: true }), t("28 tomograms that cannot match (mirrored or rotated real data): all 28 labelled unreliable (NCC ≤ 0.12).")]),
      bullet([t("Cross-reconstruction. ", { bold: true }), t("The whole pipeline rerun on independently processed raw and deconvolved reconstructions: reliable placements move 0.4–1.8 nm, under half a medium voxel.")]),
      bullet([t("Harder benchmark. ", { bold: true }), t("24 synthetic tomograms with smooth warping, dose blur and shallow depths: 19 of 21 labelled reliable are within 4 nm; the worst is 5.8 nm.")]),

      h("Limitations and what did not work"),
      p("The method is rigid plus scale, so non-rigid warping can bias a placement while restarts still agree (up to about 1.5 voxels on the harder benchmark). Depth is the weakest axis (the four uncertain cases). Every change was tested against rules fixed in advance on all three reconstructions and both benchmarks: MIND, NGF, the overhang term and patch-robust NCC were adopted; a patch-agreement check, Laplace error bars and a 3D membrane term were rejected."),

      h("Reproducibility"),
      p([t("Python on CPU; heavy runs on GitHub Actions. 27 unit tests pass, and a clean-copy run reproduces the tested placements (ts_003, ts_012) to 0.000 nm. The README gives every command. Data: Zenodo community vcc01 (CC-BY-4.0).")]),
      h("References"),
      new Paragraph({ spacing: { after: 0 }, indent: { left: 360, hanging: 360 }, children: [t("[1]\tPadfield D (2012). Masked object registration in the Fourier domain. IEEE TIP 21:2706.", { size: 17 })] }),
      new Paragraph({ spacing: { after: 0 }, indent: { left: 360, hanging: 360 }, children: [t("[2]\tSato Y et al. (1998). 3D multi-scale line filter for curvilinear structures. Med. Image Anal. 2:143.", { size: 17 })] }),
      new Paragraph({ spacing: { after: 0 }, indent: { left: 360, hanging: 360 }, children: [t("[3]\tHeinrich MP et al. (2012). MIND: modality independent neighbourhood descriptor. Med. Image Anal. 16:1423.", { size: 17 })] }),
      new Paragraph({ spacing: { after: 0 }, indent: { left: 360, hanging: 360 }, children: [t("[4]\tPowell MJD (1964). Minimising a function of several variables without derivatives. Comput. J. 7:155.", { size: 17 })] }),
      new Paragraph({ spacing: { after: 0 }, indent: { left: 360, hanging: 360 }, children: [t("[5]\tHaber E, Modersitzki J (2006). Intensity gradient based registration of multi-modal images. MICCAI.", { size: 17 })] }),
      new Paragraph({ spacing: { after: 0 }, indent: { left: 360, hanging: 360 }, children: [t("[6]\tBertinetto L et al. (2016). Fully-convolutional Siamese networks for object tracking. ECCV Workshops.", { size: 17 })] }),
      new Paragraph({ spacing: { after: 0 }, indent: { left: 360, hanging: 360 }, children: [t("[7]\tLiu YT et al. (2022). IsoNet: isotropic reconstruction for electron tomography. Nat. Commun. 13:6482.", { size: 17 })] }),
    ],
  }],
});

Packer.toBuffer(doc).then((b) => { fs.writeFileSync(OUT, b); console.log("wrote", OUT); });
