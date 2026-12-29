// Builds out/a-v1.apkg and out/a-v2.apkg with the deck code from before the pinyin cards and from before the
// sound (out/v1 and out/v2, from git) and, 2 s later, out/b.apkg with today's code (an edited meaning, a new
// word, a CSS change) and out/c.apkg (another edit, and a recording for the new word) for scripts/anki_check.py. Run: npm run anki-check
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import initSqlJs from "sql.js";
import { buildPackage, type CardParts, type Strokes, type Word } from "../src/deck.ts";
// @ts-ignore: written by npm run anki-check
import { buildPackage as buildV1 } from "../out/v1/src/deck.ts";
// @ts-ignore: written by npm run anki-check
import { buildPackage as buildV2 } from "../out/v2/src/deck.ts";

const partsFrom = (dir: string): CardParts => {
  const card = (f: string) => (existsSync(`${dir}/card/${f}`) ? readFileSync(`${dir}/card/${f}`, "utf8") : ""); // v1 has no pinyin files
  return {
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
};
const parts = partsFrom("src");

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
writeFileSync("out/a-v1.apkg", await buildV1(a, strokes, partsFrom("out/v1/src")).toUint8Array(SQL));
writeFileSync("out/a-v2.apkg", await buildV2(a, strokes, partsFrom("out/v2/src")).toUint8Array(SQL));
const mp3 = (name: string) => [name, new Uint8Array(readFileSync(`public/audio/${name}.mp3`))] as const;
const sounds = new Map(["学习", "公式", "chang2", "shi4"].map(mp3)); // none for 你好: it must get no listening card
await new Promise((r) => setTimeout(r, 2000)); // Anki only takes a note or note type that is newer than its own
const cssB = { ...parts, css: parts.css + "\n/* test-b */\n" };
writeFileSync("out/b.apkg", await buildPackage(b, strokes, cssB, sounds).toUint8Array(SQL));
await new Promise((r) => setTimeout(r, 2000));
const c = b.map((w) => (w.hanzi === "谢谢" ? { ...w, meaning: "thanks" } : w));
sounds.set(...mp3("谢谢"));
writeFileSync("out/c.apkg", await buildPackage(c, strokes, cssB, sounds).toUint8Array(SQL));
console.log("built out/a-v1.apkg, out/a-v2.apkg, out/b.apkg, out/c.apkg");
