/**
 * Details in Spanish, French, German and Portuguese. Stand-In's detectors find names, numbers,
 * addresses of every kind and many towns whatever the language; what only words tell (an age, an
 * employer, a school, a street, a date) is found with that language's own phrases. Every change is
 * worded in the draft's language, the "in" or "at" before it too.
 */

import { isNotedCity } from "../stand-in/detect-places.ts";
import { isPlainFirstName } from "../stand-in/first-names.ts";
import type { Change, DetailCategory } from "../stand-in/types.ts";
import {
  escapeForPattern,
  findAll,
  inCapitalsOf,
  justBefore,
  startsSentence,
} from "../text-edits.ts";
import type { TextEdit, TextRange } from "../types.ts";
import type { KnownLanguage } from "./language.ts";
import type { DetailWords } from "./pack.ts";

/** One detail, everywhere it stands. */
export interface LocalDetail {
  readonly category: DetailCategory;
  readonly name: string;
  readonly ranges: readonly TextRange[];
  readonly edits: readonly TextEdit[];
}

/** The kinds of number whose English label would show ("[SIN]"). */
const NUMBER_CATEGORIES: ReadonlySet<DetailCategory> = new Set([
  "government-id",
  "bank-account",
  "health-id",
  "card-number",
]);

/** Kinds whose replacement Stand-In words in English, for the writer to change by hand. */
const WORDED_IN_ENGLISH: ReadonlySet<DetailCategory> = new Set(["date", "year"]);

/** Every country's name in a language, in lowercase, built when first needed. */
const countriesIn = new Map<KnownLanguage, ReadonlySet<string>>();

/** Whether a name is a country's in this language ("Alemania", "Allemagne"). */
function isCountry(name: string, language: KnownLanguage): boolean {
  let countries = countriesIn.get(language);
  if (!countries) {
    const names = new Intl.DisplayNames([language], { type: "region", fallback: "none" });
    const letters = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
    countries = new Set(
      letters.flatMap((first) =>
        letters.flatMap((second) => names.of(first + second)?.toLowerCase() ?? []),
      ),
    );
    countriesIn.set(language, countries);
  }
  return countries.has(name.toLowerCase());
}

/** Whether a name Stand-In found is a word or a country here ("Corée du Nord"). */
function isNoName(name: string, language: KnownLanguage, words: DetailWords): boolean {
  return words.noNames.test(name) || isCountry(name, language);
}

/** A feast that is also a town in Brazil: "presente de Natal", "a ceia de Natal". */
const BEFORE_CHRISTMAS =
  /(?:presentes?|árvore|ceia|feliz|véspera|noite|férias|dia|época|jantar|festas?|no|neste|esse|este|até o|depois do)(?: de)? $/iu;

/** Whether what comes before a name may as well lead to a person: "I work for". */
function isForSomeone(before: string): boolean {
  return /(?<!\p{L})(?:por|para|pra|con|com|pour|par|avec|für|von)(?: \p{Ll}+)? $/iu.test(before);
}

/** The longest start of a name that is a well-known city: "Lyon" of "Lyon Part-Dieu". */
function cityAtStartOf(name: string): string | null {
  const words = name.split(" ");
  for (let count = Math.min(words.length, 4); count > 0; count -= 1) {
    const city = words.slice(0, count).join(" ");
    if (isNotedCity(city)) return city;
  }
  return null;
}

/** The change that names only a kind: "à Lyon" to "dans une ville". */
function editToKind(text: string, range: TextRange, noun: string, words: DetailWords): TextEdit {
  const before = justBefore(text, range.start);
  for (const [join, template] of words.joins) {
    const match = new RegExp(`(?<![\\p{L}])(?:${join.source})`, "iu").exec(before);
    if (!match) continue;
    const start = range.start - match[0].length;
    const replacement = template
      .replace("$0", match[0].trim().split(" ")[0] ?? "")
      .replace("%", noun);
    return {
      start,
      end: range.end,
      replacement: startsSentence(text, start) ? inCapitalsOf("Aa", replacement) : replacement,
    };
  }
  const alone = (words.joins.at(-1)?.[1] ?? "%").replace("%", noun);
  return {
    ...range,
    replacement: startsSentence(text, range.start) ? inCapitalsOf("Aa", alone) : alone,
  };
}

/** The details a draft in one of these languages gives away. */
export function localDetails(
  text: string,
  changes: readonly Change[],
  language: KnownLanguage,
  words: DetailWords,
): LocalDetail[] {
  const found: LocalDetail[] = [];
  const used = new Uint8Array(text.length);
  const add = (category: DetailCategory, ranges: readonly TextRange[], edits: TextEdit[]): void => {
    const [first] = ranges;
    if (!first || ranges.some(({ start, end }) => used.subarray(start, end).includes(1))) return;
    for (const { start, end } of [...ranges, ...edits]) used.fill(1, start, end);
    found.push({ category, name: text.slice(first.start, first.end), ranges, edits });
  };
  /** Add a place, an employer or a school, and every later mention of its name. */
  const addKind = (category: "place" | "employer" | "school", range: TextRange, noun: string) => {
    const name = text.slice(range.start, range.end);
    if (used.subarray(range.start, range.end).includes(1)) return;
    const pattern = new RegExp(
      `(?<![\\p{L}\\p{N}])${escapeForPattern(name)}(?![\\p{L}\\p{N}])`,
      "gu",
    );
    const places = findAll(text, pattern)
      .filter(({ start, end }) => !used.subarray(start, end).includes(1))
      .map(({ start, end }) => ({ start, end }));
    add(
      category,
      places,
      places.map((place) => editToKind(text, place, noun, words)),
    );
  };
  /** Where the named part of a phrase stands. */
  const namedIn = (pattern: RegExp): Array<{ range: TextRange; name: string; before: string }> =>
    [...text.matchAll(pattern)].map((match) => {
      const name = (match.groups?.name ?? "").replace(/[.-]+$/, "");
      const start = match.index + match[0].lastIndexOf(match.groups?.name ?? "");
      return {
        name,
        range: { start, end: start + name.length },
        before: match[0].slice(0, start - match.index),
      };
    });

  const isTown = (name: string): boolean =>
    !isCountry(name, language) && !words.regions.test(name) && !words.noNames.test(name);

  for (const { start, end } of findAll(text, words.addresses)) {
    add("street-address", [{ start, end }], [{ start, end, replacement: words.address }]);
  }
  for (const { start, end } of findAll(text, words.numbers)) {
    add("phone", [{ start, end }], [{ start, end, replacement: words.number }]);
  }
  for (const [pattern, noun] of [
    [words.universityNames, words.university],
    [words.schoolNames, words.school],
  ] as const) {
    for (const { start, end } of findAll(text, pattern)) addKind("school", { start, end }, noun);
  }
  for (const { name, range, before } of namedIn(words.employerCues)) {
    const city = isTown(name) ? cityAtStartOf(name) : null;
    if (words.regions.test(name)) continue;
    if (city) {
      addKind("place", { start: range.start, end: range.start + city.length }, words.place);
    } else if (
      !isCountry(name, language) &&
      words.isEmployer(name, before) &&
      !(isForSomeone(before) && isPlainFirstName(name.split(" ")[0] ?? ""))
    ) {
      addKind("employer", range, words.employer);
    }
  }
  const placePhrases = words.trips.test(text)
    ? namedIn(words.placeCues)
    : [...namedIn(words.placeCues), ...namedIn(words.inPlace)];
  for (const { name, range } of placePhrases) {
    if (name === "Natal" && BEFORE_CHRISTMAS.test(justBefore(text, range.start))) continue;
    const city = isTown(name) ? cityAtStartOf(name) : null;
    if (city) addKind("place", { start: range.start, end: range.start + city.length }, words.place);
  }
  for (const { name, range } of namedIn(words.titles)) {
    // A surname given another way than Stand-In would have to know: any will do.
    if (!words.noNames.test(name)) add("name", [range], [{ ...range, replacement: "Doe" }]);
  }
  for (const { name, range } of words.people ? namedIn(words.people) : []) {
    const isKnown = changes.some(
      ({ startIndex, endIndex }) => startIndex < range.end && range.start < endIndex,
    );
    if (isKnown || words.noNames.test(name)) continue;
    add("name", [range], [{ ...range, replacement: name.includes(" ") ? "Alex Doe" : "Alex" }]);
  }
  for (const { name, range } of namedIn(words.homes)) {
    if (isTown(name)) addKind("place", range, words.place);
  }
  // "chez Decathlon à Lille": what follows an employer or a school is where it is.
  const workplaces = found.filter(
    ({ category }) => category === "employer" || category === "school",
  );
  for (const { name, range, before } of namedIn(words.inPlace)) {
    const start = range.start - before.length;
    const follows = workplaces.some(({ ranges }) => ranges.some(({ end }) => end + 1 === start));
    if (follows && isTown(name)) addKind("place", range, words.place);
  }
  for (const { index } of text.matchAll(/ \((?=\p{Lu})/gu)) {
    const name = /^\p{Lu}[\p{L}-]+(?=\))/u.exec(text.slice(index + 2))?.[0];
    if (!name || !isTown(name)) continue;
    if (workplaces.some(({ ranges }) => ranges.some(({ end }) => end === index))) {
      const range = { start: index, end: index + name.length + 3 };
      add("place", [range], [{ ...range, replacement: "" }]);
    }
  }
  for (const match of text.matchAll(words.dates)) {
    const range = { start: match.index, end: match.index + match[0].length };
    const month = match.groups?.month ?? "";
    add("date", [range], [{ ...range, replacement: `${words.inMonth} ${month}` }]);
  }

  for (const change of changes) {
    const range = { start: change.startIndex, end: change.endIndex };
    const { category, original } = change;
    if (category === "name" && isNoName(original, language, words)) continue;
    if (category === "place" || category === "employer") {
      if (original === "Natal" && BEFORE_CHRISTMAS.test(justBefore(text, range.start))) continue;
      if (isCountry(original, language) || words.regions.test(original)) continue;
      addKind(category, range, category === "place" ? words.place : words.employer);
    } else if (category === "school") {
      addKind("school", range, words.school);
    } else if (NUMBER_CATEGORIES.has(category)) {
      add(category, [range], [{ ...range, replacement: words.number }]);
    } else if (category === "street-address") {
      add(category, [range], [{ ...range, replacement: words.address }]);
    } else if (WORDED_IN_ENGLISH.has(category)) {
      add(category, [range], []);
    }
  }
  for (const match of text.matchAll(words.ages)) {
    const age = match.groups?.age ?? match.groups?.alone ?? match.groups?.bracket ?? "";
    const start = match.index + match[0].lastIndexOf(age);
    const range = { start, end: start + age.length };
    if (changes.some((change) => change.startIndex < range.end && start < change.endIndex))
      continue;
    const low = Number(age) - (Number(age) % 5);
    add("age", [range], [{ ...range, replacement: `${low}-${low + 4}` }]);
  }
  return found;
}

/** Whether a change of Stand-In's is reworded by `localDetails`, and not to be used as it is. */
export function isReworded(
  { category, original }: Change,
  language: KnownLanguage,
  words: DetailWords,
): boolean {
  return (
    category === "place" ||
    category === "employer" ||
    category === "school" ||
    category === "street-address" ||
    NUMBER_CATEGORIES.has(category) ||
    WORDED_IN_ENGLISH.has(category) ||
    (category === "name" && isNoName(original, language, words))
  );
}
