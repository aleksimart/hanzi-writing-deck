// Builds out/v1-a.apkg with the deck code from before the pinyin cards (out/deck-v1.ts, from git) and,
// 2 s later, out/v1-b.apkg with today's code (pinyin cards, an edited meaning, a new word, a CSS change)
// and out/v1-c.apkg (another edit) for scripts/anki_check.py. Run: npm run anki-check
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import initSqlJs from "sql.js";
import { buildPackage, type CardParts, type Strokes, type Word } from "../src/deck.ts";
// @ts-ignore: written by npm run anki-check
import { buildPackage as buildV1 } from "../out/deck-v1.ts";

const card = (f: string) => readFileSync(`src/card/${f}`, "utf8");
const parts: CardParts = {
  hanziWriter: card("hanzi-writer.js"),
  radicals: card("radicals.js"),
  front: card("front.js"),
  back: card("back.js"),
  frontHtml: card("front.html"),
  backHtml: card("back.html"),
  pinyin: card("pinyin.js"),
  pinyinFrontHtml: card("pinyin-front.html"),
  pinyinBackHtml: card("pinyin-back.html"),
  css: card("style.css"),
  licence: readFileSync("node_modules/hanzi-writer-data/ARPHICPL.TXT", "utf8"),
};

const a: Word[] = [
  { hanzi: "你好", pinyin: "nǐ hǎo", meaning: "hello" },
  { hanzi: "学习", pinyin: "xué xí", meaning: "to study" },
  { hanzi: "公式", pinyin: "gōngshì", meaning: "formula", hint: "formula" },
  { hanzi: "长", pinyin: "cháng", meaning: "long", reading: "chang2" },
  { hanzi: "市", pinyin: "shì", meaning: "city", context: "城＿ (chéngshì)" },
];
const b: Word[] = [
  ...a.map((w) => (w.hanzi === "学习" ? { ...w, meaning: "to learn; to study" } : w)),
  { hanzi: "谢谢", pinyin: "xiè xie", meaning: "thank you" },
];

const strokes: Strokes = {};
for (const c of new Set([...a, ...b].map((w) => w.hanzi).join("")))
  strokes[c] = JSON.parse(readFileSync(`node_modules/hanzi-writer-data/${c}.json`, "utf8"));

const SQL = await initSqlJs();
mkdirSync("out", { recursive: true });
writeFileSync("out/v1-a.apkg", await buildV1(a, strokes, parts).toUint8Array(SQL));
await new Promise((r) => setTimeout(r, 2000)); // Anki only takes a note or note type that is newer than its own
const cssB = { ...parts, css: parts.css + "\n/* test-b */\n" };
writeFileSync("out/v1-b.apkg", await buildPackage(b, strokes, cssB).toUint8Array(SQL));
await new Promise((r) => setTimeout(r, 2000));
const c = b.map((w) => (w.hanzi === "谢谢" ? { ...w, meaning: "thanks" } : w));
writeFileSync("out/v1-c.apkg", await buildPackage(c, strokes, cssB).toUint8Array(SQL));
console.log("built out/v1-a.apkg, out/v1-b.apkg, out/v1-c.apkg");
