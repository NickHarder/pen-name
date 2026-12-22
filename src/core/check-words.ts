/**
 * Word habits: pet phrases and filler, internet shorthand, words from one region, emoji and
 * laughter. Each entry is matched as whole words, case aside, and says what it becomes when fixed:
 * a plainer word, or nothing.
 */
import { escapeForPattern, findAll, inCapitalsOf, removalEdit } from "./text-edits.ts";
import type { FoundTell, TellGroup, TextEdit } from "./types.ts";

/** One word habit. `replacement` undefined leaves it to the writer; "" removes it. */
interface WordHabit {
  readonly phrase: string;
  readonly replacement: string | undefined;
  /** For regional words, where it is from. */
  readonly region?: string;
}

/** Filler and pet phrases many people lean on, and what each becomes. */
const PET_PHRASES: readonly WordHabit[] = [
  { phrase: "to be honest", replacement: "" },
  { phrase: "to be fair", replacement: "" },
  { phrase: "honestly", replacement: "" },
  { phrase: "literally", replacement: "" },
  { phrase: "basically", replacement: "" },
  { phrase: "genuinely", replacement: "" },
  { phrase: "definitely", replacement: "" },
  { phrase: "totally", replacement: "" },
  { phrase: "at the end of the day", replacement: "in the end" },
  { phrase: "for what it's worth", replacement: "" },
  { phrase: "in my humble opinion", replacement: "I think" },
  { phrase: "in my opinion", replacement: "I think" },
  { phrase: "that being said", replacement: "still" },
  { phrase: "having said that", replacement: "still" },
  { phrase: "needless to say", replacement: "" },
  { phrase: "if you will", replacement: "" },
  { phrase: "if that makes sense", replacement: "" },
  { phrase: "just saying", replacement: "" },
  { phrase: "just my two cents", replacement: "" },
  { phrase: "just my 2 cents", replacement: "" },
  { phrase: "my two cents", replacement: "" },
  { phrase: "hands down", replacement: "" },
  { phrase: "long story short", replacement: "" },
  { phrase: "the thing is", replacement: "" },
  { phrase: "for the record", replacement: "" },
  { phrase: "no offense", replacement: "" },
  { phrase: "no offence", replacement: "" },
  { phrase: "not gonna lie", replacement: "" },
  { phrase: "as it were", replacement: "" },
  { phrase: "to be perfectly honest", replacement: "" },
  { phrase: "full stop", replacement: "" },
  { phrase: "anyways", replacement: "anyway" },
  { phrase: "irregardless", replacement: "regardless" },
  { phrase: "lowkey", replacement: "" },
  { phrase: "low key", replacement: "" },
  { phrase: "highkey", replacement: "" },
  { phrase: "deadass", replacement: "" },
  { phrase: "fr", replacement: "" },
  { phrase: "no cap", replacement: "" },
];

/** Internet shorthand, and what each means in full. */
const SHORTHAND: readonly WordHabit[] = [
  { phrase: "tbh", replacement: "" },
  { phrase: "tbf", replacement: "" },
  { phrase: "imo", replacement: "I think" },
  { phrase: "imho", replacement: "I think" },
  { phrase: "fwiw", replacement: "" },
  { phrase: "afaik", replacement: "as far as I know" },
  { phrase: "iirc", replacement: "if I remember right" },
  { phrase: "ymmv", replacement: "" },
  { phrase: "idk", replacement: "I don't know" },
  { phrase: "idc", replacement: "I don't care" },
  { phrase: "ngl", replacement: "" },
  { phrase: "smh", replacement: "" },
  { phrase: "irl", replacement: "in person" },
  { phrase: "btw", replacement: "by the way" },
  { phrase: "fyi", replacement: "" },
  { phrase: "tho", replacement: "though" },
  { phrase: "thru", replacement: "through" },
  { phrase: "u", replacement: "you" },
  { phrase: "ur", replacement: "your" },
  { phrase: "r", replacement: "are" },
  { phrase: "pls", replacement: "please" },
  { phrase: "plz", replacement: "please" },
  { phrase: "ppl", replacement: "people" },
  { phrase: "bc", replacement: "because" },
  { phrase: "b/c", replacement: "because" },
  { phrase: "cuz", replacement: "because" },
  { phrase: "coz", replacement: "because" },
  { phrase: "w/", replacement: "with" },
  { phrase: "w/o", replacement: "without" },
  { phrase: "gonna", replacement: "going to" },
  { phrase: "wanna", replacement: "want to" },
  { phrase: "gotta", replacement: "have to" },
  { phrase: "kinda", replacement: "kind of" },
  { phrase: "sorta", replacement: "sort of" },
  { phrase: "dunno", replacement: "don't know" },
  { phrase: "def", replacement: "definitely" },
  { phrase: "prob", replacement: "probably" },
  { phrase: "probs", replacement: "probably" },
  { phrase: "rn", replacement: "right now" },
  { phrase: "atm", replacement: "at the moment" },
  { phrase: "obv", replacement: "obviously" },
  { phrase: "abt", replacement: "about" },
  { phrase: "thx", replacement: "thanks" },
  { phrase: "ty", replacement: "thanks" },
  { phrase: "np", replacement: "no problem" },
  { phrase: "yall", replacement: "you all" },
  { phrase: "yeah", replacement: "yes" },
  { phrase: "yep", replacement: "yes" },
  { phrase: "yup", replacement: "yes" },
  { phrase: "nope", replacement: "no" },
  { phrase: "nah", replacement: "no" },
];

/** Words that place a writer in one region, and a word anyone would use. */
const REGIONAL_WORDS: readonly WordHabit[] = [
  { phrase: "y'all", replacement: "you all", region: "the US South" },
  { phrase: "all y'all", replacement: "all of you", region: "the US South" },
  { phrase: "fixing to", replacement: "about to", region: "the US South" },
  { phrase: "might could", replacement: "might", region: "the US South" },
  { phrase: "hella", replacement: "very", region: "Northern California" },
  { phrase: "bubbler", replacement: "water fountain", region: "Wisconsin or New England" },
  { phrase: "ope", replacement: "", region: "the US Midwest" },
  { phrase: "youse", replacement: "you", region: "the US Northeast, Ireland or Australia" },
  { phrase: "yinz", replacement: "you", region: "Pittsburgh" },
  { phrase: "you guys", replacement: undefined, region: "North America" },
  { phrase: "eh", replacement: "", region: "Canada" },
  { phrase: "toque", replacement: "hat", region: "Canada" },
  { phrase: "washroom", replacement: "bathroom", region: "Canada" },
  { phrase: "loonie", replacement: "dollar", region: "Canada" },
  { phrase: "double-double", replacement: "coffee", region: "Canada" },
  { phrase: "reckon", replacement: "think", region: "the UK, Australia or the US South" },
  { phrase: "mate", replacement: undefined, region: "the UK or Australia" },
  { phrase: "innit", replacement: "", region: "the UK" },
  { phrase: "bloody", replacement: "", region: "the UK or Australia" },
  { phrase: "bloke", replacement: "man", region: "the UK or Australia" },
  { phrase: "blokes", replacement: "men", region: "the UK or Australia" },
  { phrase: "quid", replacement: "pounds", region: "the UK" },
  { phrase: "a fortnight", replacement: "two weeks", region: "the UK, Ireland or Australia" },
  { phrase: "fortnight", replacement: "two weeks", region: "the UK, Ireland or Australia" },
  { phrase: "loo", replacement: "bathroom", region: "the UK" },
  { phrase: "knackered", replacement: "exhausted", region: "the UK" },
  { phrase: "gutted", replacement: "very disappointed", region: "the UK" },
  { phrase: "chuffed", replacement: "pleased", region: "the UK" },
  { phrase: "cheeky", replacement: undefined, region: "the UK" },
  { phrase: "brilliant", replacement: "great", region: "the UK or Ireland" },
  { phrase: "lorry", replacement: "truck", region: "the UK" },
  { phrase: "queue", replacement: "line", region: "the UK" },
  { phrase: "trainers", replacement: "sneakers", region: "the UK" },
  { phrase: "jumper", replacement: "sweater", region: "the UK or Australia" },
  { phrase: "uni", replacement: "university", region: "the UK, Ireland or Australia" },
  { phrase: "a level", replacement: undefined, region: "the UK" },
  { phrase: "a levels", replacement: undefined, region: "the UK" },
  { phrase: "gcse", replacement: undefined, region: "the UK" },
  { phrase: "gcses", replacement: undefined, region: "the UK" },
  { phrase: "petrol", replacement: "fuel", region: "the UK, Ireland or Australia" },
  { phrase: "aye", replacement: "yes", region: "Scotland or Northern England" },
  { phrase: "wee", replacement: "small", region: "Scotland or Ireland" },
  { phrase: "lass", replacement: "girl", region: "Scotland or Northern England" },
  { phrase: "craic", replacement: "fun", region: "Ireland" },
  { phrase: "eejit", replacement: "idiot", region: "Ireland" },
  { phrase: "arvo", replacement: "afternoon", region: "Australia" },
  { phrase: "brekkie", replacement: "breakfast", region: "Australia" },
  { phrase: "heaps", replacement: "a lot", region: "Australia or New Zealand" },
  { phrase: "keen", replacement: "eager", region: "Australia, New Zealand or the UK" },
  { phrase: "servo", replacement: "gas station", region: "Australia" },
  { phrase: "bottle-o", replacement: "liquor store", region: "Australia" },
  { phrase: "sweet as", replacement: "great", region: "New Zealand" },
  { phrase: "chur", replacement: "thanks", region: "New Zealand" },
  { phrase: "jandals", replacement: "sandals", region: "New Zealand" },
  { phrase: "lekker", replacement: "great", region: "South Africa" },
  { phrase: "braai", replacement: "barbecue", region: "South Africa" },
  { phrase: "prepone", replacement: "bring forward", region: "India" },
  { phrase: "do the needful", replacement: "do what is needed", region: "India" },
  { phrase: "kindly revert", replacement: "please reply", region: "India" },
  { phrase: "lakh", replacement: undefined, region: "South Asia" },
  { phrase: "crore", replacement: undefined, region: "South Asia" },
  { phrase: "lah", replacement: "", region: "Singapore or Malaysia" },
];

/** Laughter written out, and emoticons. */
const LAUGHTER_PATTERN =
  /(?<![\p{L}\p{N}])(?:lol+|lmf?ao+|rofl|lulz|kek|(?:ha){2,}h?|(?:he){2,}h?|(?:ja){2,}|(?:ah){2,}a?|x+d+)(?![\p{L}\p{N}])|(?<!\S)(?:[:;=][-^']?[)(DPpO3/\\|*]+|<3+|\^_*\^|-_+-|[oO0]_+[oO0]|¯\\_\(ツ\)_\/¯)(?!\S)/giu;

/** Emoji, as pictographs with their joiners and skin tones. */
const EMOJI_PATTERN =
  /(?:\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?)*)+|[\u{1F1E6}-\u{1F1FF}]{2}/gu;

/** The whole-word pattern for a phrase: letters on neither side, any spacing between words. */
function phrasePattern(phrase: string): RegExp {
  const body = phrase
    .split(/\s+/)
    .map((word) => escapeForPattern(word).replace(/'/g, "['’]?"))
    .join("[ \\t]+");
  return new RegExp(`(?<![\\p{L}\\p{N}'’/])${body}(?![\\p{L}\\p{N}'’])`, "giu");
}

/** Match each habit of a list; one tell per habit found. */
function checkHabits(
  text: string,
  habits: readonly WordHabit[],
  describe: (
    habit: WordHabit,
    written: string,
  ) => Pick<FoundTell, "key" | "label" | "why" | "fixLabel" | "weight"> & {
    group: TellGroup;
  },
): FoundTell[] {
  const tells: FoundTell[] = [];
  const taken: Array<{ start: number; end: number }> = [];
  // Longer phrases first, so "all y'all" is not also "y'all".
  const ordered = [...habits].sort((first, second) => second.phrase.length - first.phrase.length);
  for (const habit of ordered) {
    const matches = findAll(text, phrasePattern(habit.phrase)).filter(
      (match) => !taken.some((range) => match.start < range.end && range.start < match.end),
    );
    // A lone "r" or "u" is often a list letter or a variable; only count them in a sentence.
    const kept = matches.filter((match) => {
      if (habit.phrase.length > 1 || habit.phrase === "w/") {
        return true;
      }
      return (
        /\p{L}\s+$/u.test(text.slice(Math.max(0, match.start - 20), match.start)) &&
        /^\s+\p{L}/u.test(text.slice(match.end, match.end + 20))
      );
    });
    if (kept.length === 0) {
      continue;
    }
    taken.push(...kept);
    const edits: TextEdit[] =
      habit.replacement === undefined
        ? []
        : kept.map((match) =>
            habit.replacement === ""
              ? removalEdit(text, match)
              : {
                  start: match.start,
                  end: match.end,
                  replacement: inCapitalsOf(match.text, habit.replacement as string),
                },
          );
    tells.push({
      ...describe(habit, kept[0]?.text ?? habit.phrase),
      ranges: kept.map(({ start, end }) => ({ start, end })),
      edits,
    });
  }
  return tells;
}

/** Pet phrases and filler. */
export function checkPetPhrases(text: string): FoundTell[] {
  return checkHabits(text, PET_PHRASES, (habit, written) => ({
    key: `phrase:${habit.phrase.toLowerCase()}`,
    group: "phrases",
    label: `“${written}”`,
    why: "Filler you lean on is one of the strongest style tells.",
    fixLabel: habit.replacement ? `Write “${habit.replacement}”` : "Take it out",
    weight: 1,
  }));
}

/** Internet shorthand. */
export function checkShorthand(text: string): FoundTell[] {
  return checkHabits(text, SHORTHAND, (habit, written) => ({
    key: `shorthand:${habit.phrase.toLowerCase()}`,
    group: "shorthand",
    label: `“${written}”`,
    why: "Which shorthand you use, and how, is a personal habit.",
    fixLabel: habit.replacement ? `Write “${habit.replacement}”` : "Take it out",
    weight: 1,
  }));
}

/** Words from one region. */
export function checkRegionalWords(text: string): FoundTell[] {
  return checkHabits(text, REGIONAL_WORDS, (habit, written) => ({
    key: `regional:${habit.phrase.toLowerCase()}`,
    group: "regional",
    label: `“${written}”, heard mostly in ${habit.region ?? "one region"}`,
    why: "Regional words narrow down where you live.",
    fixLabel: habit.replacement ? `Write “${habit.replacement}”` : "Take it out",
    weight: 2,
  }));
}

/** Emoji, emoticons and laughter. */
export function checkEmojiAndLaughter(text: string): FoundTell[] {
  const tells: FoundTell[] = [];
  const emoji = findAll(text, EMOJI_PATTERN).filter((match) => !/^[©®™‼⁉]$/.test(match.text));
  if (emoji.length > 0) {
    const kinds = [...new Set(emoji.map((match) => match.text))].slice(0, 4).join(" ");
    tells.push({
      key: "emoji:emoji",
      group: "emoji",
      label: `Emoji (${kinds})`,
      why: "Which emoji you pick, and where, is a personal habit.",
      ranges: emoji.map(({ start, end }) => ({ start, end })),
      edits: emoji.map((match) => removalEdit(text, match)),
      fixLabel: "Remove emoji",
      weight: 1,
    });
  }
  const laughter = findAll(text, LAUGHTER_PATTERN);
  if (laughter.length > 0) {
    const kinds = [...new Set(laughter.map((match) => match.text.toLowerCase()))].slice(0, 3);
    tells.push({
      key: `emoji:laughter`,
      group: "emoji",
      label: `Laughter and faces (${kinds.join(", ")})`,
      why: "“haha”, “lol” or “:)”: the form you use is a habit.",
      ranges: laughter.map(({ start, end }) => ({ start, end })),
      edits: laughter.map((match) => removalEdit(text, match)),
      fixLabel: "Remove them",
      weight: 1,
    });
  }
  return tells;
}
