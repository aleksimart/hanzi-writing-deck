import type { Word } from "./deck";

const ISSUES = "https://github.com/aleksimart/hanzi-writing-deck/issues/new";
const MAX_URL = 4500; // GitHub answers longer addresses with an error when signed out (6,485 worked, 6,933 did not)

/** A GitHub issue form asking for these words' sounds, one word per line, and how many of them fit in one issue. */
export function soundRequest(words: Pick<Word, "hanzi" | "reading">[]): { url: string; count: number } {
  const urlFor = (count: number) => {
    const lines = words.slice(0, count).map((w) => `- ${w.hanzi}${w.reading ? ` (${w.reading})` : ""}`);
    const query = new URLSearchParams({
      title: `Sound request: ${count} word${count === 1 ? "" : "s"}`,
      body: `Please add sound for:\n\n${lines.join("\n")}\n`,
    });
    return `${ISSUES}?${query}`;
  };
  let count = words.length;
  while (count > 1 && urlFor(count).length > MAX_URL) count = Math.floor(count * 0.9);
  return { url: urlFor(count), count };
}

/** The words in an issue made by soundRequest. */
export const requestedWords = (body: string): Pick<Word, "hanzi" | "reading">[] =>
  [...body.matchAll(/^- (\p{Script=Han}+)(?: \(([a-z0-9]+)\))?\s*$/gmu)].map(([, hanzi, reading]) => ({ hanzi, ...(reading && { reading }) }));
