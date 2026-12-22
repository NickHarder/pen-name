/**
 * Word habits: pet phrases and filler, internet shorthand, words from one region, emoji and
 * laughter. Each entry is matched as whole words, case aside, and says what it becomes when fixed:
 * a plainer word, or nothing.
 */
import {
  escapeForPattern,
  findAll,
  inCapitalsOf,
  justBefore,
  removalEdit,
  startsSentence,
} from "./text-edits.ts";
import type { FoundTell, TellGroup, TextEdit, TextRange } from "./types.ts";

/** Where one match of a phrase stands, for the entries whose meaning depends on it. */
export interface Place {
  /** The words as written. */
  readonly written: string;
  /** The text just before. */
  readonly before: string;
  /** The text just after. */
  readonly after: string;
  /** Whether it opens a sentence, or follows a comma, a bracket or a joining word. */
  readonly opensClause: boolean;
  /** Whether a mark, a line break or the draft's end follows. */
  readonly closesClause: boolean;
  /** Whether a comma comes right before. */
  readonly afterComma: boolean;
}

/** One word habit. A `replacement` of undefined leaves it to the writer; "" removes it. */
export interface WordHabit {
  readonly phrase: string;
  readonly replacement: string | undefined | ((place: Place) => string | undefined);
  /** For regional words, where it is from. */
  readonly region?: string;
  /** Whether the words are the habit here, and not said for their plain meaning. */
  readonly when?: (place: Place) => boolean;
}

/** Said as an aside, at a clause's edge: "to be honest, it broke", not "you have to be honest". */
function isAside(place: Place): boolean {
  return (
    (place.opensClause && !/^\s+(?:to|with|about|and|or)\b/i.test(place.after)) ||
    endsAsAside(place)
  );
}

/** Closing a clause as an aside: after a comma, or with no verb before that needs the words. */
function endsAsAside(place: Place): boolean {
  return (
    place.closesClause &&
    (place.afterComma ||
      !/\b(?:have|has|had|need|needs|want|wants|try|trying|tried|going|got|ought|used|able|supposed|hard|important|best|better|easier|how|not|and|or|be|a|an|the|my|your|his|her|their)\s+$/i.test(
        place.before,
      ))
  );
}

/** Said by itself, a clause of its own: "Just my two cents." */
function isWholeClause(place: Place): boolean {
  return place.opensClause && place.closesClause;
}

/**
 * An adverb used as filler: "it literally broke", "it broke, literally", but not "he answered
 * honestly", where it carries the meaning, nor "Definitely." as a whole answer.
 */
function isFillerAdverb(place: Place): boolean {
  if (place.opensClause && place.after.startsWith(",")) {
    return true;
  }
  return place.closesClause ? place.afterComma : !isJoined(place);
}

/** Whether the word is one of a pair ("honestly and openly"). */
function isJoined(place: Place): boolean {
  return /^\s+(?:and|or)\b/i.test(place.after) || /\b(?:not|and|or)\s+$/i.test(place.before);
}

/** Filler ("it's lowkey good"), not a word for what something is like ("a low key party"). */
function isNotDescribing(place: Place): boolean {
  return (
    !/\b(?:a|the|very|really|pretty)\s+$/i.test(place.before) &&
    !(place.closesClause && !place.afterComma)
  );
}

/** Someone's home, not a flat tyre, rate or screen. */
function isAHome(place: Place): boolean {
  return (
    /\b(?:my|our|his|her|their|in the|to the|from the|of the)\s+$/i.test(place.before) &&
    (place.closesClause ||
      /^\s+(?:is|was|has|with|and|for|in|on|at|above|below)\b/i.test(place.after))
  );
}

/** In capitals, as the initials are written. */
function isInCapitals(place: Place): boolean {
  return place.written === place.written.toUpperCase();
}

/** In lowercase, not the acronym or name the same letters make (ATM, RN, BC, Ty). */
function isLowercase(place: Place): boolean {
  return place.written === place.written.toLowerCase();
}

/** "I think" for an opinion marker that opens a clause; elsewhere the marker just goes. */
function openingOpinion(place: Place): string {
  return place.opensClause && (!place.closesClause || place.after.startsWith(",")) ? "I think" : "";
}

/** At a sentence's start with its subject next: "At the end of the day we won." */
function startsWithSubject(place: Place): boolean {
  return place.opensClause && /^\s+(?:it|that|this|you|we|they)\b/i.test(place.after);
}

/** "ur" is "you're" before what someone is or does, and "your" before what they have. */
function yourOrYouAre(place: Place): string {
  return /^\s+(?:welcome|right|wrong|not|so|a|an|the|gonna|going|just|being|doing|making|getting|too|very|all)\b/i.test(
    place.after,
  )
    ? "you're"
    : "your";
}

/** Two words, the second only where it doesn't follow already: "kinda of", "wanna to". */
function unlessSaid(first: string, second: string): (place: Place) => string {
  return (place) =>
    new RegExp(`^\\s+${second}\\b`, "i").test(place.after) ? first : `${first} ${second}`;
}

/** Not followed by any of these words. */
function notBefore(words: RegExp): (place: Place) => boolean {
  return (place) => !words.test(place.after);
}

/** Filler and pet phrases many people lean on, and what each becomes. */
const PET_PHRASES = withPatterns([
  { phrase: "to be honest", replacement: "", when: isAside },
  { phrase: "to be fair", replacement: "", when: isAside },
  { phrase: "honestly", replacement: "", when: isFillerAdverb },
  { phrase: "literally", replacement: "", when: isFillerAdverb },
  { phrase: "basically", replacement: "", when: isFillerAdverb },
  { phrase: "genuinely", replacement: "", when: isFillerAdverb },
  { phrase: "definitely", replacement: "", when: isFillerAdverb },
  { phrase: "totally", replacement: "", when: isFillerAdverb },
  {
    phrase: "at the end of the day",
    replacement: "in the end",
    when: (place) => /^\s*,/.test(place.after) || startsWithSubject(place),
  },
  { phrase: "for what it's worth", replacement: "", when: isAside },
  { phrase: "in my humble opinion", replacement: openingOpinion },
  { phrase: "in my opinion", replacement: openingOpinion },
  { phrase: "that being said", replacement: "still", when: (place) => place.opensClause },
  { phrase: "having said that", replacement: "still", when: (place) => place.opensClause },
  { phrase: "needless to say", replacement: "", when: isAside },
  {
    phrase: "if you will",
    replacement: "",
    when: (place) => place.afterComma && place.closesClause,
  },
  { phrase: "if that makes sense", replacement: "", when: isAside },
  { phrase: "just saying", replacement: "", when: isWholeClause },
  { phrase: "just my two cents", replacement: "", when: isWholeClause },
  { phrase: "just my 2 cents", replacement: "", when: isWholeClause },
  { phrase: "my two cents", replacement: "", when: isWholeClause },
  {
    phrase: "hands down",
    replacement: "",
    when: (place) => place.afterComma || /^\s+the\b/i.test(place.after),
  },
  { phrase: "long story short", replacement: "", when: (place) => place.opensClause },
  {
    phrase: "the thing is",
    replacement: "",
    when: (place) =>
      place.opensClause && /^(?:,|\s+(?:I|you|we|they|he|she|it|there)\b)/i.test(place.after),
  },
  {
    phrase: "for the record",
    replacement: "",
    when: (place) =>
      isAside(place) && !/^\s+(?:books?|label|company|store|player)\b/i.test(place.after),
  },
  { phrase: "no offense", replacement: "", when: isAside },
  { phrase: "no offence", replacement: "", when: isAside },
  { phrase: "not gonna lie", replacement: "", when: isAside },
  { phrase: "as it were", replacement: "", when: isAside },
  { phrase: "to be perfectly honest", replacement: "", when: isAside },
  {
    phrase: "full stop",
    replacement: "",
    when: (place) => place.closesClause && /[.,]\s*$/.test(place.before),
  },
  { phrase: "anyways", replacement: "anyway" },
  { phrase: "irregardless", replacement: "regardless" },
  {
    phrase: "lowkey",
    replacement: "",
    when: isNotDescribing,
  },
  {
    phrase: "low key",
    replacement: "",
    when: isNotDescribing,
  },
  {
    phrase: "highkey",
    replacement: "",
    when: isNotDescribing,
  },
  { phrase: "deadass", replacement: "", when: isFillerAdverb },
  { phrase: "fr", replacement: "", when: (place) => place.closesClause && isLowercase(place) },
  {
    phrase: "no cap",
    replacement: "",
    when: (place) =>
      place.closesClause && !/\b(?:has|have|is|with|there's|had|was)\s+$/i.test(place.before),
  },
]);

/** Internet shorthand, and what each means in full. */
const SHORTHAND = withPatterns([
  { phrase: "tbh", replacement: "" },
  { phrase: "tbf", replacement: "" },
  { phrase: "imo", replacement: openingOpinion },
  { phrase: "imho", replacement: openingOpinion },
  { phrase: "fwiw", replacement: "" },
  { phrase: "afaik", replacement: "as far as I know" },
  { phrase: "iirc", replacement: "if I remember right" },
  { phrase: "ymmv", replacement: "" },
  { phrase: "idk", replacement: "I don't know" },
  { phrase: "idc", replacement: "I don't care", when: isLowercase },
  { phrase: "ngl", replacement: "" },
  { phrase: "smh", replacement: "", when: isAside },
  { phrase: "irl", replacement: "in person" },
  { phrase: "btw", replacement: "by the way" },
  { phrase: "fyi", replacement: "" },
  { phrase: "tho", replacement: "though" },
  { phrase: "thru", replacement: "through" },
  { phrase: "u", replacement: "you", when: isLowercase },
  { phrase: "ur", replacement: yourOrYouAre, when: isLowercase },
  { phrase: "r", replacement: "are", when: isLowercase },
  { phrase: "pls", replacement: "please" },
  { phrase: "plz", replacement: "please" },
  { phrase: "ppl", replacement: "people" },
  { phrase: "bc", replacement: "because", when: isLowercase },
  { phrase: "b/c", replacement: "because" },
  { phrase: "cuz", replacement: "because" },
  { phrase: "coz", replacement: "because" },
  { phrase: "w/", replacement: "with" },
  { phrase: "w/o", replacement: "without" },
  { phrase: "gonna", replacement: "going to" },
  { phrase: "wanna", replacement: unlessSaid("want", "to") },
  { phrase: "gotta", replacement: "have to" },
  { phrase: "kinda", replacement: unlessSaid("kind", "of") },
  { phrase: "sorta", replacement: unlessSaid("sort", "of") },
  { phrase: "dunno", replacement: "don't know" },
  {
    phrase: "def",
    replacement: "definitely",
    // "def main(": code pasted without marks.
    when: (place) => isLowercase(place) && !/^\s+\w+\s*\(/.test(place.after),
  },
  {
    phrase: "prob",
    replacement: "probably",
    when: (place) => isLowercase(place) && !/\b(?:no|a|the|big|my|your)\s+$/i.test(place.before),
  },
  {
    phrase: "probs",
    replacement: "probably",
    when: (place) => isLowercase(place) && !/\b(?:no|the|big|my|your)\s+$/i.test(place.before),
  },
  { phrase: "rn", replacement: "right now", when: isLowercase },
  {
    phrase: "atm",
    replacement: "at the moment",
    when: (place) =>
      isLowercase(place) && !/\b(?:an|the|this|that|my|cash|nearest)\s+$/i.test(place.before),
  },
  { phrase: "obv", replacement: "obviously" },
  { phrase: "abt", replacement: "about" },
  { phrase: "thx", replacement: "thanks" },
  { phrase: "gr8", replacement: "great" },
  { phrase: "l8r", replacement: "later" },
  { phrase: "2nite", replacement: "tonight" },
  { phrase: "ty", replacement: "thanks", when: isLowercase },
  {
    phrase: "np",
    replacement: "no problem",
    when: (place) =>
      isLowercase(place) && !/\bas\s+$/.test(place.before) && !/^[.[(]\w/.test(place.after),
  },
  { phrase: "yall", replacement: "you all" },
  { phrase: "yeah", replacement: "yes" },
  { phrase: "yep", replacement: "yes" },
  { phrase: "yup", replacement: "yes" },
  { phrase: "nope", replacement: "no" },
  { phrase: "nah", replacement: "no" },
]);

/** Words that place a writer in one region, and a word anyone would use. */
const REGIONAL_WORDS = withPatterns([
  { phrase: "flat", replacement: "apartment", region: "the UK or Ireland", when: isAHome },
  { phrase: "car park", replacement: "parking lot", region: "the UK, Ireland or Australia" },
  { phrase: "estate agent", replacement: "real estate agent", region: "the UK or Ireland" },
  { phrase: "solicitor", replacement: "lawyer", region: "the UK, Ireland or Australia" },
  { phrase: "made redundant", replacement: "laid off", region: "the UK, Ireland or Australia" },
  { phrase: "council tax", replacement: undefined, region: "the UK" },
  { phrase: "nhs", replacement: undefined, region: "the UK", when: isInCapitals },
  { phrase: "401k", replacement: undefined, region: "the US" },
  { phrase: "401(k)", replacement: undefined, region: "the US" },
  { phrase: "sophomore", replacement: undefined, region: "the US" },
  { phrase: "centrelink", replacement: undefined, region: "Australia" },
  { phrase: "revert back", replacement: "reply", region: "South Asia" },
  {
    phrase: "kindly",
    replacement: "please",
    region: "South Asia or Africa",
    when: (place) => place.opensClause && !place.closesClause,
  },
  { phrase: "y'all", replacement: "you all", region: "the US South" },
  { phrase: "all y'all", replacement: "all of you", region: "the US South" },
  { phrase: "fixing to", replacement: "about to", region: "the US South" },
  { phrase: "might could", replacement: "might", region: "the US South" },
  { phrase: "hella", replacement: "very", region: "Northern California" },
  { phrase: "bubbler", replacement: "water fountain", region: "Wisconsin or New England" },
  { phrase: "ope", replacement: "", region: "the US Midwest", when: (place) => place.opensClause },
  { phrase: "youse", replacement: "you", region: "the US Northeast, Ireland or Australia" },
  { phrase: "yinz", replacement: "you", region: "Pittsburgh" },
  { phrase: "you guys", replacement: undefined, region: "North America" },
  { phrase: "eh", replacement: "", region: "Canada", when: (place) => place.closesClause },
  { phrase: "toque", replacement: "hat", region: "Canada" },
  { phrase: "washroom", replacement: "bathroom", region: "Canada" },
  { phrase: "loonie", replacement: "dollar", region: "Canada" },
  {
    phrase: "double-double",
    replacement: "coffee",
    region: "Canada",
    when: (place) =>
      /\b(?:drink|drank|get|got|grab|grabbed|my|coffee|order|ordered)\s+(?:(?:a|my|and a)\s+)?$/i.test(
        place.before,
      ),
  },
  { phrase: "reckon", replacement: "think", region: "the UK, Australia or the US South" },
  {
    phrase: "mate",
    replacement: undefined,
    region: "the UK or Australia",
    when: (place) =>
      (place.opensClause || place.closesClause || /\b(?:my|a)\s+$/i.test(place.before)) &&
      !/\b(?:soul|running|room|team|class|check|and|to|will|they)\s+$/i.test(place.before),
  },
  { phrase: "innit", replacement: "", region: "the UK", when: (place) => place.closesClause },
  {
    phrase: "bloody",
    replacement: "",
    region: "the UK or Australia",
    when: notBefore(
      /^\s*(?:$|[.,;!?]|(?:nose|nosed|mary|hands?|knife|lip|knuckles|battle|war|sunday|stool|diarrh|shirt|scene|coup|civil|clothes|face|body|wound|gauze|bandage|discharge|mucus|and|from|murder|fight)\b)/i,
    ),
  },
  { phrase: "bloke", replacement: "man", region: "the UK or Australia" },
  { phrase: "blokes", replacement: "men", region: "the UK or Australia" },
  { phrase: "quid", replacement: "pounds", region: "the UK", when: notBefore(/^\s+pro\b/i) },
  { phrase: "a fortnight", replacement: "two weeks", region: "the UK, Ireland or Australia" },
  { phrase: "fortnight", replacement: "two weeks", region: "the UK, Ireland or Australia" },
  { phrase: "loo", replacement: "bathroom", region: "the UK" },
  { phrase: "knackered", replacement: "exhausted", region: "the UK" },
  {
    phrase: "gutted",
    replacement: "very disappointed",
    region: "the UK",
    when: (place) =>
      /\b(?:I|I['’]m|we['’]re|am|are|so|absolutely|feel|felt|feeling|totally|really|bit|me|was)\s+$/i.test(
        place.before,
      ) && !/^\s+(?:by|in|the|and (?:renovated|rebuilt))\b/i.test(place.after),
  },
  { phrase: "chuffed", replacement: "pleased", region: "the UK" },
  { phrase: "cheeky", replacement: undefined, region: "the UK" },
  { phrase: "brilliant", replacement: "great", region: "the UK or Ireland", when: isWholeClause },
  { phrase: "lorry", replacement: "truck", region: "the UK" },
  {
    phrase: "queue",
    replacement: "line",
    region: "the UK",
    when: (place) =>
      /\b(?:in|join|joined|jump|jumped|long|huge|skip)\s+(?:(?:a|the|that|this)\s+)?(?:long\s+)?$/i.test(
        place.before,
      ) || /^\s+(?:up|outside|at the)\b/i.test(place.after),
  },
  {
    phrase: "trainers",
    replacement: "sneakers",
    region: "the UK",
    when: (place) => /\b(?:pair of|new|white|black|old|wear|wearing|wore)\s+$/i.test(place.before),
  },
  {
    phrase: "jumper",
    replacement: "sweater",
    region: "the UK or Australia",
    when: (place) =>
      !/^\s+(?:cables?|wires?|pins?|leads?|settings?)\b/i.test(place.after) &&
      !/\b(?:ski|show|base|bungee|puddle|high|long|queue)\s+$/i.test(place.before),
  },
  { phrase: "uni", replacement: "university", region: "the UK, Ireland or Australia" },
  {
    phrase: "a level",
    replacement: undefined,
    region: "the UK",
    when: (place) => /^A/.test(place.written) && !place.opensClause,
  },
  {
    phrase: "a levels",
    replacement: undefined,
    region: "the UK",
    when: (place) => /^A/.test(place.written),
  },
  { phrase: "gcse", replacement: undefined, region: "the UK" },
  { phrase: "gcses", replacement: undefined, region: "the UK" },
  { phrase: "petrol", replacement: "fuel", region: "the UK, Ireland or Australia" },
  {
    phrase: "aye",
    replacement: "yes",
    region: "Scotland or Northern England",
    when: (place) => place.opensClause || place.closesClause,
  },
  {
    phrase: "wee",
    replacement: "small",
    region: "Scotland or Ireland",
    when: notBefore(/^\s+(?:hours|small hours)\b/i),
  },
  { phrase: "lass", replacement: "girl", region: "Scotland or Northern England" },
  { phrase: "craic", replacement: "fun", region: "Ireland" },
  { phrase: "eejit", replacement: "idiot", region: "Ireland" },
  { phrase: "arvo", replacement: "afternoon", region: "Australia" },
  { phrase: "brekkie", replacement: "breakfast", region: "Australia" },
  {
    phrase: "heaps",
    replacement: "a lot",
    region: "Australia or New Zealand",
    when: (place) =>
      (place.closesClause || /^\s+(?:of|more|better)\b/i.test(place.after)) &&
      !/\b(?:compost|scrap|the|in)\s+$/i.test(place.before),
  },
  { phrase: "keen on", replacement: "interested in", region: "the UK, Australia or New Zealand" },
  { phrase: "keen to", replacement: "eager to", region: "the UK, Australia or New Zealand" },
  { phrase: "a-levels", replacement: undefined, region: "the UK" },
  {
    phrase: "servo",
    replacement: "gas station",
    region: "Australia",
    when: (place) => /\b(?:at|to|from|near)\s+(?:the|a)\s+$/i.test(place.before),
  },
  { phrase: "bottle-o", replacement: "liquor store", region: "Australia" },
  {
    phrase: "sweet as",
    replacement: "great",
    region: "New Zealand",
    when: (place) => place.closesClause,
  },
  { phrase: "chur", replacement: "thanks", region: "New Zealand" },
  { phrase: "jandals", replacement: "sandals", region: "New Zealand" },
  { phrase: "lekker", replacement: "great", region: "South Africa" },
  { phrase: "braai", replacement: "barbecue", region: "South Africa" },
  { phrase: "prepone", replacement: "bring forward", region: "India" },
  { phrase: "do the needful", replacement: "do what is needed", region: "India" },
  { phrase: "kindly revert", replacement: "please reply", region: "India" },
  { phrase: "lakh", replacement: undefined, region: "South Asia" },
  { phrase: "crore", replacement: undefined, region: "South Asia" },
  {
    phrase: "lah",
    replacement: "",
    region: "Singapore or Malaysia",
    when: (place) => place.closesClause,
  },
]);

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

/** A list of habits with each one's pattern, longer phrases first, so "all y'all" is not also "y'all". */
function withPatterns(habits: readonly WordHabit[]) {
  return [...habits]
    .sort((first, second) => second.phrase.length - first.phrase.length)
    .map((habit) => ({ habit, pattern: phrasePattern(habit.phrase) }));
}

/** Joining words before a clause, in English. */
const JOINERS = /\b(?:but|and|so|because|though|although|well|yeah)\s+$/i;

/** Joining words before a clause, in the other languages Pen Name knows. */
const JOINERS_ELSEWHERE =
  /(?<!\p{L})(?:pero|porque|y|pues|mais|parce que|et|car|donc|aber|weil|und|denn|mas|pois|e)\s+$/iu;

/** Where a match stands in the text. */
function placeOf(text: string, match: TextRange, joiners: RegExp): Place {
  const before = justBefore(text, match.start);
  const after = text.slice(match.end, match.end + 40);
  const opensSentence = startsSentence(text, match.start);
  return {
    written: text.slice(match.start, match.end),
    before,
    after,
    opensClause:
      opensSentence || /(?:[,;:(—–]|\s-|\.{3}|…)\s*$/.test(before) || joiners.test(before),
    closesClause: /^\s*(?:$|\n|[,.!?;:)…—–]|-\s|\p{Extended_Pictographic}|(?:lol|haha)\b)/iu.test(
      after,
    ),
    afterComma: /,\s*$/.test(before),
  };
}

/** The edit that makes a habit's fix at one place. */
function fixAt(text: string, match: TextRange, place: Place, replacement: string): TextEdit {
  if (replacement === "") {
    return removalEdit(text, match);
  }
  // "Imo, it broke" becomes "I think it broke": the comma goes with the marker.
  const comma = replacement === "I think" ? (/^,/.exec(place.after)?.[0].length ?? 0) : 0;
  return {
    start: match.start,
    end: match.end + comma,
    replacement: inCapitalsOf(place.written, replacement),
  };
}

/** Match each habit of a list; one tell per habit found. */
function checkHabits(
  text: string,
  habits: ReturnType<typeof withPatterns>,
  describe: (
    habit: WordHabit,
    written: string,
  ) => Pick<FoundTell, "key" | "label" | "why" | "weight"> & { group: TellGroup },
  joiners: RegExp,
): FoundTell[] {
  const tells: FoundTell[] = [];
  const taken: TextRange[] = [];
  for (const { habit, pattern } of habits) {
    const kept = findAll(text, pattern).flatMap((match) => {
      if (taken.some((range) => match.start < range.end && range.start < match.end)) {
        return [];
      }
      const place = placeOf(text, match, joiners);
      // A lone "r" or "u" is often a list letter or a variable; only count it between words.
      if (
        habit.phrase.length === 1 &&
        !(/(?:^|[\p{L},.!?]\s+)["“(]?$/u.test(place.before) && /^\s+\p{L}/u.test(place.after))
      ) {
        return [];
      }
      return (habit.when?.(place) ?? true) ? [{ match, place }] : [];
    });
    const first = kept[0];
    if (!first) {
      continue;
    }
    taken.push(...kept.map(({ match }) => match));
    const { replacement } = habit;
    const replacements =
      replacement === undefined
        ? []
        : kept.map(({ place }) =>
            typeof replacement === "string" ? replacement : replacement(place),
          );
    const written = replacements.find((each) => each);
    tells.push({
      ...describe(habit, first.match.text),
      ranges: kept.map(({ match }) => ({ start: match.start, end: match.end })),
      edits: replacements.flatMap((each, index) => {
        const { match, place } = kept[index] ?? first;
        return each === undefined ? [] : [fixAt(text, match, place, each)];
      }),
      fixLabel: written ? `Write “${written}”` : replacements.includes("") ? "Take it out" : "",
    });
  }
  return tells;
}

/** A pack's lists with their patterns, built when a text in that language first comes. */
const patternsOf = new Map<readonly WordHabit[], ReturnType<typeof withPatterns>>();

/** Match English's list, or the other language's own. */
function checkListOf(
  text: string,
  english: ReturnType<typeof withPatterns>,
  elsewhere: readonly WordHabit[] | undefined,
  describe: Parameters<typeof checkHabits>[2],
): FoundTell[] {
  if (!elsewhere) return checkHabits(text, english, describe, JOINERS);
  let patterns = patternsOf.get(elsewhere);
  if (!patterns) {
    patterns = withPatterns(elsewhere);
    patternsOf.set(elsewhere, patterns);
  }
  return checkHabits(text, patterns, describe, JOINERS_ELSEWHERE);
}

/** Pet phrases and filler. */
export function checkPetPhrases(text: string, elsewhere?: readonly WordHabit[]): FoundTell[] {
  return checkListOf(text, PET_PHRASES, elsewhere, (habit, written) => ({
    key: `phrase:${habit.phrase.toLowerCase()}`,
    group: "phrases",
    label: `“${written}”`,
    why: "Filler you lean on is one of the strongest style tells.",
    weight: 1,
  }));
}

/** Internet shorthand. */
export function checkShorthand(text: string, elsewhere?: readonly WordHabit[]): FoundTell[] {
  return checkListOf(text, SHORTHAND, elsewhere, (habit, written) => ({
    key: `shorthand:${habit.phrase.toLowerCase()}`,
    group: "shorthand",
    label: `“${written}”`,
    why: "Which shorthand you use, and how, is a personal habit.",
    weight: 1,
  }));
}

/** Words from one region. */
export function checkRegionalWords(text: string, elsewhere?: readonly WordHabit[]): FoundTell[] {
  return checkListOf(text, REGIONAL_WORDS, elsewhere, (habit, written) => ({
    key: `regional:${habit.phrase.toLowerCase()}`,
    group: "regional",
    label: `“${written}”, heard mostly in ${habit.region ?? "one region"}`,
    why: "Regional words narrow down where you live.",
    weight: 2,
  }));
}

/** Emoji, emoticons and laughter. */
export function checkEmojiAndLaughter(text: string, laughterElsewhere?: RegExp): FoundTell[] {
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
  const laughter = [LAUGHTER_PATTERN, ...(laughterElsewhere ? [laughterElsewhere] : [])]
    .flatMap((pattern) => findAll(text, pattern))
    .filter(
      (match, index, all) =>
        !all.slice(0, index).some((other) => match.start < other.end && other.start < match.end),
    );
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
