/** The shape of one language's lists, and the small tools they are written with. */
import type { Place, WordHabit } from "../check-words.ts";
import { inAnyCase } from "../text-edits.ts";

/** What a detail becomes in a language, and the words before it that change with it. */
export interface DetailWords {
  /**
   * The words before a place, an employer or a school, and what they become with what follows:
   * "à Lyon" is "dans une ville", "bei Siemens" is "bei einer Firma". The longest first. "%" stands
   * for the noun.
   */
  readonly joins: ReadonlyArray<readonly [RegExp, string]>;
  /** The nouns, without an article. */
  readonly employer: string;
  readonly school: string;
  readonly university: string;
  readonly place: string;
  /** What an address and a number of any kind become. */
  readonly address: string;
  readonly number: string;
  /** Phrases a name of an employer follows; the name is what comes next. */
  readonly employerCues: RegExp;
  /** Whether such a name can be an employer, where a capital alone doesn't say so. */
  readonly isEmployer: (name: string, cue: string) => boolean;
  /** Phrases a town follows. */
  readonly placeCues: RegExp;
  /** "in", for a well-known city after it, or any town right after an employer or a school. */
  readonly inPlace: RegExp;
  /** "I live in", where any name but a country's or a region's is a town. */
  readonly homes: RegExp;
  /** Regions people name in place of a town. */
  readonly regions: RegExp;
  /** Words that say a post is about a trip, whose towns are what it asks about. */
  readonly trips: RegExp;
  /** Words a school's name starts with, and those of a university. */
  readonly schoolNames: RegExp;
  readonly universityNames: RegExp;
  /** An age said in this language; its number is the group `age`. */
  readonly ages: RegExp;
  /** A street and its number. */
  readonly addresses: RegExp;
  /** Numbers written this country's way: a phone's, an identity card's. */
  readonly numbers: RegExp;
  /** A title before a surname ("Frau Schneider"). */
  readonly titles: RegExp;
  /** Someone close, then their first name ("mi hermano Javi"). */
  readonly people?: RegExp;
  /** A day and month, with the month in the group `month`. */
  readonly dates: RegExp;
  /** What comes before a month: "en marzo". */
  readonly inMonth: string;
  /** Capitalised words, or names elsewhere, that name nobody here. */
  readonly noNames: RegExp;
}

/** One language's lists. */
export interface LanguagePack {
  readonly petPhrases: readonly WordHabit[];
  readonly shorthand: readonly WordHabit[];
  readonly regional: readonly WordHabit[];
  /** Laughter only this language writes so ("mdr", "kkkk"). */
  readonly laughter: RegExp;
  /** A first line, or its start, that only greets. */
  readonly greeting: RegExp;
  /** A last line that only signs off. */
  readonly signOff: RegExp;
  readonly details: DetailWords;
}

/** At a clause's edge, where a filler phrase can go without harm. */
export function atEdge(place: Place): boolean {
  return place.opensClause || place.afterComma || place.closesClause;
}

/** Set off by commas or marks on both sides, or opening with a comma after. */
export function setOff(place: Place): boolean {
  return (
    (place.opensClause && /^\s*,/.test(place.after)) || (place.afterComma && place.closesClause)
  );
}

/** Not in capitals: "vc" or "Vc" at a sentence's start, but no initials and no lone capital. */
export function inLowercase({ written }: Place): boolean {
  const rest = written.length > 1 ? written.slice(1) : written;
  return rest === rest.toLowerCase();
}

/** Habits from pairs: what is written, and what it becomes. */
export function habits(
  pairs: Readonly<Record<string, string>>,
  when?: WordHabit["when"],
): WordHabit[] {
  return Object.entries(pairs).map(([phrase, replacement]) => ({
    phrase,
    replacement,
    ...(when ? { when } : {}),
  }));
}

/** Regional words from pairs; a replacement of "?" leaves the word to the writer. */
export function wordsFrom(
  region: string,
  pairs: Readonly<Record<string, string>>,
  when?: WordHabit["when"],
): WordHabit[] {
  return Object.entries(pairs).map(([phrase, replacement]) => ({
    phrase,
    region,
    replacement: replacement === "?" ? undefined : replacement,
    ...(when ? { when } : {}),
  }));
}

/** A whole first line of greeting words, or those words and a comma or "!" before the post. */
export function greetingPattern(words: string, toWhom: string): RegExp {
  return new RegExp(
    `^\\s*[¡]?(?:${words})(?:[ \\t]+(?:${toWhom}))?[ \\t]*(?:[,.!:-]*[ \\t]*(?:\\n+|$)|[,!.][ \\t]+(?=\\S))`,
    "iu",
  );
}

/** A last line of sign-off words, a name after it or not. */
export function signOffPattern(words: string): RegExp {
  return new RegExp(
    `(?:^|\\n|(?<=[.!?]|kkk|jaja|haha|mdr|rs)[ \\t]+)[ \\t]*[¡]?(?:${inAnyCase(words)})[ \\t]*[,.!]*[ \\t]*(?:(?:\\n{1,2}|(?<=,[ \\t]*))[ \\t]*[-~—–]?[ \\t]*\\p{Lu}[\\p{L}.]{0,20}(?:[ \\t]+\\p{Lu}[\\p{L}.]{0,20})?[ \\t]*)?\\s*$`,
    "u",
  );
}

/** A name of one to five words in capitals, small joining words between. */
export const NAME_IN_CAPITALS =
  "(?<name>\\p{Lu}[\\p{L}\\p{M}\\d&'’.-]*[\\p{L}\\d](?: (?:(?:de|del|la|las|los|el|di|du|des|von|der|do|da|dos|das|e|y|et|und|&) ){0,2}\\p{Lu}[\\p{L}\\p{M}\\d&'’-]*){0,4})";

/** A pattern of words in any case and then a name as written. */
export function cue(words: string): RegExp {
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${inAnyCase(words)})${NAME_IN_CAPITALS}`, "gu");
}
