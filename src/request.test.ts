import { expect, test } from "vitest";
import { requestedWords, soundRequest } from "./request";

test("several words go into one issue, with the reading where a word has more than one", () => {
  const { url, count } = soundRequest([{ hanzi: "不客气" }, { hanzi: "多少", reading: "duo1shao" }]);
  const query = new URL(url).searchParams;
  expect(count).toBe(2);
  expect(query.get("title")).toBe("Sound request: 2 words");
  expect(query.get("body")).toBe("Please add sound for:\n\n- 不客气\n- 多少 (duo1shao)\n");
  // GitHub stores line ends as \r\n
  expect(requestedWords(query.get("body")!.replace(/\n/g, "\r\n") + "- rm -rf\r\n")).toEqual([{ hanzi: "不客气" }, { hanzi: "多少", reading: "duo1shao" }]);
});

test("a long list is cut to what one issue can hold", () => {
  const { url, count } = soundRequest(Array.from({ length: 1000 }, () => ({ hanzi: "不客气" })));
  expect(url.length).toBeLessThanOrEqual(4500);
  expect(count).toBeGreaterThan(80);
  expect(new URL(url).searchParams.get("body")!.match(/不客气/g)).toHaveLength(count);
});
