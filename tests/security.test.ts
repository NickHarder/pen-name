/**
 * Security hardening checks for extension message boundaries, stored drafts and context-menu
 * registration: sender authentication, payload narrowing, length bounds and clean error handling.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  MAX_DRAFT_LENGTH,
  openPadRequestFrom,
  padDraftFrom,
  putBackTextFrom,
} from "../src/pad-draft.ts";

const EXTENSION_ID = "abcdefghijklmnopabcdefghijklmnop";
const PAD_URL = `chrome-extension://${EXTENSION_ID}/pad.html`;

/** Flush pending microtasks so async listeners settle before assertions run. */
async function flushMicrotasks(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

describe("padDraftFrom (PN-1)", () => {
  it("accepts a valid draft with a tab id or null tab id", () => {
    expect(padDraftFrom({ text: "hello", tabId: 42, frameId: 0 })).toEqual({
      text: "hello",
      tabId: 42,
      frameId: 0,
    });
    expect(padDraftFrom({ text: "", tabId: null, frameId: 3, extra: "ignored" })).toEqual({
      text: "",
      tabId: null,
      frameId: 3,
    });
  });

  it("accepts drafts up to MAX_DRAFT_LENGTH and rejects longer ones", () => {
    const exact = "a".repeat(MAX_DRAFT_LENGTH);
    expect(padDraftFrom({ text: exact, tabId: 1, frameId: 0 })?.text.length).toBe(MAX_DRAFT_LENGTH);
    const tooLong = "a".repeat(MAX_DRAFT_LENGTH + 1);
    expect(padDraftFrom({ text: tooLong, tabId: 1, frameId: 0 })).toBeNull();
  });

  it("rejects non-objects and malformed fields", () => {
    expect(padDraftFrom(undefined)).toBeNull();
    expect(padDraftFrom(null)).toBeNull();
    expect(padDraftFrom("text")).toBeNull();
    expect(padDraftFrom([])).toBeNull();
    expect(padDraftFrom({ text: 123, tabId: 1, frameId: 0 })).toBeNull();
    expect(padDraftFrom({ text: "hi", tabId: -1, frameId: 0 })).toBeNull();
    expect(padDraftFrom({ text: "hi", tabId: 1.5, frameId: 0 })).toBeNull();
    expect(padDraftFrom({ text: "hi", tabId: Number.NaN, frameId: 0 })).toBeNull();
    expect(padDraftFrom({ text: "hi", tabId: "1", frameId: 0 })).toBeNull();
    expect(padDraftFrom({ text: "hi", tabId: undefined, frameId: 0 })).toBeNull();
    expect(padDraftFrom({ text: "hi", tabId: 1, frameId: -1 })).toBeNull();
    expect(padDraftFrom({ text: "hi", tabId: 1, frameId: 0.5 })).toBeNull();
    expect(padDraftFrom({ text: "hi", tabId: 1, frameId: null })).toBeNull();
    expect(padDraftFrom({ text: "hi", tabId: 1, frameId: undefined })).toBeNull();
  });
});

describe("openPadRequestFrom (PN-1)", () => {
  it("accepts a valid message from this extension with valid tab and frame ids", () => {
    expect(
      openPadRequestFrom(
        { type: "pen-name:open-pad", text: "draft text" },
        { id: EXTENSION_ID, tab: { id: 7, index: 2 }, frameId: 4 },
        EXTENSION_ID,
      ),
    ).toEqual({
      draft: { text: "draft text", tabId: 7, frameId: 4 },
      tabIndex: 3,
    });
  });

  it("rejects missing or mismatched sender id", () => {
    const message = { type: "pen-name:open-pad", text: "draft" };
    expect(openPadRequestFrom(message, { id: "other-extension" }, EXTENSION_ID)).toBeNull();
    expect(openPadRequestFrom(message, {}, EXTENSION_ID)).toBeNull();
    expect(openPadRequestFrom(message, { id: "" }, "")).toBeNull();
  });

  it("rejects malformed payloads and oversized drafts", () => {
    const sender = { id: EXTENSION_ID, tab: { id: 1, index: 0 }, frameId: 0 };
    expect(openPadRequestFrom(null, sender, EXTENSION_ID)).toBeNull();
    expect(openPadRequestFrom("pen-name:open-pad", sender, EXTENSION_ID)).toBeNull();
    expect(openPadRequestFrom({ type: "other", text: "hi" }, sender, EXTENSION_ID)).toBeNull();
    expect(
      openPadRequestFrom({ type: "pen-name:open-pad", text: 42 }, sender, EXTENSION_ID),
    ).toBeNull();
    expect(
      openPadRequestFrom(
        { type: "pen-name:open-pad", text: "x".repeat(MAX_DRAFT_LENGTH + 1) },
        sender,
        EXTENSION_ID,
      ),
    ).toBeNull();
  });

  it("validates sender tab id, frame id and tab index", () => {
    const message = { type: "pen-name:open-pad", text: "draft" };
    expect(openPadRequestFrom(message, { id: EXTENSION_ID }, EXTENSION_ID)).toEqual({
      draft: { text: "draft", tabId: null, frameId: 0 },
      tabIndex: undefined,
    });
    expect(
      openPadRequestFrom(
        message,
        { id: EXTENSION_ID, tab: { id: -1, index: 0 }, frameId: 0 },
        EXTENSION_ID,
      ),
    ).toEqual({
      draft: { text: "draft", tabId: null, frameId: 0 },
      tabIndex: 1,
    });
    expect(
      openPadRequestFrom(
        message,
        { id: EXTENSION_ID, tab: { id: 1.5, index: -1 }, frameId: 0 },
        EXTENSION_ID,
      ),
    ).toEqual({
      draft: { text: "draft", tabId: null, frameId: 0 },
      tabIndex: undefined,
    });
    expect(
      openPadRequestFrom(
        message,
        { id: EXTENSION_ID, tab: { id: 9, index: 1 }, frameId: -1 },
        EXTENSION_ID,
      ),
    ).toEqual({
      draft: { text: "draft", tabId: null, frameId: 0 },
      tabIndex: 2,
    });
    expect(
      openPadRequestFrom(
        message,
        { id: EXTENSION_ID, tab: { id: 9, index: 1 }, frameId: 2.5 },
        EXTENSION_ID,
      ),
    ).toEqual({
      draft: { text: "draft", tabId: null, frameId: 0 },
      tabIndex: 2,
    });
  });
});

describe("putBackTextFrom (PN-2)", () => {
  it("accepts a valid put-back message from this extension's pad page", () => {
    expect(
      putBackTextFrom(
        { type: "pen-name:put-back", text: "clean draft" },
        { id: EXTENSION_ID, url: `${PAD_URL}?from=page` },
        EXTENSION_ID,
        PAD_URL,
      ),
    ).toBe("clean draft");
    expect(
      putBackTextFrom(
        { type: "pen-name:put-back", text: "clean draft" },
        { id: EXTENSION_ID, url: PAD_URL },
        EXTENSION_ID,
        PAD_URL,
      ),
    ).toBe("clean draft");
  });

  it("rejects senders with wrong id, a tab, or a non-pad url", () => {
    const message = { type: "pen-name:put-back", text: "clean draft" };
    expect(
      putBackTextFrom(message, { id: "other", url: `${PAD_URL}?from=page` }, EXTENSION_ID, PAD_URL),
    ).toBeNull();
    expect(
      putBackTextFrom(
        message,
        { id: EXTENSION_ID, tab: { id: 1, index: 0 }, url: `${PAD_URL}?from=page` },
        EXTENSION_ID,
        PAD_URL,
      ),
    ).toBeNull();
    expect(putBackTextFrom(message, { id: EXTENSION_ID }, EXTENSION_ID, PAD_URL)).toBeNull();
    expect(
      putBackTextFrom(
        message,
        { id: EXTENSION_ID, url: `chrome-extension://${EXTENSION_ID}/popup.html` },
        EXTENSION_ID,
        PAD_URL,
      ),
    ).toBeNull();
    expect(
      putBackTextFrom(message, { id: EXTENSION_ID, url: `${PAD_URL}.evil` }, EXTENSION_ID, PAD_URL),
    ).toBeNull();
    expect(
      putBackTextFrom(
        message,
        { id: EXTENSION_ID, url: "https://evil.example/pad.html" },
        EXTENSION_ID,
        PAD_URL,
      ),
    ).toBeNull();
  });

  it("rejects malformed or oversized put-back payloads", () => {
    const sender = { id: EXTENSION_ID, url: `${PAD_URL}?from=page` };
    expect(putBackTextFrom(null, sender, EXTENSION_ID, PAD_URL)).toBeNull();
    expect(
      putBackTextFrom({ type: "other", text: "hi" }, sender, EXTENSION_ID, PAD_URL),
    ).toBeNull();
    expect(
      putBackTextFrom({ type: "pen-name:put-back", text: 123 }, sender, EXTENSION_ID, PAD_URL),
    ).toBeNull();
    expect(
      putBackTextFrom(
        { type: "pen-name:put-back", text: "x".repeat(MAX_DRAFT_LENGTH + 1) },
        sender,
        EXTENSION_ID,
        PAD_URL,
      ),
    ).toBeNull();
  });
});

describe("background service worker listeners (PN-1 & PN-3)", () => {
  const originalChrome = globalThis.chrome;

  afterEach(() => {
    vi.restoreAllMocks();
    vi.resetModules();
    if (originalChrome === undefined) {
      Reflect.deleteProperty(globalThis, "chrome");
    } else {
      globalThis.chrome = originalChrome;
    }
  });

  /** Install a minimal chrome stub and dynamically import `src/background.ts`. */
  async function loadBackground(overrides?: {
    removeAll?: () => Promise<void>;
    storageSet?: (items: Record<string, unknown>) => Promise<void>;
    tabsCreate?: (props: chrome.tabs.CreateProperties) => Promise<chrome.tabs.Tab>;
    lastError?: { message: string };
  }) {
    let onInstalledListener: ((details: { reason: string }) => void) | undefined;
    let onMessageListener:
      | ((message: unknown, sender: chrome.runtime.MessageSender) => boolean)
      | undefined;

    const callOrder: string[] = [];
    const removeAll = vi.fn(async () => {
      callOrder.push("removeAll");
      if (overrides?.removeAll) {
        await overrides.removeAll();
      }
    });
    const createMenu = vi.fn(
      (_props: chrome.contextMenus.CreateProperties, callback?: () => void) => {
        callOrder.push("create");
        callback?.();
        return "pen-name-check";
      },
    );
    const storageSet = vi.fn(
      overrides?.storageSet ?? (async (_items: Record<string, unknown>) => undefined),
    );
    const tabsCreate = vi.fn(overrides?.tabsCreate ?? (async () => ({ id: 1 }) as chrome.tabs.Tab));

    const chromeStub = {
      runtime: {
        id: EXTENSION_ID,
        lastError: overrides?.lastError,
        getURL: (path: string) => `chrome-extension://${EXTENSION_ID}/${path}`,
        onInstalled: {
          addListener: (listener: (details: { reason: string }) => void) => {
            onInstalledListener = listener;
          },
        },
        onMessage: {
          addListener: (
            listener: (message: unknown, sender: chrome.runtime.MessageSender) => boolean,
          ) => {
            onMessageListener = listener;
          },
        },
      },
      contextMenus: {
        removeAll,
        create: createMenu,
        onClicked: { addListener: vi.fn() },
      },
      commands: {
        onCommand: { addListener: vi.fn() },
      },
      scripting: {
        executeScript: vi.fn(),
      },
      storage: {
        session: {
          set: storageSet,
        },
      },
      tabs: {
        create: tabsCreate,
      },
    };

    Object.defineProperty(globalThis, "chrome", {
      value: chromeStub,
      configurable: true,
      writable: true,
    });
    vi.resetModules();
    await import("../src/background.ts");

    return {
      callOrder,
      removeAll,
      createMenu,
      storageSet,
      tabsCreate,
      triggerInstalled: (reason: string) => onInstalledListener?.({ reason }),
      triggerMessage: (message: unknown, sender: chrome.runtime.MessageSender) =>
        onMessageListener?.(message, sender),
    };
  }

  it("clears context menus before creating the item on update (PN-3)", async () => {
    const bg = await loadBackground();
    bg.triggerInstalled("update");
    await flushMicrotasks();

    expect(bg.callOrder).toEqual(["removeAll", "create"]);
    expect(bg.createMenu).toHaveBeenCalledWith(
      {
        id: "pen-name-check",
        title: "Check my writing with Pen Name",
        contexts: ["editable"],
      },
      expect.any(Function),
    );
    expect(bg.tabsCreate).not.toHaveBeenCalled();
  });

  it("handles removeAll failure and create lastError cleanly (PN-3)", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const bgFail = await loadBackground({
      removeAll: async () => {
        throw new Error("menu store busy");
      },
    });
    bgFail.triggerInstalled("update");
    await flushMicrotasks();
    expect(bgFail.createMenu).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalled();

    warn.mockClear();
    const bgLastError = await loadBackground({
      lastError: { message: "Cannot create item with duplicate id" },
    });
    bgLastError.triggerInstalled("update");
    await flushMicrotasks();
    expect(bgLastError.createMenu).toHaveBeenCalled();
    expect(warn).toHaveBeenCalled();
  });

  it("rejects untrusted senders and oversized drafts in onMessage (PN-1)", async () => {
    const bg = await loadBackground();
    bg.triggerMessage(
      { type: "pen-name:open-pad", text: "draft" },
      { id: "wrong-extension", tab: { id: 5, index: 1 } as chrome.tabs.Tab, frameId: 0 },
    );
    bg.triggerMessage(
      { type: "pen-name:open-pad", text: "x".repeat(MAX_DRAFT_LENGTH + 1) },
      { id: EXTENSION_ID, tab: { id: 5, index: 1 } as chrome.tabs.Tab, frameId: 0 },
    );
    await flushMicrotasks();

    expect(bg.storageSet).not.toHaveBeenCalled();
    expect(bg.tabsCreate).not.toHaveBeenCalled();
  });

  it("stores a validated draft, opens the pad, and catches storage errors (PN-1)", async () => {
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const bg = await loadBackground({
      storageSet: async () => {
        throw new Error("session quota exceeded");
      },
    });
    bg.triggerMessage(
      { type: "pen-name:open-pad", text: "hello" },
      { id: EXTENSION_ID, tab: { id: 5, index: 1 } as chrome.tabs.Tab, frameId: 2 },
    );
    await flushMicrotasks();

    expect(bg.storageSet).toHaveBeenCalledWith({
      padDraft: { text: "hello", tabId: 5, frameId: 2 },
    });
    expect(bg.tabsCreate).not.toHaveBeenCalled();
    expect(errorLog).toHaveBeenCalled();
  });
});
