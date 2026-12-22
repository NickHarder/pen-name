/**
 * The box a person writes in, whatever editor it is: a plain `<textarea>`, or a rich editor on a
 * contenteditable element (Lexical on Reddit, ProseMirror, Quill, Draft.js, Slate), in the page or
 * in a frame of the same site. Its text is read with where each piece sits, and changes go in only
 * where the text differs, through the editor's own pipeline and never by setting its HTML, so its
 * links and formatting, its undo and the site's send button stay in step.
 */
import { changedStretch, changesBetween } from "../core/text-diff.ts";
import type { TextEdit } from "../core/types.ts";

/** An element a person can type into. */
export type Composer = HTMLTextAreaElement | HTMLInputElement | HTMLElement;

/** Matches a rich editor's outer element. */
export const EDITABLE_SELECTOR =
  '[contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]';

/** How long an editor gets to take in a selection or a change, in milliseconds. */
const EDITOR_TURN_MS = 20;

/** How many turns an editor gets to show a change before it is made another way. */
const MOST_EDITOR_TURNS = 10;

/** How many times a selection the editor dropped is made again. */
const MOST_SELECTION_TURNS = 3;

/**
 * Whether an element is a text field (textarea or text input). By tag name, since an element in a
 * frame is not an instance of this window's classes.
 */
export function isTextField(element: Element): element is HTMLTextAreaElement | HTMLInputElement {
  return (
    element.tagName === "TEXTAREA" ||
    (element.tagName === "INPUT" && /^(?:text|search|)$/.test((element as HTMLInputElement).type))
  );
}

/** The composer an element is in, if it is in one the person can type in. */
export function composerOf(element: Element | null): Composer | null {
  if (!element) {
    return null;
  }
  if (isTextField(element)) {
    return element.readOnly || element.disabled ? null : element;
  }
  let editable = element.closest<HTMLElement>(EDITABLE_SELECTOR);
  // An editor may have editable parts inside; the outermost holds the whole post.
  for (
    let outer = editable?.parentElement?.closest<HTMLElement>(EDITABLE_SELECTOR);
    outer;
    outer = outer.parentElement?.closest<HTMLElement>(EDITABLE_SELECTOR)
  ) {
    editable = outer;
  }
  // Older forum editors make a frame's whole document editable instead.
  return (
    editable ?? (element.ownerDocument.designMode === "on" ? element.ownerDocument.body : null)
  );
}

/** A stretch of a rich editor's text and the text node it is in. */
interface TextPiece {
  readonly node: Text;
  /** Where the stretch starts in the node. */
  readonly nodeStart: number;
  /** Where it starts in the whole text. */
  readonly start: number;
  readonly length: number;
}

/** A rich editor's text, and where each piece of it sits. */
interface TextMap {
  readonly text: string;
  readonly pieces: readonly TextPiece[];
}

/** The elements that start a new line. */
const LINE_ELEMENTS =
  /^(?:P|DIV|LI|UL|OL|H[1-6]|BLOCKQUOTE|PRE|TABLE|TR|TD|TH|SECTION|ARTICLE|FIGURE|HR)$/;

/** Characters an editor keeps to hold the caret; no part of the post. */
const CARET_HOLDERS = /[\u200B\uFEFF]+/;

/** Read a rich editor: its text nodes in order, one line break between lines. */
function textMapOf(composer: HTMLElement): TextMap {
  const pieces: TextPiece[] = [];
  let text = "";
  let isLineOpen = false;
  let owesBreak = false;
  const openLine = (): void => {
    if (owesBreak) text += "\n";
    owesBreak = false;
    isLineOpen = true;
  };
  const endLine = (): void => {
    if (isLineOpen) owesBreak = true;
    isLineOpen = false;
  };
  const visitText = (node: Text): void => {
    let nodeStart = 0;
    for (const part of node.data.split(CARET_HOLDERS)) {
      const found = node.data.indexOf(part, nodeStart);
      if (part !== "") {
        openLine();
        pieces.push({ node, nodeStart: found, start: text.length, length: part.length });
        // Editors write a second space as a no-break one.
        text += part.replace(/\u00a0/g, " ");
      }
      nodeStart = found + part.length;
    }
  };
  const visit = (node: Node): void => {
    if (node.nodeType === Node.TEXT_NODE) {
      // The spaces between tags in a page's own HTML are not text.
      const isLayout = /^\s*\n\s*$/.test((node as Text).data) && node.parentElement !== null;
      if (!isLayout || node.parentElement?.childElementCount === 0) visitText(node as Text);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const { tagName } = node as Element;
    if (tagName === "BR") {
      openLine();
      endLine();
      return;
    }
    if (/^(?:STYLE|SCRIPT|TEMPLATE)$/.test(tagName)) return;
    const isLine = LINE_ELEMENTS.test(tagName);
    if (isLine) endLine();
    const before = text.length;
    const owed = owesBreak;
    for (const child of node.childNodes) visit(child);
    if (isLine) {
      // An empty line is still a line.
      if (text.length === before && owesBreak === owed && node.childNodes.length === 0) openLine();
      endLine();
    }
  };
  for (const child of composer.childNodes) visit(child);
  return { text, pieces };
}

/** The whole text of a composer, a line break between its lines. */
export function composerText(composer: Composer): string {
  return isTextField(composer) ? composer.value : textMapOf(composer).text;
}

/** Let the editor take in what just happened. */
function editorTurn(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, EDITOR_TURN_MS));
}

/** Type over the selection, as a person would; an empty text deletes it. */
function typeOverSelection(document: Document, text: string): boolean {
  return text === ""
    ? document.execCommand("delete")
    : document.execCommand("insertText", false, text);
}

/**
 * Type over the selection in a rich editor. Chrome announces typing with a `beforeinput` event, but
 * not what `execCommand` does, and an editor that keeps its own copy of the post (Slate, Lexical)
 * would go on holding, and sending, the old words. So the event comes first; an editor that makes
 * the change itself says so by cancelling it.
 */
function typeIntoEditor(composer: HTMLElement, text: string): void {
  const selection = composer.ownerDocument.getSelection();
  const announcement = new InputEvent("beforeinput", {
    bubbles: true,
    cancelable: true,
    composed: true,
    inputType: text === "" ? "deleteContentBackward" : "insertText",
    data: text === "" ? null : text,
    targetRanges: selection?.rangeCount ? [new StaticRange(selection.getRangeAt(0))] : [],
  });
  const target = selection?.anchorNode;
  const element = target instanceof Element ? target : target?.parentElement;
  (element && composer.contains(element) ? element : composer).dispatchEvent(announcement);
  if (!announcement.defaultPrevented) {
    typeOverSelection(composer.ownerDocument, text);
  }
}

/** Give the editor a paste of text, which it handles as a real one. Returns whether it took it. */
function pasteInto(composer: Composer, text: string): boolean {
  const transfer = new DataTransfer();
  transfer.setData("text/plain", text);
  const paste = new ClipboardEvent("paste", {
    clipboardData: transfer,
    bubbles: true,
    cancelable: true,
  });
  composer.dispatchEvent(paste);
  return paste.defaultPrevented;
}

/** Replace the one stretch of a text field that differs, in one undo step, the caret kept. */
function writeField(field: HTMLTextAreaElement | HTMLInputElement, text: string): void {
  const change = changedStretch(field.value, text);
  if (!change) {
    return;
  }
  const caret = field.selectionEnd ?? field.value.length;
  field.focus({ preventScroll: true });
  field.setSelectionRange(change.start, change.end);
  if (!typeOverSelection(field.ownerDocument, change.replacement) || field.value !== text) {
    field.setRangeText(text, 0, field.value.length, "end");
    field.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText" }));
  }
  const moved = change.start + change.replacement.length;
  const next =
    caret <= change.start ? caret : caret >= change.end ? caret - change.end + moved : moved;
  field.setSelectionRange(next, next);
}

/** Select a stretch of a rich editor's text. */
function selectStretch(composer: HTMLElement, map: TextMap, change: TextEdit): void {
  const first =
    map.pieces.find((piece) => change.start <= piece.start + piece.length) ?? map.pieces.at(-1);
  const last = map.pieces.findLast((piece) => piece.start <= change.end) ?? map.pieces[0];
  const document = composer.ownerDocument;
  const range = document.createRange();
  range.selectNodeContents(composer);
  if (first && last) {
    const offsetIn = (piece: TextPiece, offset: number): number =>
      piece.nodeStart + Math.min(piece.length, Math.max(0, offset - piece.start));
    range.setStart(first.node, offsetIn(first, change.start));
    range.setEnd(last.node, offsetIn(last, change.end));
  }
  const selection = document.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

/** Whether two texts say the same, line breaks and spaces between words aside. */
function readsTheSame(first: string, second: string): boolean {
  const plain = (text: string): string => text.replace(/\s+/g, " ").trim();
  return plain(first) === plain(second);
}

/** Wait for an editor to show a text; false when it doesn't. */
async function showsText(composer: HTMLElement, text: string): Promise<boolean> {
  for (let turn = 0; turn < MOST_EDITOR_TURNS; turn += 1) {
    if (readsTheSame(textMapOf(composer).text, text)) {
      return true;
    }
    await editorTurn();
  }
  return false;
}

/** Make each change where it stands in a rich editor, the last first so the others stay in place. */
async function writeRichEditor(composer: HTMLElement, text: string): Promise<boolean> {
  const document = composer.ownerDocument;
  composer.focus({ preventScroll: true });
  let expected = textMapOf(composer).text;
  for (const change of changesBetween(expected, text).reverse()) {
    const stretch = expected.slice(change.start, change.end);
    for (let turn = 0; turn < MOST_SELECTION_TURNS; turn += 1) {
      selectStretch(composer, textMapOf(composer), change);
      // Editors learn of a selection in a turn of their own.
      await editorTurn();
      // One that draws the last change late (Trix) drops the selection with the old text.
      if (readsTheSame(document.getSelection()?.toString() ?? "", stretch)) break;
    }
    if (!change.replacement.includes("\n") || !pasteInto(composer, change.replacement)) {
      typeIntoEditor(composer, change.replacement);
    }
    expected = expected.slice(0, change.start) + change.replacement + expected.slice(change.end);
    if (!(await showsText(composer, expected))) {
      break;
    }
  }
  if (await showsText(composer, text)) {
    return true;
  }
  // The editor didn't take a change in place: replace the post whole, as a paste would.
  document.getSelection()?.selectAllChildren(composer);
  await editorTurn();
  if (!pasteInto(composer, text)) {
    typeIntoEditor(composer, text);
  }
  return showsText(composer, text);
}

/** Change a composer's text, touching only what differs. Returns whether the box now reads so. */
export async function writeComposer(composer: Composer, text: string): Promise<boolean> {
  if (isTextField(composer)) {
    writeField(composer, text);
    return composer.value === text;
  }
  return writeRichEditor(composer, text);
}
