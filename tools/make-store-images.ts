/**
 * Draw the Chrome Web Store images into `store/images/` from the real, built extension, in the
 * family's shared frames (`tools/store-frames.ts`, the same file in every extension of the family)
 * and in the brand guide's order: (1) the effect, the panel over a post on a made-up forum;
 * (2) the post without and with Pen Name's fixes; (3) the popup; (4) control, the panel marking
 * what a post shares with the person's usual writing; (5) privacy, the closing line over the
 * welcome page. Then the 440x280 small promo tile and the 1400x560 marquee tile. The forum is
 * `store/demo-forum.html`, made up, with no real site's name or look.
 *
 * Run after `npm run build`: `node tools/make-store-images.ts` (needs Playwright's Chromium).
 */
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { type BrowserContext, chromium, type Page } from "playwright";

import {
  beforeAfterPictures,
  cardPicture,
  type FamilyMember,
  familyClosingLine,
  familyFontFaceCss,
  marqueeTilePage,
  marqueeTileSizeInPixels,
  pictureAreaHeightInPixels,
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

/** The made-up forum's address; the page is served from `store/demo-forum.html`. */
const FORUM_ADDRESS = "https://commons.example/submit";

/** The post the pictures check. */
const DEMO_POST = `Hey all,

So my manager at Deloitte in Ann Arbor... basically told me i'm getting put on a PIP. To be honest I realise it's partly my fault lol 😅 but they keep moving deadlines -- it's literally insane!! I reckon I'll quit in a fortnight. Is that dumb tbh ?

Cheers,
- J`;

/** A post with habits but no details, so the panel opens on what it shares with the usual writing. */
const DEMO_POST_WITHOUT_DETAILS =
  "To be honest they keep moving deadlines on purpose... it's literally insane lol. I reckon I'll quit.";

/** The usual writing the control picture compares with. */
const DEMO_USUAL_WRITING =
  "To be honest the council is literally insane... lol. I reckon they keep moving deadlines on purpose. Cheers, J";

/** A PNG as a data address. */
function dataAddressOf(png: Buffer): string {
  return `data:image/png;base64,${png.toString("base64")}`;
}

/** A node of the DevTools protocol's document. */
interface DomNode {
  backendNodeId: number;
  nodeName: string;
  nodeValue?: string;
  attributes?: string[];
  children?: DomNode[];
  shadowRoots?: DomNode[];
}

/** The panel's box on the page, found through its closed shadow root. */
async function panelBox(
  context: BrowserContext,
  page: Page,
): Promise<{ x: number; y: number; width: number; height: number }> {
  const session = await context.newCDPSession(page);
  try {
    const { root } = (await session.send("DOM.getDocument", { depth: -1, pierce: true })) as {
      root: DomNode;
    };
    let panel: DomNode | undefined;
    const visit = (node: DomNode): void => {
      const className = node.attributes?.[node.attributes.indexOf("class") + 1];
      if (
        node.nodeName === "DIV" &&
        node.attributes?.includes("class") &&
        className === "pen-name panel"
      ) {
        panel = node;
      }
      for (const child of [...(node.children ?? []), ...(node.shadowRoots ?? [])]) visit(child);
    };
    visit(root);
    if (!panel) throw new Error("the panel isn't open");
    const { model } = (await session.send("DOM.getBoxModel", {
      backendNodeId: panel.backendNodeId,
    })) as {
      model: { border: number[] };
    };
    const [x1 = 0, y1 = 0, , , x3 = 0, y3 = 0] = model.border;
    return { x: x1, y: y1, width: x3 - x1, height: y3 - y1 };
  } finally {
    await session.detach();
  }
}

/** The text under a node. */
function textOf(node: DomNode): string {
  if (node.nodeName === "#text") return node.nodeValue ?? "";
  return [...(node.children ?? []), ...(node.shadowRoots ?? [])].map(textOf).join("");
}

/** Click the panel's button whose words match, through its closed shadow root. */
async function clickPanelButton(context: BrowserContext, page: Page, words: RegExp): Promise<void> {
  const session = await context.newCDPSession(page);
  try {
    const { root } = (await session.send("DOM.getDocument", { depth: -1, pierce: true })) as {
      root: DomNode;
    };
    let button: DomNode | undefined;
    const visit = (node: DomNode): void => {
      if (!button && node.nodeName === "BUTTON" && words.test(textOf(node))) button = node;
      for (const child of [...(node.children ?? []), ...(node.shadowRoots ?? [])]) visit(child);
    };
    visit(root);
    if (!button) throw new Error(`no button ${words} in the panel`);
    const { model } = (await session.send("DOM.getBoxModel", {
      backendNodeId: button.backendNodeId,
    })) as {
      model: { content: number[] };
    };
    const [x1 = 0, y1 = 0, , , x3 = 0, y3 = 0] = model.content;
    await page.mouse.click((x1 + x3) / 2, (y1 + y3) / 2);
  } finally {
    await session.detach();
  }
}

/** Every picture the store images use, from the extension in Chromium. */
interface Shots {
  readonly pageWithPanel: Buffer;
  readonly boxBefore: Buffer;
  readonly boxAfter: Buffer;
  readonly panel: Buffer;
  readonly panelWithUsualWriting: Buffer;
  readonly popup: Buffer;
  readonly welcome: Buffer;
}

/** Take the pictures from a copy of `dist/` given host access to the made-up forum. */
async function takeShots(): Promise<Shots> {
  const extensionFolder = mkdtempSync(join(tmpdir(), "pen-name-store-"));
  cpSync(join(REPOSITORY_ROOT, "dist"), extensionFolder, { recursive: true });
  const manifestPath = join(extensionFolder, "manifest.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as Record<string, unknown>;
  manifest.host_permissions = ["https://commons.example/*"];
  writeFileSync(manifestPath, JSON.stringify(manifest));
  const forumHtml = readFileSync(join(REPOSITORY_ROOT, "store/demo-forum.html"), "utf8");
  const context = await chromium.launchPersistentContext(
    mkdtempSync(join(tmpdir(), "pen-name-profile-")),
    {
      channel: "chromium",
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 2,
      colorScheme: "light",
      args: [
        `--disable-extensions-except=${extensionFolder}`,
        `--load-extension=${extensionFolder}`,
      ],
    },
  );
  try {
    await context.route("**/*", (route) => {
      const address = route.request().url();
      if (address === FORUM_ADDRESS)
        return route.fulfill({ contentType: "text/html", body: forumHtml });
      return address.startsWith("chrome-extension://") ? route.continue() : route.abort();
    });
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
    const extensionId = new URL(worker.url()).host;
    await new Promise((resolve) => setTimeout(resolve, 1000));
    for (const page of context.pages()) if (page.url().includes("welcome")) await page.close();
    await worker.evaluate(() => chrome.storage.local.remove("modelAvailability"));

    const openPanel = (): Promise<unknown> =>
      worker.evaluate(async (address) => {
        const [tab] = await chrome.tabs.query({ url: address });
        if (tab?.id === undefined) throw new Error("no forum tab");
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ["content-script.js"],
        });
      }, FORUM_ADDRESS);

    const page = await context.newPage();
    // A smaller window, so the post and the panel read larger in the 1280x800 frame.
    await page.setViewportSize({ width: 1060, height: 700 });
    await page.goto(FORUM_ADDRESS);
    await page.fill("#composer", DEMO_POST);
    await page.focus("#composer");
    await page.evaluate(() => {
      const box = document.getElementById("composer") as HTMLTextAreaElement;
      box.setSelectionRange(0, 0);
      box.scrollTop = 0;
    });
    const main = page.locator("main");
    const boxBefore = await main.screenshot();
    await openPanel();
    await page.waitForTimeout(500);
    const pageWithPanel = await page.screenshot();
    const panel = await page.screenshot({ clip: await panelBox(context, page) });
    // Fix everything through the panel's own "Fix all" button.
    await clickPanelButton(context, page, /^Fix all/);
    await page.waitForTimeout(300);
    await page.keyboard.press("Escape");
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    const boxAfter = await main.screenshot();

    const options = await context.newPage();
    await options.goto(`chrome-extension://${extensionId}/options.html`);
    await options.fill("#usual-writing", DEMO_USUAL_WRITING);
    await options.getByText("Saved.").waitFor();
    await options.close();
    await page.fill("#composer", DEMO_POST_WITHOUT_DETAILS);
    await page.focus("#composer");
    await openPanel();
    await page.waitForTimeout(500);
    const panelWithUsualWriting = await page.screenshot({ clip: await panelBox(context, page) });

    const popupPage = await context.newPage();
    await popupPage.setViewportSize({ width: 320, height: 200 });
    await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
    const popup = await popupPage.locator("body").screenshot();
    const welcomePage = await context.newPage();
    await welcomePage.setViewportSize({ width: 1000, height: 620 });
    await welcomePage.goto(`chrome-extension://${extensionId}/welcome.html`);
    const welcome = await welcomePage.screenshot();
    return { pageWithPanel, boxBefore, boxAfter, panel, panelWithUsualWriting, popup, welcome };
  } finally {
    await context.close();
  }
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
        cardPicture(
          dataAddressOf(shots.pageWithPanel),
          1000,
          pictureAreaHeightInPixels.withSubline,
        ),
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
        "Click the button, right-click the box, or press Alt+Shift+P.",
        cardPicture(dataAddressOf(shots.popup), 320 * 2, pictureAreaHeightInPixels.withSubline),
      ),
    );
    writeStoreImage(
      "screenshot-4-control.png",
      await screenshot(
        "Compare it with how you usually write.",
        "Paste your own writing once. Pen Name marks what a post shares with it.",
        cardPicture(
          dataAddressOf(shots.panelWithUsualWriting),
          1000,
          pictureAreaHeightInPixels.withSubline,
        ),
      ),
    );
    writeStoreImage(
      "screenshot-5-privacy.png",
      await screenshot(
        familyClosingLine,
        "No account, no server. The checks run in your browser.",
        cardPicture(dataAddressOf(shots.welcome), 1000, pictureAreaHeightInPixels.withSubline),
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
        marqueeTilePage(fontFaceCss, penName, cardPicture(dataAddressOf(shots.panel), 700, 440)),
      ),
    );
  } finally {
    await browser.close();
  }
}

await main();
