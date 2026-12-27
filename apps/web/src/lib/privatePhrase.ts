import { ENGLISH_WORDS } from "@/data/phraseWords.en.ts";
import { FRENCH_WORDS } from "@/data/phraseWords.fr.ts";

/** Four words out of more than a thousand: over 40 bits, behind Argon2id. */
export const PHRASE_WORD_COUNT = 4;
const CHECK_CHOICES = 3;
/** A phrase of one's own: four different words, or one long generated password. */
const OWN_PHRASE_MIN_LENGTH = 14;
const GENERATED_MIN_LENGTH = 16;
const GENERATED_MIN_DISTINCT = 10;
const UINT32_RANGE = 2 ** 32;

/** A uniform integer below `max` from the browser's secure generator (values that would skew it are redrawn). */
function secureInt(max: number): number {
  const limit = UINT32_RANGE - (UINT32_RANGE % max);
  const draw = new Uint32Array(1);
  do crypto.getRandomValues(draw); while (draw[0]! >= limit);
  return draw[0]! % max;
}

function draw(words: readonly string[], count: number, except: readonly string[] = []): string[] {
  const picked: string[] = [];
  while (picked.length < count) {
    const word = words[secureInt(words.length)]!;
    if (!picked.includes(word) && !except.includes(word)) picked.push(word);
  }
  return picked;
}

function phraseWords(language: string): readonly string[] {
  return language.startsWith("en") ? ENGLISH_WORDS : FRENCH_WORDS;
}

export function suggestPhrase(language: string): string[] {
  return draw(phraseWords(language), PHRASE_WORD_COUNT);
}

export type PhraseCheck = { index: number; choices: string[] };

/** Asks for one of the words after the first, among two others, to make sure the phrase was noted. */
export function askOneWord(phrase: readonly string[], language: string): PhraseCheck {
  const index = 1 + secureInt(phrase.length - 1);
  const choices = draw(phraseWords(language), CHECK_CHOICES - 1, phrase);
  choices.splice(secureInt(CHECK_CHOICES), 0, phrase[index]!);
  return { index, choices };
}

/** Spaces a phone keyboard adds around or between words are not part of the phrase. */
export function tidyPhrase(typed: string): string {
  return typed.trim().replace(/\s+/g, " ");
}

export function isPhraseStrongEnough(typed: string): boolean {
  const phrase = tidyPhrase(typed);
  const words = new Set(phrase.toLowerCase().split(" "));
  if (words.size >= PHRASE_WORD_COUNT && phrase.length >= OWN_PHRASE_MIN_LENGTH) return true;
  return phrase.length >= GENERATED_MIN_LENGTH && new Set(phrase).size >= GENERATED_MIN_DISTINCT;
}

/** What to try when opening: exactly what was typed, then without stray spaces, then without capitals. */
export function phraseCandidates(typed: string): string[] {
  const tidy = tidyPhrase(typed);
  return [...new Set([typed, tidy, tidy.toLowerCase()])];
}
