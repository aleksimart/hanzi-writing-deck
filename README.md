# Hanzi Writing deck builder

A web page that turns a list of Chinese words into an Anki deck for practising handwriting.

**Use it here: https://aleksimart.github.io/hanzi-writing-deck/**

It runs entirely in your browser: no account, no server, and your word list never leaves your device unless you choose to request sounds (see below).

## What you get

Each word becomes four cards, or five if there is a recording of it:

- **Meaning → write:** you see the English meaning and write the characters.
- **Pinyin → write:** you see the pinyin, plus a short hint when other characters sound the same, and write the characters.
- **Hanzi → type pinyin:** you see the characters (with the meaning in small print, which tells readings like 长 cháng / zhǎng apart) and type the pinyin.
- **Meaning → type pinyin:** you see the English meaning and type the pinyin.
- **Sound → type pinyin:** you hear the word and type the pinyin. Type each syllable's own tone, as in a dictionary: 你好 is `ni3hao3`, though it sounds like *ní hǎo*.

The back of every card plays the word if there is a recording, which covers nearly all of the 5,000 most common words. Most are spoken by a person; a computer voice (Microsoft Azure) fills the gaps, such as words with several readings (多少 *duō shǎo* / *duō shao*) and neutral-tone characters (了 *le*). In the list, a red icon marks the words without sound, and **No sound** shows only those. There you can tick words and ask for their sound: they all go into one public GitHub issue, which you check and submit yourself.

Type pinyin with tone numbers: `xue2xi2`, `lv4` or `lu:4` for lǜ. A neutral tone can be typed as 5 or left out (`xie4xie5` or `xie4xie`). Spaces and capitals don't matter.

You write on the writing cards, which check each stroke as you draw. The back shows the correct stroke order and each character's radical. Cards work offline in Anki on desktop, AnkiDroid and AnkiMobile, because the stroke data and recordings are stored in the deck.

## How to use it

1. Type words, one per line: characters (`学习`) or pinyin with or without tones (`xue2xi2`, `xuexi`).
2. If a line matches several words (for example `ta1` → 他, 她, 它), tick the ones you want.
3. Under **Deck words**, tap a word to check or edit its pinyin, meaning, hint and context. The newest word is at the top; **Search your deck** finds a word by characters, pinyin (tones ignored) or meaning.
4. Tap **Download deck** and open the file in Anki.

**Keep a word's cards on different days:** in Anki, open the deck's **Options** and under **Burying** tick *Bury new siblings*, *Bury review siblings* and *Bury interday learning siblings*. Otherwise, for example, the "pinyin → write" card for a word can show you the answer to its "type pinyin" card. You only need to do this once; it syncs to your phone.

**Imported a deck before the sound was added?** The first time you import a new one, use Anki on a computer (version 23.10 or newer) and in the import window tick **Merge note types** and set **Update notes** to **Always**. Your existing cards and their reviews stay, and each word gains the card types it lacks. Without **Always**, the words you already have get no sound until your next download. Without the tick, Anki leaves your existing words unchanged and puts new words into a second note type called "Hanzi Writing+". After this one import, set **Update notes** back to **If newer**; later imports need neither, on any device. Merging makes Anki do a one-way sync: sync your phone **before** the import, then choose **Upload to AnkiWeb** on the computer and **Download from AnkiWeb** on the phone, or reviews done on the phone in between are lost.

**Words already in Anki:** export them from Anki on a computer (the deck's gear → Export → *Notes in Plain Text*, with *Include unique identifier* ticked and *Include HTML and media references* unticked; tags don't matter), then tap **Load from Anki** beside Look up and choose the file. Words this page made come back with your edits and keep their note IDs, so a new download updates them rather than duplicating them. Words from other decks go into the Words box, ready to look up.

**Adding more words later:** the page remembers your list and settings in this browser, so come back, add words and download again. Anki updates the words you already have and keeps their review history; only the new words are added. **Clear list** starts over (it asks first, and never touches Anki). The saved list stays on one device; clearing browser data deletes it, and iPhone Safari deletes it after 7 days without a visit unless the page is on your home screen.

## Development

Needs Node 20.19 or newer.

```sh
npm install
npm run dev     # local page at http://localhost:5173 (the first run downloads the recordings, 110 MB)
npm test        # unit tests
npm run build   # production build in dist/
```

A push to `main` runs the tests and publishes the page to GitHub Pages (`.github/workflows/pages.yml`).

**Checking decks in real Anki** (needs Python 3.12):

```sh
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
npm run anki-check
```

This imports test decks into a temporary Anki collection: one built with the code from before the pinyin cards or from before the sound, then newer ones. It checks that re-importing updates notes without losing reviews, and that "Merge note types" adds the new cards.

**Rebuilding the dictionary:** `npm run dict` regenerates `public/dict.tsv` (every CC-CEDICT word, about 114,000, most frequent first) from CC-CEDICT and wordfreq. It refuses to write the file if any existing word's note ID would change, because changed IDs make Anki create duplicate cards.

**Adding missing sounds:** `npm run azure -- 不客气` makes them with your own Azure Speech key and saves them in `audio-azure/`; see the top of `scripts/make-azure-audio.ts`.

**Do not change** the deck ID, note type ID or note ID rules in `src/deck.ts`. `src/deck.test.ts` locks them: changing them breaks updates for everyone who has already imported a deck.

## Licence

The project's own code is source-available under the MIT + No Capture License, MITNC-1.1 (see [`LICENSE`](LICENSE)). Versions up to and including the page redesign were released under MIT and stay under it. It builds on Hanzi Writer, its stroke data (Arphic Public License), Make Me a Hanzi radicals (LGPL), CC-CEDICT (CC BY-SA 3.0), wordfreq (CC BY-SA 4.0) and Audio-CMN recordings (CC BY-SA 4.0). The sounds in `audio-azure/` were made with Microsoft Azure text to speech and are not under any of these licences. See [`public/NOTICE.txt`](public/NOTICE.txt) for details.
