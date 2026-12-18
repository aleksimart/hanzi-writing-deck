"""Imports out/v1-a.apkg then out/v1-b.apkg into a fresh, real Anki collection and checks
that re-import updates instead of duplicating. Run: npm run anki-check"""
import json, os, tempfile
from anki.collection import Collection, ImportAnkiPackageRequest, ImportAnkiPackageOptions

PATH = tempfile.mkdtemp() + "/collection.anki2"
col = Collection(PATH)


def imp(path):
    log = col.import_anki_package(ImportAnkiPackageRequest(package_path=path, options=ImportAnkiPackageOptions())).log
    print(f"{path}: new {len(log.new)}, updated {len(log.updated)}, duplicate {len(log.duplicate)}")
    return log


def note(hanzi):
    (nid,) = col.find_notes(f'"Hanzi:{hanzi}"')
    return col.get_note(nid)


imp("out/v1-a.apkg")
nt = col.models.by_name("Hanzi Writing")
assert [f["name"] for f in nt["flds"]] == ["Hanzi", "Pinyin", "Meaning", "Hint", "Context", "Stroke data"]
assert [t["name"] for t in nt["tmpls"]] == ["Meaning", "Pinyin"]
assert col.note_count() == 5 and col.card_count() == 10
assert {n.guid for n in map(note, ["你好", "长"])} == {"hzw-你好", "hzw-长#chang2"}
assert "ARPHIC PUBLIC LICENSE" in open(os.path.join(col.media.dir(), "_hw_ARPHICPL.txt")).read(), "licence file missing"

# What Anki actually renders: the pad, the stroke data intact, and only the prompt each card type should show.
meaning_card, pinyin_card = sorted(note("公式").cards(), key=lambda c: c.ord)
q = meaning_card.question()
assert 'class="pad' in q and "formula" in q and "gōngshì" not in q
assert list(json.loads(q.split('id="hw-strokes">')[1].split("</script>")[0])) == ["公", "式"]
assert "gōngshì" in pinyin_card.question() and "(formula)" in pinyin_card.question()
assert "as in 城＿ (chéngshì)" in note("市").cards()[1].question()

# Review one card, then re-import the newer deck.
study = sorted(note("学习").cards(), key=lambda c: c.ord)[0]
col.decks.select(col.decks.id("Hanzi Writing"))
card = col.sched.getCard()
while card.id != study.id:
    col.sched.answerCard(card, 3)
    card = col.sched.getCard()
col.sched.answerCard(card, 3)
reps = col.get_card(study.id).reps
assert reps == 1, reps

imp("out/v1-b.apkg")
col.close()
col = Collection(PATH)  # reopen: the Python side caches note types, which would hide the update
assert col.note_count() == 6 and col.card_count() == 12, (col.note_count(), col.card_count())
assert note("学习")["Meaning"] == "to learn; to study"
assert col.get_card(study.id).reps == reps, "review history lost"
assert "/* test-b */" in col.models.by_name("Hanzi Writing")["css"], "card design change did not reach existing notes"
print("OK: fields, card types, rendering, re-import update, review history, design update")
