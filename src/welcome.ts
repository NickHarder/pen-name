/**
 * The welcome page's try-it box: the same checks the panel runs, on whatever the person types,
 * with the fixes working in the box. It runs in this page alone.
 */
import { checkWriting, fixTell } from "./core/check-writing.ts";
import { TELLS_STYLESHEET } from "./page/tells-style.ts";
import { meterOf, tellsListOf } from "./page/tells-view.ts";
import { checkAndRememberAvailability } from "./plain-voice-model.ts";

const input = document.getElementById("try-input") as HTMLTextAreaElement | null;
const tellsBox = document.getElementById("try-tells");

/** Check the box and draw its tells. */
function draw(): void {
  if (!input || !tellsBox) {
    return;
  }
  const check = checkWriting(input.value);
  tellsBox.replaceChildren(
    meterOf(document, check),
    tellsListOf(document, check, {
      onFix: (tell) => {
        input.value = fixTell(check.text, tell);
        draw();
      },
    }),
  );
}

const style = document.createElement("style");
style.textContent = TELLS_STYLESHEET;
document.head.append(style);
input?.addEventListener("input", draw);
draw();
// The welcome page opens on install: a good moment to learn whether Chrome can rewrite here.
checkAndRememberAvailability().catch(() => undefined);
