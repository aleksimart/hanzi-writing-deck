import type { Word } from "./deck";

/** "cháng" -> "chang2", "lǜ" -> "lv4". Undefined for a neutral tone or more than one syllable. */
function numbered(pinyin: string): string | undefined {
  const TONES = ["\u0304", "\u0301", "\u030c", "\u0300"];
  let tones = "";
  const body = pinyin.trim().toLowerCase().normalize("NFD").replace(/[\u0304\u0301\u030c\u0300]/g, (m) => {
    tones += TONES.indexOf(m) + 1;
    return "";
  }).replace(/u\u0308/g, "v");
  return tones.length === 1 && /^[a-z]+$/.test(body) ? body + tones : undefined;
}

/**
 * Names in public/audio (without .mp3) that say this word, best first. A single character uses the syllable its
 * card shows, so 长 cháng and zhǎng each sound right. A word with several readings only takes a file made for that
 * reading ("多少-duo1shao", by scripts/make-azure-audio.ts): the human recordings don't say which one they are.
 */
export function soundNames(w: Word): string[] {
  const syllable = [...w.hanzi].length === 1 ? numbered(w.pinyin) : undefined;
  return [...(syllable ? [syllable] : []), w.reading ? `${w.hanzi}-${w.reading}` : w.hanzi];
}
