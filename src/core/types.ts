/**
 * The shapes Pen Name's checks share. A check reads a draft and returns tells: habits in the
 * writing that could link it to the person who wrote it. Each tell says where it is in the draft
 * and, when a mechanical fix is safe, the edits that remove it.
 */

/** The groups of tells, in the order the panel lists them. */
export type TellGroup =
  | "details"
  | "usual"
  | "phrases"
  | "spelling"
  | "regional"
  | "shorthand"
  | "punctuation"
  | "emoji"
  | "greetings"
  | "formats";

/** Every group, in the order the panel and the settings page list them. */
export const TELL_GROUPS: readonly TellGroup[] = [
  "details",
  "usual",
  "phrases",
  "spelling",
  "regional",
  "shorthand",
  "punctuation",
  "emoji",
  "greetings",
  "formats",
];

/** Each group's heading in the panel. */
export const TELL_GROUP_LABELS: Readonly<Record<TellGroup, string>> = {
  details: "Details about you",
  usual: "From your usual writing",
  phrases: "Pet phrases",
  spelling: "Spelling",
  regional: "Regional words",
  shorthand: "Shorthand",
  punctuation: "Punctuation habits",
  emoji: "Emoji and laughter",
  greetings: "Greetings and sign-offs",
  formats: "Dates, money and units",
};

/** A stretch of the draft, by character index. */
export interface TextRange {
  /** Index of the first character. */
  readonly start: number;
  /** Index one past the last character. */
  readonly end: number;
}

/** One replacement in the draft: the range, and what goes there instead. */
export interface TextEdit extends TextRange {
  /** The new text; empty removes the range. */
  readonly replacement: string;
  /** Whether the next letter now starts the sentence and takes a capital. */
  readonly capitaliseNext?: boolean;
}

/** One habit found in the draft, with every place it shows. */
export interface Tell {
  /**
   * What the habit is, stable across drafts ("spelling:british", "phrase:to be honest"), so a
   * tell in the draft can be matched with the same habit in the person's usual writing.
   */
  readonly key: string;
  /** Its group. */
  readonly group: TellGroup;
  /** One short line naming the habit ("British spelling", "Ellipses (...)"). */
  readonly label: string;
  /** One short line on why it can point to the writer. */
  readonly why: string;
  /** Where it shows in the draft. */
  readonly ranges: readonly TextRange[];
  /** The edits that remove it, when a mechanical fix is safe; empty when it is left to the writer. */
  readonly edits: readonly TextEdit[];
  /** The fix button's words ("Use American spelling"), when there are edits. */
  readonly fixLabel: string;
  /** How much the habit narrows down who wrote it: 1 for a common habit, 3 for a detail. */
  readonly weight: number;
  /** Whether the same habit is in the person's usual writing (set by `checkWriting`). */
  readonly alsoInUsualWriting: boolean;
}

/** A tell before `checkWriting` compares it with the usual writing. */
export type FoundTell = Omit<Tell, "alsoInUsualWriting">;

/** Which spelling the person writes in when Pen Name fixes spelling. */
export type SpellingChoice = "american" | "british";

/** What the checks need besides the draft. */
export interface CheckOptions {
  /** The person's usual writing, pasted on the settings page, or empty. */
  readonly usualWriting?: string;
  /** The spelling to fix toward. */
  readonly spelling?: SpellingChoice;
  /** Groups the person turned off. */
  readonly groupsTurnedOff?: ReadonlySet<TellGroup>;
}
