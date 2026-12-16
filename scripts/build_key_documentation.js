const fs = require("fs");
const D = require("docx");
const {
  Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, ImageRun, Table, TableRow, TableCell,
  WidthType, ShadingType, BorderStyle, LevelFormat, Footer, PageNumber, TabStopType, TableOfContents,
  Math: OMath, MathRun, MathFraction, MathSubScript, MathSuperScript, MathSubSuperScript, MathSum, MathRadical,
  MathRoundBrackets, MathSquareBrackets, MathCurlyBrackets, MathFunction,
} = D;

const REPO = "/Users/justin/Desktop/MIC Hackathon/Multiscale Registration for Electron Tomograms/ML4MicroscopyHackathon3/";
const OUT = REPO + "docs/key_documentation.docx";
const FIG = REPO + "docs/figures/";
const W = 13680; // content width, DXA (Letter landscape, 0.75" margins)
const FONT = "Calibri";

// ---------- text helpers
const runs = (t) => (Array.isArray(t) ? t : [t]).map((x) => (typeof x === "string" ? new TextRun(x) : x));
const b = (t) => new TextRun({ text: t, bold: true });
const i = (t) => new TextRun({ text: t, italics: true });
const P = (t, o = {}) => new Paragraph({ children: runs(t), spacing: { after: 120 }, ...o });
const H1 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(t)] });
const H2 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(t)] });
const H3 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun(t)] });
const bullet = (t, lvl = 0) => new Paragraph({ numbering: { reference: "bullets", level: lvl }, children: runs(t), spacing: { after: 60 } });
const numbered = (t, ref = "steps") => new Paragraph({ numbering: { reference: ref, level: 0 }, children: runs(t), spacing: { after: 60 } });

// ---------- math helpers
const r = (s) => new MathRun(s);
const ch = (x) => (Array.isArray(x) ? x : [typeof x === "string" ? r(x) : x]).map((y) => (typeof y === "string" ? r(y) : y));
const frac = (n, d) => new MathFraction({ numerator: ch(n), denominator: ch(d) });
const sub = (base, s) => new MathSubScript({ children: ch(base), subScript: ch(s) });
const sup = (base, s) => new MathSuperScript({ children: ch(base), superScript: ch(s) });
const subsup = (base, s, p) => new MathSubSuperScript({ children: ch(base), subScript: ch(s), superScript: ch(p) });
const sum = (lo, hi, body) => new MathSum({ children: ch(body), subScript: lo ? ch(lo) : undefined, superScript: hi ? ch(hi) : undefined });
const sqrt = (x) => new MathRadical({ children: ch(x) });
const par = (x) => new MathRoundBrackets({ children: ch(x) });
const sq = (x) => new MathSquareBrackets({ children: ch(x) });
const cur = (x) => new MathCurlyBrackets({ children: ch(x) });
const fn = (name, x) => new MathFunction({ name: ch(name), children: ch(x) });
const op = (name, below, x) => new MathFunction({ name: [sub(name, below)], children: ch(x) });

let eqNo = 0;
const eq = (parts) => {
  eqNo += 1;
  return new Paragraph({
    tabStops: [{ type: TabStopType.CENTER, position: W / 2 }, { type: TabStopType.RIGHT, position: W }],
    spacing: { before: 100, after: 140 },
    children: [new TextRun("\t"), new OMath({ children: ch(parts) }), new TextRun(`\t(${eqNo})`)],
  });
};
const im = (s) => new OMath({ children: ch(s) }); // inline math

// ---------- figures
let figNo = 0;
const fig = (path, pxW, pxH, caption, widthIn = 9.5) => {
  figNo += 1;
  const w = Math.round(widthIn * 96), h = Math.round((widthIn * 96 * pxH) / pxW);
  return [
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 120, after: 60 }, keepNext: true,
      children: [new ImageRun({ type: "png", data: fs.readFileSync(path), transformation: { width: w, height: h },
        altText: { title: `Figure ${figNo}`, description: caption, name: `fig${figNo}` } })] }),
    new Paragraph({ style: "Caption", children: [b(`Figure ${figNo}. `), new TextRun(caption)] }),
  ];
};

// ---------- tables
let tabNo = 0;
const border = { style: BorderStyle.SINGLE, size: 4, color: "C9CED4" };
const borders = { top: border, bottom: border, left: border, right: border };
const cell = (t, w, head = false, fill) =>
  new TableCell({
    width: { size: w, type: WidthType.DXA }, borders,
    shading: head ? { fill: "1F2A36", type: ShadingType.CLEAR, color: "auto" } : fill ? { fill, type: ShadingType.CLEAR, color: "auto" } : undefined,
    margins: { top: 25, bottom: 25, left: 100, right: 100 },
    children: [new Paragraph({ children: (Array.isArray(t) ? t : [t]).map((x) => (typeof x === "string" ? new TextRun({ text: x, bold: head, color: head ? "FFFFFF" : undefined, size: 19 }) : x)) })],
  });
const table = (caption, headers, rows, fracs, fills = [], total = W) => {
  tabNo += 1;
  const widths = fracs.map((f) => Math.round(f * total));
  widths[widths.length - 1] = total - widths.slice(0, -1).reduce((a, c) => a + c, 0);
  return [
    new Paragraph({ style: "Caption", keepNext: true, children: [b(`Table ${tabNo}. `), new TextRun(caption)] }),
    new Table({
      width: { size: total, type: WidthType.DXA }, columnWidths: widths,
      rows: [new TableRow({ tableHeader: true, children: headers.map((h, k) => cell(h, widths[k], true)) }),
        ...rows.map((row, ri) => new TableRow({ children: row.map((c, k) => cell(c, widths[k], false, fills[ri])) }))],
    }),
    new Paragraph({ spacing: { after: 120 }, children: [] }),
  ];
};
const GREEN = "E2F5E5", AMBER = "FFF3D6", RED = "FBE1E1";

// ---------- poster elements
const shade = (fill) => ({ fill, type: ShadingType.CLEAR, color: "auto" });
const none = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const noBorders = { top: none, bottom: none, left: none, right: none };
const txt = (t, o = {}) => new TextRun({ text: t, ...o });
// one-cell shaded box with a bold title and lines (each line: string or array of runs/math)
const callout = (title, lines, fill = "F2F4F6", accent = "1F2A36") => [
  new Table({
    width: { size: W, type: WidthType.DXA }, columnWidths: [W],
    rows: [new TableRow({ children: [new TableCell({
      width: { size: W, type: WidthType.DXA }, shading: shade(fill),
      borders: { top: none, bottom: none, right: none, left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" } },
      margins: { top: 100, bottom: 100, left: 180, right: 180 },
      children: [new Paragraph({ spacing: { after: 60 }, children: [txt(title, { bold: true, color: accent, size: 22 })] }),
        ...lines.map((l) => new Paragraph({ spacing: { after: 40 }, children: runs(l) }))],
    })] })],
  }),
  new Paragraph({ spacing: { after: 80 }, children: [] }),
];
// row of stat tiles: [[number, label], ...]
const stats = (items, fill = "F2F4F6") => {
  const w = Math.floor(W / items.length);
  const ws = items.map((_, k) => (k === items.length - 1 ? W - w * (items.length - 1) : w));
  return [new Table({
    width: { size: W, type: WidthType.DXA }, columnWidths: ws,
    rows: [new TableRow({ children: items.map(([n, l], k) => new TableCell({
      width: { size: ws[k], type: WidthType.DXA }, shading: shade(fill),
      borders: { top: none, bottom: none, left: { style: BorderStyle.SINGLE, size: 12, color: "FFFFFF" }, right: { style: BorderStyle.SINGLE, size: 12, color: "FFFFFF" } },
      margins: { top: 120, bottom: 120, left: 140, right: 140 },
      children: [new Paragraph({ alignment: AlignmentType.LEFT, children: [txt(n, { bold: true, size: 40, font: "Cambria", color: "1F2A36" })] }),
        new Paragraph({ children: [txt(l, { size: 18, color: "5C5C5C" })] })],
    })) })],
  }), new Paragraph({ spacing: { after: 120 }, children: [] })];
};
// two-column "equations | key numbers" block
const twoCol = (leftTitle, leftParas, rightTitle, rightParas, split = 0.58) => {
  const a = Math.round(W * split), c = W - a;
  const col = (w, title, paras) => new TableCell({
    width: { size: w, type: WidthType.DXA }, borders: noBorders, margins: { top: 40, bottom: 40, left: 60, right: 200 },
    children: [new Paragraph({ spacing: { after: 60 }, children: [txt(title, { bold: true, color: "1F2A36", size: 22, font: "Cambria" })] }), ...paras],
  });
  return [new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: [a, c],
    rows: [new TableRow({ children: [col(a, leftTitle, leftParas), col(c, rightTitle, rightParas)] })] }),
  new Paragraph({ spacing: { after: 80 }, children: [] })];
};
// numbered equation that lives inside a narrower column (tab stops scaled)
const eqc = (parts, colW = W * 0.58 - 260) => {
  eqNo += 1;
  return new Paragraph({
    tabStops: [{ type: TabStopType.LEFT, position: 200 }, { type: TabStopType.RIGHT, position: Math.round(colW) }],
    spacing: { before: 60, after: 100 },
    children: [new TextRun("\t"), new OMath({ children: ch(parts) }), new TextRun(`\t(${eqNo})`)],
  });
};
const kv = (k, v) => new Paragraph({ spacing: { after: 50 }, children: [txt(k + "  ", { bold: true }), ...runs(v)] });
const note = (t) => new Paragraph({ spacing: { after: 50 }, children: runs(t).map((x) => x) });
const panel = (title, sub_) => [
  new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: true, children: [new TextRun(title)] }),
  ...(sub_ ? [new Paragraph({ spacing: { after: 120 }, children: [txt(sub_, { italics: true, color: "5C5C5C" })] })] : []),
];

// =====================================================================================
const body = [];
const add = (...x) => body.push(...x.flat());
const u = r("u");

// ---- Page 1: title + at a glance
add(
  new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun("Multiscale Registration of Electron Tomograms")] }),
  new Paragraph({ spacing: { after: 160 }, children: [txt("Key documentation: methods, figures and the end-to-end workflow · ML4Microscopy Hackathon 3, challenge 1.6 · 16 December 2026", { italics: true, color: "5C5C5C" })] }),
  stats([["14 → 1", "high-mag tomograms registered into one medium-mag tomogram"], ["12 / 14", "placed: 8 reliable, 4 uncertain"], ["0.7–3.8 nm", "reliable placements, worst-corner shift between reconstructions"], ["4 nm", "one medium-mag voxel (the accuracy yardstick)"], ["22 / 22", "synthetic tomograms labelled reliable that are within 2.4 nm of the known truth"]]),
  ...fig(REPO + "results/final_summary_figure.png", 1864, 1142, "Summary. Left: all placements on the medium-mag slab, coloured by label. Middle: reliability evidence per tomogram. Right: cross-reconstruction agreement and the medium → low registration.", 5.4),
  callout("The idea in four lines", [
    "1.  Search position in 2D first: FFT template matching over every position, on several evidence channels (intensity, membranes, MIND), fused as z-scores.",
    "2.  Hold rotation and scale near values shared by the whole set: all 14 high-mag tomograms were taken with the same microscope settings (joint fit, leave-one-out).",
    "3.  Polish the pose in 3D (7 parameters, on NCC + NGF) and test it: how well it correlates, how unique the position is, and whether perturbed restarts return to it.",
    "4.  Label each result reliable / uncertain / unreliable and check the labels against a full re-run on independently processed reconstructions.",
    "5.  Test the whole pipeline where the answer is known: synthetic tomograms at known poses, and tomograms that cannot match.",
  ], "EEF3F8")
);

// ---- Panel 1: workflow
add(panel("1. End-to-end workflow", "From the Zenodo archives to labelled, exported registrations: every step is a script in the repository, runnable on a laptop CPU or a CI runner."));
add(...fig(FIG + "poster_workflow.png", 2365, 1302, "The pipeline. Steps 1–8 run in order; the side studies decided which evidence step 4 uses. Numbers are from the final runs.", 7.2));
add(twoCol("Commands (from the repository root)", [
  note([txt("python scripts/fetch_zenodo.py --sets medium_isonet high_isonet --out data", { font: "Consolas", size: 17 })]),
  note([txt("python scripts/run_alignment.py --low <medium.mrc> --high \"data/high_isonet/*.mrc\" --out results/v5_free_isonet", { font: "Consolas", size: 17 })]),
  note([txt("python scripts/run_joint_fit.py --low <medium.mrc> --high \"data/high_isonet/*.mrc\" --free-results results/v5_free_isonet/results.json --evidence fused --slab 0 50 --out results/joint_mind_ngf_isonet", { font: "Consolas", size: 17 })]),
  note([txt("python scripts/export_aligned.py ...   ·   python scripts/make_final_figure.py", { font: "Consolas", size: 17 })]),
], "Where the time goes", [
  kv("Data", "streamed .tar.zst, stops once the needed files are read (7.3 of 41 GB)"),
  kv("Free fit", "~2 h CPU for 14 tomograms (full angle search)"),
  kv("Joint fit", "3–5 min per tomogram, 4 in parallel on a CI runner"),
  kv("Checks", "raw + deconvolved re-runs, ~30 min each on GitHub Actions"),
  kv("Tests", "14 unit tests, synthetic pairs with known transforms"),
  kv("Benchmark", "52 joint fits (24 synthetic + 28 null) on 4 runners, ~30 min"),
]));

// ---- Panel 2: frames and transform
add(panel("2. Data, frames and the transform model", "What a registration is, in numbers."));
add(...fig(FIG + "poster_transform.png", 2186, 929, "Left: a high-mag tomogram is a small, slightly rotated square inside the medium-mag frame. Right: the corner distance turns the difference between two transforms into one length.", 8.4));
add(twoCol("Equations", [
  eqc([sub(r("x"), "l"), r(" = A "), sub(r("x"), "h"), r(" + t,   A = "), sub("s", "0"), r(" ρ "), sub("R", "z"), par("θ"), r(" "), sub("R", "y"), par(sub("φ", "y")), r(" "), sub("R", "x"), par(sub("φ", "x")), r(" F")]),
  eqc([sub("s", "0"), r(" = "), frac(sub("v", "h"), sub("v", "l")), r(" = "), frac("11 Å", "40 Å"), r(" = 0.275,   ρ = "), sup("e", "κ/100")]),
  eqc([r("M = "), sq([r("A   t ; 0   1")]), r(",   "), sub("M", "Å"), r(" = "), sub("D", "l"), r(" M "), sup(sub("D", "h"), "−1")]),
  eqc([r("d"), par([sub("M", "1"), r(", "), sub("M", "2")]), r(" = "), op("max", "k=1…8", [r("‖"), sub("M", "1"), sub("c", "k"), r(" − "), sub("M", "2"), sub("c", "k"), r("‖")])]),
  note(["(1) pose model; (2) known voxel ratio and fitted scale correction; (3) 4×4 voxel matrix and its physical-unit form (", im([sub("D", "l"), r(", "), sub("D", "h")]), " = diagonal voxel sizes); (4) corner distance over the 8 corners ", im([sub("c", "k")]), " of the high-mag box."]),
], "Key numbers", [
  kv("High", "14 × (68 × 552 × 552) at 11 Å → 157 × 157 medium pixels"),
  kv("Medium", "150 × 1122 × 1122 at 40 Å; specimen in z 0–40"),
  kv("Low", "982 × 1004 × 1004 at 140 Å"),
  kv("Parameters", "θ, φy, φx, Δz, Δy, Δx, κ (7), flips F fixed"),
  kv("Fitted", "θ = 1.07° ± 0.17°, ρ = 1.035 ± 0.003, tilts < 1°"),
]));

// ---- Panel 3: pre-processing
add(panel("3. Pre-processing: resample, band-pass, project the slab", "Make the two volumes look alike before comparing them."));
add(...fig(FIG + "poster_slab.png", 2392, 765, "Real side view of the medium-mag tomogram: the specimen sits in the top 50 slices; the rest adds noise. Only this slab is projected for the 2D search.", 9.0));
add(twoCol("Equations", [
  eqc([sub("V", "h↓"), par("p"), r(" = "), par([sub("G", "σ"), r(" ∗ "), sub("V", "h")]), par([r("p / "), sub("s", "0")]), r(",   σ = "), frac([r("1/"), sub("s", "0"), r(" − 1")], "2")]),
  eqc([sub("f", "bp"), r(" = "), sub("G", [sub("σ", "1")]), r(" ∗ f − "), sub("G", [sub("σ", "2")]), r(" ∗ f")]),
  eqc([r("P"), par("y, x"), r(" = "), sum("z=0", "50", [sub("V", "m"), par("z, y, x")])]),
  note(["(5) anti-aliased resampling of the high-mag volume to the medium grid; (6) difference-of-Gaussians band-pass (σ₁ ≈ 1 px, σ₂ = 10 px); (7) slab projection."]),
], "Why it matters", [
  kv("Slab vs whole volume", "mean margin 8.7 → 12.0 z (intensity channel)"),
  kv("Band-pass", "removes pixel noise and slow ice-thickness gradients that would otherwise dominate the correlation"),
  kv("Anti-aliasing", "without it, 11 Å detail aliases into false texture at 40 Å"),
]));

// ---- Panel 4: masked NCC
add(panel("4. 2D position search: masked normalised cross-correlation by FFT", "Score every position at once, for every candidate angle."));
add(...fig(FIG + "poster_ncc.png", 2565, 912, "The rotated template (inside a disc mask) is correlated with the medium slab. The FFT gives the NCC at all 1122² positions in one pass; the circle marks the peak for ts_003.", 9.0));
add(twoCol("Equations", [
  eqc([r("NCC"), par(u), r(" = "), frac(sum("p", null, [r("m"), par("p"), r(" "), sub("t̃", ""), par("p"), r(" f"), par([u, r(" + p")])]), [r("‖t̃‖ "), sqrt([sub("S", "2"), par(u), r(" − "), sup(sub("S", "1"), "2"), par(u), r(" / n")])])]),
  eqc([sub("S", "1"), par(u), r(" = "), sum("p", null, [r("m f"), par([u, r(" + p")])]), r(",   "), sub("S", "2"), par(u), r(" = "), sum("p", null, [r("m "), sup("f", "2"), par([u, r(" + p")])])]),
  eqc([r("f ⋆ g = "), sup("ℱ", "−1"), cur([r("ℱ"), cur("f"), r(" · "), r("ℱ"), cur("g"), r("*")])]),
  eqc([r("PSR = "), frac([sub("s", "peak"), r(" − "), sub("μ", "side")], sub("σ", "side"))]),
  note(["(8) masked NCC (t̃ = zero-mean template, n = mask pixels); (9) local sums under the mask; (10) correlation theorem, O(N log N); (11) peak-to-sidelobe ratio."]),
], "Settings", [
  kv("Free fit", "θ from 0° to 360° in 2° steps, then 3D refine"),
  kv("Joint fit", "θ within ±3° of the shared value, 0.5° steps"),
  kv("Template", "disc of radius ≈ 78 medium pixels (the high-mag footprint)"),
  kv("Output per channel", "best NCC over angles at every position (a score map)"),
]));

// ---- Panel 5: membrane
add(panel("5. Membrane evidence channel: Hessian ridge filter", "Membranes survive the change of scale better than raw texture."));
add(...fig(FIG + "poster_membrane.png", 2519, 943, "A real crop of the medium slab, its ridge response, and the intensity and curvature profile across one membrane (orange line).", 9.0));
add(twoCol("Equations", [
  eqc([sub("H", "σ"), r(" = "), sup("σ", "2"), sq([sub("f", "yy"), r("   "), sub("f", "yx"), r(" ; "), sub("f", "xy"), r("   "), sub("f", "xx")])]),
  eqc([sub("λ", "1,2"), r(" = "), frac([sub("f", "yy"), r(" + "), sub("f", "xx")], "2"), r(" ± "), sqrt([sup(par(frac([sub("f", "yy"), r(" − "), sub("f", "xx")], "2")), "2"), r(" + "), sup(sub("f", "xy"), "2")])]),
  eqc([r("R"), par("p"), r(" = "), op("max", "σ∈{1, 1.5, 2}", [r("max"), par([sub("λ", "1"), r(", 0")])])]),
  note(["(12) scale-normalised Hessian; (13) its eigenvalues; (14) ridge strength for dark lines: large positive curvature across the line (λ₁), little along it (λ₂ ≈ 0)."]),
], "Effect", [
  kv("Alone", "mean margin 15.4 z (vs 12.0 z intensity on the same slab)"),
  kv("Implementation", "skimage.filters.sato, black ridges, on the band-passed slab"),
  kv("Then", "searched with the same masked FFT NCC as intensity"),
]));

// ---- Panel 6: fusion
add(panel("6. Evidence fusion and the margin", "Put channels on a common scale, average, and measure how unique the winner is."));
add(...fig(FIG + "poster_fusion.png", 2710, 1030, "Real score maps for ts_003 in z-score units. Fusing gives a peak that stands far above the best competitor more than one template radius away.", 9.0));
add(twoCol("Equations", [
  eqc([r("S"), par(u), r(" = "), frac("1", "K"), sum("k=1", "K", frac([sub("S", "k"), par(u), r(" − "), sub("μ", "k")], sub("σ", "k")))]),
  eqc([r("Δ = S"), par(sub(r("u"), "1")), r(" − "), op("max", [r("‖u − "), sub(r("u"), "1"), r("‖ > r")], [r("S"), par(u)])]),
  note(["(15) z-score each channel map S_k (mean μ_k, spread σ_k) and average; (16) margin Δ: the best position against the best competitor at least one template radius r away. Δ is the main reliability signal."]),
], "2D comparison script (mean Δ over 12 placed, 20 px exclusion)", [
  ...table("Evidence channels compared.", ["Channel", "Mean Δ (z)"],
    [["intensity, whole volume", "8.7"], ["intensity, slab z 0–50", "12.0"], ["membrane, slab", "15.4"], ["MIND, slab", "12.6"], ["intensity + membrane", "17.8"], ["intensity + membrane + MIND (used)", "22.6"]],
    [0.75, 0.25], ["", "", "", "", "", GREEN], Math.round(W * 0.38) - 300),
]));

// ---- Panel 7: MIND + NGF
add(panel("7. MIND descriptor (2D) and normalised gradient fields (3D)", "Two evidence terms that ignore brightness and contrast and keep only structure. Both are in the final pipeline."));
add(...fig(FIG + "poster_mind_ngf.png", 2874, 1513, "Top: the four MIND channels for a real slab crop. Bottom left: MIND raises the fused 2D margin from 17.8 to 22.6 z. Bottom right: NGF, like NCC, peaks at the solution (ts_003, shift along x).", 6.0));
add(twoCol("Equations", [
  eqc([r("D"), par("p, r"), r(" = "), sub("G", "σ"), r(" ∗ "), sup(par([r("f"), par("p"), r(" − f"), par("p + r")]), "2"), r(",   V"), par("p"), r(" = "), frac("1", "4"), sum("r", null, [r("D"), par("p, r")])]),
  eqc([r("MIND"), par("p, r"), r(" = exp"), par([r("−"), frac([r("D"), par("p, r")], [r("V"), par("p")])])]),
  eqc([r("NGF = "), op("mean", "p", frac(sup(par([r("∇v · ∇t")]), "2"), [par([sup(r("|∇v|"), "2"), r(" + "), sup(sub("ε", "v"), "2")]), par([sup(r("|∇t|"), "2"), r(" + "), sup(sub("ε", "t"), "2")])]))]),
  eqc([r("J = "), par("1 − w"), r(" "), sub("z", "NCC"), r(" + w "), sub("z", "NGF"), r(",   w = 0.5")]),
  note(["(17–18) MIND (Heinrich et al. 2012): patch self-similarity in 4 directions r = (0, ±2), (±2, 0), normalised by local variance. (19) NGF (Haber & Modersitzki 2006): agreement of edge orientation; ε² = 0.5 · mean |∇|² suppresses noise gradients. (20) 3D objective: both terms in units of their off-target spread, measured on 16 shifted poses per tomogram."]),
], "Result of the full joint fit (GitHub Actions, 3 reconstructions)", [
  kv("MIND, 2D", "every placement unchanged; joint-fit mean margin 14.9 → 15.4 z (the 2D script, with its 20 px exclusion, shows 17.8 → 22.6 z)"),
  kv("NGF, 3D", "weak in raw units (0.124 at the match vs ~0.10 off target), hence the z-scored mix"),
  kv("NGF effect", "cross-reconstruction median: reliable 3.3 → 1.6 nm, uncertain 37 → 8.9 nm; labels still 8 / 4 / 2"),
  kv("Decision", "MIND + NGF adopted as the default; NCC-only results kept for comparison"),
]));
add(...fig(FIG + "poster_ngf_effect.png", 2578, 1010, "Worst cross-reconstruction shift per tomogram before (NCC only) and after (NCC + NGF) adding NGF to the 3D objective. The green band is one medium-mag voxel.", 8.6));

// ---- Panel 8: joint fit
add(panel("8. Joint fit: shared rotation and scale", "One microscope, one set of settings: use the confident tomograms to constrain the rest."));
add(...fig(FIG + "poster_jointfit.png", 2557, 1060, "Left: the free fit (all angles) finds a wrong angle for 4 tomograms. Right: the confident near-correct fits cluster tightly; their median (star) is the prior for the joint fit.", 8.8));
add(twoCol("Equations", [
  eqc([sub("θ", "−i"), r(" = "), op("median", "j ∈ C, j ≠ i", sub("θ", "j")), r("   (same for "), sub("φ", "y"), r(", "), sub("φ", "x"), r(", ρ)")]),
  eqc([r("|θ − "), sub("θ", "−i"), r("| ≤ 3°,   |φ − "), sub("φ", "−i"), r("| ≤ 4°,   |ρ/"), sub("ρ", "−i"), r(" − 1| ≤ 1.5%")]),
  note(["(21) leave-one-out median over the confident set C (NCC high, stable, near the cluster): a tomogram never helps set its own prior; the median ignores up to half wrong values. (22) search bounds around the prior."]),
], "Result", [
  kv("Confident set", "003, 004, 009, 011, 012, 013, 015"),
  kv("Shared", "θ 1.069° ± 0.165°, ρ 1.0347 ± 0.0033, φy 0.28° ± 0.68°, φx 0.33° ± 0.73°"),
  kv("Placed", "9 → 12 of 14 (free fit → joint fit)"),
  kv("Mode", "fused evidence chooses the position; 3D (NCC + NGF) only polishes it (±3 voxels in-plane)"),
]));

// ---- Panel 9: 3D refinement and stability
add(panel("9. 3D refinement and restart stability", "Polish the full pose, then ask whether it is reproducible."));
add(...fig(FIG + "poster_stability.png", 2532, 938, "Each dot is one refinement restarted from a nudged pose; the bar is the median, the stability score. Reliable tomograms return to within a fraction of a voxel.", 9.0));
add(twoCol("Equations", [
  eqc([sup("x", "*"), r(" = arg "), op("max", "x ∈ bounds", [r("J"), par([r("V"), par([r("A"), par("x"), r(" p + t"), par("x")]), r(", "), sub("V", "h↓"), par("p")])])]),
  eqc([r("x = "), par([r("θ, "), sub("φ", "y"), r(", "), sub("φ", "x"), r(", Δz, Δy, Δx, κ")])]),
  eqc([r("stability = "), op("median", "r=1…4", [r("d"), par([sup("M", "*"), r(", "), sub("M", "r")])])]),
  note(["(23) Powell search on the objective J of (20), over the voxels where the volumes overlap (a large penalty if overlap < 60%); coarse then fine smoothing. (24) the 7 parameters. (25) median corner distance to 4 restarts nudged by θ ± 3°, tilts ± 2°, shifts ± 2 voxels, scale ± 2%."]),
], "Key numbers", [
  kv("Reliable", "median 0.0–2.5 nm"),
  kv("Uncertain", "7.7–16 nm: every uncertain tomogram fails only this test"),
  kv("Threshold", "≤ 1 medium-mag voxel (4 nm)"),
]));

// ---- Panel 10: occupied area + learned
add(panel("10. Safeguards and a learned channel", "A physical constraint, and a test of whether a small network adds evidence."));
add(...fig(FIG + "poster_occupied.png", 2055, 656, "Occupied-area exclusion: the beam damages an area, so no two high-mag tomograms should overlap much.", 4.4));
add(eq([r("o"), par(u), r(" = "), new MathFunction({ name: [r("∏")], children: [] }), sub(r(""), "a∈{y,x}"), r(" max"), par([r("0, 1 − "), frac([r("|"), sub(r("u"), "a"), r(" − "), sub("o", "a"), r("|")], "w")]), r(",   exclude u if o(u) > 0.25")]));
add(...fig(FIG + "poster_learned.png", 2365, 913, "SiamFC-style learned channel: two small encoders, correlation over 65 × 65 offsets, softmax and cross-entropy at the true offset. Trained on the 8 reliable placements, tested leave-one-out.", 5.8));
add(eq([sub("ℓ", "j"), r(" = 4 "), sup("e", "log τ"), r(" · z"), par(sub(par([sub("φ", "h"), par("T"), r(" ⋆ "), sub("φ", "l"), par("S")]), "j")), r(",   L = −log "), frac(sup("e", sub("ℓ", "j*")), sum("j", null, sup("e", sub("ℓ", "j"))))]));
add(callout("Outcome", ["Occupied area: a safeguard; it changes no placement on this dataset.",
  "Learned channel (Kaggle GPU, 63 min): finds all 12 held-out tomograms, but its mean margin is 6.6 z, and adding it to the fused map gives 17.5 z vs 17.8 z without it. Not used."], "FFF7EC", "B4501A"));

// ---- Panel 11: reliability
add(panel("11. Reliability labels", "Three questions, stated before looking at the final results (except the margin threshold, see note)."));
add(...fig(FIG + "poster_labels.png", 2341, 944, "Every tomogram by its margin and NCC; filled markers passed the restart test. The boxes give the rule.", 5.4));
add(...table("Final placements (IsoNet, intensity + membrane + MIND, NCC + NGF in 3D). Cross-reconstruction = worst corner shift when re-run on raw or deconvolved data.",
  ["Tomogram", "Label", "NCC", "Margin Δ (z)", "Stability (nm)", "Cross-reconstruction (nm)"],
  [["003", "reliable", "0.42", "17.9", "0.0", "3.5"], ["004", "reliable", "0.36", "18.8", "1.5", "0.7"], ["007", "reliable", "0.38", "7.4", "0.6", "3.2"],
   ["009", "reliable", "0.43", "16.9", "0.0", "3.8"], ["011", "reliable", "0.37", "17.4", "0.0", "1.7"], ["012", "reliable", "0.41", "18.8", "2.5", "1.1"],
   ["013", "reliable", "0.34", "16.1", "0.0", "1.6"], ["015", "reliable", "0.49", "11.4", "1.6", "1.4"], ["001", "uncertain", "0.48", "19.1", "11.1", "6.1"],
   ["002", "uncertain", "0.51", "7.1", "7.7", "11.6"], ["005", "uncertain", "0.31", "16.4", "8.9", "1.6"], ["010", "uncertain", "0.37", "17.4", "16.1", "26.9"],
   ["006", "unreliable", "0.12", "5.9", "12.0", "58.7"], ["008", "unreliable", "0.25", "2.8", "29.8", "9.6"]],
  [0.14, 0.16, 0.12, 0.18, 0.18, 0.22],
  [GREEN, GREEN, GREEN, GREEN, GREEN, GREEN, GREEN, GREEN, AMBER, AMBER, AMBER, AMBER, RED, RED]));
add(P([b("Rule. "), "reliable = NCC ≥ 0.2 and Δ ≥ 4 z and stability ≤ 1 voxel; uncertain = two of three; unreliable = fewer. ", i("The 4 z threshold was set after seeing the data (placed tomograms 7.1–19.1 z, ts_008 2.8 z). The null test (panel 14) checks it: no tomogram that cannot match got above 1.4 z.")]));

// ---- Panel 12: accuracy
add(panel("12. Accuracy: agreement across independently processed reconstructions", "No ground truth exists, so the strongest available check is to re-run everything on different data."));
add(...fig(FIG + "poster_crossrec.png", 2532, 972, "Each tomogram's placement from the raw and deconvolved reconstructions, compared with the IsoNet placement. The green band is one medium-mag voxel.", 9.0));
add(twoCol("What this measures", [
  eqc([sub("e", "i"), r(" = "), op("max", "k ∈ {raw, deconv}", [r("d"), par([sub("M", [r("i"), r(",IsoNet")]), r(", "), sub("M", "i,k")])])]),
  note(["(28) worst-corner disagreement in nm. The raw, deconvolved and IsoNet volumes share the tilt series but differ in filtering and missing-wedge correction, so e is a precision (reproducibility) bound, not an error against truth."]),
], "Result", [
  kv("Reliable", "0.7–3.8 nm: all 8 within one medium-mag voxel"),
  kv("Uncertain", "1.6–27 nm"),
  kv("Unreliable", "9.6–59 nm"),
  kv("So", "the label ranks disagreement correctly, at group level; NGF halved it (panel 7)"),
  kv("True error", "measured on synthetic tomograms with a known pose in panel 14"),
]));

// ---- Panel 13: chaining and outputs
add(panel("13. Chaining to the low-mag overview and outputs", "One more registration closes the loop: every high-mag tomogram in the overview frame."));
add(...fig(REPO + "docs/figures/chain.png", 1590, 440, "Transforms compose: high → medium (this work, 14 matrices) then medium → low (one free fit).", 5.6));
add(twoCol("Equations", [
  eqc([sub("M", "h→l"), r(" = "), sub("M", "m→l"), r(" · "), sub("M", "h→m")]),
  eqc([sub("M", "Å"), r(" = "), sub("D", "l"), r(" M "), sup(sub("D", "h"), "−1"), r(",   D = diag"), par([sub("v", "z"), r(", "), sub("v", "y"), r(", "), sub("v", "x"), r(", 1")])]),
  note(["(29) composition of 4×4 matrices; (30) the same transform in ångström, independent of voxel grids."]),
], "Medium → low and the outputs", [
  kv("Medium → low", "θ 2.1°, scale 0.987, NCC 0.54, PSR 14.1, stability 0.29 nm"),
  kv("transforms.json", "voxel and Å matrices, high → medium and high → low, with labels"),
  kv("Volumes", "each high-mag tomogram resampled into the medium frame, and the medium crop in each high-mag frame (MRC, 2.2 GB, rebuilt by export_aligned.py)"),
  kv("Mosaic", "slab with all footprints and a label volume"),
  kv("Low frame", "medium + 14 chained high-mag tomograms on a crop of the low volume (results/low_frame)"),
]));
add(...fig(REPO + "results/low_frame/mosaic_preview.png", 1815, 649, "All three magnifications in the low-mag frame, sampled along the tilted specimen plane. Left: low mag alone. Middle: medium pasted in, high mag on top. Right: footprints (blue medium; green reliable, amber uncertain high mag).", 5.0));

// ---- Panel 14: benchmark and null test
add(panel("14. Ground-truth benchmark and null test", "The only test where the right answer is known: does reliable mean correct, and do wrong answers get rejected?"));
add(...fig(FIG + "benchmark.png", 2210, 782, "Left: true error of 24 synthetic tomograms at three difficulty levels, coloured by the label the pipeline gave them. Right: margins of 28 tomograms that cannot match (grey) against synthetic tomograms placed correctly (blue).", 9.2));
add(twoCol("How the test set is built", [
  eqc([sub("V", "syn"), r(" = W ∗ "), par([sqrt(sub("f", "low")), r(" · z"), par([sub("V", "deconv"), par([r("M x")]), r(" + λ n")]), r(" + "), sqrt([r("1 − "), sub("f", "low")]), r(" · "), sub("n", "fine")])]),
  eqc([sup("λ", "*"), r(" : NCC"), par([sup("λ", "*")]), r(" = "), sub("c", "target"), r(" ∈ {0.45, 0.35, 0.25}")]),
  eqc([sub("e", "true"), r(" = d"), par([sub("M", "fit"), r(", "), sub("M", "true")])]),
  note(["(31) a synthetic high-mag tomogram: the deconvolved medium tomogram sampled at a known pose M, plus independent noise n at 1 and 3 medium voxels, fine detail ", im([sub("n", "fine")]), " (", im([sub("f", "low")]), " = 0.28 measured on a real high-mag tomogram) and a ±60° missing wedge W. (32) λ is bisected per tomogram so that the NCC at the true pose hits a target bracketing the real 0.34–0.49. (33) true error, as a corner distance. The fit aligns against the IsoNet medium tomogram, not the deconvolved one. Null: every real tomogram mirrored in x, and rotated 90°."]),
], "Result (final pipeline, GitHub Actions)", [
  kv("Within 4 nm", "23 / 24 (8/8, 8/8, 7/8 by difficulty)"),
  kv("Reliable", "22 tomograms, true error median 0.8 nm, max 2.4 nm: all correct"),
  kv("The miss", "hardest level, fitted NCC 0.05: labelled unreliable"),
  kv("Null set", "28 / 28 unreliable; margin max 1.4 z (threshold 4 z); NCC ≤ 0.17"),
  kv("006, 008", "margins 5.9 and 2.8 z beat every null: probably real 2D candidates, weak in 3D"),
  kv("Caveat", "synthetic data are easier than real (no distortion, dose damage, or specimen change between magnifications)"),
]));

// ---- Panel 15: tested, not adopted
add(panel("15. Tested, not adopted: wedge-aware scoring and a multistart optimiser", "Better-looking labels are not better answers: the cross-reconstruction check caught it."));
add(twoCol("What was tried", [
  eqc([r("s = NCC"), par([sup("ℱ", "−1"), sq([r("W · ℱ v")]), r(", "), sup("ℱ", "−1"), sq([r("W · ℱ t")])]), r(",   W = 1 if |"), sub("k", "z"), r("| ≤ tan 55° |"), sub("k", "x"), r("|")]),
  note(["(34) wedge-aware score: both volumes restricted to the Fourier region a ±55° tilt series about y measures. Measured on the data: tilt axis y, power falls off past 50–60° at both magnifications, IsoNet filled in little. Multistart: 6 Powell starts per candidate, and stability restarts that run the same coarse-to-fine schedule as the fit."]),
], "Outcome (IsoNet labels · worst cross-reconstruction among reliable · synthetic within 4 nm)", [
  kv("Current", "8 / 4 / 2 · 3.8 nm · 23 / 24 · 3.7 min per tomogram"),
  kv("+ wedge", "9 / 3 / 2 · 92 nm · 23 / 24 · 6.3 min"),
  kv("+ multistart", "9 / 4 / 1 · 88 nm · 23 / 24 · 10.6 min"),
  kv("+ both", "10 / 2 / 2 · 89 nm · 23 / 24 · 15.0 min"),
  kv("Why", "ts_005 / ts_010 promoted to reliable, but IsoNet/raw and deconv then sit at different depths (z ≈ 2–7 vs ≈ 18–19 medium voxels); y, x agree within 1 voxel"),
  kv("Decision", "keep the current defaults: uncertain correctly reports a real two-depth ambiguity"),
]));

// ---- Panel 14: limits and next
add(panel("16. Limits and next steps"));
add(callout("Limits", [
  "No fiducials: true error comes from synthetic tomograms (easier than real data); real accuracy is agreement between reconstructions of the same tilt series.",
  "The margin threshold (4 z) was chosen after seeing the data; the null test supports it (max null margin 1.4 z).",
  "ts_006 and ts_008 remain candidates: weak 3D match and unstable restarts.",
  "ts_005 and ts_010: in-plane position solid, depth ambiguous between two solutions about 15 voxels apart.",
  "Missing-wedge effects are not modelled in the 3D score.",
], "FBE1E1", "A12A2B"));
add(callout("Next steps", [
  "Resolve the two-depth ambiguity of ts_005 / ts_010, e.g. from the medium tomogram's own depth profile of the specimen layer.",
  "Harder benchmark: add non-rigid distortion and dose damage to the synthetic tomograms, so the uncertain regime is tested too.",
  "Fiducial or manual spot checks on a few real tomograms.",
  "Tune the NGF weight w (fixed at 0.5 here) on the benchmark.",
], "E2F5E5", "0A7A1A"));

body.push(new Paragraph({ spacing: { before: 0, after: 0, line: 20 }, children: [new TextRun({ text: "", size: 2 })] }));

const doc = new Document({
  title: "Multiscale Registration of Electron Tomograms: key documentation",
  creator: "ML4Microscopy Hackathon 3, challenge 1.6",
  styles: {
    default: { document: { run: { font: FONT, size: 20 } } },
    paragraphStyles: [
      { id: "Title", name: "Title", basedOn: "Normal", run: { font: "Cambria", size: 48, bold: true, color: "1F2A36" }, paragraph: { spacing: { before: 0, after: 80 } } },
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: "Cambria", size: 34, bold: true, color: "1F2A36" }, paragraph: { spacing: { before: 0, after: 60 }, keepNext: true, outlineLevel: 0 } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: "Cambria", size: 26, bold: true, color: "1F2A36" }, paragraph: { spacing: { before: 200, after: 80 }, keepNext: true, outlineLevel: 1 } },
      { id: "Heading3", name: "Heading 3", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: FONT, size: 22, bold: true, color: "1F2A36" }, paragraph: { spacing: { before: 160, after: 80 }, keepNext: true, outlineLevel: 2 } },
      { id: "Caption", name: "Caption", basedOn: "Normal", next: "Normal", run: { font: FONT, size: 18, color: "4A4F55" }, paragraph: { spacing: { before: 20, after: 120 } } },
    ],
  },
  numbering: { config: [
    { reference: "bullets", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 270 } } } }] },
    { reference: "steps", levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 360 } } } }] },
  ] },
  sections: [{
    properties: { page: { size: { width: 12240, height: 15840, orientation: D.PageOrientation.LANDSCAPE }, margin: { top: 1080, bottom: 1080, left: 1080, right: 1080 } } },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: "Multiscale registration · key documentation · ", size: 16, color: "5C5C5C" }), new TextRun({ children: [PageNumber.CURRENT], size: 16, color: "5C5C5C" })] })] }) },
    children: body,
  }],
});
Packer.toBuffer(doc).then((buf) => { fs.writeFileSync(OUT, buf); console.log("wrote", OUT, "equations:", eqNo, "figures:", figNo, "tables:", tabNo); });
