/** A Lexical editor as Reddit and Facebook use it, with the test post in it, links and bold included. */
import { createEmptyHistoryState, registerHistory } from "@lexical/history";
import { $createLinkNode, LinkNode } from "@lexical/link";
import { registerRichText } from "@lexical/rich-text";
import { $createParagraphNode, $createTextNode, $getRoot, createEditor } from "lexical";

const editor = createEditor({ namespace: "test", nodes: [LinkNode], onError: console.error });
editor.setRootElement(document.getElementById("composer"));
registerRichText(editor);
registerHistory(editor, createEmptyHistoryState(), 0);
editor.update(() => {
  const link = $createLinkNode("https://example.com/colour");
  link.append($createTextNode("the notice"));
  $getRoot()
    .clear()
    .append(
      $createParagraphNode().append($createTextNode("Hey all,")),
      $createParagraphNode(),
      $createParagraphNode().append(
        $createTextNode("I reckon "),
        link,
        $createTextNode(" is "),
        $createTextNode("really bad").toggleFormat("bold"),
        $createTextNode("... they literally realise it lol"),
      ),
    );
});
Object.assign(globalThis, {
  editorText: () => editor.getEditorState().read(() => $getRoot().getTextContent()),
});
