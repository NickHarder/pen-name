/**
 * The welcome page's try-it box: the same checks the panel runs, on whatever the person types,
 * with the fixes working in the box. It runs in this page alone.
 */
import { checkWriting, fixAll, fixTell } from "./core/check-writing.ts";
import { TELLS_STYLESHEET } from "./page/tells-style.ts";
import {
  fixAllLabel,
  fixableCount,
  focusedFixIn,
  focusFixNear,
  reportOf,
  spokenCount,
} from "./page/tells-view.ts";
import { checkAndRememberAvailability } from "./plain-voice-model.ts";
import { showShortcut } from "./shortcut.ts";

/** Wire the box, its button and its list. */
function start(input: HTMLTextAreaElement, fixAllButton: HTMLElement, tellsBox: HTMLElement): void {
  /** Check the box and draw its tells. */
  const draw = (): void => {
    const check = checkWriting(input.value);
    fixAllButton.hidden = fixableCount(check) === 0;
    fixAllButton.textContent = fixAllLabel(check);
    fixAllButton.onclick = () => setText(fixAll(check));
    tellsBox.replaceChildren(
      ...reportOf(document, check, { onFix: (tell) => setText(fixTell(check.text, tell)) }),
    );
    const status = document.getElementById("try-status");
    if (status) status.textContent = spokenCount(check);
  };
  /** Set the box's text as if typed, so Ctrl+Z takes it back. */
  const setText = (text: string): void => {
    const focusedAt = focusedFixIn(tellsBox, document.activeElement);
    input.focus({ preventScroll: true });
    input.select();
    if (!document.execCommand("insertText", false, text)) input.value = text;
    draw();
    if (focusedAt !== null) focusFixNear(tellsBox, focusedAt);
  };
  input.addEventListener("input", draw);
  draw();
}

const style = document.createElement("style");
style.textContent = TELLS_STYLESHEET;
document.head.append(style);
const input = document.getElementById("try-input") as HTMLTextAreaElement | null;
const fixAllButton = document.getElementById("try-fix-all");
const tellsBox = document.getElementById("try-tells");
if (input && fixAllButton && tellsBox) start(input, fixAllButton, tellsBox);
showShortcut().catch(() => undefined);
// The welcome page opens on install: a good moment to learn whether Chrome can rewrite here.
checkAndRememberAvailability().catch(() => undefined);
