/**
 * Make Pen Name's promo videos into `store/`, to the family's promo plan: one idea, *Say it.
 * Don't sign it.*, opened on the viewer's own problem rather than the logo, with the family's
 * brand codes (the icon in the corner from the first frame, the subtract blade that cuts the old
 * thing in two, the shared end card with "An extension by Nick Harder"):
 *
 * - `promo-trailer.mp4`: 30 seconds, 1920x1080, with music (`tools/promo-music.ts`, in D major),
 *   for the listing's YouTube video: a post about to go up without a name, each habit that could
 *   give its writer away lit one by one ("Your writing still signs it."); the subtract, which cuts the post in two and brings in the
 *   fixed one ("Say it. Don't sign it."); three findings of the panel, one at a time; the comparison with the usual writing; where it works; the end card.
 * - `promo-video.mp4`: 15 seconds, 1280x720, with music, for X and LinkedIn: the tells, the
 *   subtract, the end card.
 * - `promo-short.mp4`: the same 15 seconds upright, 1080x1920, for Shorts, Reels and TikTok.
 *
 * The post's tells and its fixed version are what the extension's own checks find and write
 * (`src/core/check-writing.ts`), and the panel and popup are pictures of the real, built extension
 * (`tools/promo-shots.ts`). Run after `npm run build`:
 *
 *     node tools/make-promo-videos.ts [--stills <directory>]
 *
 * --stills saves two stills of every scene of every cut and encodes nothing, to check the framing.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { FIXED_POST, htmlOf, markedPostHtml, markStyle, TELL_RANGES } from "./demo-post.ts";
import { beatSeconds, type MusicPlan, promoMusicWav } from "./promo-music.ts";
import { takeShots } from "./promo-shots.ts";
import {
  cornerIconHtml,
  cornerIconShown,
  endCardAnimations,
  endCardHtml,
  type FamilyBrand,
  type Filming,
  familyStageCss,
  film,
  flownIn,
  poppedIn,
  type StageAnimation,
  sceneShown,
  shownOnCut,
  slammedIn,
  stageSize,
  stills,
  subtractAnimations,
  subtractStrokeHtml,
  uprightStageSize,
} from "./promo-stage.ts";
import { familyFontFaceCss } from "./store-frames.ts";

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

/** A PNG's width in CSS pixels: half its width in device pixels, from its header. */
function cssWidthOf(png: Buffer): number {
  return png.readUInt32BE(16) / 2;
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
  detail: "On any site, when you ask.",
};

/** Where Pen Name helps, as the sites scene's pills. */
const PLACES = [
  "Throwaway accounts",
  "Forums",
  "Employer reviews",
  "Tips to reporters",
  "Comment sections",
];

/** The scenes, in order; a cut plays some of them. */
const SCENE_NAMES = ["details", "swap", "hold", "control", "sites", "close"] as const;
type SceneName = (typeof SCENE_NAMES)[number];

/** A cut of the video: when each scene starts and ends, its stage, its size and its file. */
interface Cut {
  readonly fileName: string;
  readonly totalSeconds: number;
  readonly upright: boolean;
  readonly scale: number;
  /** Each scene's start and end, in seconds; a scene a cut leaves out is absent. */
  readonly sceneSeconds: Partial<Record<SceneName, readonly [number, number]>>;
}

/** The trailer: the plan's beat sheet. */
const TRAILER_CUT: Cut = {
  fileName: "promo-trailer.mp4",
  totalSeconds: 30,
  upright: false,
  scale: 1.5,
  sceneSeconds: {
    details: [0, 5],
    swap: [5, 10.5],
    hold: [10.5, 15.5],
    control: [15.5, 20.5],
    sites: [20.5, 25],
    close: [25, 30],
  },
};

/** The 15-second cuts: the tells, the swap, the end card. */
const SHORT_SCENES = { details: [0, 4.2], swap: [4.2, 10], close: [10, 15] } as const;
const SHORT_CUT: Cut = {
  fileName: "promo-video.mp4",
  totalSeconds: 15,
  upright: false,
  scale: 1,
  sceneSeconds: SHORT_SCENES,
};
const UPRIGHT_CUT: Cut = {
  fileName: "promo-short.mp4",
  totalSeconds: 15,
  upright: true,
  scale: 1.5,
  sceneSeconds: SHORT_SCENES,
};

/** The swap scene's moments, in seconds from its start in the trailer. */
const SWAP_MOMENTS = { subtract: 0.6, after: 1.2, sub: 3.4 } as const;

/** How long `flownIn` and `slammedIn` take to land, in seconds (`tools/promo-stage.ts`). */
const FLY_IN_SECONDS = 0.5;
const SLAM_SECONDS = 0.15;

/** The music: D major, its parts on the trailer's cuts; B minor under the tells. */
function musicPlanOf(cut: Cut): MusicPlan {
  const swap = cut.sceneSeconds.swap ?? [0, 0];
  const close = cut.sceneSeconds.close ?? [cut.totalSeconds, cut.totalSeconds];
  const trailerSwap = TRAILER_CUT.sceneSeconds.swap ?? [0, 5.5];
  const pace = (swap[1] - swap[0]) / (trailerSwap[1] - trailerSwap[0]);
  const subtractAt = swap[0] + SWAP_MOMENTS.subtract * pace;
  return {
    totalSeconds: cut.totalSeconds,
    problemSeconds: 0,
    fixSeconds: Math.ceil((subtractAt + 0.6) / beatSeconds) * beatSeconds,
    closeSeconds: close[0],
    subtractSeconds: subtractAt,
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

const shots = await takeShots();

/** Where things sit on a stage, wide or upright. */
interface Layout {
  readonly width: number;
  readonly height: number;
  readonly captionTop: number;
  readonly captionSize: number;
  /** The post card: its top, its side margin and its type size. */
  readonly post: { top: number; margin: number; fontSize: number };
  /** Where the line under the post goes. */
  readonly subTop: number;
  /** The fixed post, shorter and so set larger, and the line under it. */
  readonly fixedPost: { top: number; margin: number; fontSize: number };
  readonly fixedSubTop: number;
}

const WIDE_LAYOUT: Layout = {
  width: stageSize.width,
  height: stageSize.height,
  captionTop: 64,
  captionSize: 58,
  post: { top: 166, margin: 160, fontSize: 24 },
  subTop: 622,
  fixedPost: { top: 180, margin: 120, fontSize: 38 },
  fixedSubTop: 570,
};
const UPRIGHT_LAYOUT: Layout = {
  width: uprightStageSize.width,
  height: uprightStageSize.height,
  captionTop: 190,
  captionSize: 52,
  post: { top: 400, margin: 36, fontSize: 27 },
  subTop: 990,
  fixedPost: { top: 400, margin: 36, fontSize: 27 },
  fixedSubTop: 990,
};

/** The post card before and after, as text on a card like the forum's box. */
function postHtml(prefix: string, layout: Layout): string {
  const styleOf = (post: Layout["post"]): string =>
    `left:${post.margin}px;top:${post.top}px;width:${layout.width - post.margin * 2}px;font-size:${post.fontSize}px`;
  return `<div class="at post" id="${prefix}-post" style="${styleOf(layout.post)}"><div class="post-head">Create a post \u00b7 posting as throwaway_8812</div>${markedPostHtml(prefix)}</div>
    <div class="at post" id="${prefix}-post-after" style="${styleOf(layout.fixedPost)};opacity:0"><div class="post-head">Create a post \u00b7 posting as throwaway_8812</div>${htmlOf(FIXED_POST)}</div>`;
}

/** The close-up of the panel on the right of the wide stage, over twice its size on a page. */
const CLOSE_UP_WIDTH = 660;
const CLOSE_UP_LEFT = 1280 - 60 - CLOSE_UP_WIDTH;

/** Where a close-up's top goes, to stand in the middle of the stage. */
function closeUpTop(picture: Buffer): number {
  const height = (picture.readUInt32BE(20) / 2) * (CLOSE_UP_WIDTH / cssWidthOf(picture));
  return Math.max(40, Math.round((stageSize.height - height) / 2));
}

/** The findings of the hold scene, one at a time and large, and when each comes, in seconds. */
const HOLD_FINDINGS = [
  { picture: shots.phraseFinding, at: 0.2 },
  { picture: shots.spellingFinding, at: 1.9 },
  { picture: shots.signOffFinding, at: 3.6 },
];
const HOLD_WIDTH = 940;

/** Where a finding's top goes, to stand in the middle of the stage under the caption. */
function holdTop(picture: Buffer): number {
  const height = (picture.readUInt32BE(20) / 2) * (HOLD_WIDTH / cssWidthOf(picture));
  return Math.round(150 + (stageSize.height - 150 - 40 - height) / 2);
}

/** The stage for a layout: every scene, the corner icon. */
function stageHtmlOf(layout: Layout, upright: boolean): string {
  const caption = (id: string, text: string, extraStyle = ""): string =>
    `<div class="at centered caption pop" id="${id}" style="top:${layout.captionTop}px;${extraStyle}">${text}</div>`;
  const strokeBox = {
    left: layout.post.margin,
    top: layout.post.top + 60,
    width: layout.width - layout.post.margin * 2,
    height: upright ? 420 : 260,
  };
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>
  ${familyFontFaceCss(REPOSITORY_ROOT)}
  ${familyStageCss(layout.width, layout.height)}
  .post { background: #fff; border-radius: 20px; padding: 22px 30px 26px; font-family: system-ui, sans-serif; line-height: 1.5; color: #1c1f23; box-shadow: 0 24px 60px rgba(40, 36, 28, .22); isolation: isolate; }
  .post-head { font-size: 0.62em; font-weight: 600; color: #5a6b7d; margin-bottom: 10px; }
  ${markStyle(ACCENT_COLOR)}
  .mark-glow { opacity: 0; }
</style></head><body>
  ${cornerIconHtml(BRAND)}

  <div class="scene" id="details">
    ${caption("details-question", "Posting without your name?")}
    ${caption("details-count", "Your writing still signs it.")}
    ${postHtml("details", layout)}
    <div class="at centered sub pop" id="details-sub" style="top:${layout.subTop}px">Pet phrases, spelling, slang, a sign-off. People notice.</div>
  </div>

  ${
    upright
      ? ""
      : `<div class="scene" id="hold">
    ${caption("hold-caption", "A fix for every tell.")}
    ${HOLD_FINDINGS.map(({ picture }, index) => `<img class="at window pop" id="hold-finding-${index}" src="${dataAddressOf(picture, "image/png")}" style="left:${(stageSize.width - HOLD_WIDTH) / 2}px;top:${holdTop(picture)}px;width:${HOLD_WIDTH}px;border-radius:27px" alt="">`).join("")}
  </div>`
  }

  <div class="scene" id="swap">
    ${postHtml("swap", layout)}
    ${subtractStrokeHtml("swap-stroke", BRAND, strokeBox)}
    ${caption("swap-caption", "Say it. Don\u2019t sign it.")}
    <div class="at centered sub pop" id="swap-sub" style="top:${layout.fixedSubTop}px">Fix all turns habits and details into plain words.</div>
  </div>

  ${
    upright
      ? ""
      : `<div class="scene" id="control">
    <div class="at" style="left:80px;top:150px;width:${CLOSE_UP_LEFT - 110}px">
      <div class="caption pop" id="control-caption" style="padding:0">Compare it with how you usually write.</div>
      <div class="sub pop" id="control-sub" style="padding:0;margin-top:28px">Paste your own writing once. It never leaves your browser.</div>
    </div>
    <img class="at window pop" id="control-panel" src="${dataAddressOf(shots.sharedFindings, "image/png")}" style="left:${CLOSE_UP_LEFT}px;top:${closeUpTop(shots.sharedFindings)}px;width:${CLOSE_UP_WIDTH}px" alt="">
  </div>

  <div class="scene" id="sites">
    ${caption("sites-caption", "Wherever you post without your name.")}
    <div class="at centered" style="top:220px;padding:0 110px">
      ${PLACES.map((name, placeIndex) => `<span class="place pop" id="place-${placeIndex}">${name}</span>`).join("")}
    </div>
    <div class="at centered sub pop" id="sites-sub" style="top:520px">Click the button, right-click the box, or press Alt+Shift+K.</div>
  </div>`
  }

  ${endCardHtml(BRAND, upright)}

  <div class="at" style="left:0;right:0;bottom:0;height:10px;background:${ACCENT_COLOR};z-index:20"></div>
</body></html>`;
}

/** Every animation of a cut. A scene's moments are seconds from its start in the trailer. */
function animationsOf(cut: Cut): StageAnimation[] {
  const animations: StageAnimation[] = [];
  const closeStart = cut.sceneSeconds.close?.[0] ?? cut.totalSeconds;
  const ringCount = TELL_RANGES.length;
  animations.push(cornerIconShown(closeStart));
  for (const sceneName of SCENE_NAMES) {
    const sceneTimes = cut.sceneSeconds[sceneName];
    if (sceneTimes === undefined) continue;
    const [startSeconds, endSeconds] = sceneTimes;
    const trailerTimes = TRAILER_CUT.sceneSeconds[sceneName] ?? sceneTimes;
    // A shorter cut plays a scene's moments closer together, in the same proportions.
    const pace = (endSeconds - startSeconds) / (trailerTimes[1] - trailerTimes[0]);
    const at = (trailerOffsetSeconds: number): number => startSeconds + trailerOffsetSeconds * pace;
    animations.push(sceneShown(`#${sceneName}`, startSeconds, endSeconds, cut.totalSeconds));
    if (sceneName === "details") {
      // Each mark at least six frames after the last, so they read as a sequence, never a stutter.
      const ringGap = 6 / 30;
      // The answer lands at three seconds, so tells light up two or more at a time if they must.
      const countAt = Math.min(3, at(2.8));
      const steps = Math.floor((countAt - 0.3 - 0.3) / ringGap);
      const ringsAtOnce = Math.ceil(ringCount / steps);
      const ringAt = (ringIndex: number): number =>
        0.3 + Math.floor(ringIndex / ringsAtOnce) * ringGap;
      // The question is on screen with the post from the scene's first frame, and gives way to
      // the answer in the same frame the answer lands.
      animations.push(shownUntil("#details-question", startSeconds, countAt));
      for (let ringIndex = 0; ringIndex < ringCount; ringIndex += 1) {
        animations.push(poppedIn(`.ring-details-${ringIndex}`, ringAt(ringIndex), "scale(1.25)"));
      }
      animations.push(slammedIn("#details-count", countAt));
      animations.push(poppedIn("#details-sub", countAt + 0.5 * pace));
    }
    if (sceneName === "hold") {
      animations.push(shownOnCut("#hold-caption", startSeconds));
      HOLD_FINDINGS.forEach((finding, index) => {
        const next = HOLD_FINDINGS[index + 1];
        const arrival = poppedIn(`#hold-finding-${index}`, at(finding.at));
        animations.push({
          ...arrival,
          keyframes: next
            ? [
                ...arrival.keyframes,
                { at: at(next.at) - 0.001, opacity: 1, transform: "none" },
                { at: at(next.at), opacity: 0, transform: "none" },
              ]
            : arrival.keyframes,
        });
      });
    }
    if (sceneName === "swap") {
      const subtractAt = at(SWAP_MOMENTS.subtract);
      // The marks start lit, as the tells scene left them, and fall away with the post.
      for (let ringIndex = 0; ringIndex < ringCount; ringIndex += 1) {
        animations.push({
          selector: `.ring-swap-${ringIndex}`,
          keyframes: [{ at: 0, opacity: 1 }],
        });
      }
      animations.push(...subtractAnimations("swap-stroke", subtractAt, ["#swap-post"]));
      // The post with its tells is cut in two and falls; the fixed one flies in.
      animations.push(flownIn("#swap-post-after", at(SWAP_MOMENTS.after)));
      // The caption slams down in the frame the new post lands, not a frame or two either side.
      const landsAt = at(SWAP_MOMENTS.after) + FLY_IN_SECONDS;
      animations.push(slammedIn("#swap-caption", landsAt - SLAM_SECONDS));
      animations.push(poppedIn("#swap-sub", at(SWAP_MOMENTS.sub)));
    }
    if (sceneName === "control") {
      animations.push(shownOnCut("#control-caption", startSeconds));
      animations.push(poppedIn("#control-panel", at(0.4), "translateY(60px) scale(.94)"));
      animations.push(poppedIn("#control-sub", at(2.4)));
    }
    if (sceneName === "sites") {
      animations.push(shownOnCut("#sites-caption", startSeconds));
      PLACES.forEach((_name, placeIndex) => {
        animations.push(poppedIn(`#place-${placeIndex}`, at(0.6 + placeIndex * 0.35)));
      });
      animations.push(poppedIn("#sites-sub", at(2.8)));
    }
    if (sceneName === "close") {
      animations.push(...endCardAnimations(startSeconds, BRAND.detail !== null));
    }
  }
  return animations;
}

/** Shows an element at once from one time and hides it at once at another. */
function shownUntil(selector: string, startSeconds: number, endSeconds: number): StageAnimation {
  return {
    selector,
    keyframes: [
      ...(startSeconds > 0 ? [{ at: startSeconds - 0.001, opacity: 0 }] : []),
      { at: startSeconds, opacity: 1 },
      { at: endSeconds - 0.001, opacity: 1 },
      { at: endSeconds, opacity: 0 },
    ],
  };
}

/** Save two stills of every scene of a cut. */
async function saveStills(cut: Cut, filming: Filming, stillsFolder: string): Promise<void> {
  mkdirSync(stillsFolder, { recursive: true });
  const moments = SCENE_NAMES.flatMap((sceneName) => {
    const sceneTimes = cut.sceneSeconds[sceneName];
    if (sceneTimes === undefined) return [];
    const [startSeconds, endSeconds] = sceneTimes;
    return [
      { name: `${sceneName}-a`, seconds: startSeconds + (endSeconds - startSeconds) * 0.3 },
      { name: `${sceneName}-b`, seconds: endSeconds - 0.3 },
    ];
  });
  const pictures = await stills(
    filming,
    moments.map((moment) => moment.seconds),
  );
  pictures.forEach((picture, pictureIndex) => {
    const moment = moments[pictureIndex];
    if (moment !== undefined) {
      writeFileSync(join(stillsFolder, `${cut.fileName}-${moment.name}.png`), picture);
    }
  });
}

/**
 * When each element lands (first reaches full opacity), in frames, and the pairs that land within
 * four frames of each other without landing together: the near misses that read as a mistake on
 * screen, beside the stage's own check of when things start. The blade's cut is left out, since
 * its pieces are meant to follow one another.
 */
function auditLandings(cut: Cut): string[] {
  const framesPerSecond = 30;
  const landings = animationsOf(cut)
    // The end card is the family's (`endCardAnimations`), checked by the stage's own rule.
    .filter((animation) => !/stroke|slice|^#swap-post$|^#end-/.test(animation.selector))
    .flatMap((animation) => {
      const landing = animation.keyframes.find((keyframe) => Number(keyframe.opacity) === 1);
      return landing ? [{ selector: animation.selector, seconds: landing.at }] : [];
    });
  const findings: string[] = [];
  for (const one of landings) {
    for (const other of landings) {
      // Landings within a hundredth of a second are the same frame.
      const gapFrames = (other.seconds - one.seconds) * framesPerSecond;
      if (gapFrames > 0.3 && gapFrames <= 4) {
        findings.push(
          `${cut.fileName}: ${one.selector} at ${one.seconds.toFixed(2)} s, ${other.selector} ${gapFrames.toFixed(1)} frame(s) later`,
        );
      }
    }
  }
  return findings;
}

if (process.argv.includes("--audit")) {
  for (const cut of [TRAILER_CUT, SHORT_CUT, UPRIGHT_CUT]) {
    console.log(auditLandings(cut).join("\n") || `${cut.fileName}: no near misses`);
  }
  process.exit(0);
}

for (const cut of [TRAILER_CUT, SHORT_CUT, UPRIGHT_CUT]) {
  const layout = cut.upright ? UPRIGHT_LAYOUT : WIDE_LAYOUT;
  const filming: Filming = {
    stageHtml: stageHtmlOf(layout, cut.upright),
    animations: animationsOf(cut),
    totalSeconds: cut.totalSeconds,
    framesPerSecond: 30,
    scale: cut.scale,
    outputPath: join(STORE_FOLDER, cut.fileName),
    ...(cut.upright ? { stage: uprightStageSize } : {}),
    ...(STILLS_FOLDER === undefined ? { musicWav: promoMusicWav(musicPlanOf(cut)) } : {}),
  };
  if (STILLS_FOLDER !== undefined) {
    await saveStills(cut, filming, STILLS_FOLDER);
    continue;
  }
  await film(filming);
  console.log(`store/${cut.fileName}`);
}
