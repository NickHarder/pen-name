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

/** Whether an index starts a sentence: the text's start, or after ". ", "! ", "? " or a line break. */
export function startsSentence(text: string, index: number): boolean {
  const before = text.slice(0, index);
  // An ellipsis ("..." or "…") trails off; it does not end the sentence.
  return /(?:^|(?:(?<!\.)\.|[!?])["”’)]?\s+|\n\s*)$/.test(before);
}

/**
 * The edit that takes a word or phrase out of a sentence: the comma or the space beside it goes
 * too, and the next word is capitalised when the phrase began the sentence ("Honestly, it works"
 * becomes "It works"; "it works, honestly." becomes "it works.").
 */
export function removalEdit(text: string, range: TextRange): TextEdit {
  let start = range.start;
  let end = range.end;
  const after = text.slice(end);
  const atSentenceStart = startsSentence(text, start);
  const trailing = /^[,;:]?[ \t]*/.exec(after)?.[0] ?? "";
  if (atSentenceStart) {
    end += trailing.length;
    const next = text.charAt(end);
    if (next && next !== next.toUpperCase()) {
      return { start, end: end + 1, replacement: next.toUpperCase() };
    }
    return { start, end, replacement: "" };
  }
  const leading = /[ \t]*,?[ \t]*$/.exec(text.slice(0, start))?.[0] ?? "";
  if (/^,/.test(after) || /^(?:[.!?;:](?:\s|$)|\)|\n|$)/.test(after.replace(/^[ \t]+/, ""))) {
    // A phrase at a clause's end takes the comma or space before it.
    start -= leading.length;
    if (/^,/.test(after) && !/,/.test(leading)) {
      end += 1;
      return { start, end, replacement: "," };
    }
    return { start, end, replacement: "" };
  }
  // In the middle: drop it and one space beside it, and a comma pair around it.
  if (/,[ \t]*$/.test(leading) && /^,/.test(after)) {
    return { start: start - leading.length, end: end + 1, replacement: "," };
  }
  end += /^[ \t]+/.exec(after)?.[0].length ?? 0;
  return { start, end, replacement: "" };
}

/**
 * Apply edits to a text. Edits that overlap one already taken are skipped, so the result is the
 * same whatever order they come in.
 */
export function applyEdits(text: string, edits: readonly TextEdit[]): string {
  const ordered = [...edits].sort(
    (first, second) => first.start - second.start || first.end - second.end,
  );
  let result = "";
  let copiedUpTo = 0;
  for (const edit of ordered) {
    if (edit.start < copiedUpTo) {
      // Two removals that touch (an emoji and the "lol" after it) remove both.
      if (edit.replacement === "" && edit.end > copiedUpTo) {
        copiedUpTo = edit.end;
      }
      continue;
    }
    result += text.slice(copiedUpTo, edit.start) + edit.replacement;
    copiedUpTo = edit.end;
  }
  return result + text.slice(copiedUpTo);
}

/**
 * Tidy what a set of fixes leaves behind: a comma that now ends a line or the text becomes a full
 * stop, a space before a comma or full stop goes, and runs of spaces inside a line become one.
 */
export function tidied(text: string): string {
  return text
    .replace(/[ \t]+([,.!?])/g, "$1")
    .replace(/,+(\s*)$/g, ".$1")
    .replace(/,+([ \t]*\n)/g, ".$1")
    .replace(/([.!?]),/g, "$1")
    .replace(/(\S)[ \t]{2,}(?=\S)/g, "$1 ")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/^\s+|\s+$/g, (space, offset: number) =>
      offset === 0 ? "" : space.includes("\n") ? "\n" : "",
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
