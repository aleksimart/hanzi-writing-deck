import { expect, test } from "vitest";
import { parseAnkiExport } from "./anki-import";

// Shaped like Anki 26.11's "Notes in Plain Text" export with every box ticked.
const exported = [
  "#separator:tab",
  "#html:false",
  "#guid column:1",
  "#notetype column:2",
  "#deck column:3",
  "#tags column:10",
  'hzw-你好\tHanzi Writing\tHanzi Writing\t你好\tnǐ hǎo\thello\t\t\t"{""你"":{}}"\t',
  'hzw-长#chang2\tHanzi Writing\tHanzi Writing\t长\tcháng\tlong; "length"\t\t\t"{}"\tmine',
  'hzw-市\tHanzi Writing\tHanzi Writing\t市\tshì\t"city\nmarket"\t\t城＿ (chéngshì)\t{}\t',
  "hzw-学习\tHanzi Writing\tHanzi Writing\t學習 \txué xí\tto study\t\t\t{}\t",
  "#Qz7&k\tBasic\tHSK 1\t再见\tgoodbye\t\t\t\t\t",
  "Ab3xQ9\tBasic\tHSK 1\t<b>谢谢</b>\tthank you\t\t\t\t\t",
  "",
].join("\n");

test("notes from this page come back whole, with the reading their ID carries", () => {
  const { words, other, changed, noIds } = parseAnkiExport(exported);
  expect(words).toEqual([
    { hanzi: "你好", pinyin: "nǐ hǎo", meaning: "hello", hint: undefined, context: undefined },
    { hanzi: "长", pinyin: "cháng", meaning: 'long; "length"', hint: undefined, context: undefined, reading: "chang2" },
    { hanzi: "市", pinyin: "shì", meaning: "city\nmarket", hint: undefined, context: "城＿ (chéngshì)" },
    // characters edited in Anki: the ID's characters win, so the download updates the same note
    { hanzi: "学习", pinyin: "xué xí", meaning: "to study", hint: undefined, context: undefined },
  ]);
  expect(changed).toEqual(["學習 → 学习"]);
  expect(other).toEqual(["再见", "谢谢"]); // other decks' notes, even with an ID starting with #: characters only, to look up
  expect(noIds).toBe(false);
});

test("an export without IDs is flagged", () => {
  const { words, other, noIds } = parseAnkiExport("#separator:tab\n#html:false\n长\tcháng\tlong\t\t\t{}\r\n");
  expect([words, other, noIds]).toEqual([[], ["长"], true]);
});
