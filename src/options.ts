/**
 * The settings page: the person's usual writing, the spelling to fix toward and the groups of
 * tells to check. Every change saves at once to `chrome.storage.local`.
 */
import {
  type SpellingChoice,
  TELL_GROUP_LABELS,
  TELL_GROUPS,
  type TellGroup,
} from "./core/types.ts";
import { LONGEST_USUAL_WRITING, loadSettings, type Settings, saveSettings } from "./settings.ts";

/** How long after the last keystroke the usual writing is saved, in milliseconds. */
const SAVE_DELAY_MS = 500;

/** The words a group's checkbox carries, when its heading needs more. */
const GROUP_NOTES: Partial<Record<TellGroup, string>> = {
  details: "names, places, schools, employers, ages, contacts",
  usual: "needs your usual writing above",
};

let settings: Settings;

/** Save a change and say so. */
async function save(change: Partial<Settings>): Promise<void> {
  settings = { ...settings, ...change };
  await saveSettings(settings);
  const saved = document.getElementById("saved");
  if (saved) {
    saved.textContent = "Saved.";
  }
}

/** The usual writing's size, in words. */
function describeUsualWriting(text: string): string {
  const words = text.split(/\s+/).filter(Boolean).length;
  if (words === 0) {
    return "Nothing here yet.";
  }
  const advice =
    text.length >= LONGEST_USUAL_WRITING
      ? " That’s as much as it keeps."
      : words < 300
        ? " More helps: aim for 300 words or so."
        : "";
  return `${words} ${words === 1 ? "word" : "words"}.${advice}`;
}

/** Draw the page from the settings and wire each control. */
async function main(): Promise<void> {
  settings = await loadSettings();
  const usual = document.getElementById("usual-writing") as HTMLTextAreaElement;
  const usualCount = document.getElementById("usual-count");
  usual.maxLength = LONGEST_USUAL_WRITING;
  usual.value = settings.usualWriting;
  const deleteUsual = document.getElementById("delete-usual");
  const describe = (): void => {
    if (usualCount) usualCount.textContent = describeUsualWriting(usual.value);
    if (deleteUsual) deleteUsual.hidden = usual.value === "";
  };
  const saveUsual = (): void => {
    clearTimeout(saveTimer);
    if (usual.value !== settings.usualWriting) void save({ usualWriting: usual.value });
  };
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  describe();
  usual.addEventListener("input", () => {
    describe();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveUsual, SAVE_DELAY_MS);
  });
  // Closing the tab right after a paste must not lose it.
  window.addEventListener("pagehide", saveUsual);
  deleteUsual?.addEventListener("click", () => {
    usual.focus();
    usual.value = "";
    describe();
    saveUsual();
  });

  for (const radio of document.querySelectorAll<HTMLInputElement>('input[name="spelling"]')) {
    radio.checked = radio.value === settings.spelling;
    radio.addEventListener("change", () => {
      if (radio.checked) void save({ spelling: radio.value as SpellingChoice });
    });
  }

  const groups = document.getElementById("groups");
  for (const group of TELL_GROUPS) {
    const label = document.createElement("label");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = !settings.groupsTurnedOff.includes(group);
    box.addEventListener("change", () => {
      const off = new Set(settings.groupsTurnedOff);
      if (box.checked) off.delete(group);
      else off.add(group);
      void save({ groupsTurnedOff: TELL_GROUPS.filter((each) => off.has(each)) });
    });
    const text = document.createElement("span");
    const note = GROUP_NOTES[group];
    text.textContent = note ? `${TELL_GROUP_LABELS[group]} (${note})` : TELL_GROUP_LABELS[group];
    label.append(box, " ", text);
    groups?.append(label);
  }
}

main().catch((error: unknown) => console.error("Pen Name's settings could not start:", error));
