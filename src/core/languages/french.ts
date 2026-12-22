/** French: filler, shorthand, regional words, greetings, sign-offs and how details are said. */
import type { Place } from "../check-words.ts";
import {
  atEdge,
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

/** "septante" on its own; "septante-deux" would need more than a word changed. */
function standsAlone(place: Place): boolean {
  return !/^(?:-|\s+et\b)/i.test(place.after);
}

export const FRENCH: LanguagePack = {
  petPhrases: [
    ...habits(
      {
        franchement: "",
        honnêtement: "",
        sincèrement: "",
        clairement: "",
        "pour être honnête": "",
        "pour être franc": "",
        "pour être franche": "",
        "à vrai dire": "",
        "en vrai": "",
        "en fait": "",
        "du coup": "",
        "au final": "",
        "au bout du compte": "finalement",
        "en soi": "",
        "en gros": "",
        "je dis ça je dis rien": "",
        "cela dit": "cependant",
        "ceci dit": "cependant",
        "ceci étant dit": "cependant",
      },
      (place) =>
        atEdge(place) &&
        !/(?:^|[^\p{L}])(?:tout|très|assez|plus|non|dit|parle|parler|parlé|répondre|répondu|dire)\s+$/iu.test(
          place.before,
        ),
    ),
    ...habits({ genre: "", bref: "", voilà: "", enfin: "", bon: "", perso: "", quoi: "" }, setOff),
    ...habits({
      littéralement: "",
      "à mon humble avis": "je pense que",
      "selon moi": "je pense que",
    }),
    {
      phrase: "à mon avis",
      replacement: (place) => (place.opensClause ? "je pense que" : ""),
      when: atEdge,
    },
  ],
  shorthand: [
    ...habits(
      {
        jsp: "je ne sais pas",
        jpp: "je n'en peux plus",
        tkt: "ne t'inquiète pas",
        tqt: "ne t'inquiète pas",
        bcp: "beaucoup",
        pk: "pourquoi",
        pq: "pourquoi",
        pcq: "parce que",
        psk: "parce que",
        qd: "quand",
        qqn: "quelqu'un",
        qqun: "quelqu'un",
        qqch: "quelque chose",
        qlq: "quelques",
        tt: "tout",
        ts: "tous",
        ds: "dans",
        dc: "donc",
        svp: "s'il vous plaît",
        stp: "s'il te plaît",
        slt: "salut",
        cad: "c'est-à-dire",
        rdv: "rendez-vous",
        jsuis: "je suis",
        chuis: "je suis",
        chui: "je suis",
        jvais: "je vais",
        jveux: "je veux",
        jai: "j'ai",
        ptet: "peut-être",
        ptetre: "peut-être",
        pr: "pour",
        ac: "avec",
        nn: "non",
        mtn: "maintenant",
        ajd: "aujourd'hui",
        auj: "aujourd'hui",
        apprt: "appartement",
        dsl: "désolé",
        ouais: "oui",
        ouep: "oui",
        nan: "non",
        aprem: "après-midi",
        proprio: "propriétaire",
        appart: "appartement",
        càd: "c'est-à-dire",
        "p-e": "peut-être",
        jme: "je me",
        jte: "je te",
        "y'a": "il y a",
        ya: "il y a",
      },
      inLowercase,
    ),
    {
      phrase: "c",
      replacement: "c'est",
      when: (place) =>
        /^\s+(?:pas|bon|trop|ça|le|la|les|un|une|pour|mon|ma|normal|vrai|quoi|qui|mort|nul|chiant|abusé)(?!\p{L})/iu.test(
          place.after,
        ),
    },
    {
      phrase: "g",
      replacement: "j'ai",
      when: (place) =>
        inLowercase(place) &&
        /^\s+(?:pas|un|une|eu|fait|vu|\d+|\p{Ll}+é)(?!\p{L})/iu.test(place.after),
    },
  ],
  regional: [
    // "division cellulaire" is of cells.
    ...wordsFrom("Quebec", { cellulaire: "téléphone" }, ({ before }) =>
      /(?:^|[^\p{L}])(?:un|le|mon|ton|son|ce|au|du|de|notre|votre|nouveau|vieux)\s+$/iu.test(
        before,
      ),
    ),
    ...wordsFrom("Quebec", {
      tabarnak: "",
      tabarnac: "",
      câlice: "",
      crisse: "",
      ostie: "",
      esti: "",
      dépanneur: "?",
      magasiner: "faire des achats",
      "en fin de semaine": "ce week-end",
      "la fin de semaine": "le week-end",
      "cette fin de semaine": "ce week-end",
      "fin de semaine": "?",
      "les fins de semaine": "les week-ends",
      présentement: "en ce moment",
      pantoute: "du tout",
      icitte: "ici",
      jaser: "discuter",
      courriel: "e-mail",
      chum: "copain",
      cégep: "?",
      "mon char": "ma voiture",
      "ton char": "ta voiture",
      "son char": "sa voiture",
      "un char": "une voiture",
      "le char": "la voiture",
      "mes chars": "mes voitures",
    }),
    ...wordsFrom("Quebec", { blonde: "copine" }, (place) =>
      /\b(?:ma|sa|ta)\s+$/i.test(place.before),
    ),
    ...wordsFrom("Belgium or Switzerland", { septante: "?", nonante: "?" }, standsAlone),
    ...wordsFrom("Switzerland", { huitante: "?", natel: "téléphone" }),
    ...wordsFrom("Belgium", { gsm: "téléphone", kot: "?", guindaille: "fête" }),
    ...wordsFrom("Belgium or northern France", { "à tantôt": "à tout à l'heure" }),
    ...wordsFrom("southern France", { peuchère: "", boudu: "", fada: "fou", dégun: "personne" }),
    ...wordsFrom("south-west France", {
      "une chocolatine": "un pain au chocolat",
      "la chocolatine": "le pain au chocolat",
      chocolatine: "?",
      chocolatines: "pains au chocolat",
    }),
    ...wordsFrom("Alsace or Lorraine", { schlouk: "gorgée" }),
    ...wordsFrom("northern France", { "ch'ti": "?", wassingue: "serpillière" }),
    ...wordsFrom("West Africa", { go: "?" }, (place) => /\b(?:la|ma|une)\s+$/i.test(place.before)),
  ],
  laughter:
    /(?<![\p{L}\p{N}])(?:x?p?t?mdr+|xptdr+|ptdr+|(?:hi){2,}|(?:ha|hé){2,})(?![\p{L}\p{N}])/giu,
  greeting: greetingPattern(
    "bonjour|bjr|salut|slt|coucou|cc|bonsoir|hello|hey|yo|wesh|chers|chères",
    "à tous|à toutes|à tous et à toutes|à toutes et à tous|à vous|tout le monde|tous|les filles|les gars|les amis|les gens|la commu|la communauté|la team|la famille|messieurs dames|reddit",
  ),
  signOff: signOffPattern(
    "(?:bien )?cordialement|cdt|cdlt|(?:un grand )?merci(?: d['’]avance| beaucoup| bcp| à tous| à vous| de m['’]avoir lue?| pour vos réponses| pour votre aide)*|bisous?|biz|bises?|amicalement|bonne (?:journée|soirée|nuit|fin de journée)(?: à tous| à vous)?|à bientôt|à plus|a\\+|bien à vous|salutations|respectueusement",
  ),
  details: {
    joins: [
      [/de chez $/i, "d'une %"],
      [/(?:chez|à la|à l['’]|à|au|aux|en|dans la|dans le|dans|sur) $/i, "dans une %"],
      [/(?:à l|dans l)['’]$/i, "dans une %"],
      [/(?:du|de la|des|de) $/i, "d'une %"],
      [/(?:de l|d)['’]$/i, "d'une %"],
      [/(?:pour|par|avec)(?: la| le| les)? $/i, "$0 une %"],
      [/(?:la|le|les) $/i, "une %"],
      [/l['’]$/i, "une %"],
    ],
    employer: "entreprise",
    school: "école",
    university: "université",
    place: "ville",
    address: "[adresse]",
    number: "[numéro]",
    employerCues: cue(
      "(?:(?:travaill(?:e|ais|é|er|ons|ait)|bosse|bossais|bosser|bossé|emploi|poste|job|stage|stagiaire|alternance|cdi|cdd|intérim|caissi(?:er|ère)|serveu(?:r|se)|vendeu(?:r|se)|ingénieure?|infirmi(?:er|ère)|manager|patron|chef|collègues?|entretien|embauchée?|virée?|licenciée?)(?: [\\p{Ll}\\d]+){0,4}? (?:chez|à la|au|pour|par|de chez) |licenciée? de )",
    ),
    isEmployer: (name) =>
      !/^(?:Noël|Pâques|Internet|Marketing|RH|IT|Dieu|Python|Java|Excel|SMIC|Smic|CDI|CDD)\b/.test(
        name,
      ),
    placeCues: cue(
      "(?:habit(?:e|ons|ais|ait|er)|viv(?:ons|ais|re)|vis|viens|suis|né|née|grandi|déménag(?:é|er|e)|bosse|travaille|près|banlieue|région)(?: [\\p{Ll}\\d]+){0,2}? (?:à|de|sur) ",
    ),
    homes: cue("(?:habit(?:e|ons|ais) (?:à|sur) |vis à |née? à |près de |à côté de |grandi à )"),
    regions: /^(?:La R|Mayotte|Paname)/u,
    inPlace: cue("(?:à|depuis) "),
    trips:
      /(?<!\p{L})(?:voyag\p{L}*|visit\p{L}*|touris\p{L}*|vacances|hôtel|vols?|itinéraire|week-end à|séjour)(?!\p{L})/iu,
    schoolNames: new RegExp(
      `(?<![\\p{L}])(?:[Ll]ycée|[Cc]ollège|École|[Éé]cole|IUT|CFA)(?: de| du| de la| des)? ${NAME_IN_CAPITALS}`,
      "gu",
    ),
    universityNames: new RegExp(
      `(?<![\\p{L}])(?:(?:Université|université|Fac|fac|Uni|INSA|EPITA|HEC|ESSEC)(?: \\p{Lu}\\p{Ll}+)?(?: de| du| de la| d['’])? ?${NAME_IN_CAPITALS}|Polytechnique|Sciences Po(?: \\p{Lu}\\p{Ll}+)?|EPFL|UQAM|UdeM)(?![\\p{L}])`,
      "gu",
    ),
    ages: /(?<![\p{L}\d])(?:j['’]ai|ai|j['’]avais|(?:fils|fille|femme|homme|mari|copine|copain|frère|sœur|soeur) (?:a|de)|âgée?\s+de)\s+(?<age>1[3-9]|[2-9]\d)(?=\s+ans(?! d[’']))/giu,
    addresses:
      /(?<![\p{L}\d])\d{1,4}(?:\s?(?:bis|ter))?,?\s+(?:[Rr]ue|[Aa]venue|[Aa]v\.|[Bb]oulevard|[Bb]d|[Pp]lace|[Ii]mpasse|[Aa]llée|[Cc]hemin|[Qq]uai|[Rr]oute)\s+(?:(?:de|du|des|la|le|les|l['’]|de l['’]|d['’])\s*){0,3}\p{Lu}[\p{L}'’.-]*(?:[\s-](?:(?:de|du|des|la|le)\s+)?\p{Lu}[\p{L}'’.-]*){0,3}(?:,?\s+\d{5}(?:\s+\p{Lu}[\p{L}-]+)?)?/gu,
    numbers:
      /(?<!\d)(?:0[1-9](?:[ .-]?\d{2}){4}|\+33 ?[1-9](?:[ .-]?\d{2}){4}|[12] ?\d{2} ?(?:0[1-9]|1[0-2]) ?\d{2} ?\d{3} ?\d{3}(?: ?\d{2})?)(?!\d)/gu,
    titles: cue("(?:maître|monsieur|madame|mme|mr|dr|docteur) "),
    people: cue(
      "(?:frère|sœur|soeur|fils|fille|chef|cheffe|patron|patronne|ami|amie|copain|copine|mari|femme|cousin|cousine|oncle|tante|collègue|ex|voisin|voisine|s['’]appelle),? ",
    ),
    dates:
      /(?:(?:le|du|au) )?(?:[12]\d|3[01]|0?[1-9]|1er) (?<month>janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)(?!\p{L})(?: (?:19|20)\d\d)?/giu,
    inMonth: "en",
    noNames:
      /^(?:Art|Soleil|Japonais|Anglais|Français|Gris|Lorraine|Fait|Noël|Noel|Avril|Merci|Bonne|Marin|Franche|Sans|Prune|Mais|Est|Ma|Ce|Elle|De|Les|Des|Si|Aime|Mal|Mort|Maison|Pris|Vite|Ami|Bébé|Mari|Chérie|Dur|Amie|Ira|Dès|Avis|Celle|Roi|Chéri|Cher|Dix|Clair|Jolie|Joli|Aimé|Bord|Ciel|Lu|Travers|Monte|Âme|Reine|Chère|Ravi|Sergent|Mignon|Mignonne|Blanche|Ange|Maire|Al|Gare|Monté|Bel|Cris|Amitié|Fleur|Aube|Barbe|Nana|El)(?![\p{L}])/u,
  },
};
