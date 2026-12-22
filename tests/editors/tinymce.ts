/** A TinyMCE editor in its usual frame, as many forums use it, with the test post in it. */
import "tinymce";
import "tinymce/icons/default";
import "tinymce/models/dom";
import "tinymce/themes/silver";
import "tinymce/plugins/link";
import { POST_HTML } from "./post.ts";

/** The part of TinyMCE, which puts itself on the window, that the test uses. */
interface TinyMce {
  init(options: object): Promise<Array<{ getContent(options: { format: "text" }): string }>>;
}

const { tinymce } = globalThis as unknown as { tinymce: TinyMce };
const target = document.createElement("textarea");
target.value = POST_HTML;
document.getElementById("mount")?.append(target);
tinymce
  .init({ target, license_key: "gpl", skin: false, content_css: false, plugins: "link" })
  .then(([editor]) => {
    Object.assign(globalThis, { editorText: () => editor?.getContent({ format: "text" }) });
  })
  .catch((error: unknown) => console.error(error));
