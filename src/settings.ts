/**
 * Pen Name's settings, kept in `chrome.storage.local` on this computer only: the spelling to fix
 * toward, the person's usual writing, and the groups of tells turned off.
 */
import { type SpellingChoice, TELL_GROUPS, type TellGroup } from "./core/types.ts";

/** The settings, as stored. */
export interface Settings {
  /** The spelling Pen Name fixes toward. */
  readonly spelling: SpellingChoice;
  /** Text the person pasted as their usual writing, to compare drafts with. */
  readonly usualWriting: string;
  /** Groups of tells the person turned off. */
  readonly groupsTurnedOff: readonly TellGroup[];
}

/** The longest usual writing kept, in characters. */
export const LONGEST_USUAL_WRITING = 50_000;

/** The settings before the person changes any. */
export const DEFAULT_SETTINGS: Settings = {
  spelling: "american",
  usualWriting: "",
  groupsTurnedOff: [],
};

/** The storage key. */
const SETTINGS_KEY = "settings";

/** Settings from whatever was stored, each field checked, defaults for the rest. */
export function settingsFrom(stored: unknown): Settings {
  const record = (typeof stored === "object" && stored !== null ? stored : {}) as Record<
    string,
    unknown
  >;
  const spelling = record.spelling === "british" ? "british" : "american";
  const usualWriting =
    typeof record.usualWriting === "string"
      ? record.usualWriting.slice(0, LONGEST_USUAL_WRITING)
      : "";
  const groupsTurnedOff = Array.isArray(record.groupsTurnedOff)
    ? TELL_GROUPS.filter((group) => (record.groupsTurnedOff as unknown[]).includes(group))
    : [];
  return { spelling, usualWriting, groupsTurnedOff };
}

/** Read the settings. */
export async function loadSettings(): Promise<Settings> {
  const stored = await chrome.storage.local.get(SETTINGS_KEY);
  return settingsFrom(stored[SETTINGS_KEY]);
}

/** Write the settings. */
export async function saveSettings(settings: Settings): Promise<void> {
  await chrome.storage.local.set({ [SETTINGS_KEY]: settingsFrom(settings) });
}
