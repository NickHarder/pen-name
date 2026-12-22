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

chrome.runtime.onInstalled.addListener((details) => {
  chrome.contextMenus.create({
    id: CHECK_MENU_ID,
    title: "Check my writing with Pen Name",
    contexts: ["editable"],
  });
  if (details.reason === "install") {
    void chrome.tabs.create({ url: chrome.runtime.getURL("welcome.html") });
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

chrome.runtime.onMessage.addListener((message: { type?: string; text?: unknown }, sender) => {
  if (message?.type !== "pen-name:open-pad" || typeof message.text !== "string") {
    return false;
  }
  const draft: PadDraft = {
    text: message.text,
    tabId: sender.tab?.id ?? null,
    frameId: sender.frameId ?? 0,
  };
  void chrome.storage.session.set({ padDraft: draft }).then(() =>
    chrome.tabs.create({
      url: chrome.runtime.getURL("pad.html?from=page"),
      index: sender.tab ? sender.tab.index + 1 : undefined,
    }),
  );
  return false;
});
