/**
 * The whole check of a draft: every group's tells, then the comparison with the person's usual
 * writing (habits that show in both, and phrases of three words or more that both share), and a
 * rough level for how much the draft gives away.
 */
import { checkDetails } from "./check-details.ts";
import { checkFormats, checkGreetingsAndSignOffs } from "./check-framing.ts";
import { checkPunctuation } from "./check-punctuation.ts";
import { checkSentences } from "./check-sentences.ts";
import { checkSpelling } from "./check-spelling.ts";
import {
  checkEmojiAndLaughter,
  checkPetPhrases,
  checkRegionalWords,
  checkShorthand,
} from "./check-words.ts";
import { COMMON_WORDS_ELSEWHERE, type Language, languageOf } from "./languages/language.ts";
import { packOf } from "./languages/packs.ts";
import { withoutOthersWords } from "./others-words.ts";
import { applyEdits, wordsOf } from "./text-edits.ts";
import {
  type CheckOptions,
  type FoundTell,
  TELL_GROUPS,
  type Tell,
  type TellGroup,
} from "./types.ts";

/** How much a draft gives away, from the weights of its tells. */
export type GiveawayLevel = "none" | "few" | "some" | "many";

/** The level's words in the panel. */
export const GIVEAWAY_LABELS: Readonly<Record<GiveawayLevel, string>> = {
  none: "Nothing stands out",
  few: "A few tells",
  some: "Several tells",
  many: "Many tells",
};

/** The result of checking a draft. */
export interface WritingCheck {
  /** The draft that was checked. */
  readonly text: string;
  /** Its tells, in the panel's order. */
  readonly tells: readonly Tell[];
  /** The sum of the tells' weights, doubled for each habit also in the usual writing. */
  readonly score: number;
  /** The rough level. */
  readonly level: GiveawayLevel;
  /** The language it is in. */
  readonly language: Language;
  /** How many words the draft has. */
  readonly wordCount: number;
  /** Whether it was too long to check; it then has no tells. */
  readonly isTooLong: boolean;
}

/** The longest draft checked, in characters: a long novel chapter, and quick enough to type in. */
export const LONGEST_DRAFT = 100_000;

/** The shortest a shared phrase is, in words. */
const SHORTEST_SHARED_PHRASE = 3;

/** The longest shared phrase looked for, in words. */
const LONGEST_SHARED_PHRASE = 16;

/** The most shared phrases listed. */
const MOST_SHARED_PHRASES = 8;

/** Words so common that a phrase made only of them says nothing about its writer. */
const COMMON_WORDS: ReadonlySet<string> = new Set(
  (
    "a an the and or but if so of to in on at by for with from as is are was were be been being " +
    "it its it's this that these those there here i i'm i've i'd i'll me my mine you your you're we " +
    "our us they them their he him his she her not no yes do does did done have has had will would " +
    "can could should may might must just very really also too then than when what which who how why " +
    "all any some one two about into out up down over more most much many get got go going " +
    "don't didn't can't won't isn't wasn't that's what's think know like want need make see say said " +
    "time way thing things people because"
  ).split(" "),
);

/**
 * The group-by-group checks, each returning its tells. Details are looked for everywhere, links
 * included; habits only in the writer's own words, not in links, code or what they quote.
 */
function groupChecks(draft: string, options: CheckOptions): Record<TellGroup, () => FoundTell[]> {
  const text = withoutOthersWords(draft);
  const language = languageOf(text);
  const pack = packOf(language);
  if (language === "other") {
    // Only what needs no words: numbers and names, marks, emoji, money.
    const none = (): FoundTell[] => [];
    return {
      details: () => checkDetails(draft, language),
      usual: none,
      phrases: none,
      spelling: none,
      regional: none,
      shorthand: none,
      punctuation: () => checkPunctuation(text, language),
      emoji: () => checkEmojiAndLaughter(text),
      greetings: none,
      formats: () => checkFormats(text, false),
    };
  }
  return {
    details: () => checkDetails(draft, language),
    usual: () => [],
    phrases: () => [...checkPetPhrases(text, pack?.petPhrases), ...checkSentences(text, language)],
    spelling: () => (pack ? [] : checkSpelling(text, options.spelling ?? "american")),
    regional: () => checkRegionalWords(text, pack?.regional),
    shorthand: () => checkShorthand(text, pack?.shorthand),
    punctuation: () => checkPunctuation(text, language),
    emoji: () => checkEmojiAndLaughter(text, pack?.laughter),
    greetings: () => checkGreetingsAndSignOffs(text, pack),
    formats: () => checkFormats(text, !pack),
  };
}

/** The habit keys a text shows (details aside, which are facts, not habits). */
export function habitKeysOf(text: string, options: CheckOptions = {}): Set<string> {
  const checks = groupChecks(text, options);
  const keys = new Set<string>();
  for (const group of TELL_GROUPS) {
    if (group === "details" || group === "usual") {
      continue;
    }
    for (const tell of checks[group]()) {
      keys.add(tell.key);
    }
  }
  return keys;
}

/** A one-entry memory for work on the usual writing, which stays the same while a draft changes. */
function rememberLast<Result>(work: (text: string) => Result): (text: string) => Result {
  let last: { readonly text: string; readonly result: Result } | null = null;
  return (text) => {
    if (last?.text !== text) {
      last = { text, result: work(text) };
    }
    return last.result;
  };
}

/** The usual writing's words in a row, a space around each, to look phrases up in. */
const joinedWordsOf = rememberLast(
  (usualWriting) =>
    ` ${wordsOf(withoutOthersWords(usualWriting))
      .map((word) => word.lower)
      .join(" ")} `,
);

/** The usual writing's habits, for each spelling the person may fix toward. */
const usualHabitKeys = {
  american: rememberLast((text) => habitKeysOf(text, { spelling: "american" })),
  british: rememberLast((text) => habitKeysOf(text, { spelling: "british" })),
};

/**
 * The longest runs of three words or more that the draft and the usual writing share, left to
 * right, none inside another, none across a sentence break and none made only of common words.
 */
export function sharedPhrases(draft: string, usualWriting: string): FoundTell[] {
  const usualJoined = joinedWordsOf(usualWriting);
  const draftWords = wordsOf(draft);
  const isElsewhere = languageOf(draft) !== "en";
  const isShared = (from: number, length: number): boolean =>
    usualJoined.includes(
      ` ${draftWords
        .slice(from, from + length)
        .map((word) => word.lower)
        .join(" ")} `,
    );
  /** Whether the word at `to` follows the one before it in the same sentence. */
  const runsOn = (to: number): boolean => {
    const previous = draftWords[to - 1];
    const next = draftWords[to];
    return Boolean(previous && next && !/[.!?\n]/.test(draft.slice(previous.end, next.start)));
  };
  const byPhrase = new Map<string, Array<{ start: number; end: number }>>();
  let index = 0;
  while (index < draftWords.length) {
    let length = 1;
    while (
      length < LONGEST_SHARED_PHRASE &&
      index + length < draftWords.length &&
      runsOn(index + length) &&
      isShared(index, length + 1)
    ) {
      length += 1;
    }
    const window = draftWords.slice(index, index + length);
    const uncommon = window.filter(
      (word) =>
        !COMMON_WORDS.has(word.lower) && !(isElsewhere && COMMON_WORDS_ELSEWHERE.has(word.lower)),
    ).length;
    const first = window[0];
    const last = window[window.length - 1];
    if (
      length >= SHORTEST_SHARED_PHRASE &&
      (uncommon >= 2 || (uncommon === 1 && length >= 4)) &&
      first &&
      last
    ) {
      const phrase = window.map((word) => word.lower).join(" ");
      byPhrase.set(phrase, [
        ...(byPhrase.get(phrase) ?? []),
        { start: first.start, end: last.end },
      ]);
      index += length;
    } else {
      index += 1;
    }
  }
  return [...byPhrase.entries()]
    .sort((first, second) => second[0].length - first[0].length)
    .slice(0, MOST_SHARED_PHRASES)
    .map(([, ranges]) => ({
      key: `usual:${draft.slice(ranges[0]?.start ?? 0, ranges[0]?.end ?? 0).toLowerCase()}`,
      group: "usual" as const,
      label: `“${draft.slice(ranges[0]?.start ?? 0, ranges[0]?.end ?? 0)}”`,
      why: "You use this phrase in your usual writing too.",
      ranges,
      edits: [],
      fixLabel: "",
      weight: 2,
    }));
}

/** The level for a score. */
function levelOf(score: number): GiveawayLevel {
  if (score === 0) {
    return "none";
  }
  if (score <= 3) {
    return "few";
  }
  return score <= 8 ? "some" : "many";
}

/** Check a draft: its tells, compared with the usual writing, and how much it gives away. */
export function checkWriting(text: string, options: CheckOptions = {}): WritingCheck {
  if (text.length > LONGEST_DRAFT) {
    return {
      text,
      tells: [],
      score: 0,
      level: "none",
      language: "en",
      wordCount: 0,
      isTooLong: true,
    };
  }
  const groupsTurnedOff = options.groupsTurnedOff ?? new Set<TellGroup>();
  const usualWriting = options.usualWriting?.trim() ?? "";
  const usualKeys = usualWriting
    ? usualHabitKeys[options.spelling ?? "american"](usualWriting)
    : new Set<string>();
  const checks = groupChecks(text, options);
  const tells: Tell[] = [];
  for (const group of TELL_GROUPS) {
    if (groupsTurnedOff.has(group)) {
      continue;
    }
    const found =
      group === "usual"
        ? usualWriting
          ? sharedPhrases(withoutOthersWords(text), usualWriting)
          : []
        : checks[group]();
    for (const tell of found) {
      tells.push({ ...tell, alsoInUsualWriting: group === "usual" || usualKeys.has(tell.key) });
    }
  }
  const score = tells.reduce(
    (sum, tell) => sum + tell.weight * (tell.alsoInUsualWriting && tell.group !== "usual" ? 2 : 1),
    0,
  );
  return {
    text,
    tells,
    score,
    level: levelOf(score),
    language: languageOf(withoutOthersWords(text)),
    wordCount: wordsOf(text).length,
    isTooLong: false,
  };
}

/** The draft with one tell's edits made. */
export function fixTell(text: string, tell: Tell): string {
  return applyEdits(text, tell.edits);
}

/** The draft with every fixable tell's edits made, details included. */
export function fixAll(check: WritingCheck): string {
  return applyEdits(
    check.text,
    check.tells.flatMap((tell) => tell.edits),
  );
}
