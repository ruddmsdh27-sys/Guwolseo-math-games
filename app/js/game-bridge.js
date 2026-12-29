/* =========================================================
   구월서 공부방 — 게임 ↔ 통합 앱 연결 다리 (game-bridge.js)
   ---------------------------------------------------------
   · 구구단 계단 / 블록 레이싱 / 팡팡 덧셈·뺄셈 안에서 실행된다.
   · 게임이 기록을 저장할 때(store.set → GWGameBridge.changed)마다
     이 학생의 기록 스냅샷을 만들어 부모 창(통합 앱)으로 보낸다.
   · 통합 앱 안(iframe)에서 열렸을 때만 부모 창과 이야기하고,
     단독으로 열면 기존처럼 이 기기의 localStorage에만 저장된다.
   ========================================================= */
(function () {
  'use strict';

  var path = String(location.pathname || '');
  var GAME = '';
  if (path.indexOf('/gugudan/') >= 0) GAME = 'gugudan';
  else if (path.indexOf('/racing/') >= 0) GAME = 'racing';
  else if (path.indexOf('/addsub/') >= 0) GAME = 'addsub';
  if (!GAME) return;

  var STUDENT = '게스트';
  try {
    if (window.GS && window.GS.resolveStudent) STUDENT = window.GS.resolveStudent() || '게스트';
  } catch (e) {}

  var EMBEDDED = false;
  try {
    EMBEDDED = !!(window.parent && window.parent !== window && window.parent.GWGameHost);
  } catch (e) {
    EMBEDDED = true; /* 다른 출처 안에 들어 있으면 통신은 못 해도 숨김 처리는 한다 */
  }

  var KEY_PREFIX = GAME === 'gugudan' ? 'gugudan_' : (GAME === 'racing' ? 'yorisu_' : 'addsub_');
  var GUGUDAN_MODES = ['counting', 'mul25', 'mul34', 'mul67', 'mul89', 'mulAll',
    'dan2', 'dan3', 'dan4', 'dan5', 'dan6', 'dan7', 'dan8', 'dan9'];

  function readNum(prefix, key) {
    try {
      var v = parseInt(window.localStorage.getItem(prefix + key), 10);
      return (isFinite(v) && v > 0) ? Math.floor(v) : 0;
    } catch (e) { return 0; }
  }

  function readJson(prefix, key, fallback) {
    try {
      var raw = window.localStorage.getItem(prefix + key);
      if (raw === null || raw === undefined || raw === '') return fallback;
      var parsed = JSON.parse(raw);
      return parsed === null || parsed === undefined ? fallback : parsed;
    } catch (e) { return fallback; }
  }

  function snapshot() {
    var prefix = KEY_PREFIX + STUDENT + '_';
    if (GAME === 'gugudan') {
      var best = {};
      GUGUDAN_MODES.forEach(function (m) {
        var v = readNum(prefix, 'best_' + m);
        if (v > 0) best[m] = v;
      });
      var owned = readJson(prefix, 'owned_chars', ['cat']);
      if (!Array.isArray(owned) || !owned.length) owned = ['cat'];
      owned = owned.filter(function (x) { return typeof x === 'string' && x.length <= 24; }).slice(0, 24);
      if (owned.indexOf('cat') < 0) owned.unshift('cat');
      var ch = window.localStorage.getItem(prefix + 'char') || 'cat';
      if (owned.indexOf(ch) < 0) ch = 'cat';
      return {
        coins: readNum(prefix, 'coins'),
        best_stairs: readNum(prefix, 'best_all'),
        best_by_mode: best,
        owned_chars: owned,
        current_char: ch
      };
    }
    if (GAME === 'racing') {
      var stars = [], clears = [];
      for (var i = 1; i <= 12; i++) {
        stars.push(Math.min(3, readNum(prefix, 'stars_' + i)));
        clears.push(readNum(prefix, 'clears_' + i));
      }
      var items = readJson(prefix, 'owned_items', []);
      if (!Array.isArray(items)) items = [];
      items = items.filter(function (x) { return typeof x === 'string' && x.length <= 30; }).slice(0, 80);
      var eq = readJson(prefix, 'equipped', {});
      if (!eq || typeof eq !== 'object' || Array.isArray(eq)) eq = {};
      return {
        coins: readNum(prefix, 'coins'),
        clears: readNum(prefix, 'clears'),
        stars: stars,
        clears_by_stage: clears,
        owned_items: items,
        equipped: eq
      };
    }
    /* addsub — 팡팡 덧셈·뺄셈: 단계별 최고 점수 lv1~lv4 */
    var bestAdd = {};
    for (var lv = 1; lv <= 4; lv++) {
      var bv = readNum(prefix, 'best_' + lv);
      if (bv > 0) bestAdd['lv' + lv] = bv;
    }
    return { coins: readNum(prefix, 'coins'), best_by_mode: bestAdd };
  }

  var timer = null;

  function post(payload) {
    if (!EMBEDDED) return;
    try { window.parent.postMessage(payload, location.origin); } catch (e) {}
  }

  function send() {
    timer = null;
    post({
      source: 'guwolseo-game',
      type: 'progress',
      game: GAME,
      student: STUDENT,
      progress: snapshot()
    });
  }

  window.GWGameBridge = {
    game: GAME,
    student: STUDENT,
    embedded: EMBEDDED,
    snapshot: snapshot,
    /* 게임의 store.set 이 저장할 때마다 부른다 — 0.5초 모아서 한 번만 보낸다 */
    changed: function (key) {
      if (!key || String(key).indexOf(KEY_PREFIX) !== 0) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(send, 500);
    },
    flushNow: function () {
      if (timer) { clearTimeout(timer); timer = null; send(); }
    }
  };

  if (EMBEDDED) {
    try { document.documentElement.classList.add('gw-embedded'); } catch (e) {}
    try {
      var st = document.createElement('style');
      st.textContent = '.student-bar{display:none !important;}';
      document.head.appendChild(st);
    } catch (e) {}

    /* 게임 안의 🏠 버튼: 통합 앱 안에서는 페이지를 옮기지 않고 오버레이만 닫는다 */
    document.addEventListener('click', function (e) {
      var t = e.target;
      var a = t && t.closest ? t.closest('#portalLink') : null;
      if (!a) return;
      e.preventDefault();
      post({ source: 'guwolseo-game', type: 'exit' });
    }, true);

    post({ source: 'guwolseo-game', type: 'ready', game: GAME, student: STUDENT });
  }
})();
