/**
 * The writing pad: a page of the extension's own where a person writes or pastes a post, sees its
 * tells, fixes them, and has it rewritten in a plain voice by Chrome's built-in model where Chrome
 * has one. Opened from the popup, or from the panel on a page with that page's draft, which it
 * can then put back in the box it came from.
 */
import { checkWriting, fixAll, fixTell, type WritingCheck } from "./core/check-writing.ts";
import type { CheckOptions } from "./core/types.ts";
import { TELLS_STYLESHEET } from "./page/tells-style.ts";
import { HONESTY_LINE, meterOf, tellsListOf } from "./page/tells-view.ts";
import { checkAndRememberAvailability, rewriteInPlainVoice } from "./plain-voice-model.ts";
import { loadSettings, type Settings } from "./settings.ts";

/** The draft the panel handed over, as the service worker stored it. */
interface PadDraft {
  readonly text: string;
  readonly tabId: number | null;
  readonly frameId: number;
}

/** An element of the page by id, which the page always has. */
function byId<Kind extends HTMLElement>(id: string): Kind {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error(`The pad has no #${id}`);
  }
  return element as Kind;
}

const draftBox = byId<HTMLTextAreaElement>("draft");
const tellsBox = byId<HTMLElement>("tells");
const status = byId<HTMLElement>("status");
const fixAllButton = byId<HTMLButtonElement>("fix-all");
const rewriteButton = byId<HTMLButtonElement>("rewrite");
const copyButton = byId<HTMLButtonElement>("copy");
const putBackButton = byId<HTMLButtonElement>("put-back");
const rewriteBox = byId<HTMLElement>("rewrite-box");
const rewriteResult = byId<HTMLElement>("rewrite-result");
const rewriteTells = byId<HTMLElement>("rewrite-tells");

let checkOptions: CheckOptions = {};
let settings: Settings | null = null;
let currentCheck: WritingCheck | null = null;
let origin: PadDraft | null = null;
let rewritten = "";

/** Set the draft as if typed (keeps the textarea's undo), then check it. */
function setDraft(text: string): void {
  draftBox.focus();
  draftBox.select();
  if (!document.execCommand("insertText", false, text)) {
    draftBox.value = text;
  }
  draw();
}

/** Check the draft and draw its tells. */
function draw(): void {
  const check = checkWriting(draftBox.value, checkOptions);
  currentCheck = check;
  const fixable = check.tells.filter((tell) => tell.edits.length > 0).length;
  fixAllButton.disabled = fixable === 0;
  fixAllButton.textContent = fixable > 1 ? `Fix all ${fixable}` : "Fix all";
  rewriteButton.disabled = check.text.trim().length === 0;
  const honesty = document.createElement("p");
  honesty.className = "honesty";
  honesty.textContent = HONESTY_LINE;
  tellsBox.replaceChildren(
    meterOf(document, check),
    honesty,
    tellsListOf(document, check, { onFix: (tell) => setDraft(fixTell(check.text, tell)) }),
  );
}

/** Show whether Chrome can rewrite here, and the button if it can. */
async function showRewriteIfAvailable(): Promise<void> {
  const availability = await checkAndRememberAvailability();
  rewriteButton.hidden = availability === "unavailable";
  if (availability === "downloadable") {
    rewriteButton.title = "Chrome downloads its built-in model the first time (about 2 GB, once).";
  }
}

/** Rewrite the draft in a plain voice and show the result beside its tell count. */
async function rewrite(): Promise<void> {
  const draft = draftBox.value;
  if (!draft.trim()) {
    return;
  }
  rewriteButton.disabled = true;
  status.textContent = "Rewriting on your computer…";
  try {
    const result = await rewriteInPlainVoice(draft, settings?.spelling ?? "american", (share) => {
      status.textContent = `Chrome is downloading its built-in model: ${Math.round(share * 100)}%`;
    });
    rewritten = result;
    rewriteResult.textContent = result;
    const before = checkWriting(draft, checkOptions).tells.length;
    const after = checkWriting(result, checkOptions);
    rewriteTells.textContent = `Tells: ${before} before, ${after.tells.length} after.${
      after.tells.some((tell) => tell.group === "details")
        ? " It still has details about you; fix them after you use it."
        : ""
    }`;
    rewriteBox.hidden = false;
    status.textContent = "";
  } catch (error) {
    status.textContent = `Chrome couldn’t rewrite it: ${error instanceof Error ? error.message : String(error)}`;
  } finally {
    rewriteButton.disabled = false;
  }
}

/** Send the draft back to the box it came from. */
async function putBack(): Promise<void> {
  if (origin?.tabId == null) {
    return;
  }
  try {
    const answer = (await chrome.tabs.sendMessage(
      origin.tabId,
      { type: "pen-name:put-back", text: draftBox.value },
      { frameId: origin.frameId },
    )) as { done?: boolean } | undefined;
    if (answer?.done) {
      status.textContent = "Put back in the box. You can close this tab.";
      await chrome.tabs.update(origin.tabId, { active: true });
    } else {
      status.textContent = "The box is gone from that page. Copy the text instead.";
    }
  } catch {
    status.textContent = "That page was closed or reloaded. Copy the text instead.";
  }
}

/** Load the settings and any handed-over draft, then wire the page. */
async function start(): Promise<void> {
  const style = document.createElement("style");
  style.textContent = TELLS_STYLESHEET;
  document.head.append(style);
  settings = await loadSettings();
  checkOptions = {
    spelling: settings.spelling,
    usualWriting: settings.usualWriting,
    groupsTurnedOff: new Set(settings.groupsTurnedOff),
  };
  const from = new URLSearchParams(location.search).get("from");
  if (from === "blocked") {
    status.textContent =
      "Chrome doesn’t let Pen Name read that box. Paste your post here, then copy it back.";
  }
  if (from === "page") {
    const stored = await chrome.storage.session.get("padDraft");
    origin = (stored.padDraft as PadDraft | undefined) ?? null;
    await chrome.storage.session.remove("padDraft");
    if (origin) {
      draftBox.value = origin.text;
      putBackButton.hidden = origin.tabId == null;
    }
  }
  draftBox.addEventListener("input", draw);
  fixAllButton.addEventListener("click", () => currentCheck && setDraft(fixAll(currentCheck)));
  rewriteButton.addEventListener("click", () => void rewrite());
  copyButton.addEventListener("click", async () => {
    await navigator.clipboard.writeText(draftBox.value);
    status.textContent = "Copied.";
  });
  putBackButton.addEventListener("click", () => void putBack());
  byId<HTMLButtonElement>("use-rewrite").addEventListener("click", () => {
    rewriteBox.hidden = true;
    setDraft(rewritten);
  });
  byId<HTMLButtonElement>("discard-rewrite").addEventListener("click", () => {
    rewriteBox.hidden = true;
  });
  draw();
  draftBox.focus();
  await showRewriteIfAvailable();
  if (origin && !rewriteButton.hidden) {
    status.textContent = "Press “Rewrite in a plain voice” to rewrite it on your computer.";
  } else if (origin) {
    status.textContent =
      "This Chrome has no built-in model, so it can’t rewrite. Fix the tells below instead.";
  }
}

start().catch((error: unknown) => console.error("Pen Name's writing pad could not start:", error));
