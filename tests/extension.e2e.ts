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
import { rolldown } from "rolldown";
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

/** The editors under `tests/editors/`, each bundled into a page of its own. */
const EDITORS = ["lexical", "prosemirror", "quill", "native", "ckeditor", "trix"] as const;

/** More editors there, each with a test of its own. */
const OTHER_EDITORS = ["tinymce", "codemirror"] as const;

/**
 * An editor that keeps its own copy of the post and learns of typing only from `beforeinput`, as
 * Slate does; what the site would send is `editorText()`, not what the box shows.
 */
const OWN_COPY_PAGE = `<!doctype html><html><body><div id="composer" contenteditable="true"></div>
<script>
  const box = document.getElementById("composer");
  let post = "I reckon I'm gutted lol";
  box.textContent = post;
  globalThis.editorText = () => post;
  box.addEventListener("beforeinput", (event) => {
    event.preventDefault();
    const [range] = event.getTargetRanges();
    post = post.slice(0, range.startOffset) + (event.data ?? "") + post.slice(range.endOffset);
    box.textContent = post;
  });
</script></body></html>`;

/** A box in the page's own modal dialog, which closes on Escape and blocks all outside it. */
const DIALOG_PAGE = `<!doctype html><html><head><style>div { display: none !important; }</style></head>
<body><dialog id="dialog"><textarea id="composer" rows="8" cols="70"></textarea></dialog>
<script>
  document.getElementById("dialog").showModal();
  globalThis.heard = [];
  for (const type of ["click", "keydown", "mousedown"]) {
    document.addEventListener(type, (event) => heard.push(type + " " + event.target.tagName));
  }
</script></body></html>`;

/** An older forum's editor: a frame whose whole document is editable. */
const FRAME_PAGE = `<!doctype html><html><body><iframe id="frame" width="600" height="200"
srcdoc="&lt;body contenteditable=true&gt;I reckon it broke&lt;/body&gt;"></iframe></body></html>`;

/** The pages served, by path. */
const PAGES: Record<string, string> = {
  [`${FORUM}/own-copy`]: OWN_COPY_PAGE,
  [`${FORUM}/dialog`]: DIALOG_PAGE,
  [`${FORUM}/frame`]: FRAME_PAGE,
  [`${FORUM}/plain`]: PLAIN_PAGE,
  [`${FORUM}/rich`]: RICH_PAGE,
};

/** A post with a detail, a regional word, filler, an ellipsis, laughter and a sign-off. */
const DRAFT = "To be honest my manager in Ann Arbor... I reckon I'll quit lol\n\nCheers,\n- J";

let context: BrowserContext;
let worker: Worker;
let extensionId: string;

/** Bundle an editor of `tests/editors/` into a page. */
async function editorPage(name: string): Promise<string> {
  const bundle = await rolldown({
    input: join(import.meta.dirname, "editors", `${name}.ts`),
    platform: "browser",
    transform: { define: { "process.env.NODE_ENV": '"production"' } },
  });
  const { output } = await bundle.generate({ format: "iife", codeSplitting: false });
  await bundle.close();
  const script = output[0].code.replaceAll("</script", "<\\/script");
  return `<!doctype html><html><head><meta charset="utf-8"></head><body><div id="mount"></div>
<div id="${name === "lexical" || name === "native" ? "composer" : "none"}" contenteditable="true"
style="white-space:pre-wrap"></div><script>${script}</script></body></html>`;
}

beforeAll(async () => {
  for (const name of [...EDITORS, ...OTHER_EDITORS])
    PAGES[`${FORUM}/${name}`] = await editorPage(name);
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
      files: ["checks.js", "content-script.js"],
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

/** The words on every button of the page, the panel's included. */
async function panelButtons(page: Page): Promise<string[]> {
  return (await allNodes(page)).filter((node) => node.nodeName === "BUTTON").map(textOf);
}

/** Click the panel's button with these words, once it is there. */
async function clickPanelButton(page: Page, words: string): Promise<void> {
  await expect.poll(() => panelButtons(page)).toContain(words);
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
    // The panel stands last on the page; an editor's toolbar may have an "Undo" of its own.
    const button = buttons.at(-1);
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
      await expect
        .poll(async () => (await boxText(page)).trim())
        .toBe("My manager in Michigan. I think I'll quit");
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

/** What the site would send: the editor's own copy of the post. */
async function editorText(page: Page): Promise<string> {
  return page.evaluate(() =>
    (globalThis as unknown as { editorText: () => string }).editorText().trim(),
  );
}

describe("fixes in real editors", () => {
  for (const name of EDITORS) {
    it(`keeps links and bold, and the editor knows of the change (${name})`, async () => {
      const page = await context.newPage();
      await page.goto(`${FORUM}/${name}`);
      await page.click("#composer");
      await openPanel(page);
      await clickPanelButton(page, "Fix all 6");
      const fixed = "I think the notice is really bad, they realize it";
      await expect.poll(() => editorText(page)).toBe(fixed);
      expect(await page.textContent("#composer a")).toBe("the notice");
      expect(await page.textContent("#composer strong")).toContain("really bad");
      await clickPanelButton(page, "Undo");
      await expect.poll(() => editorText(page)).toContain("Hey all,");
      await expect.poll(() => editorText(page)).toContain("I reckon the notice is really bad...");
      await page.close();
    });
  }

  it("fixes a post in an editor's own frame (tinymce)", async () => {
    const page = await context.newPage();
    await page.goto(`${FORUM}/tinymce`);
    const body = page.frameLocator("iframe").locator("body");
    await body.locator("strong").waitFor();
    await body.focus();
    await openPanel(page);
    await clickPanelButton(page, "Fix all 6");
    await expect
      // Chrome writes a space at the end of a stretch of text as a no-break one, typed or not.
      .poll(async () => (await editorText(page)).replaceAll("\u00a0", " "))
      .toBe("I think the notice is really bad, they realize it");
    expect(await body.locator("a").textContent()).toBe("the notice");
    await page.close();
  });

  it("fixes Markdown line by line (codemirror)", async () => {
    const page = await context.newPage();
    await page.goto(`${FORUM}/codemirror`);
    await page.click("#composer");
    await openPanel(page);
    await clickPanelButton(page, "Fix all 5");
    await expect.poll(() => editorText(page)).toBe("I think **they** realize it\n\nThey do");
    await page.close();
  });

  it("tells an editor that keeps its own copy", async () => {
    const page = await context.newPage();
    await page.goto(`${FORUM}/own-copy`);
    await page.click("#composer");
    await openPanel(page);
    await clickPanelButton(page, "Fix all 3");
    await expect.poll(() => editorText(page)).toBe("I think I'm very disappointed");
    await page.close();
  });

  it("works in a frame of the same site", async () => {
    const page = await context.newPage();
    await page.goto(`${FORUM}/frame`);
    const body = page.frameLocator("#frame").locator("body");
    await body.click();
    await openPanel(page);
    await clickPanelButton(page, "Write “think”");
    await expect.poll(() => body.innerText()).toBe("I think it broke");
    await page.close();
  });
});

describe("a page that gets in the way", () => {
  it("stays usable over the page's modal dialog, and keeps its keys and clicks to itself", async () => {
    const page = await pageWithDraft("/dialog");
    await openPanel(page);
    await clickPanelButton(page, "Write “think”");
    await expect.poll(() => boxText(page)).toContain("I think I'll quit");
    await clickPanelButton(page, "Undo");
    await expect.poll(() => boxText(page)).toBe(DRAFT);
    await page.evaluate(() => ((globalThis as unknown as { heard: string[] }).heard.length = 0));
    await clickPanelButton(page, "Write “think”");
    await page.keyboard.press("Escape");
    await expect.poll(() => panelText(page)).toBe("");
    // The dialog, with the post in it, is still open, and the page heard nothing.
    expect(await page.$eval("#dialog", (dialog) => (dialog as HTMLDialogElement).open)).toBe(true);
    expect(await page.evaluate(() => (globalThis as unknown as { heard: string[] }).heard)).toEqual(
      [],
    );
    await page.close();
  });

  it("leaves no mark a page could know Pen Name by", async () => {
    const page = await pageWithDraft("/plain");
    await openPanel(page);
    await expect.poll(() => panelText(page)).toContain("Many tells");
    const added = await page.evaluate(() => {
      const host = document.documentElement.lastElementChild;
      return { html: host?.outerHTML, isOpen: host?.shadowRoot };
    });
    expect(added.html).toBe('<div popover="manual"></div>');
    expect(added.isOpen).toBeNull();
    await page.close();
  });

  it("notices when the site clears or removes the box", async () => {
    const page = await pageWithDraft("/plain");
    await openPanel(page);
    await expect.poll(() => panelText(page)).toContain("Many tells");
    await page.$eval("#composer", (box) => ((box as HTMLTextAreaElement).value = ""));
    await expect.poll(() => panelText(page), { timeout: 4_000 }).toContain("Nothing written yet");
    await page.$eval("#composer", (box) => box.remove());
    await expect.poll(() => panelText(page), { timeout: 4_000 }).toContain("Click in the box");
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

describe("the shortcut", () => {
  it("is really assigned by Chrome on a fresh install, and named as it is", async () => {
    const commands = await worker.evaluate(() => chrome.commands.getAll());
    const shortcut = commands.find((command) => command.name === "check-writing")?.shortcut;
    expect(shortcut).toBeTruthy();
    for (const name of ["popup", "welcome"]) {
      const page = await context.newPage();
      await page.goto(`chrome-extension://${extensionId}/${name}.html`);
      await expect.poll(() => page.textContent("[data-shortcut]")).toBe(shortcut);
      await page.close();
    }
  });

  it("isn't mentioned when there is none", async () => {
    for (const name of ["popup", "welcome"]) {
      const page = await context.newPage();
      await page.addInitScript(() => {
        chrome.commands.getAll = (() => Promise.resolve([])) as typeof chrome.commands.getAll;
      });
      await page.goto(`chrome-extension://${extensionId}/${name}.html`);
      await expect.poll(() => page.locator("[data-shortcut-mention]:visible").count()).toBe(0);
      expect(await page.locator("[data-shortcut-mention]").count()).toBeGreaterThan(0);
      await page.close();
    }
  });
});

describe("the welcome page", () => {
  it("fixes the example, lets Ctrl+Z take it back, and stays on the keyboard", async () => {
    const page = await context.newPage();
    await page.goto(`chrome-extension://${extensionId}/welcome.html`);
    const example = await page.inputValue("#try-input");
    await page.locator("#try-tells .fix").first().press("Enter");
    expect(await page.evaluate(() => document.activeElement?.className)).toBe("fix");
    await page.click("#try-fix-all");
    await expect.poll(() => page.textContent("#try-tells")).toContain("Nothing stands out");
    expect(await page.isHidden("#try-fix-all")).toBe(true);
    await page.focus("#try-input");
    await page.keyboard.press("ControlOrMeta+Z");
    await page.keyboard.press("ControlOrMeta+Z");
    expect(await page.inputValue("#try-input")).toBe(example);
    await page.close();
  });

  it("can reach no other site", async () => {
    const page = await context.newPage();
    await page.goto(`chrome-extension://${extensionId}/pad.html`);
    const reached = await page.evaluate(() =>
      fetch("https://forum.example/plain", { mode: "no-cors" }).then(
        () => true,
        () => false,
      ),
    );
    expect(reached).toBe(false);
    await page.close();
  });
});

describe("the settings", () => {
  it("keeps what was pasted just before the tab closed, and deletes it when asked", async () => {
    const usual = (): Promise<string | undefined> =>
      worker.evaluate(async () => {
        const stored = await chrome.storage.local.get("settings");
        return (stored.settings as { usualWriting?: string } | undefined)?.usualWriting;
      });
    const page = await context.newPage();
    await page.goto(`chrome-extension://${extensionId}/options.html`);
    expect(await page.isHidden("#delete-usual")).toBe(true);
    await page.fill("#usual-writing", "Pasted and gone.");
    await page.close({ runBeforeUnload: true });
    await expect.poll(usual).toBe("Pasted and gone.");
    const again = await context.newPage();
    await again.goto(`chrome-extension://${extensionId}/options.html`);
    await again.click("#delete-usual");
    await expect.poll(usual).toBe("");
    await again.close();
  });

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
      .poll(() =>
        page.evaluate(
          () =>
            document.activeElement?.parentElement?.tagName === "HTML" &&
            document.activeElement !== document.body,
        ),
      )
      .toBe(true);
    await page.keyboard.press("Enter");
    await expect.poll(() => boxText(page)).toBe("My manager in Michigan. I think I'll quit");
    // The fix puts the focus back in the post, to go on writing.
    expect(await page.evaluate(() => document.activeElement?.id)).toBe("composer");
    await openPanel(page);
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            document.activeElement?.parentElement?.tagName === "HTML" &&
            document.activeElement !== document.body,
        ),
      )
      .toBe(true);
    await page.keyboard.press("Escape");
    await expect.poll(() => panelText(page)).toBe("");
    expect(await page.evaluate(() => document.activeElement?.id)).toBe("composer");
    await page.close();
  });

  it("goes on to the next fix after one made from the keyboard", async () => {
    const page = await pageWithDraft("/plain");
    await openPanel(page);
    await expect.poll(() => panelText(page)).toContain("Many tells");
    await openPanel(page);
    // From "Fix all", back to the last fix in the list.
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Enter");
    await expect.poll(() => boxText(page)).not.toContain("Cheers");
    await expect.poll(() => panelText(page)).toContain("5 tells");
    await page.keyboard.press("Enter");
    await expect.poll(() => boxText(page)).not.toContain("lol");
    expect(await page.evaluate(() => document.activeElement?.id)).not.toBe("composer");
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
