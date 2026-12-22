/** German: filler, shorthand, regional words, greetings, sign-offs and how details are said. */
import type { Place } from "../check-words.ts";
import {
  cue,
  greetingPattern,
  habits,
  inLowercase,
  type LanguagePack,
  NAME_IN_CAPITALS,
  setOff,
  signOffPattern,
  wordsFrom,
} from "./pack.ts";

/**
 * Filler goes, but not from a clause's front: the verb comes second in German, so "ehrlich gesagt
 * bin ich müde" can't lose its first words without being turned round. That one is the writer's.
 */
function unlessItLeads(place: Place): string | undefined {
  return place.opensClause && !/^\s*,/.test(place.after) ? undefined : "";
}

/** Filler phrases taken out where the sentence allows. */
function filler(phrases: string): Array<{ phrase: string; replacement: typeof unlessItLeads }> {
  return phrases.split("|").map((phrase) => ({ phrase, replacement: unlessItLeads }));
}

export const GERMAN: LanguagePack = {
  petPhrases: [
    ...filler(
      "ehrlich gesagt|um ehrlich zu sein|sozusagen|quasi|buchstäblich|sag ich mal|sage ich mal|sagen wir mal|gefühlt|im Grunde genommen|wenn man so will|offen gestanden|ganz ehrlich|meines Erachtens",
    ),
    // "Halt!" is an order, "ein Halt" a stop.
    {
      phrase: "halt",
      replacement: "",
      when: (place) => inLowercase(place) && !place.opensClause && !place.closesClause,
    },
    { phrase: "irgendwie", replacement: unlessItLeads },
    { phrase: "im Endeffekt", replacement: "am Ende" },
    { phrase: "am Ende des Tages", replacement: "am Ende" },
    { phrase: "schlussendlich", replacement: "am Ende" },
    { phrase: "meiner Meinung nach", replacement: unlessItLeads },
    ...habits({ naja: "", "na ja": "", tja: "", "weißt du": "", ne: "", gell: "" }, setOff),
  ],
  shorthand: [
    ...habits(
      {
        vllt: "vielleicht",
        vlt: "vielleicht",
        viell: "vielleicht",
        iwie: "irgendwie",
        iwann: "irgendwann",
        iwas: "irgendwas",
        iwo: "irgendwo",
        eig: "eigentlich",
        eigtl: "eigentlich",
        nen: "einen",
        nem: "einem",
        ner: "einer",
        hab: "habe",
        gibts: "gibt es",
        gehts: "geht es",
        isses: "ist es",
        bissl: "bisschen",
        bisserl: "bisschen",
        sry: "Entschuldigung",
        pls: "bitte",
        thx: "danke",
        jz: "jetzt",
        jtz: "jetzt",
        jzt: "jetzt",
        nich: "nicht",
        nichma: "nicht mal",
        u: "und",
        od: "oder",
        aufm: "auf dem",
        aufn: "auf den",
        ausm: "aus dem",
        jmd: "jemand",
        jmdn: "jemanden",
        jmdm: "jemandem",
        hdl: "",
        ka: "keine Ahnung",
        kp: "keine Ahnung",
        mmn: "meiner Meinung nach",
        omg: "",
      },
      inLowercase,
    ),
    ...habits(
      { grad: "gerade", wars: "war es", nix: "nichts" },
      ({ written, before, after }) =>
        // "180 Grad", "Star Wars", "max_grad": a measure, a title, code.
        written === written.toLowerCase() && !/[\d_]\s*$/.test(before) && !after.startsWith("_"),
    ),
    ...habits({ mMn: "meiner Meinung nach" }),
    ...habits({ zb: "zum Beispiel" }),
  ],
  regional: [
    ...wordsFrom("Austria", {
      Jänner: "Januar",
      Feber: "Februar",
      Sackerl: "?",
      Paradeiser: "Tomaten",
      Erdäpfel: "Kartoffeln",
      Topfen: "Quark",
      Schlagobers: "?",
      Matura: "?",
      leiwand: "toll",
      oida: "",
      heuriger: "?",
    }),
    ...wordsFrom("Austria, Bavaria or Switzerland", { heuer: "dieses Jahr" }),
    ...wordsFrom("Austria or Bavaria", { Semmel: "?", Semmeln: "Brötchen", Hendl: "?" }),
    ...wordsFrom("Switzerland", {
      Velo: "Fahrrad",
      parkieren: "parken",
      parkiert: "geparkt",
      grillieren: "grillen",
      Natel: "Handy",
      Znüni: "?",
      Zmorge: "Frühstück",
      gross: "groß",
      grosse: "große",
      grossen: "großen",
      grosser: "großer",
      grosses: "großes",
      heisst: "heißt",
      heissen: "heißen",
      weiss: "weiß",
      weisst: "weißt",
      Strasse: "Straße",
      ausser: "außer",
      ausserdem: "außerdem",
      draussen: "draußen",
      Spass: "Spaß",
      schliesslich: "schließlich",
      schliessen: "schließen",
      dreissig: "dreißig",
      fleissig: "fleißig",
      Grüsse: "Grüße",
    }),
    ...wordsFrom("southern Germany or Austria", {
      nimmer: "nicht mehr",
      Brotzeit: "?",
      Gaudi: "?",
      Bub: "Junge",
      Buben: "Jungen",
      Mädel: "Mädchen",
    }),
    ...wordsFrom("northern Germany", { lütt: "klein", schnacken: "reden", Feudel: "Wischlappen" }),
    ...wordsFrom("Berlin", { Schrippe: "?", Schrippen: "Brötchen", icke: "ich" }),
    ...wordsFrom("eastern Germany", { Broiler: "?", Plaste: "?" }),
    ...wordsFrom("Swabia", { Weckle: "Brötchen" }),
  ],
  laughter:
    /(?<![\p{L}\p{N}])(?:(?:hi|hö|hä|hu){2,}|\*(?:lach|grins|kicher|seufz|heul)\*|(?:grins|lach)(?=[.!?]?\s*$))(?![\p{L}\p{N}])/giu,
  greeting: greetingPattern(
    "hallo|leute|hallöchen|hi|hey|huhu|moin|moin moin|servus|grüß gott|grüezi|grüezi mitenand|hoi|hoi zäme|grüß euch|grüzi|guten morgen|guten tag|guten abend|n?abend|tach|liebe|na",
    "zusammen|alle|allerseits|alle zusammen|an alle|leute|ihr lieben|ihr|community|freunde|miteinander|forum|liebe community|liebes forum|mitglieder|reddit",
  ),
  signOff: signOffPattern(
    "(?:mit )?(?:ganz )?(?:vielen?|liebe[nr]?|beste[nr]?|schöne[nr]?|freundliche[nr]?|herzliche[nr]?|sonnige)? ?(?:grüßen?|grüsse|gruß|gruss)(?: an alle| aus \\p{Lu}\\p{L}+)?|lg|vg|mfg|bg|ganz liebe grüße|(?:vielen |besten |herzlichen |lieben )?dank(?:e|eschön)?(?: schon ?mal| im voraus| euch| euch allen| für eure hilfe| fürs lesen)*|tschüss|tschüß|ciao|bis dann|bis bald|euer|eure",
  ),
  details: {
    joins: [
      [/(?:beim|bei(?: der| den)?) $/i, "bei einer %"],
      [/(?:im|in(?: der| den)?) $/i, "in einer %"],
      [/(?:am|an(?: der| den)?) $/i, "an einer %"],
      [/(?:vom|von(?: der| den)?) $/i, "von einer %"],
      [/(?:zum|zur|zu(?: den)?) $/i, "zu einer %"],
      [/(?:aufs|auf(?: das| die| der| dem)?) $/i, "auf eine %"],
      [/aus(?: der| dem)? $/i, "aus einer %"],
      [/nach $/i, "in eine %"],
      [/(?:für|durch)(?: die| das| den)? $/i, "$0 eine %"],
      [/(?:der|die|das|dem|den) $/i, "eine %"],
    ],
    employer: "Firma",
    school: "Schule",
    university: "Universität",
    place: "Stadt",
    address: "[Adresse]",
    number: "[Nummer]",
    employerCues: cue(
      "(?:arbeit(?:e|et|en|ete)|jobbe|schaffe|angestellt|beschäftigt|ausbildung|azubi|praktikum|praktikant(?:in)?|werkstudent(?:in)?|job|stelle|gekündigt|vorstellungsgespräch|ingenieur(?:in)?|verkäufer(?:in)?|kassierer(?:in)?|fahrer(?:in)?|chef|chefin|kollegen|schicht)(?: [\\p{L}\\d]+){0,4}? (?:beim|bei|bei der|für|für die|von) ",
    ),
    isEmployer: (name, before) =>
      // Every noun has a capital: only a firm's own marks, or "bei" with no article, tell one.
      /^\p{Lu}{2,}\b|\b(?:GmbH|AG|KG|SE|eG)$|^(?:Post|Bahn|Deutsche|Telekom|Sparkasse|Commerzbank|Bundeswehr|Polizei|Volksbank)\b/u.test(
        name,
      )
        ? !/^(?:IT|HR|PC|TV|AG|BWL)$/.test(name)
        : / bei $/i.test(before) &&
          !/^(?:Regen|Hitze|Kälte|Schnee|Wind|Wetter|Freunden|Freund|Kunden|Eltern|Oma|Opa|Mama|Papa|Nacht|Tag|Minusgraden|Leuten|Kindern|Gelegenheit|Bedarf|Krankheit|Sonne|Licht|Musik|Euch|Ihnen|Firmen|Firma|Unternehmen|Startups?|Kollegen|Problemen|Fragen|Zeitarbeitsfirmen|Leiharbeitsfirmen|Verwandten|Bekannten)\b/.test(
            name,
          ),
    placeCues: cue(
      "(?:wohn(?:e|en|t|te|haft)|leb(?:e|en|t|te)|komme|kommen|bin|sind|geboren|aufgewachsen|umgezogen|ziehe|arbeite|studiere|raum|nähe)(?: [\\p{Ll}\\d]+){0,4}? (?:in|aus|nach|von|bei) ",
    ),
    homes: cue(
      "(?:wohn(?:e|en|haft|te)(?: \\p{Ll}+){0,2}? in |leb(?:e|en|te)(?: \\p{Ll}+){0,2}? in |komme aus |geboren in |aufgewachsen in )",
    ),
    regions:
      /^(?:Bayern|Hessen|Sachsen|Thüringen|Niedersachsen|Brandenburg|Baden|Nordrhein|NRW|Rheinland|Saarland|Schleswig|Mecklenburg|Tirol|Kärnten|Steiermark|Vorarlberg|Ober|Nieder|Burgenland|Franken|Schwaben|Nord|Süd|Ost|West|Europa|Miete|Trennung|Teilzeit|Partnerschaft|Beziehung|Untermiete|Deutsch|Frieden|Angst|Armut|USA|Großbritannien|England|Schottland|Eigentum)/u,
    inPlace: cue("(?:in|aus) "),
    trips:
      /(?<!\p{L})(?:reise\p{L}*|urlaub\p{L}*|besuch\p{L}*|touris\p{L}*|hotel|flug|flüge|städtetrip|sehenswürdigkeiten|ausflug)(?!\p{L})/iu,
    schoolNames: new RegExp(
      `(?<![\\p{L}])(?:(?:Gymnasium|Realschule|Hauptschule|Gesamtschule|Grundschule|Berufsschule) ${NAME_IN_CAPITALS}|\\p{Lu}[\\p{L}-]+-(?:Gymnasium|Realschule|Gesamtschule|Grundschule|Schule))(?![\\p{L}])`,
      "gu",
    ),
    universityNames: new RegExp(
      `(?<![\\p{L}])(?:(?:Universität|Uni|TU|FH|LMU|Hochschule|HTW|HU|FU|RWTH|ETH|TH|WU)(?: der)? ${NAME_IN_CAPITALS}|LMU|RWTH|ETH|KIT|TUM)(?![\\p{L}])`,
      "gu",
    ),
    ages: /(?<![\p{L}\d])(?:(?:bin|war|ist|erst|schon|bereits|fast)\s+(?<age>1[3-9]|[2-9]\d)(?=\s+Jahre? alt)|(?:ich bin|bin|ich,)\s+(?<alone>1[3-9]|[2-9]\d)(?=\s*(?:[,.!)]|und\s|$))|ich \((?:[mwd][,/ ]*)?(?<bracket>1[3-9]|[2-9]\d)(?=[ ,/mwd]*\)))/giu,
    addresses:
      /(?<![\p{L}])(?:\p{Lu}[\p{L}-]*(?:straße|strasse|str\.|weg|platz|allee|gasse|ufer|damm|ring)|\p{Lu}[\p{L}-]+er\s+(?:Straße|Strasse|Str\.|Weg|Platz|Allee|Damm))\s+\d{1,4}\s?[a-h]?(?![\p{L}\d])(?:,?\s+\d{5}(?:\s+\p{Lu}[\p{L}-]+)?)?/gu,
    numbers:
      /(?<![\d,.])(?:\+49|0)[ -]?1[5-7]\d[ /-]?\d{3,4}[ -]?\d{3,5}(?!\d)|(?<![\d,.])0\d{2,4}[ ]?[/-][ ]?\d{4,8}(?!\d)/gu,
    titles: cue("(?:frau|herr|herrn|dr\\.) "),
    dates:
      /(?:(?:am|zum|vom|den|der|dem) )?(?:[12]\d|3[01]|0?[1-9])\. ?(?<month>Januar|Jänner|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)(?!\p{L})(?: (?:19|20)\d\d)?/giu,
    inMonth: "im",
    noNames:
      /^(?:Will|Mark|Rose|Wolf|Ernst|Franken|April|August|Sonne|Kann|Hat|Wer|Mai|Linde|Perle|Stern|Sterne|Engel|Christ|Heil|Held|Horn|Kern|Star|Dank|Ist|Man|Die|Den|Das|Was|Mir|Falls|An|In|Bin|Art|Tag|Rat|Sage|Chance|Pate|Ehe|Hand|Land|Ende|Karte|Eis|Bar|Der|Von|Mal|Des|Morgen|Ab|Gar|Davon|Mag|Gib|Hört|Hörst|Hörten|Tod|Anders|Eben|Worden|Rufe|Mord|Darin|Holt|Bord|Wald|Al|Prinz|Gäbe|Regen|El|Kaiser|Gabe|Reine|Mädel|Wilden|Juli|Dünn|Täte|Di|Dar|Löwe|Wei|Si|Del|Boote|Mathe|Roman|Borg|Les|Kiel|Mac|Computer|Boden|Fan|Däne|Dänen|Bob der|Free|Open)(?![\p{L}])/u,
  },
};
