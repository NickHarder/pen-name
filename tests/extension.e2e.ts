/**
 * The extension end to end, as built in `dist/`, in Playwright's Chromium:
 *
 * - on a stand-in forum page with a plain textarea, and one with a rich editor on a
 *   contenteditable element that takes pastes itself (as Lexical does on Reddit), the panel opens
 *   on the focused box, lists the tells, fixes them in the box and checks again as the person
 *   types;
 * - the writing pad checks, fixes and copies, and hides the rewrite where Chrome has no model;
 * - the settings page saves the usual writing, and the panel then marks what a draft shares
 *   with it.
 *
 * A person opens the panel with the toolbar button, the right-click item or the shortcut, which
 * grant `activeTab`; a test can't press those, so the test copies `dist/` and gives the copy host
 * access to the test pages, then runs the same `executeScript` call from the service worker. The
 * panel is in a closed shadow root, so it is read and clicked through the DevTools protocol.
 */
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { type BrowserContext, chromium, type Page, type Worker } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/** axe-core's script, run in each extension page for the accessibility checks. */
const AXE_SOURCE = readFileSync(
  createRequire(import.meta.url).resolve("axe-core/axe.min.js"),
  "utf8",
);

/** The built extension, which `npm run e2e` writes before this test runs. */
const BUILT_EXTENSION_FOLDER = join(import.meta.dirname, "..", "dist");

/** The test pages' address. */
const FORUM = "https://forum.example";

/** A plain textarea, as old Reddit and most forums have. */
const PLAIN_PAGE = `<!doctype html><html><body>
<h1>New post</h1><textarea id="composer" rows="8" cols="70"></textarea></body></html>`;

/** A rich editor that, like Lexical, takes a paste itself. */
const RICH_PAGE = `<!doctype html><html><body>
<h1>New post</h1>
<div id="composer" contenteditable="true" style="min-height:120px;border:1px solid #ccc"></div>
<script>
  document.getElementById("composer").addEventListener("paste", (event) => {
    event.preventDefault();
    const text = event.clipboardData.getData("text/plain");
    document.execCommand("insertText", false, text);
  });
</script></body></html>`;

/** The pages served, by path. */
const PAGES: Readonly<Record<string, string>> = {
  [`${FORUM}/plain`]: PLAIN_PAGE,
  [`${FORUM}/rich`]: RICH_PAGE,
};

/** A post with a detail, a regional word, filler, an ellipsis, laughter and a sign-off. */
const DRAFT = "To be honest my manager in Ann Arbor... I reckon I'll quit lol\n\nCheers,\n- J";

let context: BrowserContext;
let worker: Worker;
let extensionId: string;

beforeAll(async () => {
  const extensionFolder = mkdtempSync(join(tmpdir(), "pen-name-extension-"));
  cpSync(BUILT_EXTENSION_FOLDER, extensionFolder, { recursive: true });
  const manifestPath = join(extensionFolder, "manifest.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as Record<string, unknown>;
  manifest.host_permissions = [`${FORUM}/*`];
  writeFileSync(manifestPath, JSON.stringify(manifest));
  context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "pen-name-e2e-")), {
    channel: "chromium",
    locale: "en-US",
    permissions: ["clipboard-read", "clipboard-write"],
    args: [`--disable-extensions-except=${extensionFolder}`, `--load-extension=${extensionFolder}`],
  });
  await context.route("**/*", async (route) => {
    const address = route.request().url();
    const html = PAGES[address];
    if (html) {
      await route.fulfill({ status: 200, contentType: "text/html", body: html });
    } else if (address.startsWith("chrome-extension://")) {
      await route.continue();
    } else {
      await route.abort();
    }
  });
  worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
  extensionId = new URL(worker.url()).host;
  for (
    let wait = 0;
    wait < 40 && !context.pages().some((page) => page.url().includes("welcome.html"));
    wait += 1
  ) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  for (const page of context.pages()) {
    if (page.url().includes("welcome.html")) await page.close();
  }
});

afterAll(async () => {
  await context?.close();
});

/** Open the panel on a page, as the toolbar button would. */
async function openPanel(page: Page): Promise<void> {
  await worker.evaluate(async (address) => {
    // The newest tab at the address: a failed test may leave an older one open.
    const tabs = await chrome.tabs.query({ url: address });
    const tab = tabs.sort((first, second) => (second.id ?? 0) - (first.id ?? 0))[0];
    if (tab?.id === undefined) throw new Error(`no tab at ${address}`);
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["content-script.js"],
    });
  }, page.url());
}

/** A node of the DevTools protocol's document. */
interface DomNode {
  nodeId: number;
  backendNodeId: number;
  nodeName: string;
  nodeValue?: string;
  children?: DomNode[];
  shadowRoots?: DomNode[];
}

/** The text under a node. */
function textOf(node: DomNode): string {
  if (node.nodeName === "#text") return node.nodeValue ?? "";
  return [...(node.children ?? []), ...(node.shadowRoots ?? [])].map(textOf).join("");
}

/** Every node of the page, closed shadow roots included. */
async function allNodes(page: Page): Promise<DomNode[]> {
  const session = await context.newCDPSession(page);
  try {
    const { root } = (await session.send("DOM.getDocument", { depth: -1, pierce: true })) as {
      root: DomNode;
    };
    const nodes: DomNode[] = [];
    const visit = (node: DomNode): void => {
      nodes.push(node);
      for (const child of [...(node.children ?? []), ...(node.shadowRoots ?? [])]) visit(child);
    };
    visit(root);
    return nodes;
  } finally {
    await session.detach();
  }
}

/** The panel's whole text, or "" when it isn't open. */
async function panelText(page: Page): Promise<string> {
  const nodes = await allNodes(page);
  const dialog = nodes.find(
    (node) => node.nodeName === "DIV" && textOf(node).startsWith("Pen Name×"),
  );
  return dialog ? textOf(dialog) : "";
}

/** Click the panel's button with these words. */
async function clickPanelButton(page: Page, words: string): Promise<void> {
  const session = await context.newCDPSession(page);
  try {
    const { root } = (await session.send("DOM.getDocument", { depth: -1, pierce: true })) as {
      root: DomNode;
    };
    const buttons: DomNode[] = [];
    const visit = (node: DomNode): void => {
      if (node.nodeName === "BUTTON" && textOf(node) === words) buttons.push(node);
      for (const child of [...(node.children ?? []), ...(node.shadowRoots ?? [])]) visit(child);
    };
    visit(root);
    const button = buttons[0];
    if (!button) throw new Error(`no button “${words}” in the panel`);
    await session.send("DOM.scrollIntoViewIfNeeded", { backendNodeId: button.backendNodeId });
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

/** The box's text, whichever kind it is. */
async function boxText(page: Page): Promise<string> {
  return page.$eval("#composer", (element) =>
    element instanceof HTMLTextAreaElement ? element.value : (element as HTMLElement).innerText,
  );
}

/** Open a forum page and write the draft into its box. */
async function pageWithDraft(path: string, draft = DRAFT): Promise<Page> {
  const page = await context.newPage();
  await page.goto(`${FORUM}${path}`);
  await page.click("#composer");
  await page.evaluate(async (text) => navigator.clipboard.writeText(text), draft);
  await page.keyboard.press("ControlOrMeta+V");
  await expect.poll(() => boxText(page)).toContain("Cheers");
  return page;
}

describe("the panel on a page", () => {
  for (const path of ["/plain", "/rich"]) {
    it(`lists the tells of the focused box and fixes them all (${path})`, async () => {
      const page = await pageWithDraft(path);
      await openPanel(page);
      await expect.poll(() => panelText(page)).toContain("Many tells");
      const text = await panelText(page);
      for (const words of [
        "A place: “Ann Arbor”",
        "“To be honest”",
        "Ellipses (...)",
        "“reckon”",
        "Signing off",
      ]) {
        expect(text).toContain(words);
      }
      expect(text).toContain("It can’t promise anonymity.");
      await clickPanelButton(page, "Fix all 6");
      await expect.poll(() => boxText(page)).not.toContain("Cheers");
      const fixed = (await boxText(page)).trim();
      expect(fixed).toBe("My manager in Michigan. I think I'll quit");
      await expect.poll(() => panelText(page)).toContain("Nothing stands out");
      await page.close();
    });
  }

  it("fixes one tell, and checks again as the person types", async () => {
    const page = await pageWithDraft("/plain");
    await openPanel(page);
    await expect.poll(() => panelText(page)).toContain("“reckon”");
    await clickPanelButton(page, "Write “think”");
    await expect.poll(() => boxText(page)).toContain("I think I'll quit");
    await page.click("#composer");
    await page.keyboard.press("End");
    await page.keyboard.type(" Colour me gutted.");
    await expect.poll(() => panelText(page)).toContain("British spelling (colour)");
    expect(await panelText(page)).toContain("“gutted”");
    await page.keyboard.press("Escape");
    await expect.poll(() => panelText(page)).toBe("");
    await page.close();
  });

  it("asks for a box when none is focused or filled", async () => {
    const page = await context.newPage();
    await page.goto(`${FORUM}/plain`);
    await openPanel(page);
    await expect.poll(() => panelText(page)).toContain("Click in the box you’re writing in");
    await page.close();
  });
});

describe("the writing pad", () => {
  it("checks a draft, fixes all, copies it, and hides the rewrite without a model", async () => {
    const page = await context.newPage();
    await page.goto(`chrome-extension://${extensionId}/pad.html`);
    await page.fill("#draft", DRAFT);
    await expect.poll(() => page.textContent("#tells")).toContain("Many tells");
    await page.click("#fix-all");
    await expect
      .poll(() => page.inputValue("#draft"))
      .toBe("My manager in Michigan. I think I'll quit");
    await expect.poll(() => page.textContent("#tells")).toContain("Nothing stands out");
    await page.click("#copy");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      "My manager in Michigan. I think I'll quit",
    );
    expect(await page.isHidden("#rewrite")).toBe(true);
    await page.close();
  });

  it("isn't offered on the page once Chrome is known to have no model", async () => {
    await worker.evaluate(() => chrome.storage.local.set({ modelAvailability: "unavailable" }));
    const page = await pageWithDraft("/plain");
    await openPanel(page);
    await expect.poll(() => panelText(page)).toContain("Many tells");
    expect(await panelText(page)).not.toContain("Rewrite in a plain voice");
    await page.close();
  });

  it("opens from the panel with the page's draft, and puts the fixed draft back", async () => {
    // As on a computer where Chrome has its model, or hasn't said yet.
    await worker.evaluate(() => chrome.storage.local.remove("modelAvailability"));
    const page = await pageWithDraft("/plain");
    await openPanel(page);
    await expect.poll(() => panelText(page)).toContain("Many tells");
    const padOpened = context.waitForEvent("page");
    await clickPanelButton(page, "Rewrite in a plain voice…");
    const pad = await padOpened;
    await pad.waitForLoadState();
    await expect.poll(() => pad.inputValue("#draft")).toBe(DRAFT);
    await pad.click("#fix-all");
    await pad.click("#put-back");
    await expect.poll(() => pad.textContent("#status")).toContain("Put back in the box");
    await expect.poll(() => boxText(page)).toBe("My manager in Michigan. I think I'll quit");
    await pad.close();
    await page.close();
  });
});

describe("the settings", () => {
  it("saves the usual writing, and an open page's panel uses it at its next open", async () => {
    await worker.evaluate(() => chrome.storage.local.remove("settings"));
    const page = await pageWithDraft(
      "/rich",
      "The rent is a total racket and frankly it shows... lol\n\nCheers",
    );
    await openPanel(page);
    await expect.poll(() => panelText(page)).toContain("tells");
    expect(await panelText(page)).not.toContain("From your usual writing");
    await page.keyboard.press("Escape");

    const options = await context.newPage();
    await options.goto(`chrome-extension://${extensionId}/options.html`);
    await options.fill(
      "#usual-writing",
      "Honestly the council is a total racket and frankly it shows... lol",
    );
    await options.getByText("Saved.").waitFor();
    await options.close();

    await page.bringToFront();
    await page.click("#composer");
    await openPanel(page);
    await expect.poll(() => panelText(page)).toContain("From your usual writing");
    const text = await panelText(page);
    expect(text).toContain("“is a total racket and frankly it shows”");
    expect(text).toContain("in your usual writing");
    await page.close();
  });
});

describe("keyboard and screen readers", () => {
  it("moves between the box and the panel when asked again, and fixes from the keyboard", async () => {
    const page = await pageWithDraft("/plain");
    await openPanel(page);
    await expect.poll(() => panelText(page)).toContain("Many tells");
    expect(await page.evaluate(() => document.activeElement?.id)).toBe("composer");
    await openPanel(page);
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.hasAttribute("data-pen-name")))
      .toBe(true);
    await page.keyboard.press("Enter");
    await expect.poll(() => boxText(page)).toBe("My manager in Michigan. I think I'll quit");
    // The fix puts the focus back in the post, to go on writing.
    expect(await page.evaluate(() => document.activeElement?.id)).toBe("composer");
    await openPanel(page);
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.hasAttribute("data-pen-name")))
      .toBe(true);
    await page.keyboard.press("Escape");
    await expect.poll(() => panelText(page)).toBe("");
    expect(await page.evaluate(() => document.activeElement?.id)).toBe("composer");
    await page.close();
  });

  it("names each fix by what it fixes, and says the count in a live region", async () => {
    const page = await pageWithDraft("/plain");
    await openPanel(page);
    await expect.poll(() => panelText(page)).toContain("Many tells");
    const session = await context.newCDPSession(page);
    const { nodes } = (await session.send("Accessibility.getFullAXTree")) as {
      nodes: Array<{ role?: { value: string }; name?: { value: string } }>;
    };
    await session.detach();
    const names = nodes
      .filter((node) => node.role?.value === "button")
      .map((node) => node.name?.value);
    expect(names).toContain(
      "Write “think”: “reckon”, heard mostly in the UK, Australia or the US South",
    );
    expect(names).toContain("Close");
    const statuses = nodes
      .filter((node) => node.role?.value === "status")
      .map((node) => node.name?.value ?? "");
    expect(
      nodes.some((node) => node.role?.value === "dialog" && node.name?.value === "Pen Name"),
    ).toBe(true);
    expect(statuses.length).toBeGreaterThan(0);
    await page.close();
  });

  for (const pageName of ["popup", "options", "pad", "welcome", "privacy"]) {
    it(`has no accessibility violations axe can find on the ${pageName} page, light and dark`, async () => {
      for (const colorScheme of ["light", "dark"] as const) {
        const page = await context.newPage();
        await page.emulateMedia({ colorScheme });
        await page.goto(`chrome-extension://${extensionId}/${pageName}.html`);
        if (pageName === "pad") await page.fill("#draft", DRAFT);
        // Through the DevTools protocol, which the extension pages' script policy doesn't block.
        await page.evaluate(AXE_SOURCE);
        const violations = (await page.evaluate(async () => {
          const axe = (
            window as unknown as { axe: { run: () => Promise<{ violations: unknown[] }> } }
          ).axe;
          const result = await axe.run();
          return result.violations.map((violation) => {
            const { id, nodes } = violation as { id: string; nodes: Array<{ target: string[] }> };
            return `${id}: ${nodes.map((node) => node.target.join(" ")).join(", ")}`;
          });
        })) as string[];
        expect(violations, `${pageName} (${colorScheme}): ${violations.join("; ")}`).toEqual([]);
        await page.close();
      }
    });
  }
});
