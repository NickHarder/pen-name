/**
 * Details about the writer (names, places, schools, employers, ages, dates, contacts and ID
 * numbers), found by Stand-In's detectors (`src/core/stand-in/`, copied from the Stand-In
 * repository) and fixed with the replacement Stand-In would choose: a stand-in name, a region for
 * a town, a sector for an employer, a range for an age.
 */
import { findChanges } from "./stand-in/rewrite.ts";
import type { DetailCategory } from "./stand-in/types.ts";
import { justBefore } from "./text-edits.ts";
import type { FoundTell } from "./types.ts";

/** What each kind of detail is called in the panel. */
const DETAIL_LABELS: Readonly<Record<DetailCategory, string>> = {
  custom: "A word you always hide",
  name: "A name",
  email: "An email address",
  phone: "A phone number",
  "card-number": "A card number",
  "government-id": "An ID number",
  "bank-account": "A bank account",
  "ip-address": "An IP address",
  "health-id": "A health ID",
  "crypto-wallet": "A wallet address",
  "device-id": "A device ID",
  "profile-link": "A profile link",
  "secret-key": "A secret key",
  "street-address": "A street address",
  postcode: "A postcode",
  place: "A place",
  school: "A school",
  employer: "An employer",
  age: "An age",
  date: "A date",
  year: "A year",
};

/** Whether a name is the post's last line, alone or after a dash: its writer's signature. */
function isSignature(text: string, start: number, end: number): boolean {
  return /\n[ \t]*[-~—–]?[ \t]*$/.test(justBefore(text, start)) && /^[\s.]*$/.test(text.slice(end));
}

/** Whether a "name" is a street's: "Ave" after "5th". */
function isStreetWord(text: string, start: number, name: string): boolean {
  return (
    /^(?:Ave|Blvd|Pkwy|Hwy|Ln|Rd|St|Dr)$/.test(name) &&
    /\d(?:st|nd|rd|th)?[ \t]*$/i.test(justBefore(text, start))
  );
}

/** Where "near" starts before a town: "near Dallas" is "in Texas", never "near Texas". */
function nearBefore(text: string, start: number): number {
  const near = /\b(?:near|close to|outside|outside of)[ \t]+$/.exec(justBefore(text, start));
  return near ? start - near[0].length : start;
}

/** The longest a detail can be without a space: a long access token. */
const LONGEST_UNBROKEN_DETAIL = 4_000;

/**
 * The text with each longer unbroken run (a pasted file, a picture as text) blanked, letter for
 * letter: the detectors would find nothing in it, and take seconds to.
 */
function withoutUnbrokenRuns(text: string): string {
  return text.replace(/\S+/g, (run) =>
    run.length > LONGEST_UNBROKEN_DETAIL ? " ".repeat(run.length) : run,
  );
}

/** One tell per detail, each with the change Stand-In would make. */
export function checkDetails(text: string): FoundTell[] {
  const changes = findChanges(withoutUnbrokenRuns(text)).filter(
    (change) =>
      change.category !== "name" || !isStreetWord(text, change.startIndex, change.original),
  );
  return changes.map((change) => {
    // Signing with another name is still signing: a signature goes.
    const signs =
      change.category === "name" && isSignature(text, change.startIndex, change.endIndex);
    const said = signs ? "" : (change.ladder[change.onLevel] ?? "");
    const nearAt =
      change.category === "place" ? nearBefore(text, change.startIndex) : change.startIndex;
    const replacement = nearAt < change.startIndex && said ? `in ${said}` : said;
    return {
      key: `detail:${change.category}:${change.original.toLowerCase()}`,
      group: "details",
      label: `${DETAIL_LABELS[change.category]}: “${change.original}”`,
      why: "Facts like this can name you outright, or narrow you down with others.",
      ranges: [{ start: change.startIndex, end: change.endIndex }],
      edits: [
        {
          // The line break and the dash before a signature go with it.
          start: signs
            ? text.slice(0, change.startIndex).replace(/\s*[-~—–]?[ \t]*$/, "").length
            : nearAt,
          end: signs ? text.length : change.endIndex,
          replacement,
        },
      ],
      fixLabel: replacement ? `Change to “${replacement}”` : "Take it out",
      weight: 3,
    };
  });
}
