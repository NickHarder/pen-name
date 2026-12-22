/**
 * How a post opens and closes, and the formats that say where a writer lives: a greeting line, a
 * sign-off or signature, day-first or month-first dates, a 24-hour clock, a currency, metric or
 * imperial units. Greetings and sign-offs can be removed; formats are part of what is said, so
 * they are pointed out and left to the writer.
 */
import { findAll } from "./text-edits.ts";
import type { FoundTell } from "./types.ts";

/** A first line that only greets. */
const GREETING_PATTERN =
  /^[ \t]*(?:hi|hey|hello|hiya|heya|howdy|greetings|good (?:morning|afternoon|evening)|yo|dear [\p{L} ]{1,30}|hey there|hi there|hello there)(?:[ \t]+(?:all|everyone|everybody|folks|guys|y'all|people|team|friends|reddit|r\/\w+|there))?[ \t]*[,.!:-]*[ \t]*(?:\n+|$)/iu;

/** A last line that only signs off, with a name line after it or not. */
const SIGN_OFF_PATTERN =
  /(?:^|\n)\s*(?:cheers|thanks|thank you|thanks so much|thanks again|many thanks|thanks in advance|thx in advance|tia|best|best wishes|all the best|regards|kind regards|warm regards|best regards|warmly|sincerely|yours|take care|peace|peace out|xoxo|xx+|ttyl|later|hope this helps|hope that helps|hth|stay safe|good luck|ciao|love)[ \t]*[,.!]*[ \t]*(?:\n[ \t]*[-~—–]?[ \t]*[\p{Lu}][\p{L}.]{0,20}(?:[ \t]+[\p{Lu}][\p{L}.]{0,20})?[ \t]*)?\s*$/iu;

/** A last line that is only a name or initials, signed ("- J", "~Sam", "Sam"). */
const SIGNATURE_PATTERN =
  /\n[ \t]*(?:[-~—–][ \t]*[\p{Lu}][\p{L}.]{0,20}|[\p{Lu}]\.?(?:[\p{Lu}]\.?)?)[ \t]*\s*$/u;

/** Greetings, sign-offs and signatures. */
export function checkGreetingsAndSignOffs(text: string): FoundTell[] {
  const tells: FoundTell[] = [];
  const greeting = GREETING_PATTERN.exec(text);
  if (greeting && greeting[0].trim().length > 0 && greeting[0].length < text.length) {
    const range = { start: greeting.index, end: greeting.index + greeting[0].length };
    tells.push({
      key: "greeting:opening",
      group: "greetings",
      label: `Opening with “${greeting[0].trim()}”`,
      why: "How you open a post is a habit people notice.",
      ranges: [range],
      edits: [{ ...range, replacement: "" }],
      fixLabel: "Take it out",
      weight: 1,
    });
  }
  const signOff = SIGN_OFF_PATTERN.exec(text) ?? SIGNATURE_PATTERN.exec(text);
  if (signOff && signOff.index > 0) {
    const range = { start: signOff.index, end: text.length };
    const written = signOff[0].trim().replace(/\s*\n\s*/g, " / ");
    tells.push({
      key: "greeting:sign-off",
      group: "greetings",
      label: `Signing off with “${written}”`,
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

/** The formats, in the order the panel lists them. */
const FORMAT_HABITS: readonly FormatHabit[] = [
  {
    key: "format:day-first-date",
    label: "Day-first dates (31/12)",
    why: "Date order says which country taught you to write dates.",
    pattern: /\b(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2,4}))?\b/g,
    keep: ([first, second]) => Number(first) > 12 && Number(first) <= 31 && Number(second) <= 12,
  },
  {
    key: "format:month-first-date",
    label: "Month-first dates (12/31)",
    why: "Date order says which country taught you to write dates.",
    pattern: /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/g,
    keep: ([first, second]) => Number(first) <= 12 && Number(second) > 12 && Number(second) <= 31,
  },
  {
    key: "format:24-hour-clock",
    label: "A 24-hour clock (17:30)",
    why: "The clock you use hints at where you live.",
    pattern: /\b(1[3-9]|2[0-3])[:.h]([0-5]\d)\b/g,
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

/** Formats that hint at a region; pointed out, not fixed. */
export function checkFormats(text: string): FoundTell[] {
  const tells: FoundTell[] = [];
  for (const habit of FORMAT_HABITS) {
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
