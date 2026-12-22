/**
 * What the checks must leave alone, each a real mistake an earlier version made: words said for
 * their plain meaning, links, code and quotes, numbers that look like dates, names, acronyms; and
 * fixes that must read as a person would have written them.
 */
import { describe, expect, it } from "vitest";

import { checkWriting, fixAll } from "../src/core/check-writing.ts";

describe("text with nothing to fix", () => {
  for (const text of [
    // Phrases said for their plain meaning.
    "I want to be fair to him.",
    "You have to be honest with them.",
    "The thing is broken again.",
    "Let me know if you will come.",
    "I was just saying that we should go.",
    "Put your hands down now.",
    "He answered honestly.",
    "Here's my two cents on it.",
    "I get home at the end of the day.",
    "Did you do it? Definitely.",
    // Words that are regional only in some uses.
    "It's not a level playing field.",
    "He had a bloody nose.",
    "It is sweet as honey.",
    "The trainers at my gym are kind.",
    "The message queue is full.",
    "My soul mate has a keen eye.",
    "It was a quid pro quo.",
    "It was a low key party.",
    "We got a flat tire and pay a flat rate.",
    "She kindly helped me.",
    // Acronyms and names.
    "The ATM ate my card.",
    "OSHA and HIPAA rules apply.",
    "I visited the World Trade Center on Labor Day.",
    "Johnson & Johnson made it.",
    // Links, code, commands and quotes.
    "See https://bbc.co.uk/colour-theory for more.",
    "It is on example.com/whilst/grey today.",
    "Set `colour: grey` there.",
    "```\nlet colour = 'grey';  i++\n```",
    "> I realise it's tbh wrong\n\nYou are right.",
    "Ask @whilst_grey or r/colour about it.",
    "Run git push --force now.",
    "Look in ../notes for it.",
    // Marks that are not habits.
    "First part\n\n---\n\nSecond part",
    "Open Monday–Friday, 9am–5pm.",
    "Use it, i.e. the app, with tools, e.g. hammers and approx. five nails.",
    "It is open 24/7.",
    "It costs $19.99 and version 13.5 is out.",
    "The screen is 16:10.",
    "He said it was fine.\nOK",
    "The apartment on 5th Ave. was great.",
  ]) {
    it(JSON.stringify(text), () => {
      const check = checkWriting(text, { spelling: "american" });
      expect(check.tells.map((tell) => tell.key)).toEqual([]);
    });
  }
});

describe("fixes read as written", () => {
  for (const [text, fixed] of [
    ["Honestly, basically it works.", "It works."],
    ["Imo, it's bad.", "I think it's bad."],
    ["It's bad imo.", "It's bad."],
    ["In my opinion that is wrong.", "I think that is wrong."],
    ["It's fine. Just saying.", "It's fine."],
    ["ur welcome, ur dog is nice", "you're welcome, your dog is nice"],
    ["Hey everyone, so I quit today.", "So I quit today."],
    ["This is NOT ok. NEVER again.", "This is not ok. Never again."],
    ["My neighbourhood has a tyre shop.", "My neighborhood has a tire shop."],
    ["I'm keen on it.", "I'm interested in it."],
    ["It was bad, tbh lol.", "It was bad."],
    ["I hated it...  and then—bang—it broke", "I hated it, and then, bang, it broke"],
    ["lol\n\nThe end", "The end"],
    ["This is lowkey the best one.", "This is the best one."],
    ["Can you help?\n\nMike", "Can you help?"],
    ["Can you help?\n- Sarah", "Can you help?"],
    ['He\'s like "u knew who i was"', 'He\'s like "you knew who I was"'],
    ["Kindly do the needful.", "Please do what is needed."],
    ["Any advice? xx\n\nBeth", "Any advice?"],
    ["What can I do? Cheers", "What can I do?"],
    ["See you there. x", "See you there."],
    ["It was on 5th Ave. until it moved!!", "It was on 5th Ave. until it moved!"],
    ["We live near Dallas.", "We live in Texas."],
    ["We love our flat.", "We love our apartment."],
    ["It broke.\u00a0 Then it worked.", "It broke. Then it worked."],
  ] as const) {
    it(JSON.stringify(text), () => {
      expect(fixAll(checkWriting(text))).toBe(fixed);
    });
  }

  it("leaves the rest of the draft exactly as written", () => {
    const text = "Milk,\neggs,\n\n    a  b\n\n\n\nIt's literally loud ,  yes";
    expect(fixAll(checkWriting(text))).toBe("Milk,\neggs,\n\n    a  b\n\n\n\nIt's loud ,  yes");
  });
});

describe("long and hostile drafts", () => {
  it("checks around a pasted file without hanging", () => {
    const started = performance.now();
    const check = checkWriting(`From Ann Arbor: ${"QUJD".repeat(24_000)} lol`);
    expect(performance.now() - started).toBeLessThan(1_500);
    expect(check.tells.map((tell) => tell.key)).toContain("detail:place:ann arbor");
  });

  it("says so when a draft is too long to check", () => {
    const check = checkWriting("I reckon so. ".repeat(10_000));
    expect(check.isTooLong).toBe(true);
    expect(check.tells).toEqual([]);
  });

  it("compares with a long usual writing once, not at every keystroke", () => {
    const usualWriting = "I realise it's partly my fault, but they keep moving things... ".repeat(
      700,
    );
    checkWriting("A first check.", { usualWriting });
    const started = performance.now();
    for (let keystroke = 0; keystroke < 10; keystroke += 1) {
      checkWriting(`It keeps moving${".".repeat(keystroke)}`, { usualWriting });
    }
    expect(performance.now() - started).toBeLessThan(250);
  });

  for (const [name, text] of [
    ["line breaks", `a${"\n".repeat(20_000)}b`],
    ["spaces", `a${" ".repeat(20_000)}b`],
    ["full stops", `a ${".".repeat(20_000)}x`],
    ["commas", `${",".repeat(20_000)}x`],
    ["dashes", `${"-".repeat(20_000)}x`],
    ["backticks", "`".repeat(20_000)],
    ["domains", "a.".repeat(10_000)],
    ["letters", "x".repeat(20_000)],
  ] as const) {
    it(`checks and fixes twenty thousand ${name} without hanging`, () => {
      const started = performance.now();
      fixAll(checkWriting(text));
      expect(performance.now() - started).toBeLessThan(1_500);
    });
  }
});
