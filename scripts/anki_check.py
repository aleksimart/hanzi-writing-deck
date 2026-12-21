"""Imports out/v1-a.apkg (built before the pinyin cards) then out/v1-b.apkg (with them) into a fresh,
real Anki collection and checks that re-import updates instead of duplicating, and that "Merge note
types" adds the pinyin cards without losing reviews. Run: npm run anki-check"""
import json, os, shutil, tempfile
from anki.collection import Collection, ImportAnkiPackageRequest, ImportAnkiPackageOptions

PATH = tempfile.mkdtemp() + "/collection.anki2"
col = Collection(PATH)


def imp(path, merge=False):
    opts = ImportAnkiPackageOptions(merge_notetypes=merge)
    log = col.import_anki_package(ImportAnkiPackageRequest(package_path=path, options=opts)).log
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

# Without "Merge note types": record what happens, in a copy, so the README can say it.
col.close()
COPY = tempfile.mkdtemp() + "/collection.anki2"
shutil.copy(PATH, COPY)
col = Collection(COPY)
imp("out/v1-b.apkg")
print(f"  without Merge note types: {col.note_count()} notes, {col.card_count()} cards, "
      f"note types {sorted(m['name'] for m in col.models.all())}, 学习 Meaning: {note('学习')['Meaning']!r}")
col.close()

col = Collection(PATH)
imp("out/v1-b.apkg", merge=True)
col.close()
col = Collection(PATH)  # reopen: the Python side caches note types, which would hide the update
assert col.note_count() == 6 and col.card_count() == 24, (col.note_count(), col.card_count())
assert not [m for m in col.models.all() if m["name"].startswith("Hanzi Writing+")], "a second note type appeared"
nt = col.models.by_name("Hanzi Writing")
assert [t["name"] for t in nt["tmpls"]] == ["Meaning", "Pinyin", "Hanzi → type pinyin", "Meaning → type pinyin"]
assert col.models.id_for_name("Hanzi Writing") == 1797600000002
assert sorted(note("学习").cards(), key=lambda c: c.ord)[0].id == study.id, "the reviewed card was replaced"
assert note("学习")["Meaning"] == "to learn; to study"
assert col.get_card(study.id).reps == reps, "review history lost"
assert "/* test-b */" in col.models.by_name("Hanzi Writing")["css"], "card design change did not reach existing notes"
hanzi_card, meaning_card = sorted(note("谢谢").cards(), key=lambda c: c.ord)[2:]
q = hanzi_card.question()
assert "hwPinyin" in hanzi_card.question()
q = q.split("<script>")[0]  # the page without its scripts, whose comments hold sample pinyin
assert 'id="py-in"' in q and "谢谢" in q and "xiè" not in q and 'class="pad' not in q
q = meaning_card.question().split("<script>")[0]
assert "thank you" in q and "谢谢" not in q.replace('data-word="谢谢"', "") and "xiè" not in q
a = meaning_card.answer()
assert 'id="py-right">xiè xie<' in a and "谢谢" in a
# After the one merge, a later deck updates with the default import options.
log = imp("out/v1-c.apkg")
col.close()
col = Collection(PATH)
assert len(log.updated) == 6 and not log.new and note("谢谢")["Meaning"] == "thanks" and col.card_count() == 24, "later update needs a merge again"
assert col.get_card(study.id).reps == reps
assert not [m for m in col.models.all() if m["name"].startswith("Hanzi Writing+")]
print("OK: fields, card types, rendering, re-import update, review history, design update, pinyin cards via merge")
