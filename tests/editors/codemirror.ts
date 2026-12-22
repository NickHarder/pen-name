/** A CodeMirror editor, as sites that take Markdown use it, with a post of one line in it. */
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { EditorState } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";

const view = new EditorView({
  parent: document.getElementById("mount") as HTMLElement,
  state: EditorState.create({
    doc: "Hey all,\n\nI reckon **they** realise it lol\n\nThey literally do",
    extensions: [history(), keymap.of([...defaultKeymap, ...historyKeymap])],
  }),
});
view.contentDOM.id = "composer";
Object.assign(globalThis, { editorText: () => view.state.doc.toString() });
