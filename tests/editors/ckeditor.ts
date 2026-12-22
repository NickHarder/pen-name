/** A CKEditor 5, as many forums and blogs use it, with the test post in it. */
import { Bold, ClassicEditor, Essentials, Link, Paragraph } from "ckeditor5";
import { POST_HTML } from "./post.ts";

ClassicEditor.create(document.getElementById("mount") as HTMLElement, {
  licenseKey: "GPL",
  plugins: [Essentials, Paragraph, Bold, Link],
  initialData: POST_HTML,
})
  .then((editor) => {
    editor.editing.view.change((writer) => {
      const root = editor.editing.view.document.getRoot();
      if (root) writer.setAttribute("id", "composer", root);
    });
    Object.assign(globalThis, {
      editorText: () => {
        const post = document.createElement("div");
        post.innerHTML = editor.getData().replaceAll("</p>", "\n</p>");
        return post.textContent ?? "";
      },
    });
  })
  .catch((error: unknown) => console.error(error));
