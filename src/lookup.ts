import type { Word } from "./deck";

/** One line of public/dict.tsv (built by scripts/build_dict.py): one word in one reading. */
export interface Entry {
  word: string;
  pinyin: string; // CC-CEDICT numbered, e.g. "xie4 xie5"
  reading: string; // note-ID suffix, empty when the word has one reading
  meanings: string; // "; "-joined
  rank: number; // 0 = most frequent word
}

export interface Dict {
  entries: Entry[]; // most frequent first
  byWord: Map<string, Entry[]>;
  byTones: Map<string, Entry[]>; // "xie4xie"
  byBare: Map<string, Entry[]>; // "xiexie"
}

const HAN = /\p{Script=Han}/u;

/** The form people type: "Xie4 xie5" and "xie4xie" -> "xie4xie", "lu:4" and "lü4" -> "lv4". Same rule as build_dict.py. */
export const norm = (pinyin: string) =>
  pinyin.toLowerCase().replace(/u:|ü/g, "v").replace(/[\s5]/g, "");
const bare = (key: string) => key.replace(/\d/g, "");

/** Whether a deck word contains the search text: in its characters, its meaning or its pinyin (tones ignored). */
export function matchesSearch(w: Word, typed: string): boolean {
  const q = typed.trim().toLowerCase();
  const plain = (s: string) => bare(norm(s.normalize("NFD").replace(/[\u0300\u0301\u0304\u030c]/g, "").normalize("NFC"))).replace(/['’]/g, "");
  const key = plain(q);
  return w.hanzi.includes(q) || w.meaning.toLowerCase().includes(q) || (key !== "" && plain(w.pinyin).includes(key));
}

function add(map: Map<string, Entry[]>, key: string, e: Entry) {
  const list = map.get(key);
  if (list) list.push(e);
  else map.set(key, [e]);
}

export function parseDict(tsv: string): Dict {
  const dict: Dict = { entries: [], byWord: new Map(), byTones: new Map(), byBare: new Map() };
  let rank = -1;
  for (const line of tsv.split("\n")) {
    if (!line) continue;
    const [word, pinyin, reading, meanings] = line.split("\t");
    if (dict.entries.at(-1)?.word !== word) rank++;
    const e: Entry = { word, pinyin, reading, meanings, rank };
    dict.entries.push(e);
    add(dict.byWord, word, e);
    add(dict.byTones, norm(pinyin), e);
    add(dict.byBare, bare(norm(pinyin)), e);
  }
  return dict;
}

/** Matches for one typed line, most frequent first. Characters match exactly; pinyin with tones exactly, else without. */
export function lookup(dict: Dict, typed: string): Entry[] {
  const q = typed.trim();
  if (!q) return [];
  if (HAN.test(q)) return dict.byWord.get([...q].filter((c) => HAN.test(c)).join("")) ?? [];
  const key = norm(q);
  if (/\d/.test(key) && dict.byTones.has(key)) return dict.byTones.get(key)!;
  return dict.byBare.get(bare(key)) ?? []; // no tones typed, or only some of them
}

const MARKS: Record<string, string> = { a: "āáǎà", e: "ēéěè", i: "īíǐì", o: "ōóǒò", u: "ūúǔù", ü: "ǖǘǚǜ" };

/** "xie4 xie5" -> "xiè xie", "lu:4" -> "lǜ", "Chang2" -> "Cháng". */
export function toMarks(pinyin: string): string {
  return pinyin
    .split(" ")
    .map((syllable) => {
      const m = syllable.match(/^([a-zA-Z:üÜ]+)([1-5])$/);
      if (!m) return syllable;
      const body = m[1].replace(/u:/g, "ü").replace(/U:/g, "Ü").replace(/v/g, "ü");
      const tone = Number(m[2]);
      if (tone === 5) return body;
      const lower = body.toLowerCase();
      // a or e takes the mark, then the o of "ou", else the last vowel
      let i = lower.search(/[ae]/);
      if (i < 0) i = lower.indexOf("ou");
      if (i < 0) i = Math.max(...[..."iouü"].map((v) => lower.lastIndexOf(v)));
      if (i < 0) return syllable; // no vowel, e.g. "m2"
      const mark = MARKS[lower[i]][tone - 1];
      return body.slice(0, i) + (body[i] === lower[i] ? mark : mark.toUpperCase()) + body.slice(i + 1);
    })
    .join(" ");
}

/** Pinyin typed by hand, with or without spaces: "duo1shao3qian2" -> "duō shǎo qián". Tone marks stay as they are. */
export const typedToMarks = (typed: string) => toMarks(typed.trim().replace(/([1-5])['’]?(?=[a-zü])/gi, "$1 "));

/** Syllables run together, with an apostrophe before a, e or o: "di4 er4" -> "dì'èr". */
const joined = (pinyin: string) =>
  toMarks(pinyin)
    .split(" ")
    .map((s, i) => (i && /^[aeoāáǎàēéěèōóǒò]/i.test(s) ? `'${s}` : s))
    .join("");

/**
 * The most frequent other word using this character in the same reading, blanked: "城＿ (chéngshì)".
 * Skips words a homophone fits just as well (他们, 她们 and 它们 are all tāmen), so the clue has one answer.
 */
function contextFor(dict: Dict, e: Entry): string | undefined {
  for (const o of dict.entries) {
    const chars = [...o.word];
    const at = chars.indexOf(e.word);
    if (chars.length < 2 || at < 0) continue;
    const syllables = o.pinyin.split(" ");
    if (syllables.length !== chars.length || norm(syllables[at]) !== norm(e.pinyin)) continue;
    const clash = dict.byTones.get(norm(o.pinyin))!.some((x) => {
      const other = [...x.word];
      return x.word !== o.word && other.length === chars.length && other.every((c, i) => i === at || c === chars[i]);
    });
    if (!clash)
      return `${chars.map((c) => (c === e.word ? "＿" : c)).join("")} (${joined(o.pinyin)})`;
  }
}

/** A meaning without its notes: "(third-person singular) (usu. male) he" -> "he". */
const short = (meaning: string) => meaning.replace(/\([^)]*\)/g, "").replace(/\s+/g, " ").trim() || meaning;

/** A dictionary entry as a deck word: tone marks, a short meaning, and a clue when the pinyin alone is ambiguous. */
export function toWord(dict: Dict, e: Entry): Word {
  const meanings = e.meanings.split("; ");
  const homophone = dict.byTones.get(norm(e.pinyin))!.some((o) => o.word !== e.word);
  const single = [...e.word].length === 1;
  const hint = short(meanings[0]);
  // A single character takes a context word only when a homophone would get the same English hint.
  const sameHint = dict.byTones.get(norm(e.pinyin))!.some((o) => o.word !== e.word && short(o.meanings.split("; ")[0]) === hint);
  const context = homophone && single && sameHint ? contextFor(dict, e) : undefined;
  return {
    hanzi: e.word,
    pinyin: toMarks(e.pinyin),
    meaning: meanings.slice(0, 3).join("; "), // shortcut: first 3 meanings keep the card readable; the table can restore more
    hint: homophone && !context ? hint : undefined,
    context,
    reading: e.reading || undefined,
  };
}
