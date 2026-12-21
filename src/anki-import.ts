import type { Word } from "./deck";

/** Anki's "Notes in Plain Text" export: # header lines, then tab-separated rows, quoted like CSV. */
function rows(text: string): string[][] {
  const out: string[][] = [];
  let row: string[] = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') (field += '"'), i++;
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"' && field === "") quoted = true;
    else if (c === "\t") row.push(field), (field = "");
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field), out.push(row), (row = []), (field = "");
    } else field += c;
  }
  if (field || row.length) row.push(field), out.push(row);
  return out;
}

/**
 * Words from an export. Notes this page made (ID hzw-…) come back whole, with the characters and reading their
 * ID carries (hzw-长#chang2), so a new download updates them instead of adding duplicates. Characters edited in
 * Anki are listed in changed, as "edited → kept". Other notes give only their first field's characters, to look up.
 */
export function parseAnkiExport(text: string): { words: Word[]; other: string[]; changed: string[]; noIds: boolean } {
  const meta = new Map<string, number>(); // "guid", "notetype", "deck", "tags" -> 0-based column
  for (const m of text.matchAll(/^#(guid|notetype|deck|tags) column:(\d+)$/gm)) meta.set(m[1], Number(m[2]) - 1);
  const words: Word[] = [];
  const other: string[] = [];
  const changed: string[] = [];
  for (const r of rows(text.replace(/^(#.*(\r?\n|$))*/, ""))) { // header lines only: note IDs can start with # too
    const guid = meta.has("guid") ? r[meta.get("guid")!] : "";
    const f = r.filter((_, i) => ![...meta.values()].includes(i));
    if (guid.startsWith("hzw-")) {
      const [hanzi, reading] = guid.slice(4).split("#");
      if (f[0].trim() !== hanzi) changed.push(`${f[0].trim()} → ${hanzi}`);
      words.push({ hanzi, pinyin: f[1] ?? "", meaning: f[2] ?? "", hint: f[3] || undefined, context: f[4] || undefined, ...(reading && { reading }) });
    } else {
      const han = [...(f[0] ?? "")].filter((c) => /\p{Script=Han}/u.test(c)).join("");
      if (han) other.push(han);
    }
  }
  return { words, other, changed, noIds: !meta.has("guid") };
}
