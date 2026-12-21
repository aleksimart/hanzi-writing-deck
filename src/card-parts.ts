import type { CardParts } from "./deck";
import hanziWriter from "./card/hanzi-writer.js?raw";
import radicals from "./card/radicals.js?raw";
import front from "./card/front.js?raw";
import back from "./card/back.js?raw";
import frontHtml from "./card/front.html?raw";
import backHtml from "./card/back.html?raw";
import pinyin from "./card/pinyin.js?raw";
import pinyinFrontHtml from "./card/pinyin-front.html?raw";
import pinyinBackHtml from "./card/pinyin-back.html?raw";
import css from "./card/style.css?raw";
import licence from "hanzi-writer-data/ARPHICPL.TXT?raw";

export const cardParts: CardParts = { hanziWriter, radicals, front, back, frontHtml, backHtml, pinyin, pinyinFrontHtml, pinyinBackHtml, css, licence };
