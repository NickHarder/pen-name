/** A plain contenteditable box with no editor behind it, as older sites have. */
import { POST_HTML } from "./post.ts";

const box = document.getElementById("composer") as HTMLElement;
box.innerHTML = POST_HTML;
Object.assign(globalThis, { editorText: () => box.innerText });
