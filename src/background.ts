/**
 * The service worker: the right-click item and the shortcut, both of which put the content script
 * in the current tab through `activeTab`, and the hand-off of a draft to the writing pad. It keeps
 * the draft in `chrome.storage.session`, which lives in memory and is gone when Chrome closes.
 */

import { openPadRequestFrom } from "./pad-draft.ts";

/** The right-click item's id. */
const CHECK_MENU_ID = "pen-name-check";

/** The shortcut's command name, from the manifest. */
const CHECK_COMMAND = "check-writing";

/** Put the content script in a tab's frame, which opens the panel there. */
async function checkWritingIn(tabId: number, frameId = 0): Promise<void> {
  try {
    await chrome.scripting.executeScript({
      target: { tabId, frameIds: [frameId] },
      files: ["content-script.js"],
    });
  } catch (error) {
    // Chrome's own pages and the Web Store can't be scripted; the popup says so and offers the pad.
    console.warn("Pen Name can't run on this page:", error);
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
  if (info.menuItemId === CHECK_MENU_ID && tab?.id !== undefined) {
    void checkWritingIn(tab.id, info.frameId ?? 0);
  }
});

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === CHECK_COMMAND && tab?.id !== undefined) {
    void checkWritingIn(tab.id);
  }
});

chrome.runtime.onMessage.addListener((message: unknown, sender) => {
  const request = openPadRequestFrom(message, sender, chrome.runtime.id);
  if (!request) {
    return false;
  }
  void chrome.storage.session
    .set({ padDraft: request.draft })
    .then(() =>
      chrome.tabs.create({
        url: chrome.runtime.getURL("pad.html?from=page"),
        index: request.tabIndex,
      }),
    )
    .catch((error: unknown) => {
      console.error("Pen Name could not open the writing pad:", error);
    });
  return false;
});
