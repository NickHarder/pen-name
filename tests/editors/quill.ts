/** A Quill editor, as LinkedIn uses it, with the test post in it. */
import Quill from "quill";
import { POST_HTML } from "./post.ts";

const quill = new Quill(document.getElementById("mount") as HTMLElement);
quill.clipboard.dangerouslyPasteHTML(POST_HTML);
quill.root.id = "composer";
Object.assign(globalThis, { editorText: () => quill.getText() });
