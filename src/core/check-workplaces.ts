/**
 * Employers and schools said in the words around them ("a teller at Fifth Third", "fired from
 * Wawa", "graduated from Gonzaga"), whatever the name. Stand-In's detectors know the names on their
 * lists and the commonest phrases, and stay careful, because they change text by themselves; here
 * the person sees each finding and decides, so more phrases are worth a look.
 */
import { KNOWN_EMPLOYERS } from "../data/employers.ts";
import { KNOWN_SCHOOLS } from "../data/institutions.ts";
import { isNotedCity, regionAndCountryNames } from "./stand-in/detect-places.ts";
import { isPlainFirstName } from "./stand-in/first-names.ts";
import { escapeForPattern, inAnyCase } from "./text-edits.ts";
import type { TextRange } from "./types.ts";

/** An employer or a school found by its phrase. */
export interface FoundWorkplace {
  readonly category: "employer" | "school";
  readonly name: string;
  /** Every place the name stands, the first the one the phrase is about. */
  readonly ranges: readonly TextRange[];
  /** What the name becomes, for each range. */
  readonly replacements: readonly string[];
}

/** A word of a name: a capital first, then letters, digits and the marks names hold. */
const NAME_WORD = "[\\p{Lu}\\d][\\p{L}\\p{M}\\d]*(?:['’&.+-][\\p{L}\\d]+|(?<=s)['’](?= \\p{Lu}))*";

/** A name of up to six words, small joining words between them. "St." and "Dr." keep their stop. */
const NAME = `(?:(?:St|Dr|Mt)\\. )?(?=\\p{Lu})${NAME_WORD}(?: (?:(?:of|and|&|for|at|de|di|du|la|the) (?=\\p{Lu}))?${NAME_WORD}){0,5}`;

/** Up to a few words between a cue and "at", none across a mark or into another clause. */
const FEW_WORDS =
  "(?: (?!(?:is|was|are|were|and|but|or|because|that|who|which|when|while|since|so|yelled|shouted|screamed|laughed|looked|mad|angry)\\b)[\\p{L}\\d'’/-]+){0,5}?";

/** What people do for work, for "I'm a teller at". */
const JOB =
  "(?:accountant|auditor|admin|administrator|agent|analyst|apprentice|architect|assistant|associate|attendant|attorney|baker|barista|bartender|cop|bookkeeper|buyer|captain|care ?giver|carer|cashier|chef|civil servant|cleaner|clerk|coach|consultant|contractor|cook|coordinator|counsell?or|courier|dentist|designer|developer|director|dispatcher|doctor|driver|editor|electrician|employee|engineer|executive|firefighter|foreman|guard|handler|hygienist|intern|investigator|janitor|journalist|landscaper|lawyer|lead|librarian|lifeguard|machinist|manager|mechanic|merchandiser|nurse|postie|officer|operator|optician|paralegal|paramedic|partner|pharmacist|phlebotomist|pilot|planner|plumber|porter|postdoc|producer|programmer|receptionist|recruiter|rep|reporter|representative|researcher|resident|ranger|rn|scientist|secretary|server|social worker|solicitor|specialist|sre|stocker|supervisor|surgeon|technician|teller|temp|therapist|trader|trainee|trainer|underwriter|vet|vp|waiter|waitress|warehouse worker|welder|worker|writer)s?";

/** Work and what belongs to it, for "my shift at", "I handle claims at". */
const WORK =
  "(?:work|works|worked|working|drive|drives|drove|driving|job|jobs|gig|shift|shifts|career|position|role|internship|interned|interning|placement|scheme|traineeship|apprenticeship|clean|cleaned|manage|managed|cook|cooked|sell|sold|bartend|bartended|stock|stocked|deliver|delivered|run the \\p{L}+|do the books|written up|tend bar|contract|boss|manager|supervisor|coworkers?|co-workers?|colleagues?|team|department|payroll|claims|(?:it|tech|customer|technical) support|accounts|started|start|starting|hired|employed|promoted|interview|interviewed|interviewing|notice|overtime|commission|reception|security)";

/** The work words that also go before "for" and "with" ("I work for", "my shift with"). */
const WORK_FOR =
  "(?:work|works|worked|working|drive|drives|drove|driving|job|gig|shift|shifts|position|role|internship|interned|interning|contract|contracting|payroll|claims|(?:it|tech|customer|technical) support|interviewing|deliver|delivered|do the books|employed)";

/** What belongs to being at a school. */
const STUDY =
  "(?:freshman|first-year|\\d(?:st|nd|rd|th) grade(?:r)?|roommate|sophomore|junior|senior|undergrad(?:uate)?|postgrad(?:uate)?|grad student|students?|pupil|fresher|ph\\.?d|masters?|master['’]s|bachelor['’]s|degree|mba|major(?:ing)?|minor(?:ing)?|semester|term|year|studying|studied|study|class of \\d{2,4}|graduat(?:e|ed|ing)|alum(?:na|nus|ni)?|dropped out|drop out|enrol(?:l|led|ling)?|classes|lectures|tuition|campus|dorms?|professor|lecturer|teach|teaches|teaching|taught|teacher|valedictorian|rushing|freshers|admitted|accepted|expelled|suspended|scholarship|program|programme|course)";

/** Names that end so are schools, whatever the phrase. */
const SCHOOL_NAME =
  /\b(?:Prep|Preparatory|School|Schools|Academy|College|University|Uni|Elementary|Primary|Middle|High|Montessori|Seminary|Polytechnic|Tech|Institute|Episcopal|Lutheran|Grammar|Kindergarten|Nursery|Preschool|State)$|^(?:P\.?S\.? \d+|SUNY|CUNY|UC|TU|UNC|IIT|Università|Universidad|Universidade|Université|Universität|Hochschule|École|Lycée|Colegio|Collège|Escola|Escuela|Gymnasium)\b/u;

/** One phrase that names an employer or a school: the name is its last group. */
interface Phrase {
  readonly category: "employer" | "school";
  readonly pattern: RegExp;
  /** What the name becomes when it isn't "a company" or "a school". */
  readonly replacement?: string;
  /** Whether the words around must also be about work ("I quit Deliveroo"). */
  readonly needsWork?: boolean;
}

/** A phrase's pattern: the words before in any case, the name in capitals as written. */
function phrase(before: string, name: string, after = ""): RegExp {
  return new RegExp(`(?<![\\p{L}\\p{N}])${inAnyCase(before)}(?<name>${name})${after}`, "gu");
}

/** "at", "for", "with" or "in", and the "the" that may follow. */
const AT = "(?: at the| in the| at) ";

/** "for" and "with": what follows may as well be a person. */
const FOR = "(?: for the| with the| for| with) ";

/** The phrases, the surest first. */
const PHRASES: readonly Phrase[] = [
  {
    category: "employer",
    pattern: phrase(
      "(?:offer|offers|offer letter|paycheck|payslip|recruiter) from (?:the )?",
      NAME,
    ),
  },
  {
    category: "school",
    pattern: phrase(`${STUDY}${FEW_WORDS}(?: at| from| in the| at the| from the) `, NAME),
  },
  {
    category: "school",
    pattern: phrase(
      `(?:go|goes|going|went|get|got|gets|transfer(?:red|ring)?|appl(?:y|ied|ying)|accepted|commute)(?: in)?(?: to|into) (?:the )?`,
      NAME,
    ),
  },
  {
    category: "school",
    pattern: phrase(
      `(?:kids?|son|daughter|child|children|stepson|stepdaughter|brother|sister)(?:['’]s)?(?: is| are)?${AT}`,
      NAME,
    ),
  },
  {
    category: "school",
    pattern: phrase("(?:i['’]m|i am|she['’]s|he['’]s|we['’]re|they['’]re) at (?:the )?", NAME),
  },
  { category: "school", pattern: phrase("(?:attend|attends|attended|attending) (?:the )?", NAME) },
  { category: "employer", pattern: phrase(`${WORK}${FEW_WORDS}${AT}`, NAME) },
  { category: "employer", pattern: phrase(`${JOB}${AT}`, NAME) },
  { category: "employer", pattern: phrase(`${WORK_FOR}${FEW_WORDS}${FOR}`, NAME) },
  { category: "employer", pattern: phrase(`${JOB}${FOR}`, NAME) },
  { category: "employer", pattern: phrase("(?:manage|managed|run|own) an? ", NAME, "(?= in\\b)") },
  {
    category: "employer",
    pattern: phrase(
      "(?:fired|sacked|laid off|let go|made redundant|hired|rehired|poached|recruited|resigned|retired|furloughed)(?: from| by| at)(?: the)? ",
      NAME,
    ),
  },
  {
    category: "employer",
    pattern: phrase(
      "(?:we were|we got|we['’]ve been|my (?:company|employer|firm) (?:was|got)|been) (?:acquired|bought|bought out|taken over) by ",
      NAME,
    ),
  },
  {
    category: "employer",
    pattern: phrase("(?:been|years|months) at (?:the )?", NAME, "(?= since| for| \\d|[,.!?]|$)"),
  },
  {
    category: "employer",
    pattern: phrase("(?:quit|quitting|left|leaving|joined|joining) (?:the )?", NAME),
    needsWork: true,
  },
  {
    category: "employer",
    pattern: phrase(
      "(?:employer|company|firm|startup|start-up|agency|restaurant|shop|business|practice|clinic|workplace)(?: is| was)? (?:called|named) ",
      NAME,
    ),
    replacement: "[company name]",
  },
  {
    category: "school",
    pattern: phrase("(?:school|college|university|uni)(?: is| was)? (?:called|named) ", NAME),
    replacement: "[school name]",
  },
  {
    category: "employer",
    pattern: phrase(
      "(?:my|our) (?:current |old |former |ex-)?(?:employer|company|firm|workplace|work)(?: is |, | \\()",
      NAME,
    ),
  },
  {
    category: "school",
    pattern: phrase(
      "(?:my|our) (?:old |former )?(?:school|college|university|uni)(?: is |, | \\()",
      NAME,
    ),
  },
  { category: "employer", pattern: phrase("", NAME, "(?<= Council)(?![\\p{L}])") },
  {
    category: "employer",
    pattern: phrase(
      "",
      NAME,
      "(?= (?:(?:just|recently|suddenly) )?(?:laid off|fired|let go of|sacked|rejected|hired|furloughed|promoted) (?:me|us|my|our|half|\\d))",
    ),
  },
];

/** Capitalised words that are no employer or school after these phrases. */
const NOT_A_NAME = new RegExp(
  `^(?:${(
    "I I'm I've I'll I'd Monday Tuesday Wednesday Thursday Friday Saturday Sunday January February March April May June July " +
    "August September October November December Christmas Easter Thanksgiving Halloween Ramadan Eid Diwali Hanukkah Lent " +
    "Dad Mom Mum Mommy Mummy Daddy Papa Grandma Grandpa God Jesus Allah Heaven Mass Church Uncle Aunt Mr Mrs Ms Miss " +
    "English French German Spanish Italian Portuguese Chinese Japanese Korean Russian Arabic Hindi Latin American British " +
    "Math Maths Biology Chemistry Physics History Geography Economics Psychology Computer Science Art Law Nursing " +
    "Python Java JavaScript TypeScript React Excel Word Photoshop SQL AI IT HR PR QA CS GPA SAT ACT GCSE GCSEs Night Noon Midnight Dawn Marketing Sales Finance Accounting A-level Discord Dad's Mom's Mum's CEO CFO CTO VP MD " +
    "The This That These Those My Our His Her Their It We They You He She And But So Or If When Then Also Now Today Yesterday Tomorrow " +
    "Earth Internet Zoom Covid COVID AM PM OK ADHD PTSD Grade Year Level Season Episode Chapter Part Phase Step Gate Room Q1 Q2 Q3 Q4 " +
    "Life Government Congress Parliament Therapy Medicine Engineering Rehab Fantasy Football Soccer Basketball Baseball Hockey " +
    "Islam Christianity Catholicism Judaism Hinduism Buddhism Mormonism Scientology Trump Biden Labour Democrats Republicans"
  )
    .split(" ")
    .map(escapeForPattern)
    .join("|")})(?![\\p{L}\\d'’&-])`,
  "u",
);

/** Words that name neither alone, though a longer name may start so ("US Bank", "LA Fitness"). */
const NOT_A_NAME_ALONE =
  /^(?:US|USA|UK|EU|UAE|NYC|LA|DC|ER|ICU|TV|PC|Mediterranean|Peruvian|Turkish|Austrian|School|College|University|Meeting|CSV|JSON|XML|PHP|CSS|HTML|API|LSTM|ChatGPT|Flutter|Arduino|Docker|Kubernetes|Linux|Windows|Android)$/;

/** Sites people quit as readers far more often than as staff. */
const SITES =
  /^(?:Facebook|Instagram|Twitter|TikTok|Reddit|Snapchat|LinkedIn|Discord|WhatsApp|Netflix|Spotify|Uber|Amazon|Google|Tinder|Hinge|Bumble)$/;

/** Words that say a text is about work. */
const ABOUT_WORK = new RegExp(
  `\\b(?:${WORK}|${JOB}|hours|pay|paid|staff|wages?|salary|fired|hr)\\b`,
  "iu",
);

/** Kinds of employer a name itself tells, and what it becomes. */
const KINDS: ReadonlyArray<readonly [RegExp, string]> = [
  [
    /\b(?:Hospital|Medical|Health|Healthcare|Clinic|Infirmary|Hospice|General)\b|^NHS\b/,
    "a healthcare provider",
  ],
  [/\b(?:Dental|Dentistry|Orthodontics)\b/, "a dental practice"],
  [/\b(?:Bank|Credit Union)\b/, "a bank"],
  [/\b(?:LLP|Solicitors|Law)\b/, "a law firm"],
  [/\b(?:Police|Sheriff|Fire Department)\b/, "an emergency service"],
  [
    /^(?:City|Town|Village|Borough|State) of\b|\b(?:County|Council|Department|Ministry|Agency|Authority)\b|^(?:DWP|HMRC|IRS|USPS|TSA|DMV|FBI|CIA|MOD|MoD)$/,
    "a public body",
  ],
];

/** Known employers by the name in lowercase, with what each becomes. */
const EMPLOYER_KINDS: ReadonlyMap<string, string> = new Map(
  KNOWN_EMPLOYERS.flatMap(({ names, sector }) =>
    names.map((name) => [name.toLowerCase(), `a large ${sector}`] as const),
  ),
);

/** More employers with many thousands of staff, for posts all in lowercase, by what they become. */
const MORE_EMPLOYERS: Readonly<Record<string, string>> = {
  "a retailer":
    "aldi|asda|ross|tj maxx|kohl's|macy's|best buy|lowe's|kroger|safeway|publix|wegmans|trader joe's|whole foods|dollar general|dollar tree|sainsbury's|morrisons|waitrose|lidl|primark|argos|boots|john lewis|marks and spencer|m&s|h&m|zara|ikea|sephora|gamestop|petco|petsmart|7-eleven|wawa|sheetz|woolworths|coles|bunnings|kmart|loblaws",
  "a restaurant chain":
    "mcdonalds|burger king|kfc|taco bell|wendy's|wendys|chipotle|subway|domino's|dominos|pizza hut|chick-fil-a|panera|dunkin|tim hortons|dutch bros|greggs|nando's|costa|olive garden|applebee's|popeyes|five guys|pret",
  "a delivery company":
    "dpd|dhl|usps|hermes|evri|royal mail|doordash|deliveroo|just eat|grubhub|instacart|amazon flex",
  "a bank":
    "fifth third|td bank|pnc|us bank|truist|halifax|nationwide|rbc|scotiabank|commbank|westpac",
  "an insurer": "state farm|geico|allstate|progressive|aetna|cigna|aviva|admiral",
  "a consulting firm": "infosys|wipro|tcs|cognizant|capgemini|capita|gartner|booz allen",
};
const LOWERCASE_KINDS: ReadonlyMap<string, string> = new Map([
  ...EMPLOYER_KINDS,
  ...Object.entries(MORE_EMPLOYERS).flatMap(([kind, names]) =>
    names.split("|").map((name) => [name, kind] as const),
  ),
]);

/** More schools by short names people write, in lowercase; the lists of both extensions aside. */
const MORE_SCHOOLS =
  "purdue|mizzou|bama|gonzaga|texas tech|virginia tech|penn state|ohio state|michigan state|florida state|arizona state|iowa state|kansas state|oregon state|boise state|san diego state|uc davis|uc irvine|uc santa cruz|uc santa barbara|uc riverside|uc merced|ucsd|ucsb|uci|ucf|usf|fsu|asu|osu|msu|lsu|tamu|texas a&m|uiuc|umd|umass|uconn|udub|uga|unc|ut austin|ut dallas|byu|smu|tcu|cu boulder|kcl|qmul|soas|uea|uwe|monash|unsw|uts|rmit|anu|ubc|sfu|waterloo|mcmaster|tu delft|iit|nus|ntu|full sail|wgu|snhu|berklee|oberlin|juilliard|syracuse|tulane|baylor|clemson|auburn|villanova|fordham|marquette|gonzaga|creighton|loyola|depaul|drexel|howard university|spelman|morehouse|barnard|vassar|wellesley|smith college|swarthmore|haverford|bryn mawr|bowdoin|colby|middlebury|kenyon|carleton|macalester|grinnell|pomona|claremont|amherst|wesleyan|bucknell|lehigh|lafayette college|colgate|skidmore|risd|pratt|parsons|calarts|rutgers|binghamton|stony brook|wayne state|st andrews|trinity college dublin|tcd|queen's belfast|loughborough|goldsmiths|sciences po|sorbonne|tu munich|leiden|uppsala|bocconi";

/** One alternation of lowercase names, longest first. */
function alternation(names: Iterable<string>): string {
  return [...names]
    .sort((first, second) => second.length - first.length)
    .map((name) => escapeForPattern(name).replace(/'/g, "['’]?"))
    .join("|");
}

/** "i work at walmart": a known employer in lowercase, only right after words about work. */
const LOWERCASE_EMPLOYER_PATTERN = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:(?:${WORK}|${JOB})${FEW_WORDS}(?: at| for| with)|(?:fired|laid off|sacked|let go|hired) (?:from|by)) (?:the )?(?<name>${alternation(LOWERCASE_KINDS.keys())})(?![\\p{L}\\p{N}'’&-])`,
  "giu",
);

/** "i go to penn state", "Class of 2024 at UCSB". */
const KNOWN_SCHOOL_PATTERN = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:(?:go|goes|going|went|transfer(?:red|ring)?|get|gets|got|getting|got in|getting in|applied|accepted|admitted) (?:in)?to|(?:i['’]?m|i am|${STUDY})${FEW_WORDS} (?:at|from)) (?:the )?(?<name>${alternation(
    [
      ...MORE_SCHOOLS.split("|"),
      ...KNOWN_SCHOOLS.filter((school) => !school.needsSchoolContext).flatMap((school) =>
        school.names.map((name) => name.toLowerCase()),
      ),
    ],
  )})(?![\\p{L}\\p{N}'’&-])`,
  "giu",
);

/** What an employer's name becomes. */
function employerReplacement(name: string): string {
  return (
    LOWERCASE_KINDS.get(name.toLowerCase().replace(/’/g, "'")) ??
    KINDS.find(([pattern]) => pattern.test(name))?.[1] ??
    "a company"
  );
}

/** What a school's name becomes. */
function schoolReplacement(name: string): string {
  return /\b(?:Uni|University|College|State|Tech|Institute|Polytechnic|Universi\p{L}+|Hochschule)\b|^(?:SUNY|CUNY|UC|TU|UNC|IIT)\b/u.test(
    name,
  )
    ? "a university"
    : "a school";
}

/** Whether a name found by a phrase can be an employer or a school at all. */
function canBeAName(name: string, after: string, isSure: boolean, isAt: boolean): boolean {
  const [first = "", ...rest] = name.split(" ");
  if (NOT_A_NAME.test(name) || NOT_A_NAME_ALONE.test(name) || first.length < 2) return false;
  // "a job in the Netherlands": no country employs one.
  if (regionAndCountryNames().has(name.toLowerCase())) return false;
  // "work with Sarah", "I work for Tom Baker".
  if (!isSure && isPlainFirstName(first) && rest.length <= 1 && !/['’]s$/.test(name)) return false;
  // "I left Texas for a job", "interviewing with London": a place, unless one works "at" it.
  if (!isAt && isNotedCity(name)) return false;
  // "NASA-level precision", "the English department".
  return !/-(?:level|style|like|grade)$/.test(name) && !/^(?:-\p{L}| department\b)/u.test(after);
}

/** The sentence around an index, roughly: far enough to see what it is about. */
function around(text: string, index: number): string {
  const from = Math.max(text.lastIndexOf("\n", index - 1), index - 120, 0);
  return text.slice(from, index + 120);
}

/** Every place a name stands, the one found first in front; short names only where found. */
function placesOf(text: string, name: string, found: TextRange): TextRange[] {
  if (name.length < 4 || name === name.toLowerCase()) return [found];
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}])${escapeForPattern(name)}(?![\\p{L}\\p{N}])`,
    "gu",
  );
  const others = [...text.matchAll(pattern)]
    .map((match) => ({ start: match.index, end: match.index + name.length }))
    .filter((range) => range.start !== found.start);
  return [found, ...others];
}

/** One place a name stands, and what takes its place there. */
export interface ChangedPlace {
  readonly range: TextRange;
  readonly replacement: string;
}

/** What takes a name's place, and how much around it goes along. */
function changeAt(
  text: string,
  range: TextRange,
  category: FoundWorkplace["category"],
  replacement: string,
  isFirst: boolean,
): ChangedPlace {
  const before = text.slice(Math.max(0, range.start - 40), range.start);
  const after = text.slice(range.end, range.end + 2);
  // "My company (Gartner) wants", "my employer, Lattice, froze": the kind is already said.
  const said =
    /(?:employer|company|firm|workplace|work|school|college|university|uni)(, | \()$/i.exec(before);
  if (said && (said[1] === " (" ? after.startsWith(")") : /^[,.]/.test(after))) {
    const end = said[1] === " (" || after.startsWith(",") ? range.end + 1 : range.end;
    return { range: { start: range.start - (said[1]?.length ?? 0), end }, replacement: "" };
  }
  const plain = category === "school" ? "my school" : "my company";
  const opensSentence = /(?:^|[.!?\n]["“(]?\s*)$/.test(before);
  if (!isFirst || (opensSentence && replacement !== "")) {
    const words = replacement.startsWith("[") ? replacement : plain;
    const next = opensSentence ? words.charAt(0).toUpperCase() + words.slice(1) : words;
    return { range, replacement: next };
  }
  const the = /(?:^|\s)(the )$/i.exec(before)?.[1] ?? "";
  // "my Gartner job", "a Boeing engineer": the article or owner before it stays.
  const isOwned = /\b(?:an?|my|our|your|his|her|their) $/i.test(before);
  return {
    range: { start: range.start - the.length, end: range.end },
    replacement: isOwned ? replacement.replace(/^an? /, "") : replacement,
  };
}

/** A detail found already: where, and what kind. */
export interface TakenDetail extends TextRange {
  readonly category: string;
}

/** Last words only a business or a public body has. */
const BUSINESS_NAME =
  / (?:Council|Service|Services|Plumbing|Electric|Electrical|Roofing|Construction|Landscaping|Logistics|Motors|Foods|Farms|Bakery|Brewing|Brewery|Cafe|Café|Coffee|Restaurant|Grill|Diner|Pharmacy|Salon|Realty|Insurance|Consulting|Solutions|Systems|Technologies|Industries|Partners|Associates|Holdings|Group|Inc|LLC|LLP|Ltd|Co|GmbH|Hospital|Clinic|Hotel|Inn|Department)$/;

/** "Work with", which leads to tools, people and materials. */
const WORKS_WITH = /\bwork(?:s|ed|ing)?\b.* with(?: the)? $/i;

/** What a phrase ends with when a company or a school follows, and never a person or a town. */
const SURE_CUE = /(?:\b(?:at|from|called|named|is|attend\w*)(?: the)?|[,(]) ?$/i;

/**
 * The employers and schools a text names by phrase, and which of the details found already they
 * take the place of: "a line cook at Red Lobster" is no person, though "Red" is a first name.
 */
export function findWorkplaces(
  text: string,
  taken: readonly TakenDetail[],
): {
  found: FoundWorkplace[];
  replaced: ReadonlySet<TakenDetail>;
  /** Where the employers and schools among the details stand again, and what each becomes. */
  repeats: ReadonlyMap<TakenDetail, readonly ChangedPlace[]>;
} {
  const found: FoundWorkplace[] = [];
  const replaced = new Set<TakenDetail>();
  // Looked up by character: a post that names an employer a thousand times stays quick.
  const used = new Uint8Array(text.length);
  const takenAt = new Map<number, TakenDetail>();
  for (const detail of taken) {
    for (let index = detail.start; index < detail.end; index += 1) takenAt.set(index, detail);
  }
  const isUsed = (range: TextRange): boolean => used.subarray(range.start, range.end).includes(1);
  const takenIn = (range: TextRange): Set<TakenDetail> => {
    const details = new Set<TakenDetail>();
    for (let index = range.start; index < range.end; index += 1) {
      const detail = takenAt.get(index);
      if (detail && !replaced.has(detail)) details.add(detail);
    }
    return details;
  };
  /** Whether a name may be taken as an employer or a school here, over the details it overlaps. */
  const isFree = (range: TextRange, isSure: boolean): boolean =>
    !isUsed(range) &&
    [...takenIn(range)].every((other) => {
      const holdsAll = range.start <= other.start && other.end <= range.end;
      const isLonger = range.end - range.start > other.end - other.start;
      if (!holdsAll) return false;
      if (other.category === "name" || other.category === "place") return isSure;
      return isLonger && (other.category === "school" || other.category === "employer");
    });
  const add = (
    category: FoundWorkplace["category"],
    range: TextRange,
    replacement: string,
  ): void => {
    const name = text.slice(range.start, range.end);
    const changes = placesOf(text, name, range)
      .filter((place, index) => index === 0 || isFree(place, true))
      .map((place, index) => changeAt(text, place, category, replacement, index === 0));
    for (const { range: changed } of changes) {
      for (const other of takenIn(changed)) replaced.add(other);
      used.fill(1, changed.start, changed.end);
    }
    found.push({
      category,
      name,
      ranges: changes.map((change) => change.range),
      replacements: changes.map((change) => change.replacement),
    });
  };
  /** A match's name, and whether the words before it leave no doubt; null where it can't stand. */
  const nameIn = (match: RegExpMatchArray): { range: TextRange; isSure: boolean } | null => {
    const name = match.groups?.name ?? "";
    const start = (match.index ?? 0) + match[0].length - name.length;
    const range = { start, end: start + name.length };
    const isSure =
      BUSINESS_NAME.test(name) ||
      SURE_CUE.test(match[0].slice(0, match[0].length - name.length)) ||
      LOWERCASE_KINDS.has(name.toLowerCase());
    return isFree(range, isSure) ? { range, isSure } : null;
  };

  for (const match of text.matchAll(KNOWN_SCHOOL_PATTERN)) {
    const place = nameIn(match);
    if (place) add("school", place.range, "a university");
  }
  for (const { category, pattern, replacement, needsWork } of PHRASES) {
    for (const match of text.matchAll(pattern)) {
      const place = nameIn(match);
      if (!place) continue;
      const { range, isSure } = place;
      const name = text.slice(range.start, range.end);
      if (
        !canBeAName(
          name,
          text.slice(range.end, range.end + 14),
          isSure,
          / at (?:the )?$/i.test(text.slice(Math.max(0, range.start - 8), range.start)),
        )
      )
        continue;
      const isSchool = SCHOOL_NAME.test(name);
      // "works with Stable Diffusion": tools, far more often than an employer.
      if (
        WORKS_WITH.test(match[0].slice(0, match[0].length - name.length)) &&
        !BUSINESS_NAME.test(name) &&
        !LOWERCASE_KINDS.has(name.toLowerCase())
      ) {
        continue;
      }
      if (category === "school" && !isSchool) {
        // "a junior at Google" is a job; "goes to Paris" and "I'm at Heathrow" are neither.
        const saysSchool =
          pattern === PHRASES[1]?.pattern ||
          replacement !== undefined ||
          /^attend/i.test(match[0]) ||
          /^(?:my|our)/i.test(match[0]);
        if (LOWERCASE_KINDS.has(name.toLowerCase()) || !saysSchool) continue;
      }
      if (
        needsWork &&
        (SITES.test(name) || !ABOUT_WORK.test(around(text, range.start).replace(match[0], "")))
      ) {
        continue;
      }
      const kind = isSchool ? "school" : category;
      add(
        kind,
        range,
        replacement ?? (kind === "school" ? schoolReplacement(name) : employerReplacement(name)),
      );
    }
  }
  for (const match of text.matchAll(LOWERCASE_EMPLOYER_PATTERN)) {
    const place = nameIn(match);
    if (!place) continue;
    add("employer", place.range, employerReplacement(match.groups?.name ?? ""));
  }
  const repeats = new Map<TakenDetail, ChangedPlace[]>();
  const looked = new Set<string>();
  for (const detail of taken) {
    if (replaced.has(detail)) continue;
    if (detail.category !== "employer" && detail.category !== "school") continue;
    const { category } = detail;
    const name = text.slice(detail.start, detail.end);
    if (looked.has(name)) continue;
    looked.add(name);
    const again = placesOf(text, name, detail)
      .slice(1)
      .filter((place) => !isUsed(place) && takenIn(place).size === 0)
      .map((place) => changeAt(text, place, category, "", false));
    if (again.length === 0) continue;
    repeats.set(detail, again);
    for (const { range } of again) used.fill(1, range.start, range.end);
  }
  return { found, replaced, repeats };
}
