/**
 * How a post opens and closes, and the formats that say where a writer lives: a greeting line, a
 * sign-off or signature, day-first or month-first dates, a 24-hour clock, a currency, metric or
 * imperial units. Greetings and sign-offs can be removed; formats are part of what is said, so
 * they are pointed out and left to the writer.
 */
import { findAll } from "./text-edits.ts";
import type { FoundTell } from "./types.ts";

/** A first line that only greets, or a greeting before a comma or a mark on the first line. */
const GREETING_PATTERN =
  /^\s*(?:hi|hey|hello|hiya|heya|howdy|greetings|good (?:morning|afternoon|evening)|yo|dear [\p{L} ]{1,30}|hey there|hi there|hello there)(?:[ \t]+(?:all|everyone|everybody|folks|guys|y'all|people|team|friends|reddit|r\/\w+|there))?[ \t]*(?:[,.!:-]*[ \t]*(?:\n+|$)|[,!][ \t]+(?=\S))/iu;

/** A last line that only signs off, or kisses after the last sentence, with a name after it or not. */
const SIGN_OFF_PATTERN =
  /(?:(?:^|\n)[ \t]*|(?<=[.!?])[ \t]+(?=x|cheers|tia|ciao|peace out))(?:cheers|thanks|thank you|thanks so much|thanks again|many thanks|thanks in advance|thx in advance|tia|best|best wishes|all the best|regards|kind regards|warm regards|best regards|warmly|sincerely|yours|take care|peace|peace out|xoxo|xx+|ttyl|later|hope this helps|hope that helps|hth|stay safe|good luck|ciao|love|x{1,4})[ \t]*[,.!]*[ \t]*(?:\n{1,2}[ \t]*[-~—–]?[ \t]*[\p{Lu}][\p{L}.]{0,20}(?:[ \t]+[\p{Lu}][\p{L}.]{0,20})?[ \t]*)?\s*$/iu;

/** A last line that is only a name or initials, signed ("- J", "~Sam", "Sam"). */
const SIGNATURE_PATTERN =
  /\n[ \t]*(?:[-~—–][ \t]*[\p{Lu}][\p{L}.]{0,20}|(?!(?:OK|NO|TV|PC|PS|US|UK|EU)\s*$)[\p{Lu}]\.?(?:[\p{Lu}]\.?)?)\s*$/u;

/** How much of a draft's end can hold a sign-off. */
const SIGN_OFF_CHARACTERS = 200;

/** Greetings, sign-offs and signatures. */
export function checkGreetingsAndSignOffs(
  text: string,
  elsewhere?: { readonly greeting: RegExp; readonly signOff: RegExp },
): FoundTell[] {
  const tells: FoundTell[] = [];
  const greeting = elsewhere?.greeting.exec(text) ?? GREETING_PATTERN.exec(text);
  if (greeting && greeting[0].trim().length > 0 && greeting[0].length < text.length) {
    const range = { start: greeting.index, end: greeting.index + greeting[0].length };
    tells.push({
      key: "greeting:opening",
      group: "greetings",
      label: `Opening with “${greeting[0].trim()}”`,
      why: "How you open a post is a habit people notice.",
      ranges: [range],
      edits: [{ ...range, replacement: "", capitaliseNext: true }],
      fixLabel: "Take it out",
      weight: 1,
    });
  }
  const written = text.trimEnd();
  const endStart = Math.max(0, written.length - SIGN_OFF_CHARACTERS);
  const ending = written.slice(endStart);
  const signOff =
    elsewhere?.signOff.exec(ending) ??
    SIGN_OFF_PATTERN.exec(ending) ??
    SIGNATURE_PATTERN.exec(ending);
  if (signOff && endStart + signOff.index > 0) {
    // The blank lines before the sign-off go with it.
    const start = text.slice(0, endStart + signOff.index).trimEnd().length;
    const range = { start, end: text.length };
    const words = signOff[0].trim().replace(/\s*\n\s*(?:[-~—–]\s*)?/g, " ");
    tells.push({
      key: "greeting:sign-off",
      group: "greetings",
      label: `Signing off with “${words}”`,
      why: "A sign-off or initials can link posts to each other.",
      ranges: [range],
      edits: [{ ...range, replacement: "" }],
      fixLabel: "Take it out",
      weight: 2,
    });
  }
  return tells;
}

/** One format that hints at a region. */
interface FormatHabit {
  readonly key: string;
  readonly label: string;
  readonly why: string;
  readonly pattern: RegExp;
  readonly keep?: (groups: readonly string[]) => boolean;
}

/** Whether a number can be a month. */
function isMonth(number: number): boolean {
  return number >= 1 && number <= 12;
}

/** The formats, in the order the panel lists them. */
const FORMAT_HABITS: readonly FormatHabit[] = [
  {
    key: "format:day-first-date",
    label: "Day-first dates (31/12)",
    why: "Date order says which country taught you to write dates.",
    // With full stops only a year makes it a date: 13.5 is a number. And 24/7 is not a date.
    pattern:
      /(?<![\d/.])(?!24\/7\b)(\d{1,2})(?:\/(\d{1,2})(?:\/\d{2,4})?|\.(\d{1,2})\.\d{2,4})(?![\d/]|\.\d)/g,
    keep: ([day, slashed, dotted]) =>
      Number(day) > 12 && Number(day) <= 31 && isMonth(Number(slashed || dotted)),
  },
  {
    key: "format:month-first-date",
    label: "Month-first dates (12/31)",
    why: "Date order says which country taught you to write dates.",
    pattern: /(?<![\d/.])(\d{1,2})\/(\d{1,2})(?:\/\d{2,4})?(?![\d/]|\.\d)/g,
    keep: ([month, day]) => isMonth(Number(month)) && Number(day) > 12 && Number(day) <= 31,
  },
  {
    key: "format:24-hour-clock",
    label: "A 24-hour clock (17:30)",
    why: "The clock you use hints at where you live.",
    pattern: /(?<![\d:.$£€])(?!16:10\b)(?:1[3-9]|2[0-3])[:h][0-5]\d(?![\d:])/g,
  },
  {
    key: "format:currency",
    label: "A currency (£, €, ₹…)",
    why: "The money you count in says where you live.",
    pattern:
      /[£€₹¥₩₽₺₱₦₪]|\b(?:AU|NZ|CA|C|A|NZ|HK|S|R)\$|\b(?:GBP|EUR|INR|AUD|CAD|NZD|CHF|SEK|NOK|DKK|ZAR|JPY|BRL|MXN|PLN)\b|\b\d+[ \t]?(?:quid|euros?|rupees|kr)\b/g,
  },
  {
    key: "format:metric",
    label: "Metric units (km, kg, °C)",
    why: "Units hint at the country you live in.",
    pattern:
      /\b\d+(?:[.,]\d+)?[ \t]?(?:km|kms|kph|km\/h|kg|kgs|cm|mm|litres?|liters?|ml|°C|degrees C|celsius)\b|°C/gi,
  },
  {
    key: "format:imperial",
    label: "Imperial units (miles, lbs, °F)",
    why: "Units hint at the country you live in.",
    pattern:
      /\b\d+(?:[.,]\d+)?[ \t]?(?:mi|miles?|mph|lbs?|pounds|oz|ounces|ft|feet|inches|in\.|gallons?|°F|degrees F|fahrenheit)\b|°F|\b\d+[ \t]?(?:st|stone)[ \t]?\d+\b/gi,
  },
];

/** Formats everyone who writes a language shares, unless the language is English. */
const FORMATS_OF_ENGLISH = /^format:(?:day-first-date|24-hour-clock|metric)$/;

/** Formats that hint at a region; pointed out, not fixed. */
export function checkFormats(text: string, isEnglish = true): FoundTell[] {
  const tells: FoundTell[] = [];
  for (const habit of FORMAT_HABITS) {
    if (!isEnglish && FORMATS_OF_ENGLISH.test(habit.key)) {
      continue;
    }
    const matches = findAll(text, habit.pattern).filter(
      (match) => habit.keep?.(match.groups) ?? true,
    );
    if (matches.length === 0) {
      continue;
    }
    tells.push({
      key: habit.key,
      group: "formats",
      label: habit.label,
      why: habit.why,
      ranges: matches.map(({ start, end }) => ({ start, end })),
      edits: [],
      fixLabel: "",
      weight: 1,
    });
  }
  return tells;
}
