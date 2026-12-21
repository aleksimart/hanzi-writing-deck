import initSqlJs from "sql.js";
import sqlWasm from "sql.js/dist/sql-wasm.wasm?url";
import { buildPackage, DECK_NAME, guidOf, withDefaults, type CardDefaults, type Strokes, type Word } from "./deck";
import { cardParts } from "./card-parts";
import { parseAnkiExport } from "./anki-import";
import { lookup, parseDict, toMarks, toWord, type Dict, type Entry } from "./lookup";

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const typed = $<HTMLTextAreaElement>("#typed");
const lookupButton = $<HTMLButtonElement>("#lookup");
const downloadButton = $<HTMLButtonElement>("#download");
const status = $("#status");
const choices = $("#choices");
const list = $("#list");

const HAN = /\p{Script=Han}/u;
const hanOnly = (s: string) => [...s].filter((c) => HAN.test(c)).join("");
const BASE = import.meta.env.BASE_URL;

let dict: Dict;
const words: Word[] = [];
const selects = [...document.querySelectorAll<HTMLSelectElement>("#settings select")];

// The list and settings stay in this browser between visits (localStorage: never sent anywhere).
const SAVE_KEY = "hzw-state";
function save() {
  const settings = Object.fromEntries(selects.map((s) => [s.name, s.value]));
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ words, settings }));
  } catch {} // storage full or blocked (some private windows): the page still works, it just won't remember
}
try {
  const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? "null");
  if (Array.isArray(saved?.words)) words.push(...saved.words.filter((w: Word) => typeof w?.hanzi === "string"));
  for (const s of selects) if ([...s.options].some((o) => o.value === saved?.settings?.[s.name])) s.value = saved.settings[s.name];
} catch {} // unreadable save: start empty
$("#settings").addEventListener("change", save);

$("#clear").addEventListener("click", () => {
  if (!confirm(`Remove all ${words.length} words from this list? Words already imported into Anki stay there.`)) return;
  words.length = 0;
  status.textContent = "List cleared.";
  render();
});

fetch(`${BASE}dict.tsv`)
  .then((r) => (r.ok ? r.text() : Promise.reject(new Error(`HTTP ${r.status}`))))
  .then((tsv) => {
    dict = parseDict(tsv);
    lookupButton.disabled = false;
    lookupButton.textContent = "Look up";
  })
  .catch((e: Error) => {
    lookupButton.textContent = "Dictionary not loaded";
    status.textContent = `Could not load the dictionary (${e.message}). Reload the page to try again.`;
  });

/** Adds a word unless the deck already has a note with its ID. */
function addWord(w: Word): boolean {
  if (words.some((o) => guidOf(o) === guidOf(w))) return false;
  words.push(w);
  return true;
}

$("#add").addEventListener("submit", (event) => {
  event.preventDefault();
  let added = 0;
  const notes: string[] = [];
  for (const line of typed.value.split("\n").map((s) => s.trim()).filter(Boolean)) {
    const matches = lookup(dict, line);
    if (matches.length > 1) showChoice(line, matches);
    else if (matches.length === 1 || HAN.test(line)) {
      const known = matches.length === 1;
      const w = known ? toWord(dict, matches[0]) : { hanzi: hanOnly(line), pinyin: "", meaning: "" };
      if (!addWord(w)) notes.push(`${w.hanzi} is already in the list.`);
      else {
        added++;
        if (!known) notes.push(`${w.hanzi} is not in the dictionary: fill in its pinyin and meaning.`);
      }
    } else notes.push(`No word matches “${line}”.`);
  }
  typed.value = "";
  const waiting = choices.children.length;
  status.textContent = [`Added ${added} word${added === 1 ? "" : "s"}.`, waiting ? `Choose ${waiting} below.` : "", ...notes]
    .filter(Boolean)
    .join(" ");
  render();
});

// The warning comes first; Continue is a fresh tap, so browsers still allow it to open the file picker.
$("#import-choose").addEventListener("click", () => $<HTMLDialogElement>("#import-warning").showModal());
$("#import-ok").addEventListener("click", () => $<HTMLInputElement>("#import").click());
$<HTMLInputElement>("#import").addEventListener("change", async (event) => {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  const { words: found, other, changed, noIds } = parseAnkiExport(await file.text());
  input.value = ""; // choosing the same file again fires change again
  const added = found.filter(addWord).length;
  if (other.length) typed.value = [typed.value.trim(), ...other].filter(Boolean).join("\n");
  status.textContent = [
    found.length || other.length ? `Loaded ${added} word${added === 1 ? "" : "s"} from ${file.name}.` : `No words found in ${file.name}. Export as Notes in Plain Text.`,
    found.length > added ? `${found.length - added} were already in the list.` : "",
    other.length ? `${other.length} from other decks are in the Words box: tap Look up to add them.` : "",
    changed.length
      ? `Characters changed in Anki: ${changed.join(", ")}. Kept as before, so Anki updates the same notes. For a different word, add it as a new word.`
      : "",
    noIds ? "The file has no note IDs: export again with “Include unique identifier” ticked, so words come back with your edits." : "",
  ]
    .filter(Boolean)
    .join(" ");
  render();
});

/** Several matches for one typed line: a short list, most frequent first. Each option toggles its word in and out of the deck. */
function showChoice(line: string, matches: Entry[]) {
  const box = document.createElement("div");
  box.className = "choice";
  const title = document.createElement("p");
  title.textContent = `“${line}” matches ${matches.length} words. Tap every one you want:`;
  const options = document.createElement("div");
  const option = (e: Entry) => {
    const b = document.createElement("button");
    b.type = "button";
    const zh = document.createElement("span");
    zh.className = "zh";
    zh.lang = "zh";
    zh.textContent = e.word;
    b.append(zh, `${toMarks(e.pinyin)} · ${e.meanings.split("; ")[0]}`);
    const id = guidOf({ hanzi: e.word, reading: e.reading || undefined });
    const inDeck = () => words.some((w) => guidOf(w) === id);
    b.dataset.id = id;
    b.setAttribute("aria-pressed", String(inDeck()));
    b.addEventListener("click", () => {
      if (inDeck()) words.splice(words.findIndex((w) => guidOf(w) === id), 1);
      else addWord(toWord(dict, e));
      status.textContent = `${inDeck() ? "Added" : "Removed"} ${e.word}.`;
      render();
    });
    return b;
  };
  const SHOWN = 8;
  options.append(...matches.slice(0, SHOWN).map(option));
  const buttons: HTMLButtonElement[] = [];
  if (matches.length > SHOWN) {
    const more = document.createElement("button");
    more.type = "button";
    more.textContent = `Show all ${matches.length}`;
    more.addEventListener("click", () => {
      options.replaceChildren(...matches.map(option));
      more.remove();
    });
    buttons.push(more);
  }
  const done = document.createElement("button");
  done.type = "button";
  done.className = "done";
  done.textContent = `Done with “${line}”`;
  done.addEventListener("click", () => box.remove());
  buttons.push(done);
  box.append(title, options, ...buttons);
  choices.append(box);
}

type Field = "hanzi" | "pinyin" | "meaning" | "hint" | "context";
const FIELDS: [Field, string][] = [
  ["hanzi", "Characters"],
  ["pinyin", "Pinyin"],
  ["meaning", "Meaning"],
  ["hint", "Hint (pinyin card)"],
  ["context", "Context word (pinyin card)"],
];

function render() {
  list.replaceChildren(
    ...words.map((w) => {
      const li = document.createElement("li");
      for (const [key, label] of FIELDS) {
        const l = document.createElement("label");
        if (key === "meaning") l.className = "wide";
        l.textContent = label;
        const input = document.createElement("input");
        input.name = key;
        input.value = w[key] ?? "";
        if (key === "hanzi" || key === "context") input.lang = "zh";
        input.readOnly = key === "hanzi"; // the characters are the word's ID in Anki: see the warning before an import
        input.addEventListener("input", () => {
          w[key] = input.value;
          save();
        });
        l.append(input);
        li.append(l);
      }
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "remove";
      remove.textContent = "Remove";
      remove.setAttribute("aria-label", `Remove ${w.hanzi}`);
      remove.addEventListener("click", () => {
        words.splice(words.indexOf(w), 1);
        render();
      });
      li.append(remove);
      return li;
    }),
  );
  for (const b of choices.querySelectorAll<HTMLButtonElement>("button[data-id]"))
    b.setAttribute("aria-pressed", String(words.some((w) => guidOf(w) === b.dataset.id)));
  $("#count").textContent = String(words.length);
  downloadButton.disabled = $<HTMLButtonElement>("#clear").disabled = !words.length;
  save();
}

/** Stroke data for these characters; any the data set lacks are listed instead. */
async function loadStrokes(chars: string[]) {
  const strokes: Strokes = {};
  const missing: string[] = [];
  await Promise.all(
    chars.map(async (c) => {
      const r = await fetch(`${BASE}strokes/${encodeURIComponent(c)}.json`);
      // the dev server answers a missing file with the page itself, so a body that isn't JSON counts as missing too
      const data = r.ok ? await r.json().catch(() => null) : null;
      if (data) strokes[c] = data;
      else missing.push(c);
    }),
  );
  return { strokes, missing };
}

downloadButton.addEventListener("click", async () => {
  const deckWords = words.filter((w) => HAN.test(w.hanzi));
  if (!deckWords.length) {
    status.textContent = "No word has Chinese characters in it.";
    return;
  }
  const defaults = Object.fromEntries(selects.map((s) => [s.name, s.value])) as unknown as CardDefaults;
  downloadButton.disabled = true;
  status.textContent = "Building the deck…";
  try {
    const chars = [...new Set(deckWords.map((w) => hanOnly(w.hanzi)).join(""))];
    const [SQL, { strokes, missing }] = await Promise.all([
      initSqlJs({ locateFile: () => sqlWasm }),
      loadStrokes(chars),
    ]);
    const bytes = await buildPackage(deckWords, strokes, withDefaults(cardParts, defaults)).toUint8Array(SQL);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/octet-stream" }));
    a.download = `${DECK_NAME}.apkg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000); // revoking at once can cancel the download on iOS Safari
    const blank = deckWords.filter((w) => !w.pinyin.trim() || !w.meaning.trim()).map((w) => w.hanzi);
    status.textContent = [
      `Downloaded ${deckWords.length} words (${Math.round(bytes.length / 1024)} KB).`,
      missing.length ? `No stroke data for ${missing.join(" ")}: cards skip those characters.` : "",
      blank.length ? `Missing pinyin or meaning: ${blank.join(" ")}.` : "",
    ]
      .filter(Boolean)
      .join(" ");
  } catch (e) {
    status.textContent = `Could not build the deck: ${(e as Error).message}`;
  } finally {
    downloadButton.disabled = false;
  }
});

render(); // show a saved list
