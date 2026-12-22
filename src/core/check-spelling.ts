/**
 * British and American spelling. Which one a person writes in narrows down where they grew up, so
 * a draft in the other one from the spelling the person chose is a tell, fixed by swapping each
 * word for its counterpart in the same capitals.
 */
import { inCapitalsOf, justBefore, startsSentence, wordsOf } from "./text-edits.ts";
import type { FoundTell, SpellingChoice, TextEdit, TextRange } from "./types.ts";

/** One spelling pair. */
interface SpellingPair {
  readonly american: string;
  readonly british: string;
  /**
   * Whether the American form also marks a writer as American. "While" does not (British writers
   * use it too), so "whilst" is a British tell but "while" is no American one.
   */
  readonly americanIsATell: boolean;
}

/** Stems spelled -or in American and -our in British, with the endings both take. */
const OR_OUR_STEMS = [
  "col",
  "fav",
  "flav",
  "hon",
  "hum",
  "lab",
  "neighb",
  "behavi",
  "rum",
  "harb",
  "vap",
  "od",
  "arm",
  "savi",
  "parl",
  "endeav",
  "vig",
  "rig",
  "splend",
  "clam",
  "ferv",
];

/** Endings an -or/-our stem takes, besides none. */
const OR_OUR_ENDINGS = [
  "",
  "s",
  "ed",
  "ing",
  "ite",
  "ites",
  "ful",
  "less",
  "able",
  "ably",
  "er",
  "ers",
  "al",
  "ally",
  "y",
];

/** Stems spelled -ize in American and -ise in British, with the endings both take. */
const IZE_ISE_STEMS = [
  "real",
  "organ",
  "recogn",
  "apolog",
  "critic",
  "emphas",
  "priorit",
  "summar",
  "minim",
  "maxim",
  "optim",
  "categor",
  "special",
  "general",
  "normal",
  "final",
  "stabil",
  "util",
  "memor",
  "author",
  "civil",
  "colon",
  "familiar",
  "fantas",
  "fertil",
  "global",
  "harmon",
  "hospital",
  "legal",
  "local",
  "modern",
  "neutral",
  "personal",
  "popular",
  "public",
  "rational",
  "sanit",
  "symbol",
  "sympath",
  "visual",
  "vocal",
  "stigmat",
  "standard",
  "custom",
  "monet",
  "capital",
  "character",
  "patron",
  "termin",
  "jeopard",
  "mobil",
  "industrial",
  "commercial",
  "computer",
  "digit",
  "energ",
  "equal",
  "initial",
  "internal",
  "material",
  "moral",
  "national",
  "natural",
  "polar",
  "radical",
  "revolution",
  "scrutin",
  "subsid",
  "trivial",
  "vandal",
];

/** Endings an -ize/-ise stem takes. */
const IZE_ENDINGS: ReadonlyArray<readonly [string, string]> = [
  ["ize", "ise"],
  ["izes", "ises"],
  ["ized", "ised"],
  ["izing", "ising"],
  ["izer", "iser"],
  ["izers", "isers"],
  ["ization", "isation"],
  ["izations", "isations"],
];

/** Pairs that follow no pattern above, as [American, British, American is a tell]. */
const OTHER_PAIRS: ReadonlyArray<readonly [string, string, boolean?]> = [
  ["center", "centre"],
  ["centers", "centres"],
  ["centered", "centred"],
  ["theater", "theatre"],
  ["theaters", "theatres"],
  ["liter", "litre"],
  ["liters", "litres"],
  ["fiber", "fibre"],
  ["somber", "sombre"],
  ["caliber", "calibre"],
  ["analyze", "analyse"],
  ["analyzed", "analysed"],
  ["analyzing", "analysing"],
  ["paralyze", "paralyse"],
  ["paralyzed", "paralysed"],
  ["defense", "defence"],
  ["offense", "offence"],
  ["traveled", "travelled"],
  ["traveling", "travelling"],
  ["traveler", "traveller"],
  ["travelers", "travellers"],
  ["canceled", "cancelled"],
  ["canceling", "cancelling"],
  ["labeled", "labelled"],
  ["labeling", "labelling"],
  ["modeling", "modelling"],
  ["modeled", "modelled"],
  ["fueled", "fuelled"],
  ["fueling", "fuelling"],
  ["leveled", "levelled"],
  ["signaled", "signalled"],
  ["counselor", "counsellor"],
  ["jewelry", "jewellery"],
  ["gray", "grey"],
  ["aluminum", "aluminium"],
  ["mom", "mum"],
  ["moms", "mums"],
  ["math", "maths"],
  ["pajamas", "pyjamas"],
  ["cozy", "cosy"],
  ["plow", "plough"],
  ["skeptical", "sceptical"],
  ["skeptic", "sceptic"],
  ["mold", "mould"],
  ["moldy", "mouldy"],
  ["aging", "ageing"],
  ["judgment", "judgement"],
  ["fulfill", "fulfil"],
  ["enrollment", "enrolment"],
  ["airplane", "aeroplane"],
  ["mustache", "moustache"],
  ["maneuver", "manoeuvre"],
  ["pediatric", "paediatric"],
  ["pediatrician", "paediatrician"],
  ["anesthesia", "anaesthesia"],
  ["encyclopedia", "encyclopaedia"],
  ["diarrhea", "diarrhoea"],
  ["tumor", "tumour"],
  ["tumors", "tumours"],
  ["program", "programme", false],
  ["artifact", "artefact"],
  ["pretense", "pretence"],
  ["sulfur", "sulphur"],
  ["yogurt", "yoghurt"],
  ["while", "whilst", false],
  ["among", "amongst", false],
  ["learned", "learnt", false],
  ["spelled", "spelt", false],
  ["dreamed", "dreamt", false],
  ["spilled", "spilt", false],
  ["leaped", "leapt", false],
  ["curb", "kerb", false],
  ["neighborhood", "neighbourhood"],
  ["neighborhoods", "neighbourhoods"],
  ["neighborly", "neighbourly"],
  ["favoritism", "favouritism"],
  ["organizational", "organisational"],
  ["marvelous", "marvellous"],
  ["skillful", "skilful"],
  ["installment", "instalment"],
  ["installments", "instalments"],
  ["kilometer", "kilometre"],
  ["kilometers", "kilometres"],
  ["centimeter", "centimetre"],
  ["centimeters", "centimetres"],
  ["meter", "metre", false],
  ["meters", "metres", false],
  ["tire", "tyre", false],
  ["tires", "tyres", false],
  ["check", "cheque", false],
  ["checks", "cheques", false],
  ["license", "licence", false],
  ["licenses", "licences", false],
  ["practice", "practise", false],
  ["practiced", "practised", false],
  ["practicing", "practising", false],
  ["programs", "programmes", false],
];

/** Every pair, built once. */
function buildPairs(): SpellingPair[] {
  const pairs: SpellingPair[] = [];
  for (const stem of OR_OUR_STEMS) {
    for (const ending of OR_OUR_ENDINGS) {
      pairs.push({
        american: `${stem}or${ending}`,
        british: `${stem}our${ending}`,
        americanIsATell: true,
      });
    }
  }
  for (const stem of IZE_ISE_STEMS) {
    for (const [americanEnding, britishEnding] of IZE_ENDINGS) {
      pairs.push({
        american: `${stem}${americanEnding}`,
        british: `${stem}${britishEnding}`,
        americanIsATell: true,
      });
    }
  }
  for (const [american, british, americanIsATell] of OTHER_PAIRS) {
    pairs.push({ american, british, americanIsATell: americanIsATell ?? true });
  }
  return pairs;
}

/** Each spelling, by the word as written, lowercased: which side it is on and its counterpart. */
const SPELLING_OF_WORD: ReadonlyMap<string, { side: SpellingChoice; counterpart: string }> =
  (() => {
    const byWord = new Map<string, { side: SpellingChoice; counterpart: string }>();
    for (const pair of buildPairs()) {
      // Words spelled the same on both sides ("humorous", "honorary", "advertise") are never
      // built: no stem or ending makes them.
      byWord.set(pair.british, { side: "british", counterpart: pair.american });
      if (pair.americanIsATell) {
        byWord.set(pair.american, { side: "american", counterpart: pair.british });
      }
    }
    return byWord;
  })();

/** The other side of a spelling choice. */
function otherSide(choice: SpellingChoice): SpellingChoice {
  return choice === "american" ? "british" : "american";
}

/** Words that names are often made with, so a capital inside a sentence means the name. */
const WORDS_IN_NAMES: ReadonlySet<string> = new Set(
  "labour labor centre center theatre theater defence defense harbour harbor grey gray".split(" "),
);

/** Whether a word is part of a name ("the Labour Party", "Trade Center"), whose spelling is fixed. */
function isPartOfAName(text: string, word: { readonly text: string } & TextRange): boolean {
  if (!/^\p{Lu}\p{Ll}/u.test(word.text) || startsSentence(text, word.start)) {
    return false;
  }
  return (
    WORDS_IN_NAMES.has(word.text.toLowerCase()) ||
    /\p{Lu}\p{Ll}[\p{L}'’]* $/u.test(justBefore(text, word.start)) ||
    /^ \p{Lu}\p{Ll}/u.test(text.slice(word.end, word.end + 3))
  );
}

/** The tell for spelling in the side the person did not choose, if the draft has any. */
export function checkSpelling(text: string, choice: SpellingChoice): FoundTell[] {
  const wrongSide = otherSide(choice);
  const edits: TextEdit[] = [];
  const examples: string[] = [];
  for (const word of wordsOf(text)) {
    const spelling = SPELLING_OF_WORD.get(word.lower);
    if (!spelling || spelling.side !== wrongSide || isPartOfAName(text, word)) {
      continue;
    }
    edits.push({
      start: word.start,
      end: word.end,
      replacement: inCapitalsOf(word.text, spelling.counterpart),
    });
    if (examples.length < 3 && !examples.includes(word.lower)) {
      examples.push(word.lower);
    }
  }
  if (edits.length === 0) {
    return [];
  }
  const sideName = wrongSide === "british" ? "British" : "American";
  const choiceName = choice === "british" ? "British" : "American";
  return [
    {
      key: `spelling:${wrongSide}`,
      group: "spelling",
      label: `${sideName} spelling (${examples.join(", ")})`,
      why: "Spelling narrows down where you learned to write.",
      ranges: edits.map(({ start, end }) => ({ start, end })),
      edits,
      fixLabel: `Use ${choiceName} spelling`,
      weight: 1,
    },
  ];
}
