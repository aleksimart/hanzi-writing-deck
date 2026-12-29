#!/usr/bin/env bash
# Puts the word and syllable recordings (audio-cmn, CC BY-SA 4.0) in public/audio, about 110 MB. Not in git: runs before dev and build.
set -euo pipefail
cd "$(dirname "$0")/.."
COMMIT=3b48e380c5eb5d23c1d3d815d52c182a812c81c8
if [ "$(cat public/audio/.commit 2>/dev/null)" != "$COMMIT" ]; then
  tmp=$(mktemp -d)
  trap 'rm -rf "$tmp"' EXIT
  git init -q "$tmp"
  git -C "$tmp" remote add origin https://github.com/hugolpz/audio-cmn.git
  git -C "$tmp" fetch -q --depth 1 --filter=blob:none origin "$COMMIT"
  git -C "$tmp" sparse-checkout set 64k/hsk 64k/syllabs
  git -C "$tmp" -c advice.detachedHead=false checkout -q FETCH_HEAD

  rm -rf public/audio
  mkdir -p public/audio
  for f in "$tmp"/64k/hsk/cmn-*.mp3 "$tmp"/64k/syllabs/cmn-*[1-4].mp3; do # neutral-tone syllables are left out: its README calls them copies of tone 1
    name=${f##*/cmn-}
    mv "$f" "public/audio/$name"
  done
  echo "$COMMIT" > public/audio/.commit
fi

if compgen -G 'audio-azure/*.mp3' > /dev/null; then cp audio-azure/*.mp3 public/audio/; fi

# The page reads this to know which words have a sound.
(cd public/audio && printf '%s\n' *.mp3 | sed 's/\.mp3$//') > public/audio/index.txt
