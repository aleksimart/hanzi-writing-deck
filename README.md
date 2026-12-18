# Hanzi Writing deck builder

A web page that turns a list of Chinese words into an Anki deck for practising handwriting.

**Use it here: https://aleksimart.github.io/hanzi-writing-deck/**

It runs entirely in your browser: no account, no server, and your word list never leaves your device.

## What you get

Each word becomes two cards:

- **Meaning → write:** you see the English meaning and write the characters.
- **Pinyin → write:** you see the pinyin, plus a short hint when other characters sound the same, and write the characters.

You write on the card itself, which checks each stroke as you draw. The back shows the correct stroke order and each character's radical. Cards work offline in Anki on desktop, AnkiDroid and AnkiMobile, because the stroke data is stored inside each note.

## How to use it

1. Type words, one per line: characters (`学习`) or pinyin with or without tones (`xue2xi2`, `xuexi`).
2. If a line matches several words (for example `ta1` → 他, 她, 它), tick the ones you want.
3. Check the meaning, hint and context fields, and edit any of them.
4. Tap **Download deck** and open the file in Anki.

**Adding more words later:** the page remembers your list and settings in this browser, so come back, add words and download again. Anki updates the words you already have and keeps their review history; only the new words are added. **Clear list** starts over (it asks first, and never touches Anki). The saved list stays on one device; clearing browser data deletes it, and iPhone Safari deletes it after 7 days without a visit unless the page is on your home screen.

## Development

Needs Node 20.19 or newer.

```sh
npm install
npm run dev     # local page at http://localhost:5173
npm test        # unit tests
npm run build   # production build in dist/
```

A push to `main` runs the tests and publishes the page to GitHub Pages (`.github/workflows/pages.yml`).

**Checking decks in real Anki** (needs Python 3.12):

```sh
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
npm run anki-check
```

This imports two test decks into a temporary Anki collection and checks that re-importing updates notes without losing reviews.

**Rebuilding the dictionary:** `npm run dict` regenerates `public/dict.tsv` (the 30,000 most frequent words) from CC-CEDICT and wordfreq. It refuses to write the file if any existing word's note ID would change, because changed IDs make Anki create duplicate cards.

**Do not change** the deck ID, note type ID or note ID rules in `src/deck.ts`. `src/deck.test.ts` locks them: changing them breaks updates for everyone who has already imported a deck.

## Licence

The project's own code is MIT (see `LICENSE`). It builds on Hanzi Writer, its stroke data (Arphic Public License), Make Me a Hanzi radicals (LGPL), CC-CEDICT (CC BY-SA 3.0) and wordfreq (CC BY-SA 4.0). See [`public/NOTICE.txt`](public/NOTICE.txt) for details.
