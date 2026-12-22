/**
 * Draw the Chrome Web Store images into `store/images/` from the real, built extension, in the
 * family's shared frames (`tools/store-frames.ts`, the same file in every extension of the family)
 * and in the brand guide's order: (1) the effect, a post with its tells marked;
 * (2) the post without and with Pen Name's fixes; (3) the popup; (4) control, the panel marking
 * what a post shares with the person's usual writing; (5) privacy, the closing line over
 * four short facts. Then the 440x280 small promo tile and the 1400x560 marquee tile, with two findings. The forum is
 * `store/demo-forum.html`, made up, with no real site's name or look.
 *
 * Run after `npm run build`: `node tools/make-store-images.ts` (needs Playwright's Chromium).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { chromium, type Page } from "playwright";

import { markedPostHtml, markStyle, STORE_POST } from "./demo-post.ts";
import { takeShots } from "./promo-shots.ts";

import {
  beforeAfterPictures,
  cardPicture,
  type FamilyMember,
  familyClosingLine,
  familyFontFaceCss,
  marqueeTilePage,
  marqueeTileSizeInPixels,
  pictureAreaHeightInPixels,
  privacyFactsPicture,
  screenshotPage,
  screenshotSizeInPixels,
  smallTilePage,
  smallTileSizeInPixels,
} from "./store-frames.ts";

/** The repository's root, one folder above this tool. */
const REPOSITORY_ROOT = join(import.meta.dirname, "..");

/** Where the images go. */
const STORE_IMAGES_FOLDER = join(REPOSITORY_ROOT, "store", "images");

/** Pen Name's deep accent, as in `src/icons/icon.svg`. */
const ACCENT_COLOR = "#0f6273";

/** A PNG as a data address. */
function dataAddressOf(png: Buffer): string {
  return `data:image/png;base64,${png.toString("base64")}`;
}

/** Draw one page of HTML at a size and return it as a PNG, once its pinned font has loaded. */
async function drawImage(
  page: Page,
  size: { width: number; height: number },
  pageHtml: string,
): Promise<Buffer> {
  await page.setViewportSize(size);
  await page.setContent(pageHtml);
  await page.evaluate(() => document.fonts.ready);
  return page.screenshot();
}

/** The post with what Pen Name finds in it marked, on one card large enough for a phone. */
function markedPost(): string {
  return `<style>${markStyle(ACCENT_COLOR)}
    .post .mark{display:inline;white-space:nowrap}
    .post{isolation:isolate;box-sizing:border-box;width:1000px;padding:28px 44px 32px;font:31px/1.45 system-ui,sans-serif}
    .post-head{margin-bottom:12px;font-size:20px;font-weight:600;color:${ACCENT_COLOR}}</style>
    <div class="card post"><div class="post-head">What Pen Name finds in this post</div>${markedPostHtml("store", STORE_POST)}</div>`;
}

/** Two of the panel's findings, one above the other, large. */
function twoFindings(first: Buffer, second: Buffer): string {
  return `<div style="display:grid;gap:22px">${[first, second]
    .map(
      (finding) =>
        `<img class="card" alt="" src="${dataAddressOf(finding)}" style="width:590px;border-radius:17px">`,
    )
    .join("")}</div>`;
}

/** Write one image into `store/images/`. */
function writeStoreImage(fileName: string, image: Buffer): void {
  writeFileSync(join(STORE_IMAGES_FOLDER, fileName), image);
  console.log(`store/images/${fileName}`);
}

/** Draw every store image. */
async function main(): Promise<void> {
  mkdirSync(STORE_IMAGES_FOLDER, { recursive: true });
  const shots = await takeShots();
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  const iconSvg = readFileSync(join(REPOSITORY_ROOT, "src/icons/icon.svg"), "utf8");
  const penName: FamilyMember = {
    name: "Pen Name",
    deepAccent: ACCENT_COLOR,
    iconDataUrl: `data:image/svg+xml;base64,${Buffer.from(iconSvg).toString("base64")}`,
  };
  const fontFaceCss = familyFontFaceCss(REPOSITORY_ROOT);
  const screenshot = (
    headline: string,
    subline: string | null,
    pictureHtml: string,
  ): Promise<Buffer> =>
    drawImage(
      page,
      screenshotSizeInPixels,
      screenshotPage(fontFaceCss, headline, subline, pictureHtml),
    );
  try {
    writeStoreImage(
      "screenshot-1-effect.png",
      await screenshot(
        "Your writing has a fingerprint.",
        "Pen Name shows what could tie an anonymous post to you.",
        markedPost(),
      ),
    );
    writeStoreImage(
      "screenshot-2-before-after.png",
      await screenshot(
        "Post it without the tells.",
        "Fix all turns habits and details into plain words.",
        beforeAfterPictures(
          penName,
          dataAddressOf(shots.boxBefore),
          dataAddressOf(shots.boxAfter),
          pictureAreaHeightInPixels.withSubline,
        ),
      ),
    );
    writeStoreImage(
      "screenshot-3-popup.png",
      await screenshot(
        "Check any post, on any site.",
        "Click the button, right-click the box, or press Alt+Shift+K.",
        cardPicture(dataAddressOf(shots.popup), 320 * 2, pictureAreaHeightInPixels.withSubline),
      ),
    );
    writeStoreImage(
      "screenshot-4-control.png",
      await screenshot(
        "Compare it with how you usually write.",
        "Pen Name marks the phrases a post shares with your own writing.",
        cardPicture(
          dataAddressOf(shots.sharedFindings),
          900,
          pictureAreaHeightInPixels.withSubline,
        ),
      ),
    );
    writeStoreImage(
      "screenshot-5-privacy.png",
      await screenshot(
        familyClosingLine,
        "The checks run on your computer.",
        privacyFactsPicture(penName, [
          "No account.",
          "No server, no network requests.",
          "Runs only when you ask.",
          "Reads only the box you’re writing in.",
        ]),
      ),
    );
    writeStoreImage(
      "promo-tile-440x280.png",
      await drawImage(page, smallTileSizeInPixels, smallTilePage(fontFaceCss, penName)),
    );
    writeStoreImage(
      "marquee-tile-1400x560.png",
      await drawImage(
        page,
        marqueeTileSizeInPixels,
        marqueeTilePage(
          fontFaceCss,
          penName,
          twoFindings(shots.phraseFinding, shots.signOffFinding),
        ),
      ),
    );
  } finally {
    await browser.close();
  }
}

await main();
