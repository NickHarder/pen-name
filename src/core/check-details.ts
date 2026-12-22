/**
 * Details about the writer (names, places, schools, employers, ages, dates, contacts and ID
 * numbers), found by Stand-In's detectors (`src/core/stand-in/`, copied from the Stand-In
 * repository) and fixed with the replacement Stand-In would choose: a stand-in name, a region for
 * a town, a sector for an employer, a range for an age.
 */

import { findWorkplaces } from "./check-workplaces.ts";
import { findChanges } from "./stand-in/rewrite.ts";
import type { Change, DetailCategory } from "./stand-in/types.ts";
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

/** Where "near" starts before a town: "near Dallas" is "in Texas", never "near Texas". */
function nearBefore(text: string, start: number): number {
  const near = /\b(?:near|close to|outside|outside of)[ \t]+$/.exec(justBefore(text, start));
  return near ? start - near[0].length : start;
}

/** Why a detail is a tell. */
const WHY_DETAILS_TELL = "Facts like this can name you outright, or narrow you down with others.";

/** "I work for Dad", "for God knows how long", "the English department", "NASA-level". */
function isNoWorkplace(text: string, change: Change): boolean {
  return (
    change.category === "employer" &&
    (/^(?:the )?(?:(?:Dad|Mom|Mum)(?:['’]s)?|God|Life|Government|State|Congress|Parliament|English|French|German|Spanish|Math|Maths|Science)$/i.test(
      change.original,
    ) ||
      /-(?:level|style|like|grade)\b/.test(change.original) ||
      // Quitting a site is mostly said by its readers.
      (/^(?:Facebook|Instagram|Netflix|Spotify|LinkedIn)$/.test(change.original) &&
        /\b(?:quit|left|leaving|quitting)\s+$/i.test(justBefore(text, change.startIndex)) &&
        !/\b(?:job|boss|manager|shift|coworkers?|colleagues?|salary)\b/i.test(text)))
  );
}

/** One tell per detail, each with the change Stand-In would make, then those only a phrase tells. */
export function checkDetails(text: string): FoundTell[] {
  const changes = findChanges(text).filter((change) => !isNoWorkplace(text, change));
  const taken = changes.map((change) => ({
    start: change.startIndex,
    end: change.endIndex,
    category: change.category,
    change,
  }));
  const { found, replaced, repeats } = findWorkplaces(text, taken);
  return [
    ...taken
      .filter((detail) => !replaced.has(detail))
      .map((detail) => {
        const tell = tellOf(text, detail.change);
        const again = repeats.get(detail) ?? [];
        return {
          ...tell,
          ranges: [...tell.ranges, ...again.map(({ range }) => range)],
          edits: [
            ...tell.edits,
            ...again.map(({ range, replacement }) => ({ ...range, replacement })),
          ],
        };
      }),
    ...found.map((workplace): FoundTell => {
      const first = workplace.replacements[0] ?? "";
      return {
        key: `detail:${workplace.category}:${workplace.name.toLowerCase()}`,
        group: "details",
        label: `${DETAIL_LABELS[workplace.category]}: “${workplace.name}”`,
        why: WHY_DETAILS_TELL,
        ranges: workplace.ranges,
        edits: workplace.ranges.map((range, index) => ({
          ...range,
          replacement: workplace.replacements[index] ?? "",
        })),
        fixLabel: first ? `Change to “${first}”` : "Take it out",
        weight: 3,
      };
    }),
  ];
}

/** One detail's tell. */
function tellOf(text: string, change: Change): FoundTell {
  // Signing with another name is still signing: a signature goes.
  const signs = change.category === "name" && isSignature(text, change.startIndex, change.endIndex);
  const said = signs
    ? ""
    : (change.ladder[change.onLevel] ?? "").replace("[business name]", "[company name]");
  const nearAt =
    change.category === "place" ? nearBefore(text, change.startIndex) : change.startIndex;
  const replacement = nearAt < change.startIndex && said ? `in ${said}` : said;
  return {
    key: `detail:${change.category}:${change.original.toLowerCase()}`,
    group: "details",
    label: `${DETAIL_LABELS[change.category]}: “${change.original}”`,
    why: WHY_DETAILS_TELL,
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
}
