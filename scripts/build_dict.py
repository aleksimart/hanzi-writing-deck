"""Builds public/dict.tsv from CC-CEDICT (npm cc-cedict) and wordfreq, most frequent word first.

One line per (simplified word, reading):  word <TAB> pinyin <TAB> reading <TAB> meanings
  pinyin    CC-CEDICT numbered pinyin, e.g. "xie4 xie5"
  reading   the note-ID suffix: empty when the word has one reading, else the normalised
            pinyin ("chang2", "lv4"). The ID rule lives here only; the app reads this column.
  meanings  "; "-joined

Refuses to overwrite a dict.tsv in which any word's note IDs would change, since that duplicates
notes on the next import (pass --allow-id-changes to override).
Run: .venv/bin/python scripts/build_dict.py [--top N] [--allow-id-changes]
"""
import gzip, json, re, sys
from collections import defaultdict
from wordfreq import get_frequency_dict

OUT = "public/dict.tsv"
HAN = re.compile(r"[\u3400-\u9fff\u3007]+")
# Meanings that only point elsewhere or name a person or place: a writing deck never needs these readings.
NOISE = re.compile(r"^((old|archaic|ancient|erroneous|euphemistic|Japanese|obscure|unofficial)?\s*variant of |used in |surname |\(surname\)|see |same as )")


# CC-CEDICT cross-references, "綠帽子|绿帽子[lu:4 mao4 zi5]" or "皮革的[pi2 ge2 de5]": keep only the simplified word.
XREF = re.compile(r"(?:[^\s|\[\]]+\|)?([^\s|\[\]]+)\[[^\]]+\]")


def clean(meaning):
    return re.sub(r"[\u3400-\u9fff]+\|([\u3400-\u9fff]+)", r"\1", XREF.sub(r"\1", meaning))  # then bare "副詞|副词"


def norm(pinyin):
    """'Xie4 xie5' -> 'xie4xie', 'lu:4' -> 'lv4': the form people type."""
    return re.sub(r"\s|5", "", pinyin.lower().replace("u:", "v"))


def ids(rows):
    """Note IDs per word, as src/deck.ts guidOf builds them."""
    out = defaultdict(set)
    for word, _, reading, _ in rows:
        out[word].add(f"hzw-{word}#{reading}" if reading else f"hzw-{word}")
    return out


def build(top=None):
    entries = json.load(open("node_modules/cc-cedict/data/dictionary.json", encoding="utf8"))["all"]
    merged = {}  # (word, normalised pinyin) -> [pinyin, meanings]; dict keeps CC-CEDICT order
    for _, word, pinyin, meanings, *_ in entries:
        meanings = [meanings] if isinstance(meanings, str) else meanings
        if not HAN.fullmatch(word) or all(NOISE.match(m) for m in meanings):
            continue
        entry = merged.setdefault((word, norm(pinyin)), [pinyin, []])
        entry[1] += [m for m in map(clean, meanings) if m not in entry[1]]

    freq = get_frequency_dict("zh")
    words = sorted({w for w, _ in merged}, key=lambda w: -freq.get(w, 0))  # stable: ties keep CC-CEDICT order
    if top:
        words = words[:top]
    readings = defaultdict(list)
    for (word, key), entry in merged.items():
        readings[word].append((key, entry))
    rows = []
    for word in words:
        many = len(readings[word]) > 1
        rows += [(word, pinyin, key if many else "", "; ".join(m)) for key, (pinyin, m) in readings[word]]
    return rows


def check_ids(old_rows, new_rows):
    old, new = ids(old_rows), ids(new_rows)
    return {w: (sorted(old[w]), sorted(new[w])) for w in old.keys() & new.keys() if old[w] - new[w]}


def read(path):
    return [tuple(line.split("\t")) for line in open(path, encoding="utf8").read().splitlines()]


def self_check():
    assert norm("Xie4 xie5") == "xie4xie" and norm("lu:4") == "lv4"
    assert clean("abbr. for 副詞|副词 adverb; derived from 綠帽子|绿帽子[lu:4 mao4 zi5]; as in 新的[xin1 de5] (Taiwan pr. [zhang4])") == \
        "abbr. for 副词 adverb; derived from 绿帽子; as in 新的 (Taiwan pr. [zhang4])"
    a = [("长", "chang2", "", "long")]
    b = [("长", "chang2", "chang2", "long"), ("长", "zhang3", "zhang3", "to grow")]
    assert list(check_ids(a, b)) == ["长"] and check_ids(b, b) == {}


if __name__ == "__main__":
    self_check()
    top = int(sys.argv[sys.argv.index("--top") + 1]) if "--top" in sys.argv else None
    rows = build(top)
    try:
        changed = check_ids(read(OUT), rows)
    except FileNotFoundError:
        changed = {}
    for w, (was, now) in list(changed.items())[:20]:
        print(f"  {w}: {was} -> {now}")
    if changed and "--allow-id-changes" not in sys.argv:
        sys.exit(f"Refusing to write {OUT}: {len(changed)} words would get new note IDs (listed above).")
    text = "".join("\t".join(r) + "\n" for r in rows)
    open(OUT, "w", encoding="utf8").write(text)
    words = len({r[0] for r in rows})
    multi = len({r[0] for r in rows if r[2]})
    print(f"{OUT}: {words} words, {len(rows)} lines, {multi} words with several readings, "
          f"{len(text.encode()) / 1e6:.1f} MB, {len(gzip.compress(text.encode(), 9)) / 1e6:.1f} MB gzipped")
