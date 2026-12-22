/**
 * Runs in a page only when the person asks (the toolbar button, the right-click item or the
 * shortcut inject it through `activeTab`), never on its own. It finds the box the person is
 * writing in and opens the panel on it. Injected again on the same page, it reopens the panel.
 */
import { type Composer, composerOf, composerText, EDITABLE_SELECTOR } from "./page/composer.ts";
import { Panel, type PanelOptions } from "./page/panel.ts";
import { loadSettings } from "./settings.ts";

/** A message from the writing pad: put this text back in the box. */
interface PutBackMessage {
  readonly type: "pen-name:put-back";
  readonly text: string;
}

/** What the script leaves on the isolated world's global, so a second injection reuses it. */
interface PenNameGlobal {
  penNameOpen?: () => void;
}

/**
 * The focused element, looking inside open shadow roots (Reddit's composer is in one) and frames of
 * the same site (older forum editors are in one).
 */
function deepActiveElement(document: Document): Element | null {
  let active: Element | null = document.activeElement;
  for (;;) {
    const inside: Element | null | undefined =
      active?.shadowRoot?.activeElement ??
      (active?.tagName === "IFRAME"
        ? (active as HTMLIFrameElement).contentDocument?.activeElement
        : null);
    if (!inside) {
      return active;
    }
    active = inside;
  }
}

/** Whether an element shows on screen with some size. */
function isShown(element: Element): boolean {
  const box = element.getBoundingClientRect();
  return box.width > 40 && box.height > 16 && getComputedStyle(element).visibility !== "hidden";
}

/** The box to check: the focused one, else the biggest one on screen with text in it. */
function findComposer(document: Document): Composer | null {
  const focused = composerOf(deepActiveElement(document));
  // An empty one-line field with the focus is a search or a title; the post may be elsewhere.
  if (focused && !(focused.tagName === "INPUT" && isEmpty(focused))) {
    return focused;
  }
  const area = (element: Element): number => {
    const box = element.getBoundingClientRect();
    return box.width * box.height;
  };
  const [biggest] = [...document.querySelectorAll<HTMLElement>(`textarea, ${EDITABLE_SELECTOR}`)]
    .filter((element) => composerOf(element) === element && isShown(element) && !isEmpty(element))
    .sort((first, second) => area(second) - area(first));
  return biggest ?? focused;
}

/** Whether a box has no text. */
function isEmpty(composer: Composer): boolean {
  return composerText(composer).trim() === "";
}

/** The panel's options from the stored settings, read again at each open. */
async function panelOptions(): Promise<PanelOptions> {
  const settings = await loadSettings();
  const stored = await chrome.storage.local.get("modelAvailability");
  return {
    checkOptions: {
      spelling: settings.spelling,
      usualWriting: settings.usualWriting,
      groupsTurnedOff: new Set(settings.groupsTurnedOff),
    },
    offerRewrite: stored.modelAvailability !== "unavailable",
    openPad: (text) => {
      void chrome.runtime.sendMessage({ type: "pen-name:open-pad", text });
    },
  };
}

/** Start: make the panel and open it, and listen for the writing pad. */
async function start(): Promise<void> {
  const panel = new Panel(document, await panelOptions());
  const open = (): void => {
    // Asked again while open: move between the panel and the box, so the panel can be reached
    // from the keyboard without leaving the post for long.
    const focusedComposer = composerOf(deepActiveElement(document));
    const current = panel.currentComposer();
    if (panel.isOpen() && current && (focusedComposer === null || focusedComposer === current)) {
      if (panel.hasFocus()) {
        panel.focusComposer();
      } else {
        panel.focusPanel();
      }
      return;
    }
    const composer = findComposer(document);
    panelOptions()
      .then((options) => panel.open(composer, options))
      .catch((error: unknown) => console.error("Pen Name could not open:", error));
  };
  (globalThis as PenNameGlobal).penNameOpen = open;
  chrome.runtime.onMessage.addListener((message: PutBackMessage, _sender, sendResponse) => {
    if (message?.type === "pen-name:put-back" && typeof message.text === "string") {
      panel
        .putBack(message.text)
        .then((done) => sendResponse({ done }))
        .catch(() => sendResponse({ done: false }));
      return true;
    }
    return false;
  });
  open();
}

const penNameGlobal = globalThis as PenNameGlobal;
if (penNameGlobal.penNameOpen) {
  penNameGlobal.penNameOpen();
} else {
  penNameGlobal.penNameOpen = () => undefined;
  start().catch((error: unknown) => console.error("Pen Name could not start:", error));
}
