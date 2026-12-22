/**
 * The toolbar popup: one button that checks the box the person is writing in on the current page
 * (it puts the content script there through `activeTab`, which the click grants), one line on the
 * other ways in, and the family's links. Where a page can't be checked, it offers the writing pad.
 */

import { checkAndRememberAvailability } from "./plain-voice-model.ts";

/** The hint shown where Chrome lets no extension run (its own pages, the Web Store). */
const CANNOT_RUN_HINT = "Pen Name can’t run on this page. Use the writing pad instead.";

/** Show the shortcut the person actually has, if they changed it. */
async function showShortcut(): Promise<void> {
  const commands = await chrome.commands.getAll();
  const shortcut = commands.find((command) => command.name === "check-writing")?.shortcut;
  const element = document.getElementById("shortcut");
  if (element && shortcut) {
    element.textContent = shortcut;
  }
}

/** Check the active tab's box, then close the popup so the panel has the page. */
async function checkActiveTab(): Promise<void> {
  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const hint = document.getElementById("hint");
  if (activeTab?.id === undefined) {
    return;
  }
  try {
    await chrome.scripting.executeScript({
      target: { tabId: activeTab.id },
      files: ["checks.js", "content-script.js"],
    });
    window.close();
  } catch {
    if (hint) {
      hint.textContent = CANNOT_RUN_HINT;
    }
  }
}

document.getElementById("check")?.addEventListener("click", () => void checkActiveTab());
showShortcut().catch(() => undefined);
// Chrome may have got its model since the last time; the panel offers the rewrite by this answer.
checkAndRememberAvailability().catch(() => undefined);
