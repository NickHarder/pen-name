/**
 * The smallest set of changes that turns one text into another, so a fix touches only the words it
 * changes in the person's box and leaves the links, bold and pictures around them alone.
 */
import type { TextEdit } from "./types.ts";

/** Above this many comparisons the changed middle is replaced whole, to stay quick. */
const MOST_COMPARISONS = 4_000_000;

/** A text's words, spaces and marks, one by one. */
function piecesOf(text: string): string[] {
  return text.match(/[\p{L}\p{N}]+|\s|[^\p{L}\p{N}\s]/gu) ?? [];
}

/** The one stretch that differs between two texts, whole characters at both ends. */
export function changedStretch(before: string, after: string): TextEdit | null {
  if (before === after) {
    return null;
  }
  const shortest = Math.min(before.length, after.length);
  let start = 0;
  while (start < shortest && before[start] === after[start]) {
    start += 1;
  }
  let fromEnd = 0;
  while (
    fromEnd < shortest - start &&
    before[before.length - 1 - fromEnd] === after[after.length - 1 - fromEnd]
  ) {
    fromEnd += 1;
  }
  // Never cut an emoji in half.
  if (start > 0 && /[\uD800-\uDBFF]/.test(before.charAt(start - 1))) {
    start -= 1;
  }
  if (fromEnd > 0 && /[\uDC00-\uDFFF]/.test(before.charAt(before.length - fromEnd))) {
    fromEnd -= 1;
  }
  return {
    start,
    end: before.length - fromEnd,
    replacement: after.slice(start, after.length - fromEnd),
  };
}

/** The changes from one text to another, first to last. */
export function changesBetween(before: string, after: string): TextEdit[] {
  const whole = changedStretch(before, after);
  if (!whole) {
    return [];
  }
  const old = piecesOf(before.slice(whole.start, whole.end));
  const next = piecesOf(whole.replacement);
  if (old.length * next.length > MOST_COMPARISONS) {
    return [whole];
  }
  // The longest common run of pieces, counted from the end so it can be read from the start.
  const width = next.length + 1;
  const common = new Uint32Array((old.length + 1) * width);
  const at = (row: number, column: number): number => common[row * width + column] ?? 0;
  for (let row = old.length - 1; row >= 0; row -= 1) {
    for (let column = next.length - 1; column >= 0; column -= 1) {
      common[row * width + column] =
        old[row] === next[column]
          ? at(row + 1, column + 1) + 1
          : Math.max(at(row + 1, column), at(row, column + 1));
    }
  }
  const edits: TextEdit[] = [];
  let offset = whole.start;
  let open: { start: number; end: number; replacement: string } | null = null;
  let row = 0;
  let column = 0;
  while (row < old.length || column < next.length) {
    const oldPiece = old[row];
    const nextPiece = next[column];
    if (oldPiece !== undefined && oldPiece === nextPiece) {
      if (open) edits.push(open);
      open = null;
      offset += oldPiece.length;
      row += 1;
      column += 1;
      continue;
    }
    open ??= { start: offset, end: offset, replacement: "" };
    if (
      oldPiece !== undefined &&
      (nextPiece === undefined || at(row + 1, column) >= at(row, column + 1))
    ) {
      offset += oldPiece.length;
      open.end = offset;
      row += 1;
    } else {
      open.replacement += nextPiece ?? "";
      column += 1;
    }
  }
  if (open) edits.push(open);
  return edits;
}
