/**
 * Which language a draft is in, from its commonest words. The checks that know English words only
 * run on English; Spanish, French, German and Portuguese have lists of their own; for any other
 * language only the checks that need no words run.
 */
import { wordsOf } from "../text-edits.ts";

/** The languages Pen Name has word lists for. */
export type KnownLanguage = "en" | "es" | "fr" | "de" | "pt";

/** A draft's language, as far as Pen Name tells them apart. */
export type Language = KnownLanguage | "other";

/** Each language's name in the panel and in the instructions to Chrome's model. */
export const LANGUAGE_NAMES: Readonly<Record<KnownLanguage, string>> = {
  en: "English",
  es: "Spanish",
  fr: "French",
  de: "German",
  pt: "Portuguese",
};

/** The words each language uses most, spaces between; the rest are only told apart, not checked. */
const COMMON_WORDS_BY_LANGUAGE: Readonly<Record<string, string>> = {
  en:
    "the of and to in a is that for it it's as was with be by on not he i i'm i've this are or his from at which but " +
    "have an had they you were their my me we so what your can will just like do does don't didn't how if when about any " +
    "there out up all no who has been would anyone get got because she her him our it",
  es:
    "de la que el en y los se del las un por con no una su para es al lo como más pero sus le ya o porque muy sin sobre " +
    "también me hasta hay donde quien desde todo todos nos uno ni eso esto ese esta este mi mis qué yo está están tengo " +
    "soy he ha hace estoy tiene son fue cuando así algo alguien alguno mucho trabajo te tu si sé cómo vos ellos hola gracias xq",
  fr:
    "de la le et les des en un du une que est pour qui dans par plus pas au aux sur ne se ce il ils elle sont avec je mais " +
    "on nous vous mon ma mes son sa ses suis ai a été cette ces tout tous comme moi si ou où y fait très bien quand " +
    "aussi même sans depuis chez quoi ça être avoir donc peut leur tu te me bonjour salut merci",
  de:
    "der die und in den von zu das mit sich des auf für ist im dem nicht ein eine als auch es an aus er hat dass sie nach " +
    "bei ich mir mich mein meine meinem meinen aber wie noch nur war habe bin was oder wenn so wir ihr man schon mehr sehr hier kann " +
    "einen einem einer zum zur vor doch jetzt immer mal kein keine sind haben ja hallo danke alles wohne heuer kostet nimmer",
  pt:
    "de a o que e do da em um para é com não uma os no se na por mais as dos como mas foi ao ele das tem seu sua ou quando " +
    "muito há nos já está eu também só pelo pela até isso ela entre depois sem mesmo aos quem me esse essa você vocês meu " +
    "minha estou tenho são fazer porque aqui alguém vc pra oi olá obrigado uns meus num numa ser trabalho",
  it:
    "di che è e la il un a per in una sono mi ho non ma lo ha le si ti i con cosa se io come da ci no questo qui hai sei " +
    "del bene tu sì me più al mio c'è perché lei solo te era gli tutto della così mia ne questa fare quando nel anche",
  ca: "de la i el que a en un és per amb les no una del els al més com és però ho són meva meu això molt ja jo si també perquè",
  nl:
    "de het een van ik je dat in is en niet op te zijn voor met die er maar aan mijn heb wat om hij als bij ook nog naar dan " +
    "wel geen ze we was kan dit moet deze heeft door over uit",
  sv: "och att det i en jag som är på för av med har inte den till om men de ett var så vi min från du kan när nu mig eller",
  da: "og i at det er en til på som med for af jeg ikke der den har de et men om var vi mig min så kan nu fra eller hvad noget",
  pl: "i w na z się nie że do to jest o jak ale po co tak za od jego jej czy tylko mnie mi jestem mam dla już przez może",
  ro: "și de în a la cu pe că nu un o este din mai pentru sunt am dar care ce se sa mi eu ca fi dacă fost",
  tr: "bir ve bu da de için ne ben çok ama ile var o gibi daha değil mi kadar sonra en her şey benim olan",
  id: "yang dan di ini itu dengan untuk tidak dari dalam saya akan pada ke juga ada bisa karena kami kita aku",
};

/** Letters and marks one language has and the others here don't. */
const TELLING_LETTERS: ReadonlyArray<readonly [KnownLanguage, RegExp]> = [
  ["es", /[ñ¿¡]/i],
  ["pt", /[ãõ]/i],
  ["de", /[ßü]/i],
  ["fr", /[œêù]|\b(?:j|qu|l|d|n|c)['’][a-zéêh]/i],
];

/** For each common word, the languages that use it. */
const LANGUAGES_OF_WORD: ReadonlyMap<string, readonly string[]> = (() => {
  const byWord = new Map<string, string[]>();
  for (const [language, words] of Object.entries(COMMON_WORDS_BY_LANGUAGE)) {
    for (const word of new Set(words.split(" "))) {
      byWord.set(word, [...(byWord.get(word) ?? []), language]);
    }
  }
  return byWord;
})();

/** How much of a text is read to tell its language, in words. */
const WORDS_READ = 400;

/** How sure another language must be before a text is taken for anything but English. */
const FEWEST_POINTS = 1.5;

/** Whether most of a text's letters are of another script than Latin. */
function isInAnotherScript(text: string): boolean {
  const latin = text.match(/\p{Script=Latin}/gu)?.length ?? 0;
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  return letters > 0 && latin * 2 < letters;
}

/** The language a text is in; English when there is too little to say otherwise. */
export function languageOf(text: string): Language {
  const start = text.slice(0, WORDS_READ * 12);
  if (isInAnotherScript(start)) return "other";
  const points = new Map<string, number>();
  const add = (language: string, more: number): void => {
    points.set(language, (points.get(language) ?? 0) + more);
  };
  for (const word of wordsOf(start).slice(0, WORDS_READ)) {
    // "j'habite" and "l'école" are French words and what is said of them.
    const languages = LANGUAGES_OF_WORD.get(word.lower);
    for (const language of languages ?? []) add(language, 1 / (languages?.length ?? 1));
  }
  for (const [language, letters] of TELLING_LETTERS) if (letters.test(start)) add(language, 1);
  const [first = ["en", 0] as const] = [...points].sort((one, other) => other[1] - one[1]);
  const [language, most] = first;
  if (most < FEWEST_POINTS || most < (points.get("en") ?? 0) * 1.3) return "en";
  return language in LANGUAGE_NAMES ? (language as KnownLanguage) : "other";
}

/** Whether a word is among the commonest of any language but English: "Der" and "Wat" name nobody. */
export function isCommonElsewhere(word: string): boolean {
  return LANGUAGES_OF_WORD.get(word.toLowerCase())?.some((language) => language !== "en") ?? false;
}

/** The commonest words of the languages Pen Name checks, English aside. */
export const COMMON_WORDS_ELSEWHERE: ReadonlySet<string> = new Set(
  (["es", "fr", "de", "pt"] as const).flatMap(
    (language) => COMMON_WORDS_BY_LANGUAGE[language]?.split(" ") ?? [],
  ),
);
