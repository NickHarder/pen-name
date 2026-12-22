/**
 * Make Pen Name's promo videos into `store/`, in the family's slower and plainer style: one story
 * in everyday words, one thing moving at a time, and each line on screen long enough for someone
 * who has never heard of the extension. The story: a person posts without their name, their boss
 * knows them by their words, Pen Name shows which words and swaps them, and the boss is left asking.
 *
 * - `promo-trailer.mp4`: 30 seconds, 1920x1080, with music (`tools/promo-music.ts`, in D major),
 *   for the listing's YouTube video.
 * - `promo-video.mp4`: 15 seconds, 1280x720, with music, for X and LinkedIn: the same story in
 *   three lines, with a shorter post.
 * - `promo-short.mp4`: the same 15 seconds upright, 1080x1920, for Shorts, Reels and TikTok.
 *
 * The posts' marks and their fixed versions are what the extension's own checks find and write
 * (`tools/demo-post.ts`), and the finding is a picture of the real, built extension
 * (`tools/promo-shots.ts`). The boss is made up. Run after `npm run build`:
 *
 *     node tools/make-promo-videos.ts [--stills <directory>]
 *
 * --stills saves stills of every moment of every cut and encodes nothing, to check the framing.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { type CheckedPost, checkedPost, htmlOf, markedPostHtml, markStyle } from "./demo-post.ts";
import { beatSeconds, type MusicPlan, promoMusicWav } from "./promo-music.ts";
import { SHORT_POST, TRAILER_POST, takeTrailerFinding } from "./promo-shots.ts";
import {
  cornerIconHtml,
  cornerIconShown,
  easings,
  endCardAnimations,
  endCardHtml,
  type FamilyBrand,
  type Filming,
  familyStageCss,
  film,
  pointerPath,
  pointerPresses,
  pointerSvg,
  type StageAnimation,
  shownPlainly,
  stageSize,
  stills,
  subtractAnimations,
  subtractStrokeHtml,
  uprightStageSize,
} from "./promo-stage.ts";
import { familyColors, familyFontFaceCss } from "./store-frames.ts";

/** The repository's root, one folder above this tool, and where the videos go. */
const REPOSITORY_ROOT = join(import.meta.dirname, "..");
const STORE_FOLDER = join(REPOSITORY_ROOT, "store");

/** Where `--stills` asks the stills to go, if it does. */
const STILLS_ARGUMENT_INDEX = process.argv.indexOf("--stills");
const STILLS_FOLDER =
  STILLS_ARGUMENT_INDEX >= 0 ? process.argv[STILLS_ARGUMENT_INDEX + 1] : undefined;

/** Pen Name's teal and light teal (`src/icons/icon.svg`). */
const ACCENT_COLOR = "#0f6273";
const BRIGHT_ACCENT_COLOR = "#86d0db";

/** A PNG or SVG as a data address, for an `<img>`. */
function dataAddressOf(bytes: Buffer, mimeType: string): string {
  return `data:${mimeType};base64,${bytes.toString("base64")}`;
}

const BRAND: FamilyBrand = {
  name: "Pen Name",
  iconAddress: dataAddressOf(
    readFileSync(join(REPOSITORY_ROOT, "src/icons/icon.svg")),
    "image/svg+xml",
  ),
  deepAccent: ACCENT_COLOR,
  brightAccent: BRIGHT_ACCENT_COLOR,
  tagline: "Say it. Don\u2019t sign it.",
  detail: "Finds the words that give you away.",
};

/** Where things sit on a stage, wide or upright, in stage pixels. */
interface Layout {
  readonly width: number;
  readonly height: number;
  readonly captionTop: number;
  readonly post: { readonly left: number; readonly top: number; readonly width: number };
  readonly postFontSize: number;
  /** The post's height, the same before and after the fix. */
  readonly postHeight: number;
  /** Where the boss speaks: over the post's lower corner, clear of its words. */
  readonly boss: { readonly left: number; readonly top: number };
}

const TRAILER_LAYOUT: Layout = {
  ...stageSize,
  captionTop: 52,
  post: { left: 190, top: 150, width: 900 },
  postFontSize: 42,
  postHeight: 390,
  boss: { left: 560, top: 560 },
};
const SHORT_LAYOUT: Layout = {
  ...TRAILER_LAYOUT,
  captionTop: 72,
  post: { left: 190, top: 190, width: 900 },
  postFontSize: 64,
  postHeight: 260,
  boss: { left: 560, top: 500 },
};
const UPRIGHT_LAYOUT: Layout = {
  ...uprightStageSize,
  captionTop: 250,
  post: { left: 36, top: 440, width: 648 },
  postFontSize: 64,
  postHeight: 260,
  boss: { left: 60, top: 750 },
};

/** One line at the top of the stage, and when it is there, in seconds. */
interface Caption {
  readonly text: string;
  readonly from: number;
  readonly to: number;
}

/** A cut of the story: its stage, its lines and the moment of everything that moves, in seconds. */
interface Cut {
  readonly fileName: string;
  readonly totalSeconds: number;
  readonly upright: boolean;
  readonly layout: Layout;
  readonly scale: number;
  readonly post: CheckedPost;
  /** The name the post goes up under; none where there is no time to read it. */
  readonly postedAs: string;
  readonly captions: readonly Caption[];
  /** When the post is written out, from and to; null where it is there from the first frame. */
  readonly written: readonly [number, number] | null;
  /** When the first word is marked, and how long until the next. */
  readonly firstMark: number;
  readonly markGap: number;
  /** When the boss knows the writer. */
  readonly recognised: number;
  /** When the look at the panel is, from and to; null in the short cuts. */
  readonly finding: readonly [number, number] | null;
  /** When the post is cut, the plain one comes, and the boss asks. */
  readonly blade: number;
  readonly fixed: number;
  readonly asked: number;
  readonly close: number;
}

/** The 30-second story. */
const TRAILER_CUT: Cut = {
  fileName: "promo-trailer.mp4",
  totalSeconds: 30,
  upright: false,
  layout: TRAILER_LAYOUT,
  scale: 1.5,
  post: checkedPost(TRAILER_POST),
  postedAs: "throwaway_8812",
  captions: [
    { text: "You post without your name.", from: 0, to: 4.5 },
    { text: "But your words give you away.", from: 4.5, to: 12 },
    { text: "Pen Name shows you which words.", from: 12, to: 17.5 },
    { text: "It swaps them for plain ones.", from: 17.5, to: 25 },
  ],
  written: [0.5, 2.6],
  firstMark: 5.6,
  markGap: 0.8,
  recognised: 8.6,
  finding: [12, 17.5],
  blade: 19.1,
  fixed: 19.9,
  asked: 21.9,
  close: 25,
};

/** The 15-second story, wide and upright. */
const SHORT_CUT: Cut = {
  fileName: "promo-video.mp4",
  totalSeconds: 15,
  upright: false,
  layout: SHORT_LAYOUT,
  scale: 1,
  post: checkedPost(SHORT_POST),
  postedAs: "",
  captions: [
    { text: "Your words give you away.", from: 0, to: 5.6 },
    { text: "Pen Name swaps them for plain ones.", from: 5.6, to: 10 },
  ],
  written: null,
  firstMark: 0.8,
  markGap: 0.8,
  recognised: 2.6,
  finding: null,
  blade: 6.4,
  fixed: 7,
  asked: 8,
  close: 10,
};
const UPRIGHT_CUT: Cut = {
  ...SHORT_CUT,
  fileName: "promo-short.mp4",
  upright: true,
  layout: UPRIGHT_LAYOUT,
  scale: 1.5,
};

/** The finding's size on the stage, and where its top goes. */
const FINDING_WIDTH = 900;
const FINDING_TOP = 210;

/** The look at the panel, and its height on the stage. */
const finding = await takeTrailerFinding();
const findingHeight = Math.round(
  (finding.readUInt32BE(20) / finding.readUInt32BE(16)) * FINDING_WIDTH,
);

/** The post on its card, its words marked or as they are. */
function postHtml(id: string, cut: Cut, words: string, extraStyle = ""): string {
  const { left, top, width } = cut.layout.post;
  const head = cut.postedAs === "" ? "" : `<div class="head"><i></i>${cut.postedAs}</div>`;
  return `<div class="at post" id="${id}" style="left:${left}px;top:${top}px;width:${width}px;${extraStyle}">${head}<div id="${id}-words">${words}</div></div>`;
}

/** The boss, saying something. */
function bossHtml(id: string, layout: Layout, words: string): string {
  const { left, top } = layout.boss;
  return `<div class="at boss" id="${id}" style="left:${left}px;top:${top}px;opacity:0"><i>B</i><div><small>Your boss</small>${words}</div></div>`;
}

/** The stage of a cut. */
function stageHtmlOf(cut: Cut): string {
  const { layout } = cut;
  const { left, top, width } = layout.post;
  const strokeBox = { left, top: top + (layout.postHeight - 260) / 2, width, height: 260 };
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>
  ${familyFontFaceCss(REPOSITORY_ROOT)}
  ${familyStageCss(layout.width, layout.height)}
  .post { height: ${layout.postHeight}px; background: #fff; border-radius: 22px; padding: 26px 40px 28px; font-size: ${layout.postFontSize}px; font-weight: 500; line-height: 1.36; color: #1c1f23; text-wrap: balance; box-shadow: 0 24px 60px rgba(40, 36, 28, .2); isolation: isolate; }
  .head { display: flex; align-items: center; gap: 14px; margin-bottom: 12px; font-size: 26px; font-weight: 700; color: ${familyColors.muted}; }
  .head i { width: 42px; height: 42px; border-radius: 50%; background: #b9bec7; }
  .boss { display: flex; align-items: center; gap: 18px; font-size: 42px; font-weight: 700; line-height: 1.15; white-space: nowrap; }
  .boss i { flex: none; width: 76px; height: 76px; border-radius: 50%; background: #c0673c; color: #fff; font: 700 38px/76px "Family Inter"; text-align: center; }
  .boss > div { background: #fff; border-radius: 6px 24px 24px 24px; padding: 16px 28px 18px; box-shadow: 0 14px 34px rgba(40, 36, 28, .18); }
  .boss small { display: block; font-size: 24px; font-weight: 600; color: ${familyColors.muted}; }
  .pointer { position: absolute; left: 0; top: 0; opacity: 0; z-index: 10; }
  .pointer svg { display: block; width: 48px; height: 66px; filter: drop-shadow(0 3px 4px rgba(0, 0, 0, .35)); }
  ${markStyle(ACCENT_COLOR)}
  .mark-glow { opacity: 0; }
</style></head><body>
  ${cornerIconHtml(BRAND)}
  ${cut.captions.map(({ text }, index) => `<div class="at centered caption" id="caption-${index}" style="z-index:5;top:${layout.captionTop}px;opacity:0">${text}</div>`).join("")}

  <div class="scene" id="problem">
    ${postHtml("signed", cut, markedPostHtml("signed", cut.post))}
    ${bossHtml("boss-knows", layout, "That\u2019s how Jamie talks!")}
  </div>

  ${
    cut.finding
      ? `<div class="scene" id="finding">
    <img class="at window" src="${dataAddressOf(finding, "image/png")}" style="left:${(layout.width - FINDING_WIDTH) / 2}px;top:${FINDING_TOP}px;width:${FINDING_WIDTH}px;height:${findingHeight}px;border-radius:24px" alt="">
    <div class="pointer" id="pointer"><div id="press">${pointerSvg}</div></div>
  </div>`
      : ""
  }

  <div class="scene" id="result">
    ${postHtml("cut-post", cut, markedPostHtml("cut", cut.post))}
    ${postHtml("plain-post", cut, htmlOf(cut.post.fixed), "opacity:0")}
    ${subtractStrokeHtml("stroke", BRAND, strokeBox)}
    ${bossHtml("boss-asks", layout, "Who wrote this?")}
  </div>

  ${endCardHtml(BRAND, cut.upright)}
  <div class="at" style="left:0;right:0;bottom:0;height:10px;background:${ACCENT_COLOR};z-index:20"></div>
</body></html>`;
}

/** Brings an element in over half a second, rising a little if asked, and leaves it there. */
function settledIn(selector: string, atSeconds: number, risePixels = 0): StageAnimation {
  return {
    selector,
    keyframes: [
      {
        at: atSeconds,
        opacity: 0,
        transform: `translateY(${risePixels}px)`,
        easing: easings.settle,
      },
      { at: atSeconds + 0.5, opacity: 1, transform: "none" },
    ],
  };
}

/** Every animation of a cut. */
function animationsOf(cut: Cut): StageAnimation[] {
  const { totalSeconds, close, blade } = cut;
  // Without the look at the panel, the post stays from the problem to its cut.
  const [findingStart, resultStart] = cut.finding ?? [
    cut.captions[1]?.from ?? 0,
    cut.captions[1]?.from ?? 0,
  ];
  const animations: StageAnimation[] = [
    cornerIconShown(close),
    ...cut.captions.map(({ from, to }, index) =>
      shownPlainly(`#caption-${index}`, from, to, totalSeconds),
    ),
    shownPlainly("#problem", 0, findingStart, totalSeconds),
    shownPlainly("#result", resultStart, close, totalSeconds),
    ...cut.post.tellRanges.flatMap((_range, index): StageAnimation[] => {
      const at = cut.firstMark + index * cut.markGap;
      return [
        {
          selector: `.ring-signed-${index}`,
          keyframes: [
            { at, opacity: 0 },
            { at: at + 0.3, opacity: 1 },
          ],
        },
        // The post to be cut has its marks lit, as the first scene left them.
        { selector: `.ring-cut-${index}`, keyframes: [{ at: 0, opacity: 1 }] },
      ];
    }),
    settledIn("#boss-knows", cut.recognised, 20),
    ...subtractAnimations("stroke", blade, ["#cut-post"]),
    settledIn("#plain-post", cut.fixed),
    settledIn("#boss-asks", cut.asked, 20),
    shownPlainly("#close", close, totalSeconds, totalSeconds),
    ...endCardAnimations(close, BRAND.detail !== null),
  ];
  if (cut.written) {
    const [from, to] = cut.written;
    animations.push({
      selector: "#signed-words",
      keyframes: [
        { at: from, clipPath: "inset(-10px 0 100% 0)" },
        { at: to, clipPath: "inset(-10px 0 -10px 0)" },
      ],
    });
  }
  if (cut.finding) {
    const button = { x: 400, y: FINDING_TOP + findingHeight - 66, shown: true };
    animations.push(
      shownPlainly("#finding", findingStart, resultStart, totalSeconds),
      pointerPath("#pointer", [
        { at: findingStart + 1.6, x: 1000, y: 640, shown: true },
        { at: findingStart + 3, ...button },
        { at: resultStart, ...button },
      ]),
      pointerPresses("#press", [findingStart + 4]),
    );
  }
  return animations;
}

/** The music: D major, B minor under the problem, the groove from the beat after the blade. */
function musicPlanOf({ totalSeconds, blade, close }: Cut): MusicPlan {
  return {
    totalSeconds,
    problemSeconds: 0,
    fixSeconds: Math.ceil((blade + 0.6) / beatSeconds) * beatSeconds,
    closeSeconds: close,
    subtractSeconds: blade,
    problemChords: [
      [59, 62, 66],
      [55, 59, 62],
      [59, 62, 66],
      [54, 58, 61],
    ],
    grooveChords: [
      [62, 66, 69],
      [57, 61, 64],
      [59, 62, 66],
      [55, 59, 62],
    ],
    closingChord: [62, 66, 69],
  };
}

/** The moments worth a still: the first frame, and just after each thing has come to rest. */
function momentsOf(cut: Cut): number[] {
  const marked = cut.firstMark + cut.post.tellRanges.length * cut.markGap;
  return [
    0,
    marked,
    cut.recognised + 1,
    ...(cut.finding ? [cut.finding[0] + 1, cut.finding[1] - 0.5] : []),
    cut.blade - 0.2,
    cut.blade + 0.3,
    cut.fixed + 0.7,
    cut.close - 0.3,
    cut.totalSeconds - 1,
  ];
}

for (const cut of [TRAILER_CUT, SHORT_CUT, UPRIGHT_CUT]) {
  const filming: Filming = {
    stageHtml: stageHtmlOf(cut),
    animations: animationsOf(cut),
    totalSeconds: cut.totalSeconds,
    framesPerSecond: 30,
    scale: cut.scale,
    outputPath: join(STORE_FOLDER, cut.fileName),
    ...(cut.upright ? { stage: uprightStageSize } : {}),
    ...(STILLS_FOLDER === undefined ? { musicWav: promoMusicWav(musicPlanOf(cut)) } : {}),
  };
  if (STILLS_FOLDER !== undefined) {
    mkdirSync(STILLS_FOLDER, { recursive: true });
    const pictures = await stills(filming, momentsOf(cut));
    pictures.forEach((picture, index) => {
      const name = `${cut.fileName}-${String(index).padStart(2, "0")}.png`;
      writeFileSync(join(STILLS_FOLDER, name), picture);
    });
    continue;
  }
  await film(filming);
  console.log(`store/${cut.fileName}`);
}
