/**
 * The panel Pen Name opens on a page when asked (toolbar, right-click or shortcut): fixed at the
 * bottom right, in a closed shadow root so the page's styles can't reach it and the page's
 * scripts can't read it. It shows the tells of the box the person is writing in, fixes them in
 * the box, and checks again as the person types.
 */
import { checkWriting, fixAll, fixTell, type WritingCheck } from "../core/check-writing.ts";
import type { CheckOptions } from "../core/types.ts";
import { type Composer, composerText, writeComposer } from "./composer.ts";
import { makeElement, makeIcon } from "./dom.ts";
import { TELLS_STYLESHEET } from "./tells-style.ts";
import { HONESTY_LINE, meterOf, tellsListOf } from "./tells-view.ts";

/** The panel's own layout, beside the tells list's. */
const PANEL_STYLESHEET = `
/* Important inside a shadow root beats important on the page, so no page style reaches in. */
:host { all: initial !important; }
.panel {
  position: fixed; z-index: 2147483647; right: 16px; bottom: 16px; box-sizing: border-box;
  width: min(400px, calc(100vw - 32px)); max-height: min(78vh, 640px);
  display: flex; flex-direction: column; background: var(--ground);
  border: 1px solid var(--hairline); border-radius: 12px;
  box-shadow: 0 12px 40px rgba(20, 26, 40, 0.28);
}
.panel.on-left { right: auto; left: 16px; }
.brand { display: flex; align-items: center; gap: 8px; padding: 10px 14px; border-bottom: 1px solid var(--hairline); }
.brand strong { font-size: 14px; }
.close {
  margin-left: auto; border: 0; background: transparent; color: var(--muted);
  font-size: 18px; line-height: 1; padding: 2px 6px; border-radius: 6px;
}
.body { overflow: auto; padding: 10px 14px; display: grid; gap: 10px; }
.visually-hidden {
  position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap;
}
.close { min-width: 28px; min-height: 28px; }
.actions { display: flex; flex-wrap: wrap; gap: 8px; padding: 10px 14px 12px; border-top: 1px solid var(--hairline); }
`;

/** What the panel needs from the content script. */
export interface PanelOptions {
  /** The settings' check options. */
  readonly checkOptions: CheckOptions;
  /** Open the writing pad with this text, for the plain-voice rewrite. */
  readonly openPad: (text: string) => void;
  /** Whether to offer the rewrite: false once Chrome is known to have no model. */
  readonly offerRewrite: boolean;
}

/** How long after the last keystroke the panel checks again, in milliseconds. */
const RECHECK_DELAY_MS = 350;

/** How often an open panel looks for changes that come with no keystroke: a cleared box, say. */
const WATCH_EVERY_MS = 1000;

/** The panel's events the page never hears, so its shortcuts and "click outside" leave us alone. */
const KEPT_EVENTS = [
  "click",
  "mousedown",
  "mouseup",
  "pointerdown",
  "pointerup",
  "touchstart",
  "wheel",
  "keydown",
  "keyup",
  "keypress",
  "focusin",
  "focusout",
] as const;

/** How much of one box covers another, in square pixels. */
function overlapOf(first: DOMRect, second: DOMRect): number {
  const width = Math.min(first.right, second.right) - Math.max(first.left, second.left);
  const height = Math.min(first.bottom, second.bottom) - Math.max(first.top, second.top);
  return Math.max(0, width) * Math.max(0, height);
}

/** The one open panel on this page. */
export class Panel {
  private readonly host: HTMLElement;
  private readonly root: ShadowRoot;
  private readonly body: HTMLElement;
  private readonly actions: HTMLElement;
  private readonly announcer: HTMLElement;
  private readonly panel: HTMLElement;
  private composer: Composer | null = null;
  private check: WritingCheck | null = null;
  private recheckTimer: ReturnType<typeof setTimeout> | undefined;
  private watchTimer: ReturnType<typeof setInterval> | undefined;
  private isWriting = false;
  /** The post before each fix made since the person last typed, for Undo. */
  private readonly beforeFixes: string[] = [];
  private readonly onInput = (): void => {
    if (this.isWriting) {
      return;
    }
    clearTimeout(this.recheckTimer);
    this.recheckTimer = setTimeout(() => this.recheckIfChanged(), RECHECK_DELAY_MS);
  };
  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === "Escape" && this.isOpen() && !event.isComposing) {
      // Esc is for the panel now, not for the page's own box, which may drop the post.
      event.preventDefault();
      event.stopImmediatePropagation();
      this.close();
    }
  };

  constructor(
    private readonly document: Document,
    private options: PanelOptions,
  ) {
    // No name or mark on it: a page has no business knowing that Pen Name is in use.
    this.host = makeElement(document, "div");
    this.root = this.host.attachShadow({ mode: "closed" });
    const style = new CSSStyleSheet();
    style.replaceSync(TELLS_STYLESHEET + PANEL_STYLESHEET);
    this.root.adoptedStyleSheets = [style];
    for (const type of KEPT_EVENTS) {
      this.host.addEventListener(type, (event) => event.stopPropagation());
    }
    this.body = makeElement(document, "div", { className: "body" });
    this.actions = makeElement(document, "div", { className: "actions" });
    // One live region that stays, so a screen reader hears the new count, not the whole panel.
    this.announcer = makeElement(document, "div", {
      className: "visually-hidden",
      attributes: { role: "status", "aria-live": "polite" },
    });
    this.panel = makeElement(
      document,
      "div",
      {
        className: "pen-name panel",
        attributes: { role: "dialog", "aria-label": "Pen Name", "aria-describedby": "keys" },
      },
      [
        makeElement(document, "div", { className: "brand" }, [
          makeIcon(document, 20),
          makeElement(document, "strong", { text: "Pen Name" }),
          makeElement(document, "button", {
            className: "close",
            text: "×",
            attributes: { type: "button", "aria-label": "Close", title: "Close (Esc)" },
            onClick: () => this.close(),
          }),
        ]),
        makeElement(document, "p", {
          className: "visually-hidden",
          text: "Press the Pen Name shortcut again to move between this panel and your post. Escape closes it.",
          attributes: { id: "keys" },
        }),
        this.announcer,
        this.body,
        this.actions,
      ],
    );
    this.root.append(this.panel);
  }

  /** Whether the keyboard focus is in the panel. */
  hasFocus(): boolean {
    return this.isOpen() && this.root.activeElement !== null;
  }

  /** The box the panel checks, if it is still on the page. */
  currentComposer(): Composer | null {
    return this.composer?.isConnected ? this.composer : null;
  }

  /** Move the keyboard focus into the panel, to its first button. */
  focusPanel(): void {
    // "Fix all" first, else the first fix, else Close; `querySelector` with a list would take
    // whichever comes first on the page.
    const target =
      this.panel.querySelector<HTMLButtonElement>(".actions .primary:not([disabled])") ??
      this.panel.querySelector<HTMLButtonElement>(".fix") ??
      this.panel.querySelector<HTMLButtonElement>(".close");
    target?.focus();
  }

  /** Move the keyboard focus back to the box. */
  focusComposer(): void {
    this.composer?.focus({ preventScroll: true });
  }

  /** Whether the panel is on the page. */
  isOpen(): boolean {
    return this.host.isConnected;
  }

  /** Open the panel on a box, or with a line asking for one when there is none. */
  open(composer: Composer | null, options: PanelOptions = this.options): void {
    this.detach();
    this.options = options;
    this.composer = composer;
    this.beforeFixes.length = 0;
    this.show();
    composer?.addEventListener("input", this.onInput);
    this.watchTimer = setInterval(() => this.recheckIfChanged(), WATCH_EVERY_MS);
    this.refresh();
    this.moveClearOfTheBox();
  }

  /** Take the panel off the page. */
  close(): void {
    this.detach();
    this.host.remove();
    this.focusComposer();
  }

  /** Put new text in the box (the writing pad's "Put back"), then check it again. */
  async putBack(text: string): Promise<boolean> {
    return this.composer?.isConnected ? this.write(text) : false;
  }

  /**
   * Put the panel on the page, above everything: in the browser's top layer, and inside the
   * page's own open dialog when the box is in one, since such a dialog blocks all outside it.
   */
  private show(): void {
    const dialog = this.composer?.closest("dialog:modal");
    const parent = dialog?.ownerDocument === this.document ? dialog : this.document.documentElement;
    if (this.host.parentNode !== parent) {
      parent.append(this.host);
    }
    this.host.popover = "manual";
    if (!this.host.matches(":popover-open")) {
      this.host.showPopover();
    }
    for (const view of new Set([this.document.defaultView, this.composerWindow()])) {
      view?.addEventListener("keydown", this.onKeyDown, true);
    }
  }

  /** The window the box is in: a frame's, for an editor in a frame. */
  private composerWindow(): Window | null {
    return this.composer?.ownerDocument.defaultView ?? null;
  }

  /** Stand at the left when the panel would cover more of the box at the right. */
  private moveClearOfTheBox(): void {
    this.panel.classList.remove("on-left");
    if (!this.composer || this.composer.ownerDocument !== this.document) {
      return;
    }
    const box = this.composer.getBoundingClientRect();
    const atRight = overlapOf(this.panel.getBoundingClientRect(), box);
    this.panel.classList.add("on-left");
    const atLeft = overlapOf(this.panel.getBoundingClientRect(), box);
    this.panel.classList.toggle("on-left", atLeft < atRight);
  }

  /** Stop listening to the box and the keyboard. */
  private detach(): void {
    clearTimeout(this.recheckTimer);
    clearInterval(this.watchTimer);
    this.composer?.removeEventListener("input", this.onInput);
    for (const view of new Set([this.document.defaultView, this.composerWindow()])) {
      view?.removeEventListener("keydown", this.onKeyDown, true);
    }
  }

  /** Check again if the box was changed or taken away. */
  private recheckIfChanged(): void {
    if (!this.isOpen()) {
      this.detach();
      return;
    }
    if (this.isWriting || (!this.composer?.isConnected && this.check === null)) {
      return;
    }
    if (!this.composer?.isConnected || composerText(this.composer) !== this.check?.text) {
      this.beforeFixes.length = 0;
      this.refresh();
    }
  }

  /** Change the box's text, then check it again. */
  private async write(text: string): Promise<boolean> {
    if (!this.composer || this.isWriting) {
      return false;
    }
    const focusedAt = this.focusedFix();
    this.isWriting = true;
    try {
      return await writeComposer(this.composer, text);
    } finally {
      this.isWriting = false;
      this.refresh();
      this.focusNearFix(focusedAt);
    }
  }

  /** Make a fix, remembering the post as it was. */
  private async apply(text: string): Promise<void> {
    if (!this.check || this.isWriting) {
      return;
    }
    this.beforeFixes.push(this.check.text);
    if (!(await this.write(text))) {
      this.body.prepend(
        makeElement(this.document, "p", {
          className: "problem",
          text: "This box didn’t take the change. Select the words and type over them.",
          attributes: { role: "alert" },
        }),
      );
    }
  }

  /** Put the post back as it was before the last fix. */
  private async undo(): Promise<void> {
    const before = this.beforeFixes.pop();
    if (before !== undefined) {
      await this.write(before);
    }
  }

  /** Which fix button has the keyboard focus: its place in the list, or null when none has. */
  private focusedFix(): number | null {
    const focused = this.root.activeElement;
    const place = [...this.panel.querySelectorAll(".fix")].indexOf(focused as Element);
    return place === -1 ? null : place;
  }

  /** After a fix made from the keyboard, go on to the next fix; when none is left, to the box. */
  private focusNearFix(place: number | null): void {
    if (place === null) {
      return;
    }
    const fixes = [...this.panel.querySelectorAll<HTMLButtonElement>(".fix")];
    const next = fixes[Math.min(place, fixes.length - 1)];
    if (next) {
      next.focus();
    } else {
      this.focusComposer();
    }
  }

  /** Say something to a screen reader, once the live region is on the page to be heard. */
  private announce(words: string): void {
    setTimeout(() => {
      this.announcer.textContent = words;
    }, 100);
  }

  /** Read the box, check it, and draw the tells, the list where it was scrolled to. */
  private refresh(): void {
    const scrolledTo = this.body.scrollTop;
    this.actions.replaceChildren();
    if (!this.composer?.isConnected) {
      this.check = null;
      this.showNoBox();
      return;
    }
    const check = checkWriting(composerText(this.composer), this.options.checkOptions);
    this.check = check;
    const count = check.tells.length;
    this.announce(
      count === 0
        ? "Pen Name: nothing stands out."
        : `Pen Name: ${count} ${count === 1 ? "tell" : "tells"}.`,
    );
    this.body.replaceChildren(
      meterOf(this.document, check),
      makeElement(this.document, "p", { className: "honesty", text: HONESTY_LINE }),
      tellsListOf(this.document, check, {
        onFix: (tell) => void this.apply(fixTell(check.text, tell)),
      }),
    );
    this.body.scrollTop = scrolledTo;
    this.showActions(check);
  }

  /** Ask for a box, and offer the pad for one that can't be read. */
  private showNoBox(): void {
    const text = "Click in the box you’re writing in, then open Pen Name again.";
    this.announce(text);
    this.body.replaceChildren(
      makeElement(this.document, "p", { className: "empty", text }),
      makeElement(this.document, "p", {
        className: "empty",
        text: "If it doesn’t see your box, paste your post in the writing pad.",
      }),
    );
    this.addAction("secondary", "Open the writing pad", () => this.options.openPad(""));
  }

  /** Draw the buttons under the list. */
  private showActions(check: WritingCheck): void {
    const fixable = check.tells.filter((tell) => tell.edits.length > 0).length;
    if (fixable > 0) {
      this.addAction("primary", fixable > 1 ? `Fix all ${fixable}` : "Fix all", () => {
        void this.apply(fixAll(check));
      });
    }
    if (this.beforeFixes.length > 0) {
      this.addAction("secondary", "Undo", () => void this.undo());
    }
    if (this.options.offerRewrite && check.text.trim()) {
      this.addAction("secondary", "Rewrite in a plain voice…", () =>
        this.options.openPad(check.text),
      ).title = "Opens the writing pad, which rewrites on your computer";
    }
    if (fixable === 0) {
      this.addAction("secondary", "Done", () => this.close());
    }
  }

  /** Add a button under the list. */
  private addAction(className: string, text: string, onClick: () => void): HTMLButtonElement {
    const button = makeElement(this.document, "button", {
      className,
      text,
      attributes: { type: "button" },
      onClick,
    });
    this.actions.append(button);
    return button;
  }
}
