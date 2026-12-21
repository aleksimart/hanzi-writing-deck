// Pinyin cards: type the pinyin with tone numbers on the front, see it checked on the back.
var hwPinyin = (function () {
  var MARKS = { a: 'āáǎà', e: 'ēéěè', i: 'īíǐì', o: 'ōóǒò', u: 'ūúǔù', 'ü': 'ǖǘǚǜ' };
  function mark(body, tone) {
    if (tone === 5) return body;
    // a or e takes the mark, then the o of "ou", else the last vowel
    var i = body.search(/[ae]/);
    if (i < 0) i = body.indexOf('ou');
    if (i < 0) i = Math.max(body.lastIndexOf('i'), body.lastIndexOf('o'), body.lastIndexOf('u'), body.lastIndexOf('ü'));
    if (i < 0) return body + tone; // no vowel, e.g. "m2"
    return body.slice(0, i) + MARKS[body[i]][tone - 1] + body.slice(i + 1);
  }
  /** "Xue2xi2" -> "xuéxí", "lv4" / "lu:4" -> "lǜ", "xie4xie5" and "xie4xie" -> "xièxie". */
  function toMarks(typed) {
    return typed.toLowerCase().replace(/u:|v/g, 'ü').replace(/([a-zü]+)([1-5])/g, function (_, b, t) { return mark(b, +t); });
  }
  var norm = function (s) { return s.normalize('NFC').toLowerCase().replace(/[\s'’·-]/g, ''); };
  /** typed: tone numbers; pinyin: the note's tone-marked Pinyin field. A neutral tone may be typed as 5 or left out. */
  function same(typed, pinyin) { return !!norm(typed) && norm(toMarks(typed)) === norm(pinyin); }

  // The front's answer reaches the back through sessionStorage (a fresh page on some Anki apps) or window.
  var store = {
    set: function (v) { window.__hwTyped = v; try { sessionStorage.setItem('hwTyped', JSON.stringify(v)); } catch (e) {} },
    get: function () {
      if (window.__hwTyped) return window.__hwTyped;
      try { return JSON.parse(sessionStorage.getItem('hwTyped')); } catch (e) { return null; }
    },
  };
  return { toMarks: toMarks, same: same, store: store };
})();

(function () {
  if (typeof document === 'undefined') return; // loaded by the unit tests
  var input = document.getElementById('py-in'), right = document.getElementById('py-right');
  if (input) {
    var word = input.getAttribute('data-word'), live = document.querySelector('.py-live');
    hwPinyin.store.set({ word: word, typed: '' });
    input.addEventListener('input', function () {
      hwPinyin.store.set({ word: word, typed: input.value });
      live.textContent = hwPinyin.toMarks(input.value) || '\u00a0';
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && typeof pycmd === 'function') pycmd('ans'); // desktop Anki; phones use Show Answer
    });
    input.focus();
  }
  if (right) {
    var r = hwPinyin.store.get(), you = document.querySelector('.py-you'), status = document.querySelector('.py .status');
    var plain = function (s) { return s.replace(/\s/g, ''); }; // {{text:}} turns &nbsp; into a plain space, textContent doesn't
    var typed = r && plain(r.word) === plain(document.querySelector('.py .answer').textContent) ? r.typed : '';
    if (!typed.trim()) { status.textContent = 'Nothing typed: rate it Again'; return; }
    var ok = hwPinyin.same(typed, right.textContent);
    you.textContent = 'You typed: ' + hwPinyin.toMarks(typed);
    you.className = 'py-you ' + (ok ? 'ok' : 'bad');
    status.textContent = ok ? 'Right: Good or Easy' : 'Not quite: rate it Again';
  }
})();
