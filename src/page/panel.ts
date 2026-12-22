/**
 * The panel Pen Name opens on a page when asked (toolbar, right-click or shortcut): fixed at the
 * bottom right, in a closed shadow root so the page's styles can't reach it and the page's
 * scripts can't read it. It shows the tells of the box the person is writing in, fixes them in
 * the box, and checks again as the person types.
 */
import { checkWriting, fixAll, fixTell, type WritingCheck } from "../core/check-writing.ts";
import type { CheckOptions } from "../core/types.ts";
import {
  type Composer,
  composerText,
  insertIntoComposer,
  selectWholeComposer,
} from "./composer.ts";
import { makeElement, makeIcon } from "./dom.ts";
import { TELLS_STYLESHEET } from "./tells-style.ts";
import { HONESTY_LINE, meterOf, tellsListOf } from "./tells-view.ts";

/** The panel's own layout, beside the tells list's. */
const PANEL_STYLESHEET = `
:host { all: initial; }
.panel {
  position: fixed; z-index: 2147483647; right: 16px; bottom: 16px;
  width: min(400px, calc(100vw - 32px)); max-height: min(78vh, 640px);
  display: flex; flex-direction: column; background: var(--ground);
  border: 1px solid var(--hairline); border-radius: 12px;
  box-shadow: 0 12px 40px rgba(20, 26, 40, 0.28);
}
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

/** Replace a box's whole text through its editor, as if the person had typed it. */
export function replaceComposerText(composer: Composer, text: string): void {
  if (composerText(composer) === text) {
    return;
  }
  selectWholeComposer(composer);
  insertIntoComposer(composer, text);
}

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
  private readonly onInput = (): void => {
    clearTimeout(this.recheckTimer);
    this.recheckTimer = setTimeout(() => this.refresh(), RECHECK_DELAY_MS);
  };
  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === "Escape" && this.isOpen()) {
      this.close();
    }
  };

  constructor(
    private readonly document: Document,
    private options: PanelOptions,
  ) {
    this.host = makeElement(document, "div", { attributes: { "data-pen-name": "" } });
    this.root = this.host.attachShadow({ mode: "closed" });
    const style = makeElement(document, "style", { text: TELLS_STYLESHEET + PANEL_STYLESHEET });
    this.body = makeElement(document, "div", { className: "body" });
    this.actions = makeElement(document, "div", { className: "actions" });
    // One live region that stays, so a screen reader hears the new count, not the whole panel.
    this.announcer = makeElement(document, "div", {
      className: "visually-hidden",
      attributes: { role: "status", "aria-live": "polite" },
    });
    const keysHelp = makeElement(document, "p", {
      className: "visually-hidden",
      text: "Press the Pen Name shortcut again to move between this panel and your post. Escape closes it.",
      attributes: { id: "pen-name-keys" },
    });
    const panel = makeElement(
      document,
      "div",
      {
        className: "pen-name panel",
        attributes: {
          role: "dialog",
          "aria-label": "Pen Name",
          "aria-describedby": "pen-name-keys",
        },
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
        keysHelp,
        this.announcer,
        this.body,
        this.actions,
      ],
    );
    this.panel = panel;
    this.root.append(style, panel);
  }

  /** Whether the keyboard focus is in the panel. */
  hasFocus(): boolean {
    return this.isOpen() && this.document.activeElement === this.host;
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
    if (!this.isOpen()) {
      this.document.documentElement.append(this.host);
      this.document.addEventListener("keydown", this.onKeyDown, true);
    }
    composer?.addEventListener("input", this.onInput);
    this.refresh();
  }

  /** Take the panel off the page. */
  close(): void {
    this.detach();
    this.host.remove();
    this.document.removeEventListener("keydown", this.onKeyDown, true);
    this.composer?.focus({ preventScroll: true });
  }

  /** Put new text in the box (the writing pad's "Put back"), then check it again. */
  putBack(text: string): boolean {
    if (!this.composer?.isConnected) {
      return false;
    }
    replaceComposerText(this.composer, text);
    this.refresh();
    return true;
  }

  /** Stop listening to the box. */
  private detach(): void {
    clearTimeout(this.recheckTimer);
    this.composer?.removeEventListener("input", this.onInput);
  }

  /** Make a fix in the box, then check again. */
  private apply(text: string): void {
    if (!this.composer) {
      return;
    }
    replaceComposerText(this.composer, text);
    this.refresh();
  }

  /** Read the box, check it, and draw the tells. */
  private refresh(): void {
    const document = this.document;
    this.body.replaceChildren();
    this.actions.replaceChildren();
    if (!this.composer?.isConnected) {
      this.body.append(
        makeElement(document, "p", {
          className: "empty",
          text: "Click in the box you’re writing in, then open Pen Name again.",
        }),
      );
      return;
    }
    const check = checkWriting(composerText(this.composer), this.options.checkOptions);
    this.check = check;
    const count = check.tells.length;
    this.announcer.textContent =
      count === 0
        ? "Pen Name: nothing stands out."
        : `Pen Name: ${count} ${count === 1 ? "tell" : "tells"}.`;
    this.body.append(
      meterOf(document, check),
      makeElement(document, "p", { className: "honesty", text: HONESTY_LINE }),
      tellsListOf(document, check, { onFix: (tell) => this.apply(fixTell(check.text, tell)) }),
    );
    const fixable = check.tells.filter((tell) => tell.edits.length > 0).length;
    this.actions.append(
      makeElement(document, "button", {
        className: "primary",
        text: fixable > 1 ? `Fix all ${fixable}` : "Fix all",
        attributes: { type: "button", ...(fixable === 0 ? { disabled: "" } : {}) },
        onClick: () => this.check && this.apply(fixAll(this.check)),
      }),
    );
    if (!this.options.offerRewrite) {
      return;
    }
    this.actions.append(
      makeElement(document, "button", {
        className: "secondary",
        text: "Rewrite in a plain voice…",
        attributes: {
          type: "button",
          title: "Opens the writing pad, which rewrites on your computer",
          ...(check.text.trim() ? {} : { disabled: "" }),
        },
        onClick: () => this.check && this.options.openPad(this.check.text),
      }),
    );
  }
}
