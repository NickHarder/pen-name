/**
 * Punctuation and capitals: the habits a hand makes without thinking (two spaces after a full
 * stop, ellipses, dashes, "!!", a lowercase "i", smart quotes from a phone), each one a tell, each
 * with a mechanical fix to the plainest form.
 */

import type { Language } from "./languages/language.ts";
import { findAll, inCapitalsOf, justBefore, startsSentence } from "./text-edits.ts";
import type { FoundTell, TextEdit } from "./types.ts";

/** A punctuation habit: its pattern, its words and how it is fixed. */
interface PunctuationHabit {
  readonly key: string;
  readonly label: string;
  readonly why: string;
  readonly fixLabel: string;
  readonly pattern: RegExp;
  /** The fix for one match, or undefined to leave it. */
  readonly fix: (
    text: string,
    match: { start: number; end: number; text: string },
    language: Language,
  ) => string | undefined;
  /** How many matches it takes before the habit is worth a tell. */
  readonly fewestMatches?: number;
  /** The only languages it is a habit in; every one when not given. */
  readonly onlyIn?: readonly Language[];
  /** The languages where everyone writes so. */
  readonly usualIn?: readonly Language[];
}

/** What an ellipsis becomes: a full stop before a new sentence, a comma otherwise. */
function ellipsisReplacement(text: string, end: number): string {
  const after = text.slice(end, end + 40);
  if (/^\s*$/.test(after) || /^[ \t]*\n/.test(after) || /^\s+[\p{Lu}]/u.test(after)) {
    return ".";
  }
  if (/^\s*[,.;:!?]/.test(after)) {
    return "";
  }
  return /^\s/.test(after) ? "," : ", ";
}

/** What a dash between words becomes: a comma and a space. */
function dashReplacement(text: string, start: number): string {
  return /[,;:]/.test(text.charAt(start - 1)) ? " " : ", ";
}

/** The habits, in the order the panel lists them. */
const PUNCTUATION_HABITS: readonly PunctuationHabit[] = [
  {
    key: "punctuation:double-space",
    label: "Two spaces after a full stop",
    why: "A typing habit few people share.",
    fixLabel: "Use one space",
    pattern: /(?<=[.!?]["”’)]?)[ \u00a0]{2,}(?=\S)/g,
    fix: () => " ",
  },
  {
    key: "punctuation:ellipsis",
    label: "Ellipses (...)",
    why: "How often you trail off is part of your voice.",
    fixLabel: "Use full stops and commas",
    // Not the dots of a path ("../notes").
    pattern: /(?<![ \t])[ \t]*(?:(?<!\.)\.{2,}(?![./\\])|…)/g,
    fix: (text, match) => {
      // "(tennis, swimming, etc...)": a bracket needs no mark, "etc" its stop.
      if (/^[)\]]/.test(text.slice(match.end))) {
        return /\betc$/i.test(justBefore(text, match.start)) ? "." : "";
      }
      return ellipsisReplacement(text, match.end);
    },
  },
  {
    key: "punctuation:dash",
    label: "Dashes between words (—, --)",
    why: "Dash style differs from writer to writer.",
    fixLabel: "Use commas",
    pattern: /(?<![ \t-])[ \t]*(?:—|–|--+)[ \t]*|(?<=\p{L}) - (?=\p{L})/gu,
    fix: (text, match) => {
      const before = text.charAt(match.start - 1);
      const after = text.charAt(match.end);
      // A rule across the page, a list's dash or a signature's is not a dash between words.
      if (!/\S/.test(before) || !/\S/.test(after)) {
        return undefined;
      }
      // Nor is a range ("3–4", "Monday–Friday") or a command's option ("--force").
      if (/\d/.test(before) && /\d/.test(after)) {
        return undefined;
      }
      if (match.text === "–" || /^[ \t]+--$/.test(match.text)) {
        return undefined;
      }
      return dashReplacement(text, match.start);
    },
  },
  {
    key: "punctuation:repeated-marks",
    label: "Doubled marks (!!, ??, ?!)",
    why: "Stacked marks are a strong personal habit.",
    fixLabel: "Use one mark",
    pattern: /[!?]*(?:!!|\?\?|\?!|!\?)[!?]*/g,
    fix: (_text, match) => (match.text.includes("?") ? "?" : "!"),
  },
  {
    key: "punctuation:space-before-mark",
    label: "A space before ? or !",
    why: "Common in French typing, rare in English.",
    fixLabel: "Remove the space",
    usualIn: ["fr", "other"],
    pattern: /(?<=\p{L}) +(?=[?!:;](?:\s|$))/gu,
    fix: () => "",
  },
  {
    key: "punctuation:smart-quotes",
    label: "Curly quotes (“ ” ’)",
    why: "They show the device or app you typed on.",
    fixLabel: "Use straight quotes",
    pattern: /[“”„‘’‚]/g,
    fix: (_text, match) => (/[“”„]/.test(match.text) ? '"' : "'"),
  },
  {
    key: "punctuation:lowercase-i",
    label: "A lowercase “i” for “I”",
    why: "A casual habit that carries from post to post.",
    fixLabel: "Capitalise “I”",
    onlyIn: ["en"],
    pattern:
      /(?<![\p{L}\p{N}'’.(-])(?!i\.(?:e\b|\s*\p{Ll}))i(?=(?:'|’)(?:m|ve|ll|d)\b|\s|[,.!?;:]|$)/gu,
    fix: () => "I",
  },
  {
    key: "punctuation:lowercase-starts",
    label: "Sentences that start in lowercase",
    why: "An all-lowercase style is easy to spot across posts.",
    fixLabel: "Capitalise sentence starts",
    usualIn: ["other"],
    pattern: /(?<![^\s"“(¿¡])\p{Ll}(?=[\p{Ll}']*(?![\p{L}\p{N}_]))/gu,
    fix: (text, match) => {
      if (!startsSentence(text, match.start)) {
        return undefined;
      }
      // A line broken after a comma or in mid-sentence goes on; it doesn't start.
      if (/[^.!?\s][ \t]*\n[ \t]*$/.test(justBefore(text, match.start))) {
        return undefined;
      }
      // A link or code at the start of a line is left alone.
      if (
        /^[a-z][\w.-]*(?:\.[a-z]{2,}|:\/\/|\(|\/)/i.test(text.slice(match.start, match.start + 30))
      ) {
        return undefined;
      }
      return match.text.toUpperCase();
    },
    fewestMatches: 2,
  },
  {
    key: "punctuation:shouting",
    label: "Words in capitals for emphasis",
    why: "How you stress words is part of your voice.",
    fixLabel: "Lowercase them",
    onlyIn: ["en"],
    pattern: /(?<![\p{L}\p{N}_'’-])[A-Z]{3,}(?:['’][A-Z]{1,2})?(?![\p{L}\p{N}_-])/gu,
    fix: (text, match) => {
      // Only words people shout: any other word in capitals may be an acronym (OSHA, HIPAA).
      if (!STRESSED_WORDS.has(match.text.toLowerCase().replace(/’/g, "'"))) {
        return undefined;
      }
      // A whole line in capitals is a heading, not stress.
      const lineEnd = text.indexOf("\n", match.end);
      const line = text.slice(
        text.lastIndexOf("\n", match.start) + 1,
        lineEnd === -1 ? text.length : lineEnd,
      );
      if (
        line === line.toUpperCase() &&
        line.replace(/[^A-Za-z]/g, "").length > match.text.length + 6
      ) {
        return undefined;
      }
      const lower = match.text.toLowerCase();
      return startsSentence(text, match.start) ? inCapitalsOf("Aa", lower) : lower;
    },
  },
  {
    key: "punctuation:asterisk-stress",
    label: "Stress with *asterisks*",
    why: "A marking habit that carries from post to post.",
    fixLabel: "Remove the asterisks",
    pattern: /(?<![\w*])\*(?!\s)([^*\n\uE000]{1,40}?)(?<!\s)\*(?![\w*])/g,
    fix: (text, match) => text.slice(match.start + 1, match.end - 1),
  },
  {
    key: "punctuation:tilde",
    label: "Tildes (~)",
    why: "A rare habit that stands out.",
    fixLabel: "Remove the tildes",
    pattern: /(?<=[^\s~])~(?=\s|$)|(?<=\s|^)~(?=\d)/g,
    fix: (text, match, language) => {
      if (!/\d/.test(text.charAt(match.end))) return "";
      return language === "en" ? "about " : undefined;
    },
  },
  {
    key: "punctuation:ampersand",
    label: "“&” for “and”",
    why: "A small habit that carries from post to post.",
    fixLabel: "Write “and”",
    onlyIn: ["en"],
    pattern: /(?<=\p{L}) & (?=\p{L})/gu,
    fix: (text, match) =>
      // Two names joined by "&" are a name ("Johnson & Johnson").
      /\p{Lu}/u.test(text.charAt(match.end)) ? undefined : " and ",
  },
];

/** The words people write in capitals to stress them, spaces between. */
const STRESSED_WORDS: ReadonlySet<string> = new Set(
  (
    "absolutely actually after again all already always and any anyone anything anywhere " +
    "are awful awesome bad because been before best better big both but can can't cannot " +
    "completely constantly could could've couldn't crazy definitely did didn't disgusting " +
    "does doesn't don't done during each either else enough entire entirely even ever " +
    "every everyone everybody everything everywhere exactly extremely fake false far " +
    "finally first five for forever forty four free from full garbage get give going gone " +
    "good got great had hate hated have haven't help her here his hours how huge hundred " +
    "insane isn't it's just know last least less let literally long look love loved many " +
    "matter maybe mean months more most much must myself need needs never new nobody none " +
    "not nothing now off once one only other our out over own people perfect period please " +
    "really refuse ridiculous right same seriously should shouldn't since single some " +
    "someone something soon still stop stupid such sure terrible than that that's the " +
    "their them then there these they thing think this those thousand three time times " +
    "today told tomorrow too total totally trash true two ugh under unless until use very " +
    "wait want was wasn't way weeks were weren't what when where which while whole why " +
    "will with without won't work worse worst would wouldn't wow wrong years yes yesterday " +
    "you you're your yourself zero"
  ).split(" "),
);

/** Every punctuation tell in a draft. */
export function checkPunctuation(text: string, language: Language = "en"): FoundTell[] {
  const tells: FoundTell[] = [];
  for (const habit of PUNCTUATION_HABITS) {
    if (habit.usualIn?.includes(language) || !(habit.onlyIn?.includes(language) ?? true)) {
      continue;
    }
    const edits: TextEdit[] = [];
    for (const match of findAll(text, habit.pattern)) {
      const replacement = habit.fix(text, match, language);
      if (replacement !== undefined) {
        edits.push({ start: match.start, end: match.end, replacement });
      }
    }
    if (edits.length < (habit.fewestMatches ?? 1)) {
      continue;
    }
    tells.push({
      key: habit.key,
      group: "punctuation",
      label: habit.label,
      why: habit.why,
      ranges: edits.map(({ start, end }) => ({ start, end })),
      edits,
      fixLabel: habit.fixLabel,
      weight: 1,
    });
  }
  return tells;
}
