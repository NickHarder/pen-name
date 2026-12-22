/**
 * The pictures' post with its tells marked and as "Fix all" writes it, both from the extension's
 * own checks, for the store images and the promo videos.
 */
import { checkWriting, fixAll } from "../src/core/check-writing.ts";
import type { TextRange } from "../src/core/types.ts";
import { DEMO_POST } from "./promo-shots.ts";

/** A post as the pictures show it: its text, its tells, and what "Fix all" makes of it. */
export interface CheckedPost {
  readonly text: string;
  /** Where its tells are, the formats aside, overlaps merged. */
  readonly tellRanges: readonly TextRange[];
  /** The post as the extension's "Fix all" writes it. */
  readonly fixed: string;
}

/** Check a post with the extension's own checks. */
export function checkedPost(text: string): CheckedPost {
  const check = checkWriting(text);
  const ranges = check.tells
    .filter((tell) => tell.group !== "formats")
    .flatMap((tell) => tell.ranges)
    .map((range) => {
      // A range can take the spaces or line breaks beside a tell; light the words only.
      const written = text.slice(range.start, range.end);
      const leading = written.length - written.trimStart().length;
      const trailing = written.length - written.trimEnd().length;
      return { start: range.start + leading, end: range.end - trailing };
    })
    .filter((range) => range.end > range.start)
    .sort((first, second) => first.start - second.start);
  const tellRanges: TextRange[] = [];
  for (const range of ranges) {
    const last = tellRanges.at(-1);
    if (last && range.start <= last.end) {
      tellRanges[tellRanges.length - 1] = {
        start: last.start,
        end: Math.max(last.end, range.end),
      };
    } else {
      tellRanges.push(range);
    }
  }
  return { text, tellRanges, fixed: fixAll(check) };
}

/** The store pictures' post. */
export const STORE_POST = checkedPost(DEMO_POST);

/** Text made safe for HTML, line breaks kept. */
export function htmlOf(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\n/g, "<br>");
}

/** The post with each tell marked, the marks carrying ring ids under a prefix. */
export function markedPostHtml(prefix: string, post: CheckedPost): string {
  let html = "";
  let copiedUpTo = 0;
  post.tellRanges.forEach((range, rangeIndex) => {
    html += htmlOf(post.text.slice(copiedUpTo, range.start));
    // A mark spanning lines (the sign-off) is lit line by line.
    const lines = post.text.slice(range.start, range.end).split("\n");
    html += lines
      .map(
        (line) =>
          `<span class="mark"><span class="mark-glow ring-${prefix}-${rangeIndex}"></span>${htmlOf(line)}</span>`,
      )
      .join("<br>");
    copiedUpTo = range.end;
  });
  return html + htmlOf(post.text.slice(copiedUpTo));
}

/** The marks' look: a light teal wash over an underline in the accent. */
export function markStyle(accentColor: string): string {
  return `.mark { position: relative; display: inline-block; padding: 0 2px; line-height: 1.25; }
  .mark-glow { position: absolute; inset: 0; z-index: -1; background: rgba(134, 208, 219, .55); border-bottom: 4px solid ${accentColor}; border-radius: 5px; }`;
}
