/**
 * Punctuation and capitals: the habits a hand makes without thinking (two spaces after a full
 * stop, ellipses, dashes, "!!", a lowercase "i", smart quotes from a phone), each one a tell, each
 * with a mechanical fix to the plainest form.
 */
import { findAll, startsSentence } from "./text-edits.ts";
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
  ) => string | undefined;
  /** How many matches it takes before the habit is worth a tell. */
  readonly fewestMatches?: number;
}

/** What an ellipsis becomes: a full stop before a new sentence, a comma otherwise. */
function ellipsisReplacement(text: string, end: number): string {
  const after = text.slice(end);
  if (/^\s*$/.test(after) || /^\s+[\p{Lu}]/u.test(after)) {
    return ".";
  }
  if (/^\s*[,.;:!?]/.test(after)) {
    return "";
  }
  return /^\s/.test(after) ? "," : ", ";
}

/** What a dash between words becomes: a comma and a space. */
function dashReplacement(text: string, start: number): string {
  return /[,;:]\s*$/.test(text.slice(0, start)) ? " " : ", ";
}

/** The habits, in the order the panel lists them. */
const PUNCTUATION_HABITS: readonly PunctuationHabit[] = [
  {
    key: "punctuation:double-space",
    label: "Two spaces after a full stop",
    why: "A typing habit few people share.",
    fixLabel: "Use one space",
    pattern: /(?<=[.!?]["”’)]?) {2,}(?=\S)/g,
    fix: () => " ",
  },
  {
    key: "punctuation:ellipsis",
    label: "Ellipses (...)",
    why: "How often you trail off is part of your voice.",
    fixLabel: "Use full stops and commas",
    pattern: /[ \t]*(?:\.{2,}|…)/g,
    fix: (text, match) => ellipsisReplacement(text, match.end),
  },
  {
    key: "punctuation:dash",
    label: "Dashes between words (—, --)",
    why: "Dash style differs from writer to writer.",
    fixLabel: "Use commas",
    pattern: /[ \t]*(?:—|–|--+)[ \t]*|(?<=\p{L}) - (?=\p{L})/gu,
    fix: (text, match) => {
      // A range like 1990–2000 or 3–4 is not a dash habit.
      if (/\d$/.test(text.slice(0, match.start)) && /^\d/.test(text.slice(match.end))) {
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
    pattern: /(?<=\p{L}) +(?=[?!:;](?:\s|$))/gu,
    fix: () => "",
  },
  {
    key: "punctuation:smart-quotes",
    label: "Curly quotes (“ ” ’)",
    why: "They show the device or app you typed on.",
    fixLabel: "Use straight quotes",
    pattern: /[“”‘’]/g,
    fix: (_text, match) => (match.text === "“" || match.text === "”" ? '"' : "'"),
  },
  {
    key: "punctuation:lowercase-i",
    label: "A lowercase “i” for “I”",
    why: "A casual habit that carries from post to post.",
    fixLabel: "Capitalise “I”",
    pattern: /(?<![\p{L}\p{N}'’.-])i(?=(?:'|’)(?:m|ve|ll|d)\b|\s|[,.!?;:]|$)/gu,
    fix: () => "I",
  },
  {
    key: "punctuation:lowercase-starts",
    label: "Sentences that start in lowercase",
    why: "An all-lowercase style is easy to spot across posts.",
    fixLabel: "Capitalise sentence starts",
    pattern: /(?:^|(?<=[.!?]\s+)|(?<=\n\s*))[a-z](?=[a-z']*\b)/g,
    fix: (text, match) => {
      if (!startsSentence(text, match.start)) {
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
    pattern: /\b(?=[A-Z]*[AEIOUY])[A-Z]{4,}\b/g,
    fix: (text, match) => {
      if (KNOWN_CAPITALISED_WORDS.has(match.text)) {
        return undefined;
      }
      // A whole line in capitals is a heading, not stress.
      const line = text.slice(
        text.lastIndexOf("\n", match.start) + 1,
        text.indexOf("\n", match.end) >>> 0,
      );
      if (
        line === line.toUpperCase() &&
        line.replace(/[^A-Za-z]/g, "").length > match.text.length + 6
      ) {
        return undefined;
      }
      return match.text.toLowerCase();
    },
  },
  {
    key: "punctuation:asterisk-stress",
    label: "Stress with *asterisks*",
    why: "A marking habit that carries from post to post.",
    fixLabel: "Remove the asterisks",
    pattern: /(?<![\w*])\*(?!\s)([^*\n]{1,40}?)(?<!\s)\*(?![\w*])/g,
    fix: (text, match) => text.slice(match.start + 1, match.end - 1),
  },
  {
    key: "punctuation:tilde",
    label: "Tildes (~)",
    why: "A rare habit that stands out.",
    fixLabel: "Remove the tildes",
    pattern: /(?<=\S)~+(?=\s|$)|(?<=\s|^)~(?=\d)/g,
    fix: (text, match) => (/\d/.test(text.charAt(match.end)) ? "about " : ""),
  },
  {
    key: "punctuation:ampersand",
    label: "“&” for “and”",
    why: "A small habit that carries from post to post.",
    fixLabel: "Write “and”",
    pattern: /(?<=\p{L}) & (?=\p{L})/gu,
    fix: () => " and ",
  },
];

/** Capitalised words that are names or acronyms, not stress. */
const KNOWN_CAPITALISED_WORDS: ReadonlySet<string> = new Set([
  "NASA",
  "NATO",
  "UNESCO",
  "UNICEF",
  "OPEC",
  "ASAP",
  "FAQ",
  "IKEA",
  "LEGO",
  "COVID",
  "AIDS",
  "SCOTUS",
  "POTUS",
  "TLDR",
  "EDIT",
  "UPDATE",
  "HTML",
  "JSON",
  "YAML",
  "IIRC",
  "AFAIK",
  "IMHO",
  "FWIW",
  "OPEN",
  "README",
  "GIMP",
  "CAPTCHA",
  "SCUBA",
  "LASER",
  "RADAR",
]);

/** Every punctuation tell in a draft. */
export function checkPunctuation(text: string): FoundTell[] {
  const tells: FoundTell[] = [];
  for (const habit of PUNCTUATION_HABITS) {
    const edits: TextEdit[] = [];
    for (const match of findAll(text, habit.pattern)) {
      const replacement = habit.fix(text, match);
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
