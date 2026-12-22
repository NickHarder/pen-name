/** A ProseMirror editor, as many sites use it, with the test post in it. */
import { baseKeymap } from "prosemirror-commands";
import { history, undo } from "prosemirror-history";
import { keymap } from "prosemirror-keymap";
import { DOMParser } from "prosemirror-model";
import { schema } from "prosemirror-schema-basic";
import { EditorState } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { POST_HTML } from "./post.ts";

const post = document.createElement("div");
post.innerHTML = POST_HTML;
const mount = document.getElementById("mount") as HTMLElement;
const view = new EditorView(mount, {
  attributes: { id: "composer" },
  state: EditorState.create({
    doc: DOMParser.fromSchema(schema).parse(post),
    plugins: [history(), keymap({ "Mod-z": undo }), keymap(baseKeymap)],
  }),
});
Object.assign(globalThis, {
  editorText: () => view.state.doc.textBetween(0, view.state.doc.content.size, "\n"),
});
