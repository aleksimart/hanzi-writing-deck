import initSqlJs from "sql.js";
import sqlWasm from "sql.js/dist/sql-wasm.wasm?url";
import { soundNames } from "./audio";
import { buildPackage, DECK_NAME, guidOf, withDefaults, type CardDefaults, type Sounds, type Strokes, type Word } from "./deck";
import { cardParts } from "./card-parts";
import { parseAnkiExport } from "./anki-import";
import { soundRequest } from "./request";
import { lookup, matchesSearch, parseDict, toMarks, toWord, typedToMarks, type Dict, type Entry } from "./lookup";

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const typed = $<HTMLTextAreaElement>("#typed");
const lookupButton = $<HTMLButtonElement>("#lookup");
const downloadButton = $<HTMLButtonElement>("#download");
const status = $("#status");
const results = $("#results");
const choices = $("#choices");
const list = $("#list");
const search = $<HTMLInputElement>("#search");

const HAN = /\p{Script=Han}/u;
const hanOnly = (s: string) => [...s].filter((c) => HAN.test(c)).join("");
const BASE = import.meta.env.BASE_URL;

let dict: Dict;
let recordings: Set<string> | undefined; // the names in public/audio, once loaded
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
search.addEventListener("input", render);

const silentButton = $<HTMLButtonElement>("#silent");
const onlySilent = () => silentButton.getAttribute("aria-pressed") === "true";
silentButton.addEventListener("click", () => {
  silentButton.setAttribute("aria-pressed", String(!onlySilent()));
  render();
});
/** Whether no recording says this word. False until the list of recordings has loaded. */
const isSilent = (w: Word) => !!recordings && !soundNames(w).some((n) => recordings!.has(n));
function countSilent() {
  const count = words.filter(isSilent).length;
  silentButton.hidden = !count;
  if (!count) silentButton.setAttribute("aria-pressed", "false");
  silentButton.querySelector("span")!.textContent = `No sound (${count})`;
}

for (const b of document.querySelectorAll<HTMLButtonElement>("button[aria-controls]"))
  b.addEventListener("click", () => {
    const panel = document.getElementById(b.getAttribute("aria-controls")!)!;
    panel.hidden = !panel.hidden;
    b.setAttribute("aria-expanded", String(!panel.hidden));
  });

$("#clear").addEventListener("click", () => {
  if (!confirm(`Remove all ${words.length} words from this list? Words already imported into Anki stay there.`)) return;
  words.length = 0;
  results.replaceChildren();
  for (const old of choices.querySelectorAll(":scope > .note")) old.remove();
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

/** A file from public/audio. A dev server started before the recordings were there answers with the page itself. */
async function audioFile(name: string) {
  const r = await fetch(`${BASE}audio/${encodeURIComponent(name)}`);
  if (!r.ok) throw new Error(`the recordings did not load, HTTP ${r.status}`);
  if (r.headers.get("content-type")?.includes("html")) throw new Error("the recordings are missing; restart npm run dev");
  return r;
}

// Asking for sounds: with the filter on, every word shown has a checkbox. Ticked unless listed here.
const unticked = new Set<string>();
const requestLink = $<HTMLAnchorElement>("#request-link");
const tickAll = $<HTMLButtonElement>("#request-all");
let askable: Word[] = []; // the silent words shown
const ticked = () => askable.filter((w) => !unticked.has(guidOf(w)));
function updateRequest() {
  $("#request").hidden = !askable.length;
  const picked = ticked();
  const { url, count } = soundRequest(picked);
  requestLink.textContent = `Request sound for ${count < picked.length ? `the first ${count} of ${picked.length}` : count} word${picked.length === 1 ? "" : "s"}`;
  if (picked.length) requestLink.href = url;
  else requestLink.removeAttribute("href"); // no longer a link: can't be clicked or focused
  tickAll.textContent = picked.length ? "Untick all" : "Tick all";
}
tickAll.addEventListener("click", () => {
  const tick = !ticked().length;
  for (const w of askable) tick ? unticked.delete(guidOf(w)) : unticked.add(guidOf(w));
  render();
});
requestLink.addEventListener("click", () => {
  const picked = ticked();
  const sent = picked.slice(0, soundRequest(picked).count);
  // after the link has opened: untick what went into this issue, so a long list's next click asks for the rest
  setTimeout(() => {
    for (const w of sent) unticked.add(guidOf(w));
    render();
  });
});

const recordingsLoaded = audioFile("index.txt")
  .then((r) => r.text())
  .then((text) => {
    recordings = new Set(text.trim().split("\n"));
    render();
    return recordings;
  });
recordingsLoaded.catch((e: Error) => {
  // without this, no icons would look like every word has a sound
  $("#sound-error").textContent = `Can't tell which words have sound: ${e.message}.`;
  $("#sound-error").hidden = false;
});

/** Adds a word unless the deck already has a note with its ID, or the same characters added by hand (so without a reading). */
function addWord(w: Word): boolean {
  if (words.some((o) => guidOf(o) === guidOf(w) || (o.hanzi === w.hanzi && !o.reading))) return false;
  words.push(w);
  search.value = ""; // a leftover search or filter could hide the new word
  silentButton.setAttribute("aria-pressed", "false");
  return true;
}

$("#add").addEventListener("submit", (event) => {
  event.preventDefault();
  const added: string[] = [], blank: string[] = [], already: string[] = [], unmatched: string[] = [];
  for (const line of typed.value.split("\n").map((s) => s.trim()).filter(Boolean)) {
    const matches = lookup(dict, line);
    if (matches.length > 1) showChoice(line, matches);
    else if (matches.length === 1 || HAN.test(line)) {
      const known = matches.length === 1;
      const w = known ? toWord(dict, matches[0]) : { hanzi: hanOnly(line), pinyin: "", meaning: "" };
      (!addWord(w) ? already : known ? added : blank).push(w.hanzi);
    } else unmatched.push(line);
  }
  typed.value = unmatched.join("\n"); // kept, to correct
  status.textContent = "";
  for (const old of choices.querySelectorAll(":scope > .note")) old.remove();
  const notes: [string, string[], string][] = [
    ["ok", added, "Added: %."],
    ["warn", blank, "Added without pinyin or meaning: %. Not in the dictionary, so open them under Deck words and fill them in."],
    ["info", already, "Already in the list: %."],
    ["bad", unmatched.map((s) => `“${s}”`), "No match for %. Check the spelling, or type the characters to add the word by hand."],
  ];
  results.replaceChildren(
    ...notes.filter(([, items]) => items.length).map(([kind, items, text]) => {
      const p = document.createElement("p");
      p.className = `note ${kind}`;
      p.textContent = text.replace("%", () => items.join(", "));
      return p;
    }),
  );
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
      if (inDeck()) {
        words.splice(words.findIndex((w) => guidOf(w) === id), 1);
        status.textContent = `Removed ${e.word}.`;
      } else if (addWord(toWord(dict, e))) {
        b.dataset.added = `${e.word} (${toMarks(e.pinyin)})`; // render() lists it in the green note
        status.textContent = "";
      } else status.textContent = `${e.word} is already in the list, added by hand.`;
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
      options.append(...matches.slice(SHOWN).map(option));
      more.remove();
    });
    buttons.push(more);
  }
  const done = document.createElement("button");
  done.type = "button";
  done.className = "done";
  done.textContent = `Done with “${line}”`;
  const added = document.createElement("p");
  added.className = "note ok";
  added.setAttribute("role", "status");
  added.hidden = true;
  done.addEventListener("click", () => (added.hidden ? box.remove() : box.replaceWith(added))); // the note stays until the next look up
  buttons.push(done);
  box.append(title, options, ...buttons, added);
  choices.append(box);
}

type Field = "pinyin" | "meaning" | "hint" | "context";
const FIELDS: [Field, string][] = [
  ["pinyin", "Pinyin"],
  ["meaning", "Meaning"],
  ["hint", "Hint (pinyin card)"],
  ["context", "Context word (pinyin card)"],
];

/** A word in practice squares. Each square shows plain text until its strokes are drawn. */
function squares(hanzi: string) {
  const row = document.createElement("span");
  row.className = "squares";
  row.lang = "zh";
  for (const c of hanzi) {
    const square = document.createElement("span");
    square.className = "square";
    const text = document.createElement("span");
    text.textContent = c;
    square.append(text);
    row.append(square);
    if (HAN.test(c)) onScreen.observe(square);
  }
  return row;
}

// Strokes load only for squares near the screen: a long deck would otherwise fetch hundreds of files at once.
const onScreen = new IntersectionObserver(
  (entries) => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      onScreen.unobserve(target);
      strokeData(target.textContent!).then((data) => data && draw(target, data.strokes), () => {}); // offline: the text stays
    }
  },
  { rootMargin: "300px" },
);

function make(tag: string, attrs: Record<string, string>) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}

function draw(square: Element, strokes: string[]) {
  const svg = make("svg", { viewBox: "0 0 1024 1024", "aria-hidden": "true" });
  const glyph = make("g", { transform: "translate(0 900) scale(1 -1)" }); // the data's y axis points up
  glyph.append(...strokes.map((d) => make("path", { d })));
  svg.append(make("path", { class: "guide", d: "M512 0V1024M0 512H1024M0 0L1024 1024M1024 0L0 1024" }), glyph);
  square.append(svg);
  square.classList.add("drawn");
}

function render() {
  onScreen.disconnect(); // the squares it watched are about to be replaced
  $("#newest").replaceChildren(squares(words.at(-1)?.hanzi || "学习"));
  countSilent();
  const shown = words.filter((w) => matchesSearch(w, search.value) && (!onlySilent() || isSilent(w))).reverse(); // newest first
  askable = onlySilent() ? shown : [];
  updateRequest();
  $("#found").textContent = search.value.trim() || onlySilent() ? `${shown.length} of ${words.length} words ${onlySilent() ? "have no sound" : "match"}${onlySilent() && search.value.trim() ? " and match" : ""}.` : words.length ? "" : "No words yet. Look one up above and it appears here.";
  $("#found").className = search.value.trim() && !shown.length ? "note bad" : "small";
  list.replaceChildren(
    ...shown.map((w) => {
      const li = document.createElement("li");
      const details = document.createElement("details");
      const summary = document.createElement("summary");
      const text = document.createElement("span");
      text.className = "text";
      const pinyin = document.createElement("b");
      const meaning = document.createElement("span");
      text.append(pinyin, meaning);
      const muted = make("svg", { class: "muted", role: "img", "aria-label": "No sound" });
      const tip = make("title", {});
      tip.textContent = "No recording of this word, so its cards have no sound";
      muted.append(tip, make("use", { href: "#muted" }));
      const describe = () => {
        muted.toggleAttribute("hidden", !isSilent(w));
        pinyin.textContent = w.pinyin || "No pinyin";
        meaning.textContent = w.meaning || "No meaning";
      };
      describe();
      summary.append(squares(w.hanzi), text, muted);
      const fields = document.createElement("div");
      fields.className = "fields";
      for (const [key, label] of FIELDS) {
        const l = document.createElement("label");
        l.textContent = label;
        const input = document.createElement("input");
        input.name = key;
        input.value = w[key] ?? "";
        if (key === "context") input.lang = "zh";
        input.addEventListener("input", () => {
          w[key] = input.value;
          describe();
          save();
        });
        if (key === "pinyin") // the cards compare answers with tone marks, so numbers left here would mark every answer wrong
          input.addEventListener("change", () => {
            w.pinyin = input.value = typedToMarks(input.value);
            describe();
            countSilent(); // a character's sound follows its pinyin
            save();
          });
        l.append(input);
        fields.append(l);
      }
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "remove";
      remove.textContent = "Remove word";
      remove.setAttribute("aria-label", `Remove ${w.hanzi}`);
      remove.addEventListener("click", () => {
        words.splice(words.indexOf(w), 1);
        render();
      });
      details.append(summary, fields, remove);
      if (onlySilent()) {
        const tick = document.createElement("input");
        tick.type = "checkbox";
        tick.checked = !unticked.has(guidOf(w));
        tick.setAttribute("aria-label", `Request sound for ${w.hanzi}`);
        tick.addEventListener("change", () => {
          tick.checked ? unticked.delete(guidOf(w)) : unticked.add(guidOf(w));
          updateRequest();
        });
        li.append(tick);
      }
      li.append(details);
      return li;
    }),
  );
  for (const b of choices.querySelectorAll<HTMLButtonElement>("button[data-id]"))
    b.setAttribute("aria-pressed", String(words.some((w) => guidOf(w) === b.dataset.id)));
  for (const box of choices.querySelectorAll(".choice")) {
    const added = [...box.querySelectorAll<HTMLElement>('[data-added][aria-pressed="true"]')].map((b) => b.dataset.added);
    const note = box.querySelector<HTMLElement>(".note")!;
    note.hidden = !added.length;
    note.textContent = `Added: ${added.join(", ")}.`;
  }
  $("#count").textContent = String(words.length);
  downloadButton.disabled = $<HTMLButtonElement>("#clear").disabled = !words.length;
  save();
}

/** One character's stroke data, or null if the data set lacks it. */
const strokeCache = new Map<string, Promise<{ strokes: string[] } | null>>();
function strokeData(c: string) {
  let data = strokeCache.get(c);
  if (!data) {
    data = fetch(`${BASE}strokes/${encodeURIComponent(c)}.json`).then((r) =>
      // the dev server answers a missing file with the page itself, so a body that isn't JSON counts as missing too
      r.ok ? r.json().catch(() => null) : null,
    );
    data.catch(() => strokeCache.delete(c)); // a dropped connection is worth another try
    strokeCache.set(c, data);
  }
  return data;
}

/** Stroke data for these characters; any the data set lacks are listed instead. */
async function loadStrokes(chars: string[]) {
  const strokes: Strokes = {};
  const missing: string[] = [];
  await Promise.all(
    chars.map(async (c) => {
      const data = await strokeData(c);
      if (data) strokes[c] = data;
      else missing.push(c);
    }),
  );
  return { strokes, missing };
}

/** The best recording there is of each word. Words without one are simply absent. */
async function loadSounds(deckWords: Word[]) {
  const available = await recordingsLoaded;
  const names = new Set(deckWords.map((w) => soundNames(w).find((n) => available.has(n))).filter((n) => n !== undefined));
  const sounds: Sounds = new Map();
  await Promise.all(
    [...names].map(async (name) => {
      // a failure stops the download: a deck without the sound would replace the one already in Anki with nothing
      sounds.set(name, new Uint8Array(await (await audioFile(`${name}.mp3`)).arrayBuffer()));
    }),
  );
  return sounds;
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
    const [SQL, { strokes, missing }, sounds] = await Promise.all([
      initSqlJs({ locateFile: () => sqlWasm }),
      loadStrokes(chars),
      loadSounds(deckWords),
    ]);
    const bytes = await buildPackage(deckWords, strokes, withDefaults(cardParts, defaults), sounds).toUint8Array(SQL);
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
      "If you last imported a deck before the sound was added, import this one on a computer with Merge note types ticked and Update notes set to Always.",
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
