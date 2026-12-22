/**
 * What in a draft is not its writer's own words: links, addresses, code, @names and quoted lines.
 * Their spelling and punctuation say nothing about the writer, and a "fix" would break them (a
 * link with "colour" in it stops working).
 */

/** Stands in for each character set aside; no check matches it. A private-use character. */
export const SET_ASIDE_CHARACTER = "\uE000";

/** Everything set aside, in one pass. */
const OTHERS_WORDS_PATTERN = new RegExp(
  [
    // A code block, closed or running to the end, and code in a line.
    "```[\\s\\S]*?(?:```|$)",
    "`[^`\\n]+`",
    // A quoted line, as Reddit, forums and email write it.
    "(?<=^|\\n)[ \\t]{0,3}>[^\\n]*",
    // A link, an email address, and a site named without "https".
    "(?:https?:\\/\\/|www\\.)[^\\s<>]+",
    "[\\w.+-]{1,64}@[\\w-]{1,63}(?:\\.[\\w-]{1,63}){1,4}",
    "(?<![\\w.-])[a-z\\d][a-z\\d-]{0,62}(?:\\.[a-z\\d-]{1,63}){0,3}\\.(?:com|org|net|io|dev|app|gov|edu|co|uk|ca|au|de|me|tv|gg)(?![\\w-])(?:\\/[^\\s<>]*)?",
    // A person, a subreddit or a tag.
    "(?<![\\w/])(?:[@#][\\w-]+|\\/?[ru]\\/[\\w-]+)",
  ].join("|"),
  "gi",
);

/** The draft at the same length, what isn't the writer's own words blanked out, line breaks kept. */
export function withoutOthersWords(text: string): string {
  return text.replace(OTHERS_WORDS_PATTERN, (found) => {
    // The full stop or bracket after a link belongs to the sentence.
    const trailing = /^(?:https?:|www\.)/i.test(found)
      ? (/[.,;:!?)\]]+$/.exec(found)?.[0] ?? "")
      : "";
    const kept = found.slice(0, found.length - trailing.length);
    return kept.replace(/[^\n]/g, SET_ASIDE_CHARACTER) + trailing;
  });
}
