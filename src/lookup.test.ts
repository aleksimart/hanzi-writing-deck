import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { lookup, matchesSearch, parseDict, toMarks, toWord, typedToMarks } from "./lookup";

const dict = parseDict(readFileSync("public/dict.tsv", "utf8"));
const words = (typed: string) => lookup(dict, typed).map((e) => e.word);
const word = (typed: string, i = 0) => toWord(dict, lookup(dict, typed)[i]);

test("tone numbers become marks", () => {
  expect(["wo3", "xie4 xie5", "lu:4", "nv3", "gou3", "liu2", "gui4", "Chang2 cheng2", "er2"].map(toMarks)).toEqual([
    "wǒ", "xiè xie", "lǜ", "nǚ", "gǒu", "liú", "guì", "Cháng chéng", "ér",
  ]);
});

test("pinyin typed into a card becomes tone marks", () => {
  expect(["duo1shao3qian2", "duo1 shao3 qian2", "duō shǎo qián", "xie4xie", "lv4", "di4'er4", ""].map(typedToMarks)).toEqual([
    "duō shǎo qián", "duō shǎo qián", "duō shǎo qián", "xiè xie", "lǜ", "dì èr", "",
  ]);
});

test("pinyin input rules from the plan", () => {
  expect(words("lv4").slice(0, 5)).toContain("绿"); // ü typed as v; 率 (rate) is more frequent
  expect(words("xie4xie")[0]).toBe("谢谢"); // neutral tone: nothing ...
  expect(words("xie4xie5")[0]).toBe("谢谢"); // ... or 5
  expect(words("ni3hao3")[0]).toBe("你好"); // dictionary tones, not spoken ones
  expect(words("xuexi")[0]).toBe("学习"); // tones optional
  expect(words("xue2 xi2")[0]).toBe("学习"); // spaces ignored
  expect(words("shi4")[0]).toBe("是"); // most frequent first
  expect(words("shi").length).toBeGreaterThan(words("shi4").length);
  expect(words("xue2xi")[0]).toBe("学习"); // some tones only: falls back to toneless
  expect(words("bu4ke4qi4")).toEqual(["不客气"]); // no frequency of its own; the dictionary has qi5
  expect(words("qqq")).toEqual([]);
});

test("characters: one match, a choice of readings, or nothing", () => {
  expect(lookup(dict, "学习").map((e) => e.pinyin)).toEqual(["xue2 xi2"]);
  expect(lookup(dict, " 学 习 ").map((e) => e.word)).toEqual(["学习"]);
  expect(lookup(dict, "长").map((e) => e.reading)).toEqual(["chang2", "zhang3"]);
  expect(lookup(dict, "龘龘")).toEqual([]);
});

test("deck words: tone marks, reading suffix, and a clue only for homophones", () => {
  expect(word("学习")).toMatchObject({ hanzi: "学习", pinyin: "xué xí", reading: undefined, hint: undefined });
  expect(word("谢谢")).toMatchObject({ hint: undefined, context: undefined }); // no other xiè xie
  expect(word("公式")).toMatchObject({ pinyin: "gōng shì", hint: "formula", context: undefined }); // 公事, 攻势
  expect(word("长", 1)).toMatchObject({ pinyin: "zhǎng", reading: "zhang3" });
  // single characters: the English hint, without dictionary notes
  expect(["他", "她", "它", "市"].map((c) => word(c).hint)).toEqual(["he", "she", "it", "market"]);
});

test("a context word only when a homophone has the same hint, and never one a homophone also fits", () => {
  const you = word("你"); // 妳 is "you" too
  expect(you.hint).toBeUndefined();
  expect(you.context).toMatch(/＿/);
  expect(word("二").context ?? "").not.toMatch(/dìèr/); // dì'èr, with the apostrophe
});

test("deck search: characters, meaning, or pinyin with or without tones", () => {
  const w = { hanzi: "学习", pinyin: "xué xí", meaning: "to study" };
  for (const q of ["", "习", "Study", "xuexi", "xue2xi2", "xué"]) expect(matchesSearch(w, q), q).toBe(true);
  for (const q of ["你", "4", "hello"]) expect(matchesSearch(w, q), q).toBe(false);
  expect(matchesSearch({ hanzi: "绿", pinyin: "lǜ", meaning: "green" }, "lv4")).toBe(true);
});
