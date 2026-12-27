import { describe, expect, it } from "vitest";
import { ENGLISH_WORDS } from "@/data/phraseWords.en.ts";
import { FRENCH_WORDS } from "@/data/phraseWords.fr.ts";
import { askOneWord, isPhraseStrongEnough, matchingPhrase, phraseCandidates, suggestPhrase, tidyPhrase } from "./privatePhrase.ts";

const MIN_BITS = 40;

describe("suggested private phrase", () => {
  it.each([["fr", FRENCH_WORDS], ["en", ENGLISH_WORDS]] as const)("%s words are plain, unique and numerous enough", (_language, words) => {
    expect(new Set(words).size).toBe(words.length);
    expect(words.filter((word) => !/^[a-z]{4,9}$/.test(word))).toEqual([]);
    expect(4 * Math.log2(words.length)).toBeGreaterThan(MIN_BITS);
  });

  it("draws four different words from the language of the app", () => {
    for (let round = 0; round < 50; round += 1) {
      const french = suggestPhrase("fr-FR");
      expect(new Set(french).size).toBe(4);
      expect(french.every((word) => FRENCH_WORDS.includes(word))).toBe(true);
      expect(suggestPhrase("en").every((word) => ENGLISH_WORDS.includes(word))).toBe(true);
    }
  });

  it("asks for a word after the first, with exactly one right answer", () => {
    const phrase = ["mangue", "tambour", "soleil", "panier"];
    const asked = new Set<number>();
    for (let round = 0; round < 200; round += 1) {
      const { index, choices } = askOneWord(phrase, "fr");
      asked.add(index);
      expect(choices).toHaveLength(3);
      expect(new Set(choices).size).toBe(3);
      expect(choices.filter((word) => phrase.includes(word))).toEqual([phrase[index]]);
    }
    expect([...asked].sort()).toEqual([1, 2, 3]);
  });

  it("accepts four different words or a generated password, and refuses weak phrases", () => {
    expect(isPhraseStrongEnough("mangue tambour soleil panier")).toBe(true);
    expect(isPhraseStrongEnough("forêt été l’eau aujourd’hui")).toBe(true);
    expect(isPhraseStrongEnough("xk7@Qm2vLp9#RtzWbn4")).toBe(true);
    for (const weak of ["", "mangue", "a b c d", "mangue mangue mangue mangue", "aaaaaaaaaaaaaaaaaaaa", "deux mots", "ma vie en or", "1 2 3 4 5 6 7 8", "a b c d e f g h", "password12345678", "azertyuiopqsdfgh", "1234567890azerty"]) {
      expect(isPhraseStrongEnough(weak)).toBe(false);
    }
  });

  it("finds the form that opens, and stops there", async () => {
    const tried: string[] = [];
    const verify = (phrase: string) => { tried.push(phrase); return Promise.resolve(phrase === "Mangue Tambour"); };
    expect(await matchingPhrase("Mangue  Tambour", verify)).toBe("Mangue Tambour");
    expect(tried).toEqual(["Mangue  Tambour", "Mangue Tambour"]);
    expect(await matchingPhrase("autre", verify)).toBeNull();
  });

  it("forgives stray spaces and capitals, after trying exactly what was typed", () => {
    expect(tidyPhrase("  mangue   tambour ")).toBe("mangue tambour");
    expect(phraseCandidates("Mangue  Tambour ")).toEqual(["Mangue  Tambour ", "Mangue Tambour", "mangue tambour"]);
    expect(phraseCandidates("mangue tambour")).toEqual(["mangue tambour"]);
  });

  it.each(["1\nmangue\n2\ntambour", "1. Mangue 2. Tambour", "mangue, tambour", "« mangue tambour »"])("finds the words in %j", (pasted) => {
    expect(phraseCandidates(pasted)).toContain("mangue tambour");
  });
});
