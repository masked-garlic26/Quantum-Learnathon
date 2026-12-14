import { describe, expect, it } from "vitest";
import { SCENES } from "../scenes";
import { DEFAULT_STORY } from "./story";
import { words } from "./types";

/** V11 section 2: a caption is one line of 12 words or fewer; a headline 6 words or fewer. */
export const MAX_CAPTION_WORDS = 12;
export const MAX_HEADLINE_WORDS = 6;
export const countWords = (s: string) => s.trim().split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

describe("V11: less text, more picture", () => {
  it("every headline is 6 words or fewer", () => {
    const long = SCENES.filter((s) => s.question && countWords(s.question) > MAX_HEADLINE_WORDS).map((s) => `${s.id}: ${s.question}`);
    expect(long).toEqual([]);
  });

  it("every caption and second line is 12 words or fewer, on one line", () => {
    const long: string[] = [];
    for (const s of SCENES)
      s.steps.forEach((st, i) => {
        for (const c of [words(st.caption, DEFAULT_STORY), words(st.sub, DEFAULT_STORY)])
          if (c && (countWords(c) > MAX_CAPTION_WORDS || c.includes("\n"))) long.push(`${s.id} ${i + 1}: (${countWords(c)}) ${c}`);
      });
    expect(long).toEqual([]);
  });
});
