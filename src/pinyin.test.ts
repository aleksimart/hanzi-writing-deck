import { expect, test } from "vitest";
import { cardParts } from "./card-parts";

const { toMarks, same } = new Function(`${cardParts.pinyin};return hwPinyin;`)();

test("tone numbers become tone marks", () => {
  expect(toMarks("xue2xi2")).toBe("xuéxí");
  expect(toMarks("Ni3 hao3")).toBe("nǐ hǎo");
  expect(toMarks("lv4")).toBe("lǜ");
  expect(toMarks("nu:3")).toBe("nǚ");
  expect(toMarks("gou3")).toBe("gǒu");
  expect(toMarks("xie4xie5")).toBe("xièxie");
  expect(toMarks("dui4")).toBe("duì");
});

test("the answer check", () => {
  expect(same("xue2xi2", "xué xí")).toBe(true);
  expect(same("XUE2 XI2", "xuéxí")).toBe(true);
  expect(same("xie4xie5", "xiè xie")).toBe(true); // neutral tone as 5
  expect(same("xie4xie", "xiè xie")).toBe(true); // or left out
  expect(same("di4er4", "dì'èr")).toBe(true);
  expect(same("lv4", "lǜ")).toBe(true);
  expect(same("Bei3jing1", "Běijīng")).toBe(true);
  expect(same("xue2xi4", "xué xí")).toBe(false); // wrong tone
  expect(same("xuexi", "xué xí")).toBe(false); // tones missing
  expect(same("lu4", "lǜ")).toBe(false);
  expect(same("", "")).toBe(false);
});
