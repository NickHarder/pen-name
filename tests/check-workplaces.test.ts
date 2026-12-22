import { describe, expect, it } from "vitest";
import { checkWriting, fixAll } from "../src/core/check-writing.ts";

/** The employers and schools a text is found to name. */
function workplacesIn(text: string): string[] {
  return checkWriting(text)
    .tells.filter((tell) => /^(?:An employer|A school)/.test(tell.label))
    .map((tell) => tell.label);
}

describe("employers and schools named by the words around them", () => {
  it.each([
    ["I do security at Westfield.", "I do security at a company."],
    ["Just got laid off from Intuit.", "Just got laid off from a company."],
    ["I just accepted an offer from Datadog.", "I just accepted an offer from a company."],
    ["I work remotely for Automattic.", "I work remotely for a company."],
    ["I bartend at The Rusty Anchor.", "I bartend at a company."],
    [
      "Been a dental hygienist at Aspen Dental for two years.",
      "Been a dental hygienist at a dental practice for two years.",
    ],
    ["I am a civil servant at the DWP.", "I am a civil servant at a public body."],
    [
      "I'm finishing my thesis for a degree at Leiden.",
      "I'm finishing my thesis for a degree at a university.",
    ],
    ["I'm a first-year at Reed.", "I'm a first-year at a school."],
    ["i work for hsbc", "I work for a large bank"],
    ["i got fired from mcdonalds today", "I got fired from a restaurant chain today"],
    ["i'm a student at ucsb", "I'm a student at a university"],
  ])("finds and changes the one in “%s”", (text, fixed) => {
    expect(workplacesIn(text)).toHaveLength(1);
    expect(fixAll(checkWriting(text))).toBe(fixed);
  });

  it.each([
    [
      "I've been a line cook at Red Lobster for 6 months.",
      "I've been a line cook at a company for 6 months.",
    ],
    ["I do the books for Henderson Plumbing.", "I do the books for a company."],
    ["I'm a social worker in Leeds City Council.", "I'm a social worker in a public body."],
    ["I attend Wayne State.", "I attend a university."],
  ])(
    "takes a company or a school for one, not for the person or town in it: “%s”",
    (text, fixed) => {
      expect(fixAll(checkWriting(text))).toBe(fixed);
    },
  );

  it("changes every later mention too", () => {
    expect(
      fixAll(
        checkWriting(
          "I work at Brightwheel. Brightwheel is a mess, and Brightwheel's HR ignores me.",
        ),
      ),
    ).toBe("I work at a company. My company is a mess, and my company's HR ignores me.");
  });

  it("stays quick when a post names one a thousand times", () => {
    const start = performance.now();
    const { tells } = checkWriting("I work at Red Lobster. ".repeat(1500));
    expect(tells.some((tell) => tell.label === "An employer: “Red Lobster”")).toBe(true);
    // About 0.1 s; looking through all of them for each took 19 s.
    expect(performance.now() - start).toBeLessThan(3000);
  });

  it("drops a name that the words before it make needless", () => {
    expect(fixAll(checkWriting("My company (Gartner) wants us back."))).toBe(
      "My company wants us back.",
    );
    expect(fixAll(checkWriting("My employer, Lattice Semiconductor, froze raises."))).toBe(
      "My employer froze raises.",
    );
  });

  it.each([
    "We had dinner at Red Lobster.",
    "I went to Walmart for milk.",
    "I got into Dark Souls last year.",
    "I started at Level 1.",
    "I work with Karen and she hates me.",
    "I got fired by Steve.",
    "I work for Dad.",
    "My job at Dad's shop ended.",
    "I work for God knows how long.",
    "I work at NASA-level precision.",
    "I'm a teacher in the English department.",
    "I quit Facebook last year.",
    "I left Texas for a job.",
    "I left Islam last year and my job suffered.",
    "My sales for Q3 were bad.",
    "My support for Trump is over.",
    "My shift at Christmas was awful.",
    "I'm a manager with ADHD.",
    "I teach English in Japan.",
    "I'm at Heathrow waiting for my flight.",
    "I work in Marketing.",
    "My brother is at Fort Bragg.",
  ])("finds none in “%s”", (text) => {
    expect(workplacesIn(text)).toEqual([]);
  });
});
