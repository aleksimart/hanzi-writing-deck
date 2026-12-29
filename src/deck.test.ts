import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { buildPackage, DECK_ID, DECK_NAME, guidOf, makeNotetype, NOTETYPE_ID, withDefaults, type Strokes, type Word } from "./deck";
import { cardParts } from "./card-parts";

const words: Word[] = [
  { hanzi: "你好", pinyin: "nǐ hǎo", meaning: "hello" },
  { hanzi: "公式", pinyin: "gōngshì", meaning: "formula", hint: "formula" },
  { hanzi: "长", pinyin: "cháng", meaning: "long", reading: "chang2" },
  { hanzi: "长", pinyin: "zhǎng", meaning: "to grow", reading: "zhang3" },
  { hanzi: "你好", pinyin: "nǐ hǎo", meaning: "hi (typed twice)" },
];
const strokes: Strokes = {};
for (const c of "你好公式长") strokes[c] = JSON.parse(readFileSync(`node_modules/hanzi-writer-data/${c}.json`, "utf8"));

const build = () => buildPackage(words, strokes, cardParts).toCollection();

test("four cards per word without a recording, each word carrying only its own stroke data", async () => {
  const col = await build();
  expect(col.notes).toHaveLength(4); // the repeated 你好 is merged into the first
  expect(col.cards).toHaveLength(16);
  // new card types only ever go at the end: existing cards keep their place and their reviews
  expect(col.templates.map((t) => t.name)).toEqual(["Meaning", "Pinyin", "Hanzi → type pinyin", "Meaning → type pinyin", "Sound → type pinyin"]);
  const fields = col.notes[0].flds.split("\x1f");
  expect(fields.slice(0, 5)).toEqual(["你好", "nǐ hǎo", "hello", "", ""]);
  expect(Object.keys(JSON.parse(fields[5]))).toEqual(["你", "好"]);
});

test("a word with a recording carries it and gets a listening card", async () => {
  const sounds = new Map([["你好", new Uint8Array([1])], ["chang2", new Uint8Array([2])], ["长", new Uint8Array([3])]]);
  const col = await buildPackage(words, strokes, cardParts, sounds).toCollection();
  expect(col.notes.map((n) => n.flds.split("\x1f")[6])).toEqual(["[sound:hzw-你好.mp3]", "", "[sound:hzw-chang2.mp3]", ""]);
  expect(col.cards).toHaveLength(18);
});

test("the note type carries the whole card: styling and every script", () => {
  for (const [name, text] of Object.entries(cardParts)) expect(text.length, name).toBeGreaterThan(100);
  expect(makeNotetype(cardParts).css).toContain(".pad");
});

test("the page's Settings defaults land in the card", () => {
  const front = withDefaults(cardParts, { shape: "loose", backwards: "1", autoAccept: "2" }).front;
  expect(front).toContain('var DEFAULTS = {"shape":"loose","backwards":"1","autoAccept":"2"};');
});

test("note IDs: characters alone, plus a reading suffix only when the word has several readings", () => {
  expect(guidOf({ hanzi: "你好" })).toBe("hzw-你好");
  expect(guidOf({ hanzi: "长", reading: "chang2" })).toBe("hzw-长#chang2");
  expect(guidOf({ hanzi: "长", reading: "zhang3" })).toBe("hzw-长#zhang3");
});

// These values are already in people's Anki collections once released. Changing any of them
// makes every re-import duplicate every note, so this test must never be edited to pass.
test("the IDs Anki matches on never change", async () => {
  const col = await build();
  expect(col.notes.map((n) => n.guid)).toEqual(["hzw-你好", "hzw-公式", "hzw-长#chang2", "hzw-长#zhang3"]);
  expect(col.notetypes.map((n) => n.id)).toEqual([NOTETYPE_ID]);
  expect([DECK_ID, NOTETYPE_ID, DECK_NAME]).toEqual([1797600000001, 1797600000002, "Hanzi Writing"]);
  expect(col.decks.filter((d) => d.name === DECK_NAME).map((d) => d.id)).toEqual([DECK_ID]);
});
