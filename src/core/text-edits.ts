/**
 * Small tools the checks share: finding every match of a pattern, keeping a word's capitals when
 * it is replaced, removing a phrase without leaving a stray comma, and applying a set of edits.
 */
import type { TextEdit, TextRange } from "./types.ts";

/** One match of a pattern, with where it is. */
export interface FoundMatch extends TextRange {
  /** The matched text. */
  readonly text: string;
  /** The pattern's capture groups, in order ("" when a group did not take part). */
  readonly groups: readonly string[];
}

/** Every match of a pattern in a text; the pattern must carry the `g` flag. */
export function findAll(text: string, pattern: RegExp): FoundMatch[] {
  if (!pattern.global) {
    throw new Error(`findAll needs a global pattern: ${pattern}`);
  }
  const found: FoundMatch[] = [];
  for (const match of text.matchAll(pattern)) {
    const start = match.index ?? 0;
    if (match[0].length === 0) {
      continue;
    }
    found.push({
      start,
      end: start + match[0].length,
      text: match[0],
      groups: match.slice(1).map((group) => group ?? ""),
    });
  }
  return found;
}

/**
 * A replacement written in the capitals of the word it replaces: all capitals stay all capitals,
 * a leading capital stays a leading capital, anything else is left as the replacement has it.
 */
export function inCapitalsOf(original: string, replacement: string): string {
  if (replacement.length === 0) {
    return replacement;
  }
  const letters = original.replace(/[^\p{L}]/gu, "");
  if (letters.length > 1 && letters === letters.toUpperCase()) {
    return replacement.toUpperCase();
  }
  const first = original.charAt(0);
  if (first !== first.toLowerCase()) {
    return replacement.charAt(0).toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

/** How far back a check looks for what comes before a word: enough for any abbreviation or gap. */
const LOOK_BACK_CHARACTERS = 60;

/** Abbreviations that never end a sentence. */
const MID_SENTENCE_ABBREVIATION =
  /(?:^|[^\p{L}])(?:e\.?g|i\.?e|vs|cf|approx|incl|esp|no|fig|mr|mrs|ms|dr|prof|st)\.$/iu;

/** Abbreviations that may end one: the next word's own capital says so. */
const MAYBE_LAST_ABBREVIATION =
  /(?:^|[^\p{L}])(?:etc|[ap]\.m|inc|ltd|u\.s|u\.k|misc|ext|ave|blvd|rd|ln)\.$/iu;

/** The text just before an index, no further back than a check needs. */
export function justBefore(text: string, index: number): string {
  return text.slice(Math.max(0, index - LOOK_BACK_CHARACTERS), index);
}

/** Whether an index starts a sentence: the text's start, or after ". ", "! ", "? " or a line break. */
export function startsSentence(text: string, index: number): boolean {
  // Spanish opens a question with "¿", before the first word.
  const before = justBefore(text, index).replace(/[¿¡]+$/, "");
  const written = before.trimEnd();
  const gap = before.slice(written.length);
  if (written === "" || gap.includes("\n")) {
    return true;
  }
  if (gap === "" || !/[.!?]["”’)]?$/.test(written)) {
    return false;
  }
  // An ellipsis ("..." or "…") trails off; it does not end the sentence.
  if (/\.\.["”’)]?$/.test(written) || MID_SENTENCE_ABBREVIATION.test(written)) {
    return false;
  }
  const next = text.charAt(index);
  return !MAYBE_LAST_ABBREVIATION.test(written) || next !== next.toLowerCase();
}

/** Whether an index starts an item of a list: after a line's "- ", "* " or "2. ". */
export function startsListItem(text: string, index: number): boolean {
  return /(?:^|\n)[ \t]*(?:[-*•–—]|\d{1,3}[.)])[ \t]+$/.test(justBefore(text, index));
}

/**
 * The edit that takes a word or phrase out of a sentence: the comma or the space beside it goes
 * too, and the next word is capitalised when the phrase began the sentence ("Honestly, it works"
 * becomes "It works"; "it works, honestly." becomes "it works.").
 */
export function removalEdit(text: string, range: TextRange): TextEdit {
  let start = range.start;
  let end = range.end;
  const after = text.slice(end, end + LOOK_BACK_CHARACTERS);
  if (startsSentence(text, start)) {
    end += /^[,;:]?[ \t]*/.exec(after)?.[0].length ?? 0;
    return { start, end, replacement: "", capitaliseNext: true };
  }
  const leading = /[ \t]*,?[ \t]*$/.exec(justBefore(text, start))?.[0] ?? "";
  if (/^,/.test(after) || /^(?:[.!?;:](?:\s|$)|\)|\n|$)/.test(after.replace(/^[ \t]+/, ""))) {
    // A phrase at a clause's end takes the comma or space before it.
    start -= leading.length;
    if (/^,/.test(after) && !/,/.test(leading)) {
      end += 1;
      return { start, end, replacement: "," };
    }
    return { start, end, replacement: "" };
  }
  end += /^[ \t]+/.exec(after)?.[0].length ?? 0;
  return { start, end, replacement: "" };
}

/**
 * Join what was written so far to what follows a fix, tidying only that seam: no doubled space or
 * comma, no space before a mark, no comma left hanging at a line's end. The rest of the draft stays
 * as its writer has it.
 */
function joinAtSeam(left: string, right: string, isEnd: boolean): string {
  const written = left.trimEnd();
  if (written === "" || /\n[ \t]*$/.test(left)) {
    // The fix began a line: nothing of it may be left there, nor a third line break.
    const rest = right.replace(/^[ \t]*(?:[,.!?;:]+(?=\s|$))?[ \t]*/, "");
    if (written === "") {
      return rest.trimStart();
    }
    const breaks = /\n*$/.exec(left)?.[0].length ?? 0;
    const more = /^\n*/.exec(rest)?.[0].length ?? 0;
    return left + rest.slice(Math.max(0, Math.min(more, breaks + more - 2)));
  }
  const inLine = left.replace(/[ \t]+$/, "");
  const next = right.replace(/^[ \t]+/, "");
  if (next === "" ? isEnd : next.startsWith("\n")) {
    return inLine.replace(/,$/, ".") + next;
  }
  if (/^[,.!?](?!\w)/.test(next)) {
    if (/[.!?]$/.test(inLine)) {
      return inLine + next.replace(/^[,.!?]+/, "");
    }
    return inLine.replace(/,$/, "") + next;
  }
  return /[ \t]$/.test(left) ? left + next : left + right;
}

/** Text with its first letter in capitals. */
function capitalised(text: string): string {
  return text.replace(/^[¿¡]*\p{Ll}/u, (start) => start.toUpperCase());
}

/**
 * Apply edits to a text and tidy each seam. Edits that overlap one already taken are skipped, so
 * the result is the same whatever order they come in.
 */
export function applyEdits(text: string, edits: readonly TextEdit[]): string {
  const ordered = [...edits].sort(
    (first, second) => first.start - second.start || first.end - second.end,
  );
  let result = "";
  let copiedUpTo = 0;
  let isSeam = false;
  let capitaliseNext = false;
  /** Add a stretch, joined at the seam the last fix left, if it left one. */
  const add = (stretch: string, isEnd: boolean): void => {
    if (stretch === "" && !isEnd) {
      return;
    }
    const next = capitaliseNext ? capitalised(stretch) : stretch;
    result = isSeam ? joinAtSeam(result, next, isEnd) : result + next;
    isSeam = false;
    capitaliseNext = false;
  };
  for (const edit of ordered) {
    if (edit.start < copiedUpTo) {
      // Two removals that touch (an emoji and the "lol" after it) remove both.
      if (edit.replacement === "" && edit.end > copiedUpTo) {
        copiedUpTo = edit.end;
      }
      continue;
    }
    add(text.slice(copiedUpTo, edit.start), false);
    if (edit.replacement !== "") {
      add(edit.replacement, false);
    }
    isSeam = true;
    capitaliseNext ||= edit.capitaliseNext === true;
    copiedUpTo = edit.end;
  }
  add(text.slice(copiedUpTo), true);
  return result;
}

/**
 * A pattern's source with every lowercase letter in either case. For a pattern that also asks for a
 * capital (`\p{Lu}`), which the `i` flag would take the meaning from.
 */
export function inAnyCase(source: string): string {
  return source.replace(
    /(\\[pP]\{\w+\}|\\.|\(\?[:=!<][=!]?|\[[^\]]*\]|\{[\d,]+\})|(\p{Ll})/gu,
    (all, kept, letter) =>
      kept || letter === "ß" ? all : `[${letter}${(letter as string).toUpperCase()}]`,
  );
}

/** The words of a text, lowercased, with where each is. */
export function wordsOf(text: string): Array<FoundMatch & { readonly lower: string }> {
  return findAll(text, /[\p{L}][\p{L}\p{M}'’]*/gu).map((match) => ({
    ...match,
    lower: match.text.toLowerCase().replace(/’/g, "'"),
  }));
}

/** Escape a string for use inside a regular expression. */
export function escapeForPattern(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
