/**
 * The service worker: the right-click item and the shortcut, both of which put the content script
 * in the current tab through `activeTab`, and the hand-off of a draft to the writing pad. It keeps
 * the draft in `chrome.storage.session`, which lives in memory and is gone when Chrome closes.
 */

/** The right-click item's id. */
const CHECK_MENU_ID = "pen-name-check";

/** The shortcut's command name, from the manifest. */
const CHECK_COMMAND = "check-writing";

/** The draft handed to the writing pad, and the tab and frame to put it back in. */
interface PadDraft {
  readonly text: string;
  readonly tabId: number | null;
  readonly frameId: number;
}

/** Open the writing pad beside a tab, for the reason in its address. */
async function openPad(from: "page" | "blocked" | "panel", tab?: chrome.tabs.Tab): Promise<void> {
  await chrome.tabs.create({
    url: chrome.runtime.getURL(`pad.html?from=${from}`),
    index: tab ? tab.index + 1 : undefined,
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
    await openPad("blocked", tab);
  }
}

chrome.runtime.onInstalled.addListener((details) => {
  // An update finds the last version's item still there, and a second with its id is an error.
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: CHECK_MENU_ID,
      title: "Check my writing with Pen Name",
      contexts: ["editable"],
    });
  });
  if (details.reason === "install") {
    void chrome.tabs.create({ url: chrome.runtime.getURL("welcome.html") });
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

chrome.runtime.onMessage.addListener((message: { type?: string; text?: unknown }, sender) => {
  if (message?.type !== "pen-name:open-pad" || typeof message.text !== "string") {
    return false;
  }
  if (message.text === "") {
    void openPad("panel", sender.tab);
    return false;
  }
  const draft: PadDraft = {
    text: message.text,
    tabId: sender.tab?.id ?? null,
    frameId: sender.frameId ?? 0,
  };
  void chrome.storage.session.set({ padDraft: draft }).then(() => openPad("page", sender.tab));
  return false;
});
