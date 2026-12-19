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
export const HONESTY_LINE =
  "Fixing these lowers the chance your writing is recognised. It can’t promise anonymity.";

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
  const before = text.slice(start, range.start).replace(/\s+/g, " ");
  const marked = text.slice(range.start, range.end).replace(/\s+/g, " ");
  const after = text.slice(range.end, end).replace(/\s+/g, " ");
  return makeElement(document, "div", { className: "tell-where" }, [
    `${start > 0 ? "…" : ""}${before}`,
    makeElement(document, "mark", { text: marked.trim() ? marked : "⏎" }),
    `${after}${end < text.length ? "…" : ""}`,
  ]);
}

/** One tell's row. */
function tellRow(
  document: Document,
  check: WritingCheck,
  tell: Tell,
  actions: TellsViewActions,
): HTMLElement {
  const label = makeElement(document, "div", { className: "tell-label", text: tell.label });
  if (tell.alsoInUsualWriting && tell.group !== "usual") {
    label.append(
      makeElement(document, "span", { className: "badge", text: "in your usual writing" }),
    );
  }
  const children: Node[] = [
    label,
    makeElement(document, "div", { className: "tell-why", text: tell.why }),
  ];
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
export function meterOf(document: Document, check: WritingCheck): HTMLElement {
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
export function tellsListOf(
  document: Document,
  check: WritingCheck,
  actions: TellsViewActions,
): HTMLElement {
  const container = makeElement(document, "div", { className: "groups" });
  if (check.text.trim().length === 0) {
    container.append(
      makeElement(document, "p", { className: "empty", text: "Write something, then check it." }),
    );
    return container;
  }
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
    const tells = check.tells.filter((tell) => tell.group === group);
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
          tells.map((tell) => tellRow(document, check, tell, actions)),
        ),
      ]),
    );
  }
  return container;
}
