/**
 * The service worker: the right-click item and the shortcut, both of which put the content script
 * in the current tab through `activeTab`, and the hand-off of a draft to the writing pad. It keeps
 * the draft in `chrome.storage.session`, which lives in memory and is gone when Chrome closes.
 */

import { openPadRequestFrom } from "./pad-draft.ts";
import { CHECK_COMMAND } from "./shortcut.ts";

/** The right-click item's id. */
const CHECK_MENU_ID = "pen-name-check";

/** Open the writing pad beside a tab, for the reason in its address. */
async function openPad(from: "page" | "blocked" | "panel", tabIndex?: number): Promise<void> {
  await chrome.tabs.create({
    url: chrome.runtime.getURL(`pad.html?from=${from}`),
    index: tabIndex,
  });
}

/** Put the content script in a tab's frame, which opens the panel there. */
async function checkWritingIn(tab: chrome.tabs.Tab, frameId = 0): Promise<void> {
  if (tab.id === undefined) {
    return;
  }
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id, frameIds: [frameId] },
      files: ["checks.js", "content-script.js"],
    });
  } catch {
    // Chrome's own pages, the Web Store and another site's frame can't be scripted. The person
    // asked for a check, so the pad opens and says why.
    await openPad("blocked", tab.index !== undefined ? tab.index + 1 : undefined);
  }
}

/** Reset and register the right-click item so updates never hit duplicate-id errors. */
async function registerContextMenu(): Promise<void> {
  try {
    await chrome.contextMenus.removeAll();
    chrome.contextMenus.create(
      {
        id: CHECK_MENU_ID,
        title: "Check my writing with Pen Name",
        contexts: ["editable"],
      },
      () => {
        const lastError = chrome.runtime.lastError;
        if (lastError) {
          console.warn("Pen Name could not create context menu:", lastError.message);
        }
      },
    );
  } catch (error) {
    console.warn("Pen Name could not reset context menus:", error);
  }
}

chrome.runtime.onInstalled.addListener((details) => {
  void registerContextMenu();
  if (details.reason === "install") {
    void chrome.tabs
      .create({ url: chrome.runtime.getURL("welcome.html") })
      .catch((error: unknown) => {
        console.warn("Pen Name could not open the welcome page:", error);
      });
  }
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === CHECK_MENU_ID && tab) {
    void checkWritingIn(tab, info.frameId ?? 0);
  }
});

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === CHECK_COMMAND && tab) {
    void checkWritingIn(tab);
  }
});

chrome.runtime.onMessage.addListener((message: unknown, sender) => {
  const request = openPadRequestFrom(message, sender, chrome.runtime.id);
  if (!request) {
    return false;
  }
  if (request.draft.text === "") {
    void openPad("panel", request.tabIndex).catch((error: unknown) => {
      console.error("Pen Name could not open the writing pad:", error);
    });
    return false;
  }
  void chrome.storage.session
    .set({ padDraft: request.draft })
    .then(() => openPad("page", request.tabIndex))
    .catch((error: unknown) => {
      console.error("Pen Name could not open the writing pad:", error);
    });
  return false;
});
