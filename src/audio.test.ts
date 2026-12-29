import { expect, test } from "vitest";
import { soundNames } from "./audio";

test("which recordings say a word", () => {
  const names = (hanzi: string, pinyin: string, reading?: string) => soundNames({ hanzi, pinyin, meaning: "", reading });
  expect(names("学习", "xué xí")).toEqual(["学习"]);
  expect(names("长", "cháng", "chang2")).toEqual(["chang2", "长-chang2"]);
  expect(names("长", "zhǎng", "zhang3")).toEqual(["zhang3", "长-zhang3"]);
  expect(names("绿", "lǜ")).toEqual(["lv4", "绿"]);
  expect(names("女", "nǚ".normalize("NFD"))).toEqual(["nv3", "女"]);
  expect(names("多少", "duō shao", "duo1shao")).toEqual(["多少-duo1shao"]); // never plain 多少: which reading was recorded?
  expect(names("了", "le", "le")).toEqual(["了-le"]); // no neutral-tone syllables
  expect(names("句", "")).toEqual(["句"]);
});
