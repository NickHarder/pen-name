/**
 * The tells of a draft, drawn as DOM: the meter, the honesty line, then each group with its
 * tells, where each shows in the draft and a fix button. Used by the panel on a page and by the
 * writing pad. Built with `makeElement`, never HTML strings.
 */
import { GIVEAWAY_LABELS, type WritingCheck } from "../core/check-writing.ts";
import { TELL_GROUP_LABELS, TELL_GROUPS, type Tell, type TextRange } from "../core/types.ts";
import { makeElement } from "./dom.ts";

/** What the view does when a fix is pressed. */
export interface TellsViewActions {
  /** Make one tell's fix. */
  readonly onFix: (tell: Tell) => void;
}

/** The line every view carries: what Pen Name can and cannot do. */
const HONESTY_LINE =
  "Fixing these lowers the chance your writing is recognised. It can’t promise anonymity.";

/** The line in place of the tells when a post is over the longest checked. */
const TOO_LONG_LINE = "This is too long to check at once. Check it in parts in the writing pad.";

/** How many characters of the draft are shown on each side of a tell. */
const CONTEXT_CHARACTERS = 24;

/** How many places a tell shows are listed. */
const MOST_PLACES_SHOWN = 2;

/** The meter's fill for each level, as a share of the bar. */
const METER_FILL: Readonly<Record<WritingCheck["level"], number>> = {
  none: 0.04,
  few: 0.3,
  some: 0.62,
  many: 0.95,
};

/** One place a tell shows, with a little of the draft around it and the tell marked. */
function placeOf(document: Document, text: string, range: TextRange): HTMLElement {
  const start = Math.max(0, range.start - CONTEXT_CHARACTERS);
  const end = Math.min(text.length, range.end + CONTEXT_CHARACTERS);
  // Whole words only: a word cut short at either end is left out.
  const before = text
    .slice(start, range.start)
    .replace(start > 0 && /\S/.test(text.charAt(start - 1)) ? /^\S+(?=\s)/ : /^/, "")
    .replace(/\s+/g, " ");
  const after = text
    .slice(range.end, end)
    .replace(end < text.length && /\S/.test(text.charAt(end)) ? /\s\S+$/ : /$/, "")
    .replace(/\s+/g, " ");
  const written = text.slice(range.start, range.end);
  const marked = written.trim() ? written.replace(/\s+/g, " ") : written.replace(/\n+/g, "⏎");
  return makeElement(document, "div", { className: "tell-where" }, [
    `${start > 0 ? "…" : ""}${start > 0 ? before.trimStart() : before}`,
    makeElement(document, "mark", { text: marked }),
    end < text.length ? `${after.replace(/[\s.…]+$/, "")}…` : after,
  ]);
}

/** One tell's row. */
function tellRow(
  document: Document,
  check: WritingCheck,
  tell: Tell,
  saysWhy: boolean,
  actions: TellsViewActions,
): HTMLElement {
  const label = makeElement(document, "div", { className: "tell-label", text: tell.label });
  if (tell.alsoInUsualWriting && tell.group !== "usual") {
    label.append(
      makeElement(document, "span", { className: "badge", text: "in your usual writing" }),
    );
  }
  const children: Node[] = [label];
  if (saysWhy) {
    children.push(makeElement(document, "div", { className: "tell-why", text: tell.why }));
  }
  if (tell.group !== "greetings") {
    for (const range of tell.ranges.slice(0, MOST_PLACES_SHOWN)) {
      children.push(placeOf(document, check.text, range));
    }
  }
  if (tell.edits.length > 0) {
    children.push(
      makeElement(document, "button", {
        className: "fix",
        text: tell.fixLabel,
        // Out of context "Take it out" says nothing; the label says what it takes out.
        attributes: { type: "button", "aria-label": `${tell.fixLabel}: ${tell.label}` },
        onClick: () => actions.onFix(tell),
      }),
    );
  }
  return makeElement(document, "li", { className: "tell" }, children);
}

/** The meter: the level, how many tells, and a bar. */
function meterOf(document: Document, check: WritingCheck): HTMLElement {
  const fill = makeElement(document, "div", { className: "meter-fill" });
  fill.style.width = `${Math.round(METER_FILL[check.level] * 100)}%`;
  const count = check.tells.length;
  const shared = check.tells.filter((tell) => tell.alsoInUsualWriting).length;
  const countText =
    count === 0
      ? `${check.wordCount} words checked`
      : `${count} ${count === 1 ? "tell" : "tells"}${shared > 0 ? `, ${shared} also in your usual writing` : ""}`;
  return makeElement(document, "div", { className: "meter" }, [
    makeElement(document, "div", { className: "meter-row" }, [
      makeElement(document, "span", {
        className: "meter-level",
        text: GIVEAWAY_LABELS[check.level],
      }),
      makeElement(document, "span", { className: "meter-count", text: countText }),
    ]),
    makeElement(
      document,
      "div",
      { className: "meter-bar", attributes: { "aria-hidden": "true" } },
      [fill],
    ),
  ]);
}

/** Every group's tells, in order, or a line saying there are none. */
function tellsListOf(
  document: Document,
  check: WritingCheck,
  actions: TellsViewActions,
): HTMLElement {
  const container = makeElement(document, "div", { className: "list" });
  if (check.tells.length === 0) {
    container.append(
      makeElement(document, "p", {
        className: "empty",
        text: "No habits or details stand out. Read it once more as a stranger would.",
      }),
    );
    return container;
  }
  for (const group of TELL_GROUPS) {
    const tells = check.tells
      .filter((tell) => tell.group === group)
      .sort((first, second) => (first.ranges[0]?.start ?? 0) - (second.ranges[0]?.start ?? 0));
    if (tells.length === 0) {
      continue;
    }
    container.append(
      makeElement(document, "section", { className: "group" }, [
        makeElement(document, "h2", { className: "group-name", text: TELL_GROUP_LABELS[group] }),
        makeElement(
          document,
          "ul",
          { className: "tells" },
          tells.map((tell, index) =>
            // The same reason is said once, on the first tell it holds for.
            tellRow(document, check, tell, tells[index - 1]?.why !== tell.why, actions),
          ),
        ),
      ]),
    );
  }
  return container;
}

/** What the panel says of a language Pen Name has no word lists for. */
const OTHER_LANGUAGE_LINE =
  "Pen Name doesn’t know this language’s words. It checks names, numbers, punctuation, emoji and money.";

/** What a check found, to show in a container: the meter, the honesty line and the tells. */
export function reportOf(
  document: Document,
  check: WritingCheck,
  actions: TellsViewActions,
): HTMLElement[] {
  if (check.text.trim() === "") {
    return [
      makeElement(document, "p", {
        className: "empty",
        text: "Nothing written yet. It checks as you type.",
      }),
    ];
  }
  if (check.isTooLong) {
    return [makeElement(document, "p", { className: "empty", text: TOO_LONG_LINE })];
  }
  return [
    meterOf(document, check),
    makeElement(document, "p", { className: "honesty", text: HONESTY_LINE }),
    ...(check.language === "other"
      ? [makeElement(document, "p", { className: "honesty", text: OTHER_LANGUAGE_LINE })]
      : []),
    tellsListOf(document, check, actions),
  ];
}

/** How many of a check's tells have a fix. */
export function fixableCount(check: WritingCheck): number {
  return check.tells.filter((tell) => tell.edits.length > 0).length;
}

/** The words on the button that makes every fix. */
export function fixAllLabel(check: WritingCheck): string {
  const count = fixableCount(check);
  return count > 1 ? `Fix all ${count}` : "Fix all";
}

/** What a screen reader hears after a check. */
export function spokenCount(check: WritingCheck): string {
  const count = check.tells.length;
  if (check.text.trim() === "") {
    return "Nothing written yet.";
  }
  if (check.isTooLong) {
    return TOO_LONG_LINE;
  }
  return count === 0 ? "Nothing stands out." : `${count} ${count === 1 ? "tell" : "tells"}.`;
}

/** Which fix button has the keyboard focus: its place in the list, or null when none has. */
export function focusedFixIn(container: ParentNode, focused: Element | null): number | null {
  const place = [...container.querySelectorAll(".fix")].indexOf(focused as Element);
  return place === -1 ? null : place;
}

/** Focus the fix that took a made one's place in the list. Returns whether there is one. */
export function focusFixNear(container: ParentNode, place: number): boolean {
  const fixes = [...container.querySelectorAll<HTMLButtonElement>(".fix")];
  const next = fixes[Math.min(place, fixes.length - 1)];
  next?.focus();
  return next !== undefined;
}
