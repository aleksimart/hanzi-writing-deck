// Fills the gaps in the human recordings with a computer voice (Azure), once, into audio-azure/.
//   npm run azure -- 5000       the words among the 5,000 most frequent that have no sound
//   npm run azure -- requests   the words asked for in this repo's open "Sound request" issues
//   npm run azure -- 不客气 晚安   these words; everyday phrases have no frequency, so a number misses them
// Needs ~/.azure-speech with AZURE_SPEECH_KEY= and AZURE_SPEECH_REGION=. Run it again to continue after a stop.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { soundNames } from "../src/audio.ts";
import { parseDict, toMarks, type Entry } from "../src/lookup.ts";
import { requestedWords } from "../src/request.ts";

const OUT = "audio-azure";
const PAUSE = 3100; // ms: the free tier allows 20 requests a minute
const env = Object.fromEntries(
  readFileSync(`${homedir()}/.azure-speech`, "utf8").split("\n").filter((l) => l.includes("=")).map((l) => {
    const at = l.indexOf("=");
    return [l.slice(0, at).trim(), l.slice(at + 1).trim()];
  }),
);
const { AZURE_SPEECH_KEY: key, AZURE_SPEECH_REGION: region } = env;
if (!key || !/^[a-z0-9]+$/.test(region ?? "")) throw new Error("fill in the key and region in ~/.azure-speech");

const namesOf = (e: Entry) => soundNames({ hanzi: e.word, pinyin: toMarks(e.pinyin), meaning: "", reading: e.reading || undefined });

/**
 * "duo1 shao5" -> "duo 1 shao 5", for a word with several readings: Azure would silently pick one. Words with one
 * reading go without it, because it also stops natural tone changes (不客气 bú kèqi); here 不 needs its own rule.
 */
function phonemes(e: Entry): string {
  const syllables = e.pinyin.toLowerCase().replace(/u:/g, "v").split(" ");
  return syllables
    .map((s, i) => {
      const changes = e.word[i] === "不" && s === "bu4" && (syllables[i + 1]?.endsWith("4") || e.word[i + 1] === "是");
      return (changes ? "bu2" : s).replace(/(\d)$/, " $1");
    })
    .join(" ");
}

async function speak(e: Entry): Promise<Uint8Array | null> {
  const text = e.reading ? `<phoneme alphabet="sapi" ph="${phonemes(e)}">${e.word}</phoneme>` : e.word;
  const ssml =
    '<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xmlns:mstts="https://www.w3.org/2001/mstts" xml:lang="zh-CN">' +
    `<voice name="zh-CN-XiaoxiaoNeural"><mstts:silence type="Tailing-exact" value="100ms"/>${text}</voice></speak>`;
  for (let attempt = 1; ; attempt++) {
    const r = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": key,
        "Content-Type": "application/ssml+xml",
        "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
        "User-Agent": "tts-client",
      },
      body: ssml,
    }).catch((error: Error) => error);
    if (r instanceof Response) {
      if (r.ok) {
        const bytes = new Uint8Array(await r.arrayBuffer());
        return bytes.length > 1000 ? bytes : null;
      }
      if (r.status === 400) return null; // Azure can't read it
      if (r.status === 401 || r.status === 403) throw new Error(`Azure refused the key or the quota is used up: HTTP ${r.status}`);
    }
    if (attempt === 6) throw new Error(`Azure keeps failing: ${r instanceof Response ? `HTTP ${r.status}` : r.message}`);
    await new Promise((done) => setTimeout(done, attempt * 20_000));
  }
}

const dict = parseDict(readFileSync("public/dict.tsv", "utf8"));
const what = process.argv[2] ?? "";
let entries: Entry[];
if (what === "requests") {
  const issues = JSON.parse(execFileSync("gh", ["issue", "list", "--search", "Sound request in:title", "--limit", "500", "--json", "body"], { encoding: "utf8" }));
  // Issues are public: only words the dictionary has are used, and nothing else in them.
  entries = issues.flatMap((i: { body: string }) => requestedWords(i.body))
    .flatMap((w: { hanzi: string; reading?: string }) => (dict.byWord.get(w.hanzi) ?? []).filter((e) => e.reading === (w.reading ?? "")));
} else if (/^\d+$/.test(what)) entries = dict.entries.filter((e) => e.rank < Number(what));
else if (what) entries = process.argv.slice(2).flatMap((w) => dict.byWord.get(w) ?? []);
else throw new Error("say how many of the most frequent words, or: requests, or the words");

const human = new Set(readFileSync("public/audio/index.txt", "utf8").trim().split("\n"));
const todo = new Map<string, Entry>(); // file name -> word
for (const e of entries) {
  const names = namesOf(e);
  // a lone 儿 r5 or 哼 hng5 isn't a syllable Azure's pinyin has
  if (names.some((n) => human.has(n) || existsSync(`${OUT}/${n}.mp3`)) || /^(r|hng|ng|n|m)\d$/.test(e.pinyin)) continue;
  todo.set(names.at(-1)!, e);
}
mkdirSync(OUT, { recursive: true });
console.log(`${todo.size} words to make, about ${Math.ceil((todo.size * PAUSE) / 60_000)} minutes`);
let made = 0;
const failed: string[] = [];
for (const [name, e] of todo) {
  const started = Date.now();
  const bytes = await speak(e);
  if (bytes) {
    writeFileSync(`${OUT}/.part`, bytes); // renamed when whole, so a stop never leaves half a file
    renameSync(`${OUT}/.part`, `${OUT}/${name}.mp3`);
    made++;
  } else failed.push(e.word);
  if ((made + failed.length) % 50 === 0) console.log(`${made + failed.length} of ${todo.size}`);
  await new Promise((done) => setTimeout(done, Math.max(0, PAUSE - (Date.now() - started))));
}
console.log(`Made ${made}.${failed.length ? ` Azure could not read: ${failed.join(" ")}` : ""}`);
