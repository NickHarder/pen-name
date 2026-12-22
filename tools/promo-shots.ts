/**
 * The pictures Pen Name's store images and promo videos are made of, taken from the real, built
 * extension in Chromium on the made-up forum `store/demo-forum.html` (no real site's name or look):
 * the post's box before and after "Fix all", two of the panel's groups close up (pet phrases, and
 * phrases shared with the usual writing) and the popup. A person opens the
 * panel through `activeTab`; a script can't press the toolbar button, so the shots use a copy of
 * `dist/` given host access to the made-up forum and the same `executeScript` call.
 */
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { type BrowserContext, chromium, type Page } from "playwright";

/** The repository's root, one folder above this tool. */
const REPOSITORY_ROOT = join(import.meta.dirname, "..");

/** The made-up forum's address; the page is served from `store/demo-forum.html`. */
const FORUM_ADDRESS = "https://commons.example/submit";

/** The post the pictures check. */
export const DEMO_POST = `Hey all,

So my manager in Ann Arbor basically told me i'm getting put on a PIP... To be honest I realise it's partly my fault lol 😅 but they keep moving deadlines -- it's literally insane!! I reckon I'll quit in a fortnight. Is that dumb tbh ?

Cheers,
- J`;

/** A post with habits but no details, so the panel opens on what it shares with the usual writing. */
export const DEMO_POST_WITHOUT_DETAILS =
  "To be honest they keep moving deadlines on purpose... it's literally insane lol. I reckon I'll quit.";

/** The usual writing the control picture compares with. */
export const DEMO_USUAL_WRITING =
  "To be honest the council is literally insane... lol. I reckon they keep moving deadlines on purpose. Cheers, J";

/** The trailer's post, and the shorter one of the 15-second cuts: few words, read in passing. */
export const TRAILER_POST = `I reckon my boss is clueless.
I'm quitting in a fortnight.

Cheers,
J`;
export const SHORT_POST = "I reckon I'll quit in a fortnight.";

/** A node of the DevTools protocol's document. */
interface DomNode {
  backendNodeId: number;
  nodeName: string;
  nodeValue?: string;
  attributes?: string[];
  children?: DomNode[];
  shadowRoots?: DomNode[];
}

/** The box of the panel's element with a class whose words match, through its closed shadow root. */
async function panelPartBox(
  context: BrowserContext,
  page: Page,
  className: string,
  words = /./,
): Promise<{ x: number; y: number; width: number; height: number }> {
  const session = await context.newCDPSession(page);
  try {
    const { root } = (await session.send("DOM.getDocument", { depth: -1, pierce: true })) as {
      root: DomNode;
    };
    let part: DomNode | undefined;
    const visit = (node: DomNode): void => {
      const attributes = node.attributes ?? [];
      const classes = attributes[attributes.indexOf("class") + 1]?.split(" ") ?? [];
      if (!part && attributes.includes("class") && classes.includes(className)) {
        if (words.test(textOf(node))) part = node;
      }
      for (const child of [...(node.children ?? []), ...(node.shadowRoots ?? [])]) visit(child);
    };
    visit(root);
    if (!part) throw new Error(`the panel has no .${className} with ${words}`);
    const { backendNodeId } = part;
    await session.send("DOM.scrollIntoViewIfNeeded", { backendNodeId });
    const { model } = (await session.send("DOM.getBoxModel", { backendNodeId })) as {
      model: { border: number[] };
    };
    const [x1 = 0, y1 = 0, , , x3 = 0, y3 = 0] = model.border;
    return { x: x1, y: y1, width: x3 - x1, height: y3 - y1 };
  } finally {
    await session.detach();
  }
}

/** A picture of one group of the panel's tells, with a little of the panel around it. */
async function groupShot(context: BrowserContext, page: Page, words: RegExp): Promise<Buffer> {
  const box = await panelPartBox(context, page, "group", words);
  const margin = 10;
  return page.screenshot({
    clip: {
      x: box.x - margin,
      y: box.y - margin / 2,
      width: box.width + margin * 2,
      height: box.height + margin,
    },
  });
}

/** A picture of one finding's card. */
async function tellShot(context: BrowserContext, page: Page, words: RegExp): Promise<Buffer> {
  return page.screenshot({ clip: await panelPartBox(context, page, "tell", words) });
}

/** A picture of the post's box alone, narrow and as tall as its text, so its words read large. */
async function boxShot(page: Page): Promise<Buffer> {
  const box = page.locator("#composer");
  await box.evaluate((element) => {
    element.blur();
    element.style.width = "340px";
    element.style.height = "0";
    element.style.height = `${element.scrollHeight + 2}px`;
  });
  const picture = await box.screenshot();
  await box.evaluate((element) => element.removeAttribute("style"));
  return picture;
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
export interface Shots {
  /** The post's box alone, before and after "Fix all". */
  readonly boxBefore: Buffer;
  readonly boxAfter: Buffer;
  /** Single findings from a narrow window's panel, to be shown large: a phrase, a sign-off. */
  readonly phraseFinding: Buffer;
  readonly signOffFinding: Buffer;
  /** The panel's phrases that a post shares with the usual writing. */
  readonly sharedFindings: Buffer;
  readonly popup: Buffer;
}

/** The extension in Chromium, with the made-up forum ready to open. */
interface Studio {
  readonly context: BrowserContext;
  readonly extensionId: string;
  /** Open the panel on the forum, as the toolbar button would. */
  readonly openPanel: () => Promise<unknown>;
}

/** Take pictures from a copy of `dist/` given host access to the made-up forum. */
async function inStudio<Pictures>(
  deviceScaleFactor: number,
  take: (studio: Studio) => Promise<Pictures>,
): Promise<Pictures> {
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
      deviceScaleFactor,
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
          files: ["checks.js", "content-script.js"],
        });
      }, FORUM_ADDRESS);

    return await take({ context, extensionId, openPanel });
  } finally {
    await context.close();
  }
}

/** Take the store images' pictures. */
export function takeShots(): Promise<Shots> {
  return inStudio(2, async ({ context, extensionId, openPanel }) => {
    const page = await context.newPage();
    // A smaller window, so the post and the panel read larger in the 1280x800 frame.
    await page.setViewportSize({ width: 1060, height: 700 });
    await page.goto(FORUM_ADDRESS);
    await page.fill("#composer", DEMO_POST);
    const boxBefore = await boxShot(page);
    await page.focus("#composer");
    await page.evaluate(() => {
      const box = document.getElementById("composer") as HTMLTextAreaElement;
      box.setSelectionRange(0, 0);
      box.scrollTop = 0;
    });
    await openPanel();
    await page.waitForTimeout(500);
    await page.setViewportSize({ width: 352, height: 700 });
    const phraseFinding = await tellShot(context, page, /^“reckon”/);
    const signOffFinding = await tellShot(context, page, /^Signing off/);
    await page.setViewportSize({ width: 1060, height: 700 });
    // Fix everything through the panel's own "Fix all" button.
    await clickPanelButton(context, page, /^Fix all/);
    await page.waitForTimeout(300);
    await page.keyboard.press("Escape");
    const boxAfter = await boxShot(page);

    const options = await context.newPage();
    await options.goto(`chrome-extension://${extensionId}/options.html`);
    await options.fill("#usual-writing", DEMO_USUAL_WRITING);
    await options.getByText("Saved.").waitFor();
    await options.close();
    await page.fill("#composer", DEMO_POST_WITHOUT_DETAILS);
    await page.focus("#composer");
    await openPanel();
    await page.waitForTimeout(500);
    const sharedFindings = await groupShot(context, page, /From your usual writing/);

    const popupPage = await context.newPage();
    await popupPage.setViewportSize({ width: 320, height: 200 });
    await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
    const popup = await popupPage.locator("body").screenshot();
    return {
      boxBefore,
      boxAfter,
      phraseFinding,
      signOffFinding,
      sharedFindings,
      popup,
    };
  });
}

/** Device pixels per CSS pixel of the trailer's finding, which it shows at over four times its size. */
const FINDING_SCALE = 6;

/** How much of the finding's width the trailer shows, in CSS pixels: its words, not the space after. */
const FINDING_WIDTH = 204;

/** The trailer's one look at the panel: the post's line with "reckon" marked, and the fix's button. */
export function takeTrailerFinding(): Promise<Buffer> {
  return inStudio(FINDING_SCALE, async ({ context, openPanel }) => {
    const page = await context.newPage();
    await page.setViewportSize({ width: 352, height: 700 });
    await page.goto(FORUM_ADDRESS);
    await page.fill("#composer", TRAILER_POST);
    await page.focus("#composer");
    await openPanel();
    await page.waitForTimeout(500);
    const card = await panelPartBox(context, page, "tell", /^“reckon”/);
    const line = await panelPartBox(context, page, "tell-where", /reckon/);
    const margin = 6;
    return page.screenshot({
      clip: {
        x: line.x - margin,
        y: line.y - margin / 2,
        width: FINDING_WIDTH,
        // Down to the card's own edge, its border left out.
        height: card.y + card.height - 1 - (line.y - margin / 2),
      },
    });
  });
}
