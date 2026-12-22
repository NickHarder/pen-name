import { describe, expect, it } from "vitest";
import { checkDetails } from "../src/core/check-details.ts";
import { checkWriting, fixAll } from "../src/core/check-writing.ts";

/** The details found in a text, as the panel names them. */
function detailsIn(text: string): string[] {
  return checkDetails(text).map((tell) => tell.label);
}

describe("words, brands and famous people read as details", () => {
  it.each([
    // Shouting.
    "IT CAN GO AT ANY POINT AND I HAD NOT READ THE JOB DESCRIPTION.",
    "My teacher KNEW that I was struggling.",
    // Words.
    "Ive never told anyone. My mom was furious. Cos it was wrong.",
    "I had a loan from Bank A and another from Bank B.",
    "I went to a small private Christian school and I am Christian.",
    // Shops, brands and games.
    "I stole Barbie clothes, a Big Mac and some Reese's cups.",
    "I moved the Ben and Jerry's to the back.",
    "I opened my Mac and played Mario Kart and Zelda.",
    // Famous people, and characters.
    "I loved Harry Potter as a kid, and Taylor Swift.",
    "Who is better, Michael Jackson or Elton John? Kurt Cobain?",
    // States and countries: what a town would be changed to.
    "It happened somewhere in Arizona, and I live in Virginia.",
    "Next year I move to Costa Rica or Venezuela.",
    // Lengths, sport and code.
    "I am 1.82m tall, and the wall is 18 m long.",
    "He thinks he is a great F1 driver.",
    // No school and no employer.
    "I used to go to Costco with my parents a lot.",
    "I went to NYC and to Buckingham Palace.",
    "I can't legally get a job in the US right now.",
    "I work in the ER.",
    "My app works with Stable Diffusion and CSV files.",
    "When I was 9, here in the UK, my school closed.",
  ])("finds none in “%s”", (text) => {
    expect(detailsIn(text)).toEqual([]);
  });

  it.each([
    ["I TOLD JOHN, MY BOSS.", "A name: “JOHN”"],
    ["My friend Mario drove us home.", "A name: “Mario”"],
    ["My brother Christian drove us home.", "A name: “Christian”"],
    ["My name is Christian and I work nights.", "A name: “Christian”"],
    ["My friend Jerry said it was fine.", "A name: “Jerry”"],
    ["I live in Denver.", "A place: “Denver”"],
    ["I work at Costco.", "An employer: “Costco”"],
    ["I (18M) told her.", "An age: “18M”"],
    ["I'm a teller at US Bank.", "An employer: “US Bank”"],
    ["I'm a trainer at LA Fitness.", "An employer: “LA Fitness”"],
    ["I got into University of Deusto.", "A school: “University of Deusto”"],
    ["I work with Infosys.", "An employer: “Infosys”"],
  ])("still finds one in “%s”", (text, ...labels) => {
    expect(detailsIn(text)).toEqual(labels);
  });

  it("leaves pasted code alone", () => {
    const text = "Why does this fail?\nimport numpy as np\ndef also(x):\n    return np.sum(x)";
    expect(checkWriting(text).tells.filter((tell) => tell.group === "shorthand")).toEqual([]);
  });

  it("says a word once where the fix would repeat it", () => {
    const text = "I kinda of went to Lansing Michigan with them. I wanna to go again.";
    expect(fixAll(checkWriting(text))).toBe(
      "I kind of went to Michigan with them. I want to go again.",
    );
  });
});
