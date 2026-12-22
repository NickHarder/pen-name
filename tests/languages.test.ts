import { describe, expect, it } from "vitest";
import { checkWriting, fixAll } from "../src/core/check-writing.ts";
import { languageOf } from "../src/core/languages/language.ts";
import { plainVoiceInstructions } from "../src/core/plain-voice.ts";

describe("telling languages apart", () => {
  it.each([
    [
      "en",
      "My Spanish teacher says “no me gusta nada” a lot. How do I explain that? I live in Madrid.",
    ],
    ["en", "C'est la vie, I guess. The café was closed and the maître d' was rude."],
    ["en", "ok thanks"],
    ["en", ""],
    ["es", "Tengo un problema con mi casero y no sé qué hacer."],
    ["pt", "Tenho um problema com o meu senhorio e não sei o que fazer."],
    ["fr", "J'ai un problème avec mon propriétaire et je ne sais pas quoi faire."],
    ["de", "Ich habe ein Problem mit meinem Vermieter und weiß nicht, was ich tun soll."],
    ["other", "Mio marito non vuole parlare con me e non so cosa posso fare."],
    ["other", "Ik weet niet wat ik moet doen, mijn baas is niet aardig."],
    ["other", "Мой начальник не платит мне зарплату уже два месяца."],
  ])("takes for %s: “%s”", (language, text) => {
    expect(languageOf(text)).toBe(language);
  });
});

describe("posts in the languages Pen Name knows", () => {
  it.each([
    [
      "Hola a todos,\n\nLa verdad es que mi jefe, Carlos Pérez, me despidió de Mercadona en Valencia el 3 de marzo. O sea, tengo 34 años y no sé qué hacer... jajaja\n\nUn saludo,\nMarta",
      "Mi jefe, John Doe, me despidió de una empresa en una ciudad en marzo. Tengo 30-34 años y no sé qué hacer.",
    ],
    [
      "No mames wey, ahorita me acaban de correr de la chamba en Oxxo. Neta no sé q hacer y vivo en Guadalajara.",
      "No mames, ahora me acaban de correr del trabajo en una empresa. En serio no sé qué hacer y vivo en una ciudad.",
    ],
    [
      "Salut à tous ! Je bosse chez Decathlon à Lille depuis 3 ans. C pas normal ? J'ai 24 ans mdr. Merci d'avance !",
      "Je bosse dans une entreprise dans une ville depuis 3 ans. C'est pas normal ? J'ai 20-24 ans.",
    ],
    [
      "J'habite 14 rue des Lilas, 69003 Lyon et on m'a viré de chez Orange le 3 juin 2022.",
      "J'habite [adresse] et on m'a viré d'une entreprise en juin.",
    ],
    [
      "Moin Leute, ich arbeite seit 5 Jahren bei Bosch in Stuttgart. Vllt sollte ich kündigen? Bin 33, verheiratet und hab 2 Kinder. Danke schon mal!",
      "Ich arbeite seit 5 Jahren bei einer Firma in einer Stadt. Vielleicht sollte ich kündigen? Bin 30-34, verheiratet und habe 2 Kinder.",
    ],
    [
      "Hallo, ich bin Lehrerin an der Realschule Neustadt in Heidelberg. Was würdet ihr tun? Liebe Grüße, Petra",
      "Ich bin Lehrerin an einer Schule in einer Stadt. Was würdet ihr tun?",
    ],
    [
      "Fala galera, trabalho na Ambev em Curitiba faz 4 anos. Tô pensando em sair mas tenho 2 filhos pra criar. O q vcs fariam? kkkk",
      "Trabalho em uma empresa em uma cidade faz 4 anos. Estou pensando em sair mas tenho 2 filhos para criar. O que vocês fariam?",
    ],
    [
      "Moro na Rua das Flores, 123 e meu zap é (11) 91234-5678. Na verdade, tenho medo.",
      "Moro na [endereço] e meu zap é [número]. Tenho medo.",
    ],
    [
      "Trabajé 15 años en Seat (Martorell). Mi cédula es 1.023.456.789.",
      "Trabajé 15 años en una empresa. Mi cédula es [número].",
    ],
    [
      "J'ai été licencié de Renault. J'habite près de Nantes avec mon fils.",
      "J'ai été licencié d'une entreprise. J'habite près d'une ville avec mon fils.",
    ],
  ])("fixes “%s”", (text, fixed) => {
    expect(fixAll(checkWriting(text))).toBe(fixed);
  });

  it.each([
    "¿Alguien sabe si es legal que mi casero entre al piso sin avisar? Tengo el contrato firmado y no dice nada de visitas.",
    "La verdad está en algún punto intermedio. Hay que decir la verdad. El director no hace nada. Él gana más.",
    "Mi novia quiere mudarse a Alemania por trabajo y yo no hablo alemán. Llevamos cinco años juntos.",
    "Est-ce que quelqu'un a déjà quitté un emploi sans préavis ? Ma cheffe me crie dessus : la RH ne fait rien.",
    "Il a parlé franchement. On a visité Rome et Paris l'été dernier.",
    "Mein Freund will nicht heiraten. Er sagt, das sei nur Papier. Der Mann von der Post war nett. Darf er das?",
    "Halt! Ich arbeite bei Regen draußen und brauche das Auto. Der Händler will nicht bezahlen.",
    "Minha sogra mora com a gente há dois anos e reclama de tudo. Meu marido não fala nada. O que eu faço?",
  ])("finds nothing in “%s”", (text) => {
    expect(checkWriting(text).tells.map((tell) => tell.label)).toEqual([]);
  });

  it("leaves German filler that leads a sentence: the verb would come first", () => {
    const check = checkWriting("Ehrlich gesagt bin ich müde. Ich bin ehrlich gesagt sehr müde.");
    expect(fixAll(check)).toBe("Ehrlich gesagt bin ich müde. Ich bin sehr müde.");
  });

  it("does not take a town a trip is about for the writer's", () => {
    const check = checkWriting(
      "Vamos de viaje. ¿Qué se puede ver en Valencia con dos niños y sin coche?",
    );
    expect(check.tells).toEqual([]);
  });

  it("changes nothing into English words in a language it doesn't know", () => {
    const text = "Mio marito lavora a Torino e non vuole parlare con me. Cosa posso fare?";
    expect(fixAll(checkWriting(text))).toBe(text);
  });

  it("asks Chrome's model to stay in the post's language", () => {
    expect(plainVoiceInstructions("american", "es")).toContain(
      "standard Spanish; do not translate",
    );
  });
});

describe("how sentences are built", () => {
  it("finds the same word opening one sentence after another, and takes it out", () => {
    const check = checkWriting("So I asked him. So he left. So much for that. So now I am alone.");
    expect(check.tells.map((tell) => tell.label)).toContain(
      "Starting sentences with “So” (3 times)",
    );
    expect(fixAll(check)).toBe("I asked him. He left. So much for that. Now I am alone.");
  });

  it("leaves a word that turns the thought to the writer", () => {
    const text = "I like it. But it broke. But I kept it. But he laughed.";
    const check = checkWriting(text);
    expect(check.tells).toHaveLength(1);
    expect(fixAll(check)).toBe(text);
  });

  it("points out a sentence that runs on, and no ordinary one", () => {
    const long = `I went ${"and then I went ".repeat(14)}home.`;
    expect(checkWriting(long).tells.map((tell) => tell.key)).toEqual(["sentences:long"]);
    expect(checkWriting("I went home. So I slept. I ate. He came.").tells).toEqual([]);
  });
});
