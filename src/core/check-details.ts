/**
 * Details about the writer (names, places, schools, employers, ages, dates, contacts and ID
 * numbers), found by Stand-In's detectors (`src/core/stand-in/`, copied from the Stand-In
 * repository) and fixed with the replacement Stand-In would choose: a stand-in name, a region for
 * a town, a sector for an employer, a range for an age.
 */
import { findChanges } from "./stand-in/rewrite.ts";
import type { DetailCategory } from "./stand-in/types.ts";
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

/** One tell per detail, each with the change Stand-In would make. */
export function checkDetails(text: string): FoundTell[] {
  return findChanges(text).map((change) => {
    const replacement = change.ladder[change.onLevel] ?? "";
    return {
      key: `detail:${change.category}:${change.original.toLowerCase()}`,
      group: "details",
      label: `${DETAIL_LABELS[change.category]}: “${change.original}”`,
      why: "Facts like this can name you outright, or narrow you down with others.",
      ranges: [{ start: change.startIndex, end: change.endIndex }],
      edits: [{ start: change.startIndex, end: change.endIndex, replacement }],
      fixLabel: replacement ? `Change to “${replacement}”` : "Take it out",
      weight: 3,
    };
  });
}
