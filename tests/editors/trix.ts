/** A Trix editor, as Rails sites use it, with the test post in it. */
import "trix";
import { POST_HTML } from "./post.ts";

/** The part of Trix's element the test uses. */
interface TrixElement extends HTMLElement {
  readonly editor: { loadHTML(html: string): void; getDocument(): { toString(): string } };
}

const box = document.createElement("trix-editor") as TrixElement;
box.addEventListener("trix-initialize", () => {
  box.editor.loadHTML(POST_HTML);
  Object.assign(globalThis, { editorText: () => box.editor.getDocument().toString() });
});
box.id = "composer";
document.getElementById("mount")?.append(box);
