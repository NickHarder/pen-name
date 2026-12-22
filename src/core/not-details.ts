/**
 * Finds of Stand-In's detectors that give nobody away in a post. They read words written to a chat;
 * a post shouts ("I HAD NOT READ THE JOB DESCRIPTION"), drops apostrophes ("Ive never told anyone")
 * and names shops, games and famous people. Each of those marked as a detail costs trust in the
 * finds that matter.
 */
import { isNotedCity, regionAndCountryNames } from "./stand-in/detect-places.ts";
import { inNameCase, isPlainFirstName } from "./stand-in/first-names.ts";
import type { Change } from "./stand-in/types.ts";
import { justBefore } from "./text-edits.ts";

/** A set of names in lowercase from one string, "|" between. */
function names(list: string): ReadonlySet<string> {
  return new Set(list.toLowerCase().split("|"));
}

/** Words read as first names that are others in a post. */
const WORDS = names(
  "ive|cos|coz|cause|my|any|every|never|ever|man|men|free|bank|forest|forrest gump|confession|my confession|reddit|philly|ram|ram memory|far cry|duke of|" +
    "morse code|jesus|jesus christ|christ|god|lord|had|lucky|jesus loves|penny|soleil|computer|happy birthday|ps|po|sd",
);

/** Shops, brands, games and shows, with a first name's look. */
const BRANDS = names(
  "barbie|louis vuitton|tommy hilfiger|olive garden|charlotte tilbury|zara|sephora|nike|nike air|urban outfitters|chuck e. cheese|" +
    "mac pro|mac os|macbook|mac mini|mario|super mario|mario world|mario party|mario bros|mario kart|mario cart|zelda|cobra kai|red bull|bud light|arch linux|" +
    "granny smith|bing|cherry mx|wayland|stable diffusion|forrest gump|rocky horror|peppa pig|dora|elmo|shrek|godzilla|" +
    "kitkat|tinder|roblox|minecraft|fortnite|audi|tesla|chrysler|lowe|mcdonald|dave and busters|winnie|mario ds|elmer|ed edd|harley|harley davidson|toyota|honda|mercedes|lexus|chevy|dodge",
);

/** Famous people and characters by one name, or missing from Stand-In's own list. */
const FAMOUS = names(
  "napoleon|napoléon|cleopatra|darwin|einstein|newton|shakespeare|voltaire|gandhi|mozart|beethoven|homer simpson|peter griffin|rené descartes|rene descartes|" +
    "pablo neruda|julio verne|jules verne|cristóbal colón|cristobal colón|cristobal colon|julio iglesias|diego rivera|gabriel garcia marquez|garcía márquez|albert camus|" +
    "françois mitterrand|jacques chirac|georges pompidou|charles de gaulle|marie antoinette|arthur schopenhauer|martin heidegger|hannah arendt|otto von bismarck|" +
    "luís de camões|ayrton senna|isaac asimov|tom hanks|umberto eco|friedrich schelling|karl jaspers|johannes brahms|" +
    "george floyd|walter cronkite|muhammed ali|catherine tate|dorian gray|brock turner|napoleon dynamite|ronald mcdonald|phil collins|burt reynolds|megan trainor|megan trainer|joel madden|jack black|jim carrey|adam sandler|will smith|johnny depp|" +
    "brad pitt|angelina jolie|jennifer aniston|jennifer lawrence|chris evans|scarlett johansson|ryan gosling|keanu reeves|kanye west|nicki minaj|katy perry|lady gaga|britney spears|" +
    "kylie minogue|travis scott|drake|rihanna|beyoncé|beyonce|adele|eminem|selena gomez|george clooney|simon cowell|ellen degeneres|jimmy kimmel|jeffrey epstein|andrew tate|" +
    "alex jones|tucker carlson|ben shapiro|ron desantis|mike pence|kim jong-un|mona lisa|leo messi|christiano ronaldo|don quijote|quijote|dulcinea|" +
    "gandalf|frodo|voldemort|dumbledore|hermione|jesse pinkman|michael myers|freddy krueger|jason voorhees|spongebob|bob esponja|bob der baumeister|bugs bunny|winnie the pooh",
);

/** Shops, sights and places people go to that are no school. */
const NO_SCHOOLS =
  /^(?:Costco|Walmart|Target|Albertsons?|Albertons|Kroger|Safeway|Publix|Aldi|Lidl|Tesco|Asda|Ikea|IKEA|Starbucks|Dunkin|Chuck[- ]E[-. ]*Cheeses?|Coachella|Cochella|Disney\p{L}*|Six Flags|Vegas|NYC|LA|DC|SF|School|College|University|Meeting|Buckingham Palace)$|\b(?:Palace|Park|Mall|Beach|Cinema|Theat(?:er|re)|Museum|Zoo|Festival|Airport|Station)$/u;

/** What makes "Christian" a faith: an article, a form of "be" or a word for how much before it. */
const FAITH_BEFORE =
  /(?:^|[^\p{L}])(?:an?|am|i['’]?m|are|was|were|both|strictly|devout|very|private|some|that['’]s|holy|good|up|non|the|as|of|raised|being|born|no|any|other|conservative|more)[ -]+$/iu;
const FAITH_AFTER =
  /^ (?:school|camp|church|college|family|household|home|parents|background|values?|music|band|girl|boy|guy|man|woman|people|faith|charity|god|bible|group|friends?|community|and [a-z])\b/;

/** Whether a word stands among words in capitals, or is one no name's owner would shout. */
function isShouted(text: string, { startIndex, endIndex, original }: Change): boolean {
  const letters = original.replace(/[^\p{L}]/gu, "");
  if (letters.length < 2 || letters !== letters.toUpperCase()) return false;
  const words = original.split(/\s+/).map((word) => word.replace(/['’].*$/, ""));
  // "MY FRIEND JOHN TOLD ME": a common first name is a name in capitals too.
  const first = inNameCase(words[0] ?? "");
  if (isPlainFirstName(first) || /^(?:John|Jack|Nick|Frank|Rob)$/.test(first)) return false;
  const before = /(?<!\p{L})\p{Lu}[\p{Lu}'’]+[^\p{L}]{1,3}$/u.test(justBefore(text, startIndex));
  const after = /^[^\p{L}]{1,3}\p{Lu}[\p{Lu}'’]+(?!\p{L})/u.test(
    text.slice(endIndex, endIndex + 30),
  );
  return before || after || words.length > 1 || letters.length > 3;
}

/** Whether a name is a word, a brand, a famous one or a faith here. */
function isNobodyHere(text: string, change: Change): boolean {
  const { original, startIndex, endIndex } = change;
  const before = justBefore(text, startIndex);
  const after = text.slice(endIndex, endIndex + 24);
  // "I'm Harry Potter": Stand-In leaves a famous name alone except where it is the writer's.
  if (change.level === 0) return true;
  if (original === "Christian") return FAITH_BEFORE.test(before) || FAITH_AFTER.test(after);
  if (
    /(?:^|[^\p{L}])(?:i['’]?m|i am|name is|named|called|name['’]s|friend|brother|sister|boss|husband|wife|son|daughter|cousin|uncle|aunt|boyfriend|girlfriend|roommate|manager|coworker|co-worker|colleague|neighbou?r|partner|ex),?\s+$/iu.test(
      before,
    )
  )
    return false;
  const name = original.toLowerCase().replace(/['’]s?$/, "");
  if (WORDS.has(name) || BRANDS.has(name) || FAMOUS.has(name)) return true;
  if (/^My(?: |$)/.test(original)) return true;
  // "my Mac", "a Big Mac", "Mac n cheese"; "Reese's cups"; "Ben and Jerry's"; "Alice in Chains".
  if (original === "Mac") {
    return (
      /(?:my|a|an|the|big|new|old|this|your|assigned)\s+$/i.test(before) ||
      /^ (?:n|and|&) /i.test(after)
    );
  }
  if (original === "Reese") return /^['’]s/.test(after);
  if (original === "Ben") return /^ (?:and|&|n) Jerry/i.test(after);
  if (original === "Jerry") return /Ben (?:and|&|n) $/i.test(before);
  if (original === "Alice") return /^ in (?:Chains|Wonderland)/.test(after);
  return isShouted(text, change);
}

/** Whether "18 m" is a length, a size or the start of a longer word, not a man's age. */
function isLength(text: string, { startIndex, endIndex, original }: Change): boolean {
  const after = text.slice(endIndex, endIndex + 24);
  return (
    / /.test(original) ||
    /[\d][.,]$/.test(justBefore(text, startIndex)) ||
    /^\p{L}/u.test(after) ||
    /^(?:\s*(?:[/²³x×]|(?:long|tall|high|wide|deep|away|from|of|de|von|lang|hoch|breit|groß|di|em|por)\b))/iu.test(
      after,
    ) ||
    /(?:^|[^\p{L}])(?:of|de|von|over|about|around|every|within|last|the)\s+$/iu.test(
      justBefore(text, startIndex),
    )
  );
}

/** Whether a find names nobody and no place of the writer's. */
export function isNoDetail(text: string, change: Change): boolean {
  const { category, original } = change;
  const bare = original.replace(/^the /i, "");
  if (category === "name") return isNobodyHere(text, change);
  // A state or a country is what a town would be changed to.
  if (category === "place") {
    return (
      change.ladder[change.onLevel] === original ||
      (regionAndCountryNames().has(original.toLowerCase()) && !isNotedCity(original)) ||
      (original === "Cali" && !/Colombia/i.test(text)) ||
      /^(?:Alice|Plato|Newton|Linda|Pop|Best|Kennedy)$/.test(original)
    );
  }
  // "18 m long", "1,82 m", "18 máquinas": a length or a count, where a post writes "18M" of a man.
  if (category === "age" && /^\d+\s?m$/i.test(original)) return isLength(text, change);
  if (category === "employer") {
    return /^ (?:Office|Teams|Word|Excel|Windows|PowerPoint|Store|Maps|Music|Drive|Docs|Sheets|Play|Prime)\b/.test(
      text.slice(change.endIndex, change.endIndex + 12),
    );
  }
  if (category === "school") return NO_SCHOOLS.test(bare);
  // "a great F1 driver": no country's licence is as short.
  return category === "government-id" && original.replace(/[^\p{L}\d]/gu, "").length < 5;
}
