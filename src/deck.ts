import { Deck, Note, Notetype, Package } from "ankipack";
import { soundNames } from "./audio.ts";

export interface Word {
  hanzi: string;
  pinyin: string; // with tone marks, as the card shows it
  meaning: string;
  hint?: string; // pinyin card, words of 2+ characters: short English hint, e.g. "formula"
  context?: string; // pinyin card, single characters: a common word with a blank, e.g. "城＿ (chéngshì)"
  /**
   * Only for characters the dictionary lists with more than one reading: the CC-CEDICT
   * pinyin of the reading picked, spaces removed, e.g. "chang2". It comes from the
   * dictionary entry, never from the editable pinyin, so fixing a typo keeps the note's ID.
   */
  reading?: string;
}

/** Hanzi Writer stroke data per character, as in hanzi-writer-data's <char>.json. */
export type Strokes = Record<string, unknown>;

/** Recordings by their name in public/audio, without .mp3: "学习", "chang2". */
export type Sounds = Map<string, Uint8Array>;

/** The card template's source files (src/card), passed in so the page and the tests can load them their own way. */
export interface CardParts {
  hanziWriter: string;
  radicals: string;
  front: string; // front.js
  back: string; // back.js
  frontHtml: string;
  backHtml: string;
  css: string;
  pinyin: string; // pinyin.js
  pinyinFrontHtml: string;
  pinyinBackHtml: string;
  licence: string; // Arphic licence text: its terms say it must travel with the stroke data
}

// Fixed forever: Anki matches decks by name and note types and notes by id,
// so changing any of these makes every re-import create duplicates.
export const DECK_NAME = "Hanzi Writing";
export const DECK_ID = 1797600000001;
export const NOTETYPE_ID = 1797600000002;
export const guidOf = (w: Pick<Word, "hanzi" | "reading">) => (w.reading ? `hzw-${w.hanzi}#${w.reading}` : `hzw-${w.hanzi}`);

const WRITE_PROMPTS = {
  Meaning: '<div class="meaning">{{Meaning}}</div>',
  Pinyin:
    '<div class="pinyin">{{Pinyin}}</div>' +
    '{{#Hint}}<div class="clue">({{Hint}})</div>{{/Hint}}' +
    '{{#Context}}<div class="clue">as in {{Context}}</div>{{/Context}}',
};
const TYPE_PROMPTS = {
  // the meaning tells apart readings of one character, such as 长 cháng / zhǎng
  "Hanzi → type pinyin": '<div class="answer">{{Hanzi}}</div><div class="meaning small">{{Meaning}}</div>',
  "Meaning → type pinyin": '<div class="meaning">{{Meaning}}</div>',
};

// {{#Audio}}: a word without a recording gets no listening card
const LISTEN_PROMPT = '<div class="meaning">Listen, then type the pinyin</div><div class="sound">{{Audio}}</div>';

const script = (js: string) => `<script>${js}</script>`;

export function makeNotetype(p: CardParts): Notetype {
  const back = p.backHtml + script(p.hanziWriter) + script(p.radicals) + script(p.back);
  const pinyinBack = p.pinyinBackHtml + script(p.pinyin);
  return new Notetype({
    id: NOTETYPE_ID,
    name: "Hanzi Writing",
    css: p.css,
    // The order of fields and templates is fixed too: Anki can't update notes once their note type changes shape,
    // unless the import ticks "Merge note types" and sets "Update notes" to "Always" (needed once, for decks from before the pinyin cards or the sound).
    fields: [
      { name: "Hanzi" },
      { name: "Pinyin" },
      { name: "Meaning" },
      { name: "Hint" },
      { name: "Context" },
      { name: "Stroke data", plainText: true },
      { name: "Audio" },
    ],
    templates: [
      ...Object.entries(WRITE_PROMPTS).map(([name, prompt]) => ({
        name,
        questionFormat: p.frontHtml.replace("<!--PROMPT-->", prompt) + script(p.hanziWriter) + script(p.front),
        answerFormat: back,
      })),
      ...Object.entries(TYPE_PROMPTS).map(([name, prompt]) => ({
        name,
        questionFormat: p.pinyinFrontHtml.replace("<!--PROMPT-->", prompt) + script(p.pinyin),
        answerFormat: pinyinBack,
      })),
      {
        name: "Sound → type pinyin",
        questionFormat: `{{#Audio}}${p.pinyinFrontHtml.replace("<!--PROMPT-->", LISTEN_PROMPT)}${script(p.pinyin)}{{/Audio}}`,
        answerFormat: pinyinBack,
      },
    ],
  });
}

/** Settings-panel defaults for every card. A choice made in a card's own panel still wins on that device. */
export interface CardDefaults {
  shape: "strict" | "normal" | "relaxed" | "loose";
  backwards: "0" | "1"; // 1 = strokes drawn backwards are accepted
  autoAccept: "0" | "2" | "4"; // accept a stroke after this many misses, 0 = never
}

export function withDefaults(parts: CardParts, d: CardDefaults): CardParts {
  const line = /var DEFAULTS = \{[^}]*\};/;
  if (!line.test(parts.front)) throw new Error("front.js has no DEFAULTS line");
  return { ...parts, front: parts.front.replace(line, `var DEFAULTS = ${JSON.stringify(d)};`) };
}

/** Stroke data for just the characters in this word, as the hidden Stroke data field. */
export function strokesField(hanzi: string, strokes: Strokes): string {
  const own: Strokes = {};
  for (const c of hanzi) if (strokes[c]) own[c] = strokes[c];
  return JSON.stringify(own);
}

// CC BY-SA: the credit travels with the recordings
const AUDIO_CREDIT = `The hzw-*.mp3 files are recordings from Audio-CMN, https://github.com/hugolpz/audio-cmn/
by Chen Wang, Yue Tan, Nicolas Vion and Hugo Pierre Lopez (2015).
Licence: CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/
Changed: files renamed.
Except words Audio-CMN lacks: those are a computer voice, Microsoft Azure text to speech, not under that licence.
They are listed in https://github.com/aleksimart/hanzi-writing-deck/tree/main/audio-azure
`;

export function buildPackage(words: Word[], strokes: Strokes, parts: CardParts, sounds: Sounds = new Map()): Package {
  const notetype = makeNotetype(parts);
  const deck = new Deck({ id: DECK_ID, name: DECK_NAME, config: null });
  const seen = new Set<string>();
  const used = new Set<string>();
  for (const w of words) {
    const guid = guidOf(w);
    if (seen.has(guid)) continue; // the same word twice in a list: keep the first
    seen.add(guid);
    const sound = soundNames(w).find((n) => sounds.has(n));
    if (sound) used.add(sound);
    deck.addNote(
      new Note({
        notetype,
        guid,
        fields: [w.hanzi, w.pinyin, w.meaning, w.hint ?? "", w.context ?? "", strokesField(w.hanzi, strokes), sound ? `[sound:hzw-${sound}.mp3]` : ""],
      }),
    );
  }
  const pkg = new Package();
  pkg.addDeck(deck);
  pkg.addMedia("_hw_ARPHICPL.txt", new TextEncoder().encode(parts.licence)); // leading _ stops Check Media deleting it
  for (const name of used) pkg.addMedia(`hzw-${name}.mp3`, sounds.get(name)!);
  if (used.size) pkg.addMedia("_hw_AUDIO.txt", new TextEncoder().encode(AUDIO_CREDIT));
  return pkg;
}
