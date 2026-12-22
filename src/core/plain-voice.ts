/**
 * The instructions for rewriting a draft in a plain voice with the language model built into
 * Chrome, and the clean-up of what the model returns. Pure: the call to the model is in
 * `src/plain-voice-model.ts`.
 */
import { type KnownLanguage, LANGUAGE_NAMES } from "./languages/language.ts";
import type { SpellingChoice } from "./types.ts";

/** The standing instructions the model gets before each draft. */
export function plainVoiceInstructions(
  spelling: SpellingChoice,
  language: KnownLanguage = "en",
): string {
  const spellingName = spelling === "british" ? "British" : "American";
  return [
    "You rewrite a post so that its author's personal writing style can't be recognised, while every fact, opinion, question and request in it stays the same.",
    language === "en"
      ? `Write in plain, neutral, standard English with ${spellingName} spelling.`
      : `The post is in ${LANGUAGE_NAMES[language]}. Write in plain, neutral, standard ${LANGUAGE_NAMES[language]}; do not translate it.`,
    "Use short, clear sentences and ordinary words.",
    "Use only full stops, commas and question marks: no ellipses, dashes, semicolons, exclamation marks, emoji, emoticons or text in capitals for emphasis.",
    "Remove greetings, sign-offs, signatures, filler words, pet phrases, slang, internet shorthand and regional words.",
    "Do not add anything that was not in the post. Do not answer it, comment on it or explain what you changed.",
    "Keep paragraph breaks. Reply with the rewritten post only.",
  ].join(" ");
}

/** The prompt for one draft. */
export function plainVoicePrompt(draft: string): string {
  return `Rewrite this post:\n\n${draft.trim()}`;
}

/** The model's answer without a preamble ("Here is the rewritten post:") or wrapping quotes. */
export function cleanedRewrite(answer: string): string {
  let text = answer.trim();
  text = text.replace(
    /^(?:sure[,!.]?\s*)?(?:here(?:'s| is) (?:the|a|your) (?:rewritten|revised|plain)[^:\n]*:)\s*/i,
    "",
  );
  text = text.replace(/^```(?:\w+)?\n([\s\S]*?)\n```$/, "$1");
  if (/^"[\s\S]*"$/.test(text) && !text.slice(1, -1).includes('"')) {
    text = text.slice(1, -1);
  }
  return text.trim();
}
