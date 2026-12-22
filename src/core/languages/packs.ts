/** Each language's lists, English's aside: those are in the checks themselves. */
import { FRENCH } from "./french.ts";
import { GERMAN } from "./german.ts";
import type { KnownLanguage, Language } from "./language.ts";
import type { LanguagePack } from "./pack.ts";
import { PORTUGUESE } from "./portuguese.ts";
import { SPANISH } from "./spanish.ts";

const PACKS: Readonly<Partial<Record<Language, LanguagePack>>> = {
  es: SPANISH,
  fr: FRENCH,
  de: GERMAN,
  pt: PORTUGUESE,
};

/** The lists for a language; undefined for English and for one Pen Name has none for. */
export function packOf(language: Language): LanguagePack | undefined {
  return PACKS[language];
}

/** Whether Pen Name has lists for a language. */
export function isKnown(language: Language): language is KnownLanguage {
  return language !== "other";
}
