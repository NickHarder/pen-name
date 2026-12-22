/**
 * Pen Name's checks: each group finds its habit and its fix gives the plain form, phrases come
 * out without stray commas, the usual writing marks what a draft shares with it, and the level
 * follows the tells.
 */
import { describe, expect, it } from "vitest";

import { checkFormats, checkGreetingsAndSignOffs } from "../src/core/check-framing.ts";
import { checkPunctuation } from "../src/core/check-punctuation.ts";
import { checkSpelling } from "../src/core/check-spelling.ts";
import {
  checkEmojiAndLaughter,
  checkPetPhrases,
  checkRegionalWords,
  checkShorthand,
} from "../src/core/check-words.ts";
import { checkWriting, fixAll, fixTell, sharedPhrases } from "../src/core/check-writing.ts";
import { cleanedRewrite, plainVoiceInstructions } from "../src/core/plain-voice.ts";
import { applyEdits, removalEdit, startsSentence } from "../src/core/text-edits.ts";
import type { FoundTell } from "../src/core/types.ts";
import { settingsFrom } from "../src/settings.ts";

/** The text with every edit of the found tells made. */
function fixed(text: string, tells: readonly FoundTell[]): string {
  return applyEdits(
    text,
    tells.flatMap((tell) => tell.edits),
  );
}

/** The keys of the found tells. */
function keys(tells: readonly FoundTell[]): string[] {
  return tells.map((tell) => tell.key);
}

describe("text edits", () => {
  it("takes a phrase off a sentence's start and capitalises the next word", () => {
    const text = "Honestly, it works.";
    expect(applyEdits(text, [removalEdit(text, { start: 0, end: 8 })])).toBe("It works.");
  });

  it("takes a phrase off a clause's end with the comma before it", () => {
    const text = "It works, honestly.";
    expect(applyEdits(text, [removalEdit(text, { start: 10, end: 18 })])).toBe("It works.");
  });

  it("takes a phrase out of the middle with one space", () => {
    const text = "It literally works.";
    expect(applyEdits(text, [removalEdit(text, { start: 3, end: 12 })])).toBe("It works.");
  });

  it("closes a comma pair around a phrase", () => {
    const text = "It is, to be fair, slow.";
    expect(applyEdits(text, [removalEdit(text, { start: 7, end: 17 })])).toBe("It is, slow.");
  });

  it("skips an edit that overlaps one already made", () => {
    expect(
      applyEdits("abcdef", [
        { start: 1, end: 3, replacement: "X" },
        { start: 2, end: 4, replacement: "Y" },
      ]),
    ).toBe("aXdef");
  });

  it("doesn't treat an ellipsis as a sentence's end", () => {
    expect(startsSentence("Wait... basically", 8)).toBe(false);
    expect(startsSentence("Wait. Basically", 6)).toBe(true);
  });
});

describe("spelling", () => {
  it("swaps British spelling for American in the same capitals", () => {
    const text = "Colour me surprised: I realised the CENTRE was organised.";
    const tells = checkSpelling(text, "american");
    expect(keys(tells)).toEqual(["spelling:british"]);
    expect(fixed(text, tells)).toBe("Color me surprised: I realized the CENTER was organized.");
  });

  it("swaps American spelling for British", () => {
    const text = "My favorite color is gray.";
    expect(fixed(text, checkSpelling(text, "british"))).toBe("My favourite colour is grey.");
  });

  it("doesn't count words both sides spell alike, or plain 'while'", () => {
    expect(checkSpelling("I advertise while humorous and vigorous.", "british")).toEqual([]);
    expect(checkSpelling("An honorary degree.", "american")).toEqual([]);
  });

  it("counts British-only words like 'whilst' and 'learnt'", () => {
    const text = "Whilst I learnt it amongst friends.";
    expect(fixed(text, checkSpelling(text, "american"))).toBe("While I learned it among friends.");
  });
});

describe("punctuation", () => {
  it("finds two spaces after a full stop and fixes them", () => {
    const text = "One.  Two.";
    expect(fixed(text, checkPunctuation(text))).toBe("One. Two.");
  });

  it("turns an ellipsis into a full stop or a comma", () => {
    expect(fixed("Well... Fine...", checkPunctuation("Well... Fine..."))).toBe("Well. Fine.");
    expect(fixed("I think… maybe", checkPunctuation("I think… maybe"))).toBe("I think, maybe");
  });

  it("takes an ellipsis out before a closing bracket", () => {
    const text = "We sold kit (tennis, swimming, etc...) and more (or so I thought…).";
    expect(fixed(text, checkPunctuation(text))).toBe(
      "We sold kit (tennis, swimming, etc.) and more (or so I thought).",
    );
  });

  it("turns a dash into a comma but leaves a range", () => {
    const text = "It was late -- very late. Pages 3–4 and 1990—2000.";
    expect(fixed(text, checkPunctuation(text))).toBe(
      "It was late, very late. Pages 3–4 and 1990—2000.",
    );
  });

  it("collapses doubled marks", () => {
    const text = "Really?! Wow!!! Why??";
    expect(fixed(text, checkPunctuation(text))).toBe("Really? Wow! Why?");
  });

  it("capitalises a lowercase i and lowercase sentence starts", () => {
    const text = "i think so. then i'm out. sure";
    expect(fixed(text, checkPunctuation(text))).toBe("I think so. Then I'm out. Sure");
  });

  it("leaves a single lowercase start alone, and links", () => {
    expect(keys(checkPunctuation("Fine. then go."))).not.toContain("punctuation:lowercase-starts");
  });

  it("straightens curly quotes", () => {
    const text = "“Don’t,” she said.";
    expect(fixed(text, checkPunctuation(text))).toBe(`"Don't," she said.`);
  });

  it("lowercases stress in capitals but not known acronyms", () => {
    const text = "This is REALLY bad for NASA.";
    expect(fixed(text, checkPunctuation(text))).toBe("This is really bad for NASA.");
  });

  it("removes asterisk stress and a space before a question mark", () => {
    const text = "It was *so* slow ?";
    expect(fixed(text, checkPunctuation(text))).toBe("It was so slow?");
  });
});

describe("words", () => {
  it("removes filler and writes plain forms for pet phrases", () => {
    const text = "To be honest, it was literally fine. At the end of the day we won.";
    expect(fixed(text, checkPetPhrases(text))).toBe("It was fine. In the end we won.");
  });

  it("expands shorthand only in a sentence for one-letter forms", () => {
    const text = "idk if u can come tbh. Option r) is fine.";
    expect(fixed(text, checkShorthand(text))).toBe(
      "I don't know if you can come. Option r) is fine.",
    );
  });

  it("names a regional word's region and offers a plain word", () => {
    const text = "I reckon y'all should wait a fortnight.";
    const tells = checkRegionalWords(text);
    expect(tells.map((tell) => tell.label)).toContain("“y'all”, heard mostly in the US South");
    expect(fixed(text, tells)).toBe("I think you all should wait two weeks.");
  });

  it("doesn't take 'y'all' out of 'all y'all' twice", () => {
    expect(checkRegionalWords("Thanks all y'all.").map((tell) => tell.key)).toEqual([
      "regional:all y'all",
    ]);
  });

  it("finds emoji and laughter and takes them out", () => {
    const text = "That was great 😂👍🏽 haha :) lol";
    const tells = checkEmojiAndLaughter(text);
    expect(keys(tells)).toEqual(["emoji:emoji", "emoji:laughter"]);
    expect(fixed(text, tells).trim()).toBe("That was great");
  });

  it("doesn't call a web address laughter", () => {
    expect(checkEmojiAndLaughter("See www.example.com or https://x.org/a")).toEqual([]);
  });
});

describe("greetings, sign-offs and formats", () => {
  it("finds an opening line and a sign-off with initials, and removes them", () => {
    const text = "Hi everyone,\n\nMy question is short.\n\nCheers,\n- J";
    const tells = checkGreetingsAndSignOffs(text);
    expect(keys(tells)).toEqual(["greeting:opening", "greeting:sign-off"]);
    expect(fixed(text, tells).trim()).toBe("My question is short.");
  });

  it("doesn't take a whole one-line post for a greeting", () => {
    expect(checkGreetingsAndSignOffs("Hello")).toEqual([]);
  });

  it("points out day-first dates, the 24-hour clock, currency and units, with no fix", () => {
    const tells = checkFormats("On 23/04 at 17:30 it cost £40 and weighed 5 kg, 12 miles away.");
    expect(keys(tells)).toEqual([
      "format:day-first-date",
      "format:24-hour-clock",
      "format:currency",
      "format:metric",
      "format:imperial",
    ]);
    expect(tells.every((tell) => tell.edits.length === 0)).toBe(true);
  });

  it("doesn't call 3/4 a date order", () => {
    expect(checkFormats("About 3/4 of them.")).toEqual([]);
  });
});

describe("the whole check", () => {
  const draft =
    "Hey all,\n\nMy manager at Deloitte in Ann Arbor basically told me i'm on a PIP... lol";

  it("finds details through Stand-In's detectors, with Stand-In's replacements", () => {
    const check = checkWriting(draft);
    const details = check.tells.filter((tell) => tell.group === "details");
    expect(details.map((tell) => tell.label)).toEqual([
      "An employer: “Deloitte”",
      "A place: “Ann Arbor”",
    ]);
    expect(fixTell(draft, details[1] as (typeof details)[number])).toContain("in Michigan");
  });

  it("fixes everything fixable at once", () => {
    expect(fixAll(checkWriting(draft))).toBe(
      "My manager at a large consulting firm in Michigan told me I'm on a PIP.",
    );
  });

  it("marks habits the usual writing shares, and doubles their weight", () => {
    const alone = checkWriting("It was literally fine...");
    const compared = checkWriting("It was literally fine...", {
      usualWriting: "I literally can't... ok",
    });
    expect(compared.tells.every((tell) => tell.alsoInUsualWriting)).toBe(true);
    expect(compared.score).toBe(alone.score * 2);
  });

  it("finds phrases the draft shares with the usual writing, longest first", () => {
    const shared = sharedPhrases(
      "The rent here is a total racket and frankly it shows. The bins too.",
      "Frankly the council is a total racket and frankly it shows every year.",
    );
    expect(shared.map((tell) => tell.label)).toEqual(["“is a total racket and frankly it shows”"]);
  });

  it("ignores shared phrases of common words only", () => {
    expect(
      sharedPhrases("I think that it is going to be", "I think that it is going to be"),
    ).toEqual([]);
  });

  it("leaves out groups the person turned off", () => {
    const check = checkWriting(draft, { groupsTurnedOff: new Set(["details", "emoji"]) });
    expect(check.tells.some((tell) => tell.group === "details" || tell.group === "emoji")).toBe(
      false,
    );
  });

  it("calls a clean draft clean", () => {
    const check = checkWriting("The landlord has not fixed the heating since the start of winter.");
    expect(check.tells).toEqual([]);
    expect(check.level).toBe("none");
  });

  it("rates a draft full of tells as many", () => {
    expect(checkWriting(draft).level).toBe("many");
  });
});

describe("plain voice", () => {
  it("asks for the chosen spelling", () => {
    expect(plainVoiceInstructions("british")).toContain("British spelling");
  });

  it("drops a preamble, a code fence and wrapping quotes from the answer", () => {
    expect(cleanedRewrite("Here is the rewritten post:\n\nIt is late.")).toBe("It is late.");
    expect(cleanedRewrite('"It is late."')).toBe("It is late.");
    expect(cleanedRewrite("```\nIt is late.\n```")).toBe("It is late.");
  });
});

describe("settings", () => {
  it("falls back to defaults for anything stored wrong", () => {
    expect(
      settingsFrom({ spelling: "klingon", usualWriting: 4, groupsTurnedOff: ["emoji", "x"] }),
    ).toEqual({
      spelling: "american",
      usualWriting: "",
      groupsTurnedOff: ["emoji"],
    });
  });
});
