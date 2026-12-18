
(function () {
  // ---------- settings you can change ----------
  // Defaults for the Settings panel. Choices made in the panel are kept on this device.
  var DEFAULTS = { shape: 'normal', backwards: '0', autoAccept: '0' };
  var HINT_AFTER_MISSES = 3;  // reveal a stroke after this many misses; false = never

  // ---------- shared helpers ----------
  // Stroke data: the note's hidden Stroke data field first, then the public Hanzi Writer CDN
  // (a word added by hand inside Anki has no Stroke data, so it needs the internet).
  var CDN = 'https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0.1/';
  function fromNote(c) {
    var el = document.getElementById('hw-strokes');
    try { Object.assign(window.HW_DATA = window.HW_DATA || {}, JSON.parse(el.textContent)); } catch (e) {}
    return has(c) ? Promise.resolve() : Promise.reject();
  }
  function fromWeb(c) {
    return fetch(CDN + encodeURIComponent(c) + '.json').then(function (r) {
      if (r.status === 404) return;               // character does not exist there: skipped later
      if (!r.ok) throw 0;
      return r.json().then(function (d) { (window.HW_DATA = window.HW_DATA || {})[c] = d; });
    });
  }
  function loadChars(chars) {
    return Promise.all(chars.map(function (c) {
      if (has(c)) return;
      return fromNote(c).catch(function () { return fromWeb(c); })
        .catch(function () { throw new Error(c); });
    }));
  }
  function has(c) { return !!(window.HW_DATA && window.HW_DATA[c]); }
  function data(c, done) { done(window.HW_DATA[c]); }
  function hanziOf(el) { return Array.from(el.textContent).filter(function (c) { return /\p{Script=Han}/u.test(c); }); }
  function css(el, name) { return getComputedStyle(el).getPropertyValue(name).trim(); }
  var store = {
    set: function (v) { window.__hwResult = v; try { sessionStorage.setItem('hwResult', JSON.stringify(v)); } catch (e) {} },
    get: function () {
      if (window.__hwResult) return window.__hwResult;
      try { return JSON.parse(sessionStorage.getItem('hwResult')); } catch (e) { return null; }
    }
  };
  var root = document.getElementById('hw');
  var $ = function (s) { return root.querySelector(s); };
  var pad = $('.pad'), status = $('.status'), slots = $('.slots');
  var chars = hanziOf($('.word'));
  var run = 0, writer, stroke, revealed, misses, i;
  store.set(null);

  // ---------- settings panel ----------
  var LENIENCY = { strict: 0.7, normal: 1.0, relaxed: 1.5, loose: 2.2 };
  var prefs = (function () {
    var p = {}, saved = window.__hwPrefs;
    if (!saved) try { saved = JSON.parse(localStorage.getItem('hwPrefs')); } catch (e) {}
    for (var k in DEFAULTS) p[k] = saved && saved[k] != null ? String(saved[k]) : DEFAULTS[k];
    if (!LENIENCY[p.shape]) p.shape = DEFAULTS.shape;
    return p;
  })();
  function savePrefs() {
    window.__hwPrefs = prefs;
    try { localStorage.setItem('hwPrefs', JSON.stringify(prefs)); } catch (e) {}
  }
  function paint() {
    root.querySelectorAll('.seg').forEach(function (seg) {
      seg.querySelectorAll('button').forEach(function (b) {
        b.classList.toggle('on', prefs[seg.dataset.key] === b.dataset.v);
      });
    });
  }
  root.querySelectorAll('.seg button').forEach(function (b) {
    b.onclick = function () {
      var key = b.parentNode.dataset.key;
      if (prefs[key] === b.dataset.v) return;
      prefs[key] = b.dataset.v; savePrefs(); paint();
      if (writer && !root.classList.contains('done')) start();
    };
  });
  $('.gear').onclick = function () {
    var panel = $('.settings'); panel.hidden = !panel.hidden;
    $('.gear').setAttribute('aria-expanded', String(!panel.hidden));
  };
  paint();

  function alive(id) { return id === run && document.body.contains(root); }
  function reveal() { revealed[i + ':' + stroke] = 1; }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }

  function start() {
    run++; i = -1; misses = 0; revealed = {};
    store.set(null);
    root.classList.remove('done');
    slots.innerHTML = '';
    chars.forEach(function () {
      var s = document.createElement('span'); s.className = 'slot'; slots.appendChild(s);
    });
    next(run);
  }

  function next(id) {
    if (!alive(id)) return;
    if (i >= 0) { slots.children[i].textContent = chars[i]; slots.children[i].classList.remove('now'); }
    i++; stroke = 0;
    if (i >= chars.length) return finish();
    slots.children[i].classList.add('now');
    pad.innerHTML = '';
    if (!has(chars[i])) { status.textContent = 'No stroke data for this character, skipping'; return setTimeout(function () { next(id); }, 1200); }
    status.textContent = 'Write character ' + (i + 1) + ' of ' + chars.length;
    var size = Math.max(180, Math.min(window.innerWidth - 40, window.innerHeight * 0.5, 320));
    pad.style.width = pad.style.height = size + 'px';
    writer = HanziWriter.create(pad, chars[i], {
      width: size, height: size, padding: size * 0.06,
      showCharacter: false, showOutline: false,
      strokeColor: css(root, '--ink'), drawingColor: css(root, '--ink'),
      highlightColor: css(root, '--accent'), strokeHighlightSpeed: 0.6, drawingWidth: size / 22,
      charDataLoader: data
    });
    writer.quiz({
      leniency: LENIENCY[prefs.shape], showHintAfterMisses: HINT_AFTER_MISSES,
      acceptBackwardsStrokes: prefs.backwards === '1',
      markStrokeCorrectAfterMisses: +prefs.autoAccept || false,
      onMistake: function (d) {
        if (!alive(id)) return;
        misses++; stroke = d.strokeNum;
        if (HINT_AFTER_MISSES && d.mistakesOnStroke >= HINT_AFTER_MISSES) reveal();
      },
      onCorrectStroke: function (d) {
        if (!alive(id)) return;
        stroke = d.strokeNum;
        if (+prefs.autoAccept && d.mistakesOnStroke >= +prefs.autoAccept) reveal();
        stroke = d.strokeNum + 1;
      },
      onComplete: function () { setTimeout(function () { next(id); }, 700); }
    });
  }

  function finish() {
    var r = { word: chars.join(''), misses: misses, revealed: Object.keys(revealed).length };
    store.set(r);
    root.classList.add('done');
    var m = misses === 1 ? '1 miss' : misses + ' misses';
    status.textContent = r.revealed ? plural(r.revealed, 'stroke') + ' revealed, ' + m
      : misses ? 'Done from memory, ' + m : 'Perfect';
  }

  $('.redo').onclick = start;
  $('.hint').onclick = function () {
    if (!writer || i >= chars.length || !has(chars[i])) return;
    reveal(); writer.highlightStroke(stroke);
  };

  if (!chars.length) { status.textContent = 'The Hanzi field has no Chinese characters'; return; }
  status.textContent = 'Loading\u2026';
  loadChars(chars).then(start).catch(function (e) { status.textContent = 'No stroke data for ' + e.message + '. Go online, then reopen this card.'; });
})();
