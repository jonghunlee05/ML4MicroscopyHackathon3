// Seven-slide deck for the ~2.5-minute submission video. The narration is in each slide's speaker notes
// and in docs/video_script.md. Run: NODE_PATH=<node_modules> node scripts/build_video_deck.js
const pptxgen = require("pptxgenjs");
const React = require("react");
const ReactDOMServer = require("react-dom/server");
const sharp = require("sharp");
const md = require("react-icons/md");
const { applyTheme } = require("/Users/justin/.claude/skills/synced/44e801a4-c4f8-459c-8f90-2623734c8452_c8430d6e-df72-4cf4-8f7a-6d58c0b01faa/pptx/scripts/apply_theme.js");

const REPO = "/Users/justin/Desktop/MIC Hackathon/Multiscale Registration for Electron Tomograms/ML4MicroscopyHackathon3";
const FIG = REPO + "/docs/figures/";
const OUT = REPO + "/docs/video_deck.pptx";
const NARRATION = require(REPO + "/scripts/video_narration.json");

const THEME = {
  name: "Tomogram Video",
  headFontFace: "Cambria",
  bodyFontFace: "Calibri",
  colors: {
    dk1: "1B1B1B", lt1: "FFFFFF", dk2: "1F2A36", lt2: "F2F4F6",
    accent1: "F47230", accent2: "257DE0", accent3: "0AAC23", accent4: "FBB315",
    accent5: "DC3C3D", accent6: "5C5C5C", hlink: "257DE0", folHlink: "5C5C5C",
  },
};
const HEX = THEME.colors;

async function icon(name, color) {
  const svg = ReactDOMServer.renderToStaticMarkup(React.createElement(md[name], { color: "#" + color, size: 256 }));
  const buf = await sharp(Buffer.from(svg)).png().toBuffer();
  return "image/png;base64," + buf.toString("base64");
}

(async () => {
  const pres = new pptxgen();
  pres.layout = "LAYOUT_16x9"; // 10 x 5.625
  pres.title = "Multiscale registration of electron tomograms: video";
  pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
  const C = pres.SchemeColor;

  pres.defineSlideMaster({
    title: "Dark",
    background: { color: C.text2 },
    objects: [
      { placeholder: { options: { name: "title", type: "title", x: 0.6, y: 0.9, w: 5.0, h: 2.2, fontSize: 36, bold: true, color: C.background1, valign: "bottom", align: "left", margin: 0 }, text: "" } },
      { placeholder: { options: { name: "body", type: "body", x: 0.6, y: 3.3, w: 5.0, h: 1.6, fontSize: 16, color: "D5DCE3", valign: "top", margin: 0 }, text: "" } },
    ],
  });
  pres.defineSlideMaster({
    title: "Content",
    background: { color: C.background1 },
    slideNumber: { x: 9.25, y: 5.2, w: 0.5, h: 0.3, fontSize: 10, color: C.accent6 },
    objects: [
      { placeholder: { options: { name: "title", type: "title", x: 0.5, y: 0.3, w: 9.0, h: 0.7, fontSize: 30, bold: true, color: C.text2, valign: "top", align: "left", margin: 0 }, text: "" } },
    ],
  });

  const caption = (s, text, y, opts = {}) =>
    s.addText(text, { x: 0.5, y, w: 9.0, h: 0.45, fontSize: 14, color: C.accent6, margin: 0, isTextBox: true, ...opts });
  const stat = (s, x, y, w, big, small, color, name) => {
    s.addText(big, { x, y, w, h: 0.75, fontSize: 40, bold: true, color, margin: 0, fontFace: THEME.headFontFace, isTextBox: true, objectName: name + " value" });
    s.addText(small, { x, y: y + 0.75, w, h: 0.6, fontSize: 13, color: C.text1, margin: 0, valign: "top", isTextBox: true, objectName: name + " label" });
  };
  const notes = (s, i) => s.addNotes(NARRATION[i].time + "\n" + NARRATION[i].say);

  // 1. title
  pres.addSection({ title: "Intro" });
  let s = pres.addSlide({ masterName: "Dark", sectionTitle: "Intro" });
  s.addText("Where does each zoomed-in tomogram fit?", { placeholder: "title" });
  s.addText("Automatic multiscale registration of electron tomograms, with a trust label on every answer\nML4Microscopy Hackathon 3 · challenge 1.6", { placeholder: "body" });
  s.addImage({ path: FIG + "footprints.png", x: 6.0, y: 0.6, w: 3.6, h: 3.6, objectName: "Footprint map" });
  s.addText("14 high-mag tomograms placed automatically in the medium-mag tomogram", { x: 6.0, y: 4.3, w: 3.6, h: 0.5, fontSize: 11, color: "B8C2CC", margin: 0, isTextBox: true });
  notes(s, 0);

  // 2. problem
  pres.addSection({ title: "Problem" });
  s = pres.addSlide({ masterName: "Content", sectionTitle: "Problem" });
  s.addText("Same cell, two zoom levels", { placeholder: "title" });
  s.addImage({ path: FIG + "zoom.png", x: 0.5, y: 1.15, w: 9.0, h: 9.0 * 740 / 2498, objectName: "Zoom levels" });
  const facts = [
    ["MdGridOn", "14 high-mag tomograms", "11 Å voxels, 0.6 µm wide"],
    ["MdViewInAr", "Unknown 3D pose", "position, rotation, scale and depth"],
    ["MdBlurOn", "Different looks", "contrast, noise, missing wedge"],
  ];
  for (let i = 0; i < 3; i++) {
    const x = 0.5 + i * 3.05;
    s.addShape(pres.shapes.OVAL, { x, y: 4.05, w: 0.55, h: 0.55, fill: { color: C.accent1 }, line: { color: C.accent1 }, objectName: "Fact circle " + i });
    s.addImage({ data: await icon(facts[i][0], "FFFFFF"), x: x + 0.12, y: 4.17, w: 0.31, h: 0.31, objectName: "Fact icon " + i });
    s.addText([{ text: facts[i][1], options: { bold: true, breakLine: true } }, { text: facts[i][2] }],
      { x: x + 0.7, y: 3.98, w: 2.25, h: 0.75, fontSize: 13, color: C.text1, margin: 0, valign: "top", isTextBox: true, objectName: "Fact text " + i });
  }
  notes(s, 1);

  // 3. approach
  pres.addSection({ title: "Approach" });
  s = pres.addSlide({ masterName: "Content", sectionTitle: "Approach" });
  s.addText("2D search, then 3D fit, then a trust label", { placeholder: "title" });
  s.addImage({ path: FIG + "kd/architecture.png", x: 0.85, y: 0.98, w: 8.3, h: 8.3 * 1462 / 2720, objectName: "Architecture" });
  notes(s, 2);

  // 4. result
  pres.addSection({ title: "Results" });
  s = pres.addSlide({ masterName: "Content", sectionTitle: "Results" });
  s.addText("13 of 14 placed, 9 of them reliably", { placeholder: "title" });
  s.addImage({ path: FIG + "kd/placement3d.png", x: 0.3, y: 1.05, w: 6.9, h: 6.9 * 1088 / 2550, objectName: "3D placement" });
  stat(s, 7.45, 1.2, 2.2, "9", "reliable", C.accent3, "Reliable");
  stat(s, 7.45, 2.45, 2.2, "4", "uncertain (depth unclear)", "B07D00", "Uncertain");
  stat(s, 7.45, 3.7, 2.2, "1", "unreliable, not claimed", C.accent5, "Unreliable");
  caption(s, "Outputs: a 4×4 transform per tomogram, aligned 3D volumes, a mosaic, and the chain into the low-mag tomogram.", 4.75, { w: 8.6 });
  notes(s, 3);

  // 5. validation
  s = pres.addSlide({ masterName: "Content", sectionTitle: "Results" });
  s.addText("How we know it is right", { placeholder: "title" });
  s.addImage({ path: FIG + "benchmark.png", x: 0.5, y: 1.05, w: 9.0, h: 9.0 * 782 / 2210, objectName: "Benchmark" });
  stat(s, 0.5, 4.2, 2.9, "23 / 24", "known-answer tomograms within 4 nm", C.accent2, "Benchmark");
  stat(s, 3.55, 4.2, 2.9, "28 / 28", "impossible tomograms flagged", C.accent2, "Null test");
  stat(s, 6.6, 4.2, 2.9, "0.4–1.8 nm", "reliable shift between reconstructions", C.accent2, "Cross-rec");
  notes(s, 4);

  // 6. limits
  pres.addSection({ title: "Limits" });
  s = pres.addSlide({ masterName: "Content", sectionTitle: "Limits" });
  s.addText("Honest limits: depth and warping", { placeholder: "title" });
  s.addImage({ path: FIG + "kd/hard_benchmark.png", x: 0.4, y: 1.3, w: 6.0, h: 6.0 * 760 / 1793, objectName: "Hard benchmark" });
  s.addText([
    { text: "Warped, dose-damaged tests: 19 of 21 reliable within 4 nm, worst 5.8 nm", options: { bullet: true, breakLine: true } },
    { text: "Depth is the weakest axis: the 4 uncertain cases", options: { bullet: true, breakLine: true } },
    { text: "3 fixes tested against rules set in advance; none passed, none adopted", options: { bullet: true } },
  ], { x: 6.55, y: 1.2, w: 3.0, h: 3.3, fontSize: 14, color: C.text1, margin: 0, valign: "top", paraSpaceAfter: 10, isTextBox: true, objectName: "Limits list" });
  notes(s, 5);

  // 7. close
  pres.addSection({ title: "Close" });
  s = pres.addSlide({ masterName: "Dark", sectionTitle: "Close" });
  s.addText("Automatic, checked and reproducible", { placeholder: "title" });
  s.addText("CPU only · runs on GitHub Actions · 27 unit tests\ngithub.com/jonghunlee05/ML4MicroscopyHackathon3", { placeholder: "body" });
  s.addImage({ path: FIG + "seam.png", x: 5.9, y: 1.0, w: 3.7, h: 3.7 * 861 / 1713, objectName: "Mosaic seam" });
  s.addText("Placed tomograms pasted into the medium volume: membranes continue across the edges", { x: 5.9, y: 2.95, w: 3.7, h: 0.6, fontSize: 11, color: "B8C2CC", margin: 0, isTextBox: true });
  notes(s, 6);

  await pres.writeFile({ fileName: OUT });
  await applyTheme(OUT, THEME);
  console.log("wrote", OUT);
})();
