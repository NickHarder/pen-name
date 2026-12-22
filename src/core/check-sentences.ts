/**
 * How sentences are built: opening one after another with the same small word ("So… So… So…"), and
 * sentences that run on far longer than most people's. An opener that adds nothing can go; one that
 * turns the thought ("But") and a long sentence are the writer's to change.
 */
import type { Language } from "./languages/language.ts";
import { removalEdit, startsListItem, startsSentence, wordsOf } from "./text-edits.ts";
import type { FoundTell } from "./types.ts";

/** One word that opens sentences. */
interface Opener {
  readonly word: string;
  /** Whether the sentence says the same without it. */
  readonly canGo: boolean;
  /** What follows when the word is part of what is said: "So much", "Well done". */
  readonly notBefore?: RegExp;
}

/** The openers of each language. */
const OPENERS: Readonly<Partial<Record<Language, readonly Opener[]>>> = {
  en: [
    {
      word: "so",
      canGo: true,
      notBefore:
        /^\s+(?:much|many|far|long|that|few|little|often|do|does|did|is|am|are|was|were|can|will|have|has|\w+ that|\w+ly)\b/i,
    },
    { word: "and", canGo: true },
    { word: "also", canGo: true },
    { word: "well", canGo: true, notBefore: /^\s+(?:done|played|said|known|paid|over|under)\b/i },
    { word: "but", canGo: false },
    { word: "then", canGo: false },
    { word: "like", canGo: false },
  ],
  es: [
    { word: "y", canGo: true },
    { word: "pues", canGo: true },
    { word: "entonces", canGo: true },
    { word: "pero", canGo: false },
  ],
  fr: [
    { word: "et", canGo: true },
    { word: "donc", canGo: true },
    { word: "alors", canGo: true },
    { word: "mais", canGo: false },
  ],
  // "Und" and "aber" leave the order of the words alone; "also" and "dann" turn it round.
  de: [
    { word: "und", canGo: true },
    { word: "aber", canGo: false },
    { word: "also", canGo: false },
    { word: "dann", canGo: false },
  ],
  pt: [
    { word: "e", canGo: true },
    { word: "então", canGo: true },
    { word: "aí", canGo: true },
    { word: "mas", canGo: false },
  ],
};

/** How many sentences must open with a word before it is a habit. */
const FEWEST_OPENINGS = 3;

/** And how large a share of all the sentences. */
const SMALLEST_SHARE = 0.25;

/**
 * A sentence longer than this many words runs on. In 2,248 public posts the average was 19 words,
 * and one sentence in 70 was longer than this; at fifty words, one post in five had one.
 */
const LONGEST_SENTENCE = 60;

/** The tells in how a draft's sentences are built. */
export function checkSentences(text: string, language: Language = "en"): FoundTell[] {
  const words = wordsOf(text);
  const starts = words.flatMap((word, index) =>
    index === 0 || startsSentence(text, word.start) || startsListItem(text, word.start)
      ? [index]
      : [],
  );
  const tells: FoundTell[] = [];
  for (const { word, canGo, notBefore } of OPENERS[language] ?? []) {
    const ranges = starts.flatMap((index) => {
      const first = words[index];
      return first?.lower === word && !notBefore?.test(text.slice(first.end, first.end + 40))
        ? [{ start: first.start, end: first.end }]
        : [];
    });
    if (ranges.length < FEWEST_OPENINGS || ranges.length < starts.length * SMALLEST_SHARE) continue;
    const written = word.charAt(0).toUpperCase() + word.slice(1);
    tells.push({
      key: `sentences:${word}`,
      group: "phrases",
      label: `Starting sentences with “${written}” (${ranges.length} times)`,
      why: "How you start your sentences carries from post to post.",
      ranges,
      edits: canGo ? ranges.map((range) => removalEdit(text, range)) : [],
      fixLabel: canGo ? "Take them out" : "",
      weight: 1,
    });
  }
  const long = starts.flatMap((index, order) => {
    const end = starts[order + 1] ?? words.length;
    const first = words[index];
    const last = words[end - 1];
    return first && last && end - index > LONGEST_SENTENCE
      ? [{ start: first.start, end: last.end }]
      : [];
  });
  if (long.length > 0) {
    tells.push({
      key: "sentences:long",
      group: "phrases",
      label: long.length === 1 ? "A very long sentence" : `Very long sentences (${long.length})`,
      why: "Most sentences are under twenty words, so one of over sixty stands out. Split it where a thought ends.",
      ranges: long,
      edits: [],
      fixLabel: "",
      weight: 1,
    });
  }
  return tells;
}
