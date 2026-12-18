
(function () {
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
  var anim = root.querySelector('.anim'), status = root.querySelector('.status');
  var chars = hanziOf(root.querySelector('.word'));
  var r = store.get();
  if (!r || r.word !== chars.join('')) status.textContent = 'Not finished: rate it Again';
  else if (r.revealed) status.textContent = 'You needed help: rate it Again';
  else status.textContent = r.misses ? 'From memory, with some misses: Hard or Good' : 'Perfect: Good or Easy';

  loadChars(chars).then(function () {
    var size = Math.max(84, Math.min(150, (window.innerWidth - 40) / Math.min(chars.length, 4) - 10));
    var writers = chars.filter(has).map(function (c) {
      var item = document.createElement('div'), box = document.createElement('div'), cap = document.createElement('div');
      var rad = (window.HW_RAD || {})[c];
      item.className = 'item'; cap.className = 'rad'; item.style.width = size + 2 + 'px';
      if (rad) {
        cap.innerHTML = '<b></b> <span></span><br><i></i>';
        cap.children[0].textContent = rad[0];
        cap.children[1].textContent = rad[1];
        cap.lastChild.textContent = rad[0] === c ? rad[2] + ' (itself a radical)' : rad[2];
      }
      item.appendChild(box); item.appendChild(cap);
      box.className = 'cell tappable'; box.style.width = box.style.height = size + 'px';
      anim.appendChild(item);
      var w = HanziWriter.create(box, c, {
        width: size, height: size, padding: size * 0.06, showCharacter: false, showOutline: true,
        strokeColor: css(root, '--ink'), radicalColor: css(root, '--accent'), outlineColor: css(root, '--faint'),
        strokeAnimationSpeed: 1.5, delayBetweenStrokes: 150, charDataLoader: data
      });
      box.onclick = function () { w.animateCharacter(); };
      return w;
    });
    (function play(k) {
      if (k < writers.length && document.body.contains(root))
        writers[k].animateCharacter({ onComplete: function () { play(k + 1); } });
    })(0);
  }).catch(function (e) {
    anim.textContent = 'No stroke data for ' + e.message + '. Go online to see strokes and radicals.';
  });
})();
