/**
 * The plain-voice rewrite through Chrome's built-in language model (the Prompt API, available to
 * extensions since Chrome 138). The model runs on this computer; Pen Name never downloads a
 * model of its own and never sends the draft anywhere. Where Chrome has no model, the feature is
 * hidden.
 */
import { type KnownLanguage, LANGUAGE_NAMES, languageOf } from "./core/languages/language.ts";
import { withoutOthersWords } from "./core/others-words.ts";
import { cleanedRewrite, plainVoiceInstructions, plainVoicePrompt } from "./core/plain-voice.ts";
import type { SpellingChoice } from "./core/types.ts";

/** What `LanguageModel.availability()` answers. */
export type ModelAvailability = "unavailable" | "downloadable" | "downloading" | "available";

/** The part of a Prompt API session Pen Name uses. */
interface LanguageModelSession {
  prompt(input: string, options?: { signal?: AbortSignal }): Promise<string>;
  destroy(): void;
}

/** The part of the Prompt API's global Pen Name uses. */
interface LanguageModelApi {
  availability(options?: object): Promise<ModelAvailability>;
  create(options: {
    initialPrompts?: ReadonlyArray<{ role: "system" | "user" | "assistant"; content: string }>;
    expectedInputs?: ReadonlyArray<{ type: "text"; languages: readonly string[] }>;
    expectedOutputs?: ReadonlyArray<{ type: "text"; languages: readonly string[] }>;
    monitor?: (monitor: EventTarget) => void;
    signal?: AbortSignal;
  }): Promise<LanguageModelSession>;
}

/** What Pen Name asks of the model for a language. The instructions are in English for each. */
function optionsFor(language: KnownLanguage) {
  return {
    expectedInputs: [{ type: "text", languages: [...new Set(["en", language])] }],
    expectedOutputs: [{ type: "text", languages: [language] }],
  } as const;
}

/** The Prompt API, if this Chrome has it. */
function languageModelApi(): LanguageModelApi | undefined {
  return (globalThis as { LanguageModel?: LanguageModelApi }).LanguageModel;
}

/** Whether Chrome can rewrite here: "unavailable" when it has no model or no API. */
export async function modelAvailability(
  language: KnownLanguage = "en",
): Promise<ModelAvailability> {
  const api = languageModelApi();
  if (!api) {
    return "unavailable";
  }
  try {
    return await api.availability(optionsFor(language));
  } catch {
    return "unavailable";
  }
}

/** The storage key for the last answer about the model, which the page panel reads. */
export const MODEL_AVAILABILITY_KEY = "modelAvailability";

/**
 * Ask whether Chrome can rewrite here and remember the answer, so the panel on a page (where the
 * page's own origin decides what it may call) knows whether to offer the rewrite.
 */
export async function checkAndRememberAvailability(): Promise<ModelAvailability> {
  const availability = await modelAvailability();
  await chrome.storage.local.set({ [MODEL_AVAILABILITY_KEY]: availability });
  return availability;
}

/**
 * Rewrite a draft in a plain voice. Must be called from a click (Chrome asks for one before it
 * downloads its model). `onProgress` gets the download's share, 0 to 1, when there is one.
 */
export async function rewriteInPlainVoice(
  draft: string,
  spelling: SpellingChoice,
  onProgress: (share: number) => void,
  signal?: AbortSignal,
): Promise<string> {
  const api = languageModelApi();
  if (!api) {
    throw new Error("This version of Chrome has no built-in language model.");
  }
  const language = languageOf(withoutOthersWords(draft));
  if (language === "other" || (await modelAvailability(language)) === "unavailable") {
    const name = language === "other" ? "this language" : LANGUAGE_NAMES[language];
    throw new Error(`its built-in model doesn’t write ${name}.`);
  }
  const session = await api.create({
    ...optionsFor(language),
    initialPrompts: [{ role: "system", content: plainVoiceInstructions(spelling, language) }],
    monitor: (monitor) => {
      monitor.addEventListener("downloadprogress", (event) => {
        onProgress((event as Event & { loaded: number }).loaded);
      });
    },
    signal,
  });
  try {
    return cleanedRewrite(await session.prompt(plainVoicePrompt(draft), { signal }));
  } finally {
    session.destroy();
  }
}
