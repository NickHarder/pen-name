/**
 * Details about the writer (names, places, schools, employers, ages, dates, contacts and ID
 * numbers), found by Stand-In's detectors (`src/core/stand-in/`, copied from the Stand-In
 * repository) and fixed with the replacement Stand-In would choose: a stand-in name, a region for
 * a town, a sector for an employer, a range for an age.
 */

import { findWorkplaces } from "./check-workplaces.ts";
import { isCommonElsewhere, type Language } from "./languages/language.ts";
import { isReworded, localDetails } from "./languages/local-details.ts";
import { packOf } from "./languages/packs.ts";
import { isNoDetail } from "./not-details.ts";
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
export function checkDetails(text: string, language: Language = "en"): FoundTell[] {
  if (language !== "en") return checkDetailsElsewhere(text, language);
  const changes = findChanges(text).filter(
    (change) => !isNoWorkplace(text, change) && !isNoDetail(text, change),
  );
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

/** The tells for details in a draft that isn't in English. */
function checkDetailsElsewhere(text: string, language: Language): FoundTell[] {
  const changes = findChanges(text).filter(
    (change) =>
      !isNoDetail(text, change) &&
      (change.category !== "name" || !isCommonElsewhere(change.original.split(" ")[0] ?? "")),
  );
  const pack = packOf(language);
  if (language === "other" || !pack) {
    // The changes worded in English ("a hospital") would stand out more than what they hide.
    return changes.map((change) => {
      const tell = tellOf(text, change);
      const isWorded = /^(?:place|employer|school|date|year)$/.test(change.category);
      return isWorded ? { ...tell, edits: [], fixLabel: "" } : tell;
    });
  }
  const local = localDetails(text, changes, language, pack.details);
  const isLocal = (change: Change): boolean =>
    local.some(({ ranges }) =>
      ranges.some((range) => change.startIndex < range.end && range.start < change.endIndex),
    );
  const kept = changes.filter(
    (change) => !isReworded(change, language, pack.details) && !isLocal(change),
  );
  return [
    ...local.map(({ category, name, ranges, edits }): FoundTell => {
      const first = edits[0]?.replacement;
      return {
        key: `detail:${category}:${name.toLowerCase()}`,
        group: "details",
        label: `${DETAIL_LABELS[category]}: “${name}”`,
        why: WHY_DETAILS_TELL,
        ranges,
        edits,
        fixLabel: first ? `Change to “${first}”` : "",
        weight: 3,
      };
    }),
    ...kept.map((change) => tellOf(text, change)),
  ].sort((first, second) => (first.ranges[0]?.start ?? 0) - (second.ranges[0]?.start ?? 0));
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
  // "Lansing Michigan" is "Michigan", said once.
  const after = text.slice(change.endIndex);
  const isSaidNext =
    change.category === "place" &&
    said !== "" &&
    /^,? /.test(after) &&
    after.replace(/^,? /, "").startsWith(said);
  const end =
    change.endIndex + (isSaidNext ? (/^,? /.exec(after)?.[0].length ?? 0) + said.length : 0);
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
        end: signs ? text.length : end,
        replacement,
      },
    ],
    fixLabel: replacement ? `Change to “${replacement}”` : "Take it out",
    weight: 3,
  };
}
