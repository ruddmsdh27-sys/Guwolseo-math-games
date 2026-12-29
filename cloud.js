/* =========================================================
   구월서 수학게임 — 실시간 전체 랭킹 클라우드 동기화 (v11)
   ---------------------------------------------------------
   · Supabase REST API만 사용한다(외부 SDK/CDN 없음, fetch만 사용).
   · 아래 SUPABASE_ANON_KEY 가 비어 있으면 enabled = false 로
     로컬 모드(이 기기 친구 순위)로 조용히 동작한다. 콘솔 에러 0.
   · 키를 채우고 배포하기만 하면 1초 만에 실시간 전체 랭킹이 켜진다.
   · 저장소: localStorage
       gs_sync_queue : 오프라인/실패 때 다시 보낼 학생 이름 목록(JSON 배열)
   · 게임 기록 키(addsub_<이름>_coins, yorisu_<이름>_clears,
     mul_<이름>_built, room_<이름>_equipped 등)를 그대로 읽어
     public.game_scores (supabase_ranking.sql) 컬럼과 1:1로 맞춘다.
   · cloud.js 를 불러오기만 해도 localStorage.setItem 을 안전하게
     감시해(1.5초 디바운스) 모든 게임의 점수 저장이 자동 동기화된다.
   ========================================================= */
(function () {
  'use strict';

  /* ===== Supabase 설정 ===== */
  var SUPABASE_URL = 'https://bfghwfekjwxfhlohowii.supabase.co';
  var SUPABASE_ANON_KEY = 'sb_publishable_MJxCRoWEFKdIZeHT5f9W_w_ZYknoNnc';
  /* ========================= */

  var TABLE = 'game_scores';
  var QUEUE_KEY = 'gs_sync_queue';
  var LS_STUDENT = 'gs_student';
  var GUEST = '게스트';
  var DEBOUNCE_MS = 1500;
  var MAX_NAME = 20;

  /* ---------- 작은 도우미 ---------- */
  function isEnabled() {
    return !!(String(SUPABASE_URL || '').trim() && String(SUPABASE_ANON_KEY || '').trim());
  }

  function cleanName(name) {
    var n = String(name == null ? '' : name);
    if (window.GS && typeof window.GS.sanitize === 'function') {
      n = window.GS.sanitize(n);
    } else {
      n = n.replace(/[^0-9A-Za-z가-힣ㄱ-ㅎㅏ-ㅣ]/g, '').slice(0, 10);
    }
    return n.slice(0, MAX_NAME);
  }

  function clampInt(v, min, max) {
    var n = parseInt(v, 10);
    if (isNaN(n) || n < min) n = min;
    if (n > max) n = max;
    return n;
  }

  function num(key) {
    try {
      var v = window.localStorage.getItem(key);
      if (v === null || v === '') return 0;
      var n = parseInt(v, 10);
      return isNaN(n) || n < 0 ? 0 : n;
    } catch (e) { return 0; }
  }

  function readJSON(key) {
    try {
      var v = window.localStorage.getItem(key);
      return v ? JSON.parse(v) : null;
    } catch (e) { return null; }
  }

  function mulBuiltCount(name) {
    var raw = readJSON('mul_' + name + '_built');
    var count = 0;
    if (Object.prototype.toString.call(raw) === '[object Array]') {
      for (var z = 1; z <= 5; z++) {
        var hit = false;
        for (var i = 0; i < raw.length; i++) {
          if (parseInt(raw[i], 10) === z) { hit = true; break; }
        }
        if (hit) count++;
        else break;
      }
    }
    return count;
  }

  /* ---------- 1. 이 기기의 기록을 game_scores 컬럼 모양으로 모은다 ---------- */
  function collectLocalScore(name) {
    var n = cleanName(name);
    if (!n) n = GUEST;

    var addC = num('addsub_' + n + '_coins');
    var addBest = 0;
    for (var i = 1; i <= 4; i++) addBest = Math.max(addBest, num('addsub_' + n + '_best_' + i));

    var guC = num('gugudan_' + n + '_coins');
    var guBest = num('gugudan_' + n + '_best_all');

    var yoC = num('yorisu_' + n + '_coins');
    var yoClears = num('yorisu_' + n + '_clears');

    var diC = num('div_' + n + '_coins');
    var diBestStage = clampInt(num('div_' + n + '_best_stage'), 0, 5);
    var diClears = num('div_' + n + '_clears');

    var muC = num('mul_' + n + '_coins');
    var muStars = clampInt(num('mul_' + n + '_stars'), 0, 15);
    var muBuilt = clampInt(mulBuiltCount(n), 0, 5);

    var geC = num('geo_' + n + '_coins');
    var geBest = 0;
    for (var g = 1; g <= 3; g++) geBest = Math.max(geBest, num('geo_' + n + '_best_' + g));

    var pet = '';
    var eq = readJSON('room_' + n + '_equipped');
    if (eq && typeof eq === 'object' && typeof eq.pet === 'string' && /^pet_[a-z0-9_]+$/.test(eq.pet)) {
      pet = eq.pet;
    }

    var total = clampInt(addC + guC + yoC + diC + muC + geC, 0, 1000000);
    var BIG = 100000000;

    /* supabase_ranking.sql 의 public.game_scores 컬럼 순서와 똑같이 만든다. */
    return {
      student_name: n,
      total_coins: total,
      addsub_coins: clampInt(addC, 0, BIG),
      addsub_best: clampInt(addBest, 0, BIG),
      gugudan_coins: clampInt(guC, 0, BIG),
      gugudan_best: clampInt(guBest, 0, BIG),
      racing_coins: clampInt(yoC, 0, BIG),
      racing_clears: clampInt(yoClears, 0, BIG),
      div_coins: clampInt(diC, 0, BIG),
      div_best_stage: diBestStage,
      div_clears: clampInt(diClears, 0, BIG),
      mul_coins: clampInt(muC, 0, BIG),
      mul_stars: muStars,
      mul_built: muBuilt,
      geo_coins: clampInt(geC, 0, BIG),
      geo_best: clampInt(geBest, 0, BIG),
      pet_icon: pet
    };
  }

  /* ---------- 2. 다시 보낼 대기열 (gs_sync_queue) ---------- */
  function readQueue() {
    var raw = readJSON(QUEUE_KEY);
    var out = [];
    if (Object.prototype.toString.call(raw) === '[object Array]') {
      raw.forEach(function (v) {
        var n = cleanName(v);
        if (n && n !== GUEST && out.indexOf(n) < 0) out.push(n);
      });
    }
    return out;
  }

  function writeQueue(list) {
    try { window.localStorage.setItem(QUEUE_KEY, JSON.stringify(list)); } catch (e) {}
  }

  function enqueue(name) {
    var n = cleanName(name);
    if (!n || n === GUEST) return;
    var list = readQueue();
    if (list.indexOf(n) < 0) {
      list.push(n);
      writeQueue(list);
    }
  }

  function dequeue(name) {
    var n = cleanName(name);
    var list = readQueue();
    var idx = list.indexOf(n);
    if (idx >= 0) {
      list.splice(idx, 1);
      writeQueue(list);
    }
  }

  /* ---------- 3. 점수 올리기(upsert) ---------- */
  function syncScore(name) {
    var n = cleanName(name);
    if (!n || n === GUEST) return Promise.resolve({ ok: false, skipped: 'guest' });
    if (!isEnabled()) return Promise.resolve({ ok: false, skipped: 'disabled' });

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      enqueue(n);
      return Promise.resolve({ ok: false, queued: true, offline: true });
    }

    var payload = collectLocalScore(n);
    payload.updated_at = new Date().toISOString();

    var url = SUPABASE_URL + '/rest/v1/' + TABLE + '?on_conflict=student_name';
    return fetch(url, {
      method: 'POST',
      headers: {
        'apikey': SUPABASE_ANON_KEY,
        'Authorization': 'Bearer ' + SUPABASE_ANON_KEY,
        'Content-Type': 'application/json',
        'Prefer': 'resolution=merge-duplicates,return=minimal'
      },
      body: JSON.stringify(payload)
    }).then(function (res) {
      if (!res || !res.ok) throw new Error('HTTP ' + (res ? res.status : '?'));
      dequeue(n);
      return { ok: true };
    }).catch(function (err) {
      enqueue(n);
      return { ok: false, queued: true, error: String((err && err.message) || err) };
    });
  }

  /* ---------- 4. 전체 순위 읽기 ---------- */
  function fetchRanking() {
    if (!isEnabled()) return Promise.resolve(null);
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return Promise.resolve(null);

    var url = SUPABASE_URL + '/rest/v1/' + TABLE +
      '?select=*&order=total_coins.desc&limit=100';
    return fetch(url, {
      method: 'GET',
      headers: {
        'apikey': SUPABASE_ANON_KEY,
        'Authorization': 'Bearer ' + SUPABASE_ANON_KEY,
        'Accept': 'application/json'
      }
    }).then(function (res) {
      if (!res || !res.ok) throw new Error('HTTP ' + (res ? res.status : '?'));
      return res.json();
    }).then(function (rows) {
      return Object.prototype.toString.call(rows) === '[object Array]' ? rows : [];
    }).catch(function () {
      return null;
    });
  }

  /* ---------- 5. 이 기기의 모든 친구 올리기 ---------- */
  function allLocalStudents() {
    var out = [];
    function add(v) {
      var n = cleanName(v);
      if (n && n !== GUEST && out.indexOf(n) < 0) out.push(n);
    }
    try {
      if (window.GS && typeof window.GS.getStudents === 'function') {
        window.GS.getStudents().forEach(add);
      } else {
        var raw = JSON.parse(window.localStorage.getItem('gs_students') || '[]');
        if (Object.prototype.toString.call(raw) === '[object Array]') raw.forEach(add);
      }
    } catch (e) {}
    try { add(window.localStorage.getItem(LS_STUDENT)); } catch (e) {}
    return out;
  }

  function syncAllLocal() {
    if (!isEnabled()) return Promise.resolve([]);
    var names = allLocalStudents();
    var chain = Promise.resolve();
    var results = [];
    names.forEach(function (n) {
      chain = chain.then(function () {
        return syncScore(n).then(function (r) { results.push(r); });
      });
    });
    return chain.then(function () { return results; });
  }

  /* ---------- 6. 대기열 다시 보내기 ---------- */
  var flushing = false;
  function flushQueue() {
    if (!isEnabled()) return Promise.resolve(readQueue());
    var list = readQueue();
    if (!list.length) return Promise.resolve([]);
    if (flushing) return Promise.resolve(list);
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return Promise.resolve(list);
    flushing = true;
    var chain = Promise.resolve();
    list.forEach(function (n) {
      chain = chain.then(function () { return syncScore(n); });
    });
    return chain.then(function () {
      flushing = false;
      return readQueue();
    }, function () {
      flushing = false;
      return readQueue();
    });
  }

  /* ---------- 7. 자동 동기화 훅 ----------
     게임 HTML에는 <script src="../cloud.js"></script> 한 줄만 추가하면
     localStorage.setItem 기록을 감시해 1.5초 뒤 자동으로 올린다. */
  var timers = {};
  var RECORD_RE = /^(addsub|gugudan|yorisu|geo|div|mul|room)_([^_]+)_(.+)$/;
  var SCORE_SUFFIX_RE = /^(coins|clears|best_.*|stars|stars_[0-9]+|built)$/;

  function scheduleSync(name) {
    var n = cleanName(name);
    if (!n || n === GUEST || !isEnabled()) return;
    if (timers[n]) clearTimeout(timers[n]);
    timers[n] = setTimeout(function () {
      delete timers[n];
      syncScore(n);
    }, DEBOUNCE_MS);
  }

  function notifyChange(name) {
    scheduleSync(name);
  }

  function flushPendingTimers() {
    var names = Object.keys(timers);
    for (var i = 0; i < names.length; i++) {
      clearTimeout(timers[names[i]]);
      delete timers[names[i]];
      syncScore(names[i]);
    }
  }

  function handleKeyWrite(key) {
    if (!isEnabled()) return;
    if (key === LS_STUDENT) {
      var cur = '';
      try { cur = window.localStorage.getItem(LS_STUDENT) || ''; } catch (e) {}
      scheduleSync(cur);
      return;
    }
    var m = RECORD_RE.exec(key);
    if (!m) return;
    var game = m[1];
    var name = m[2];
    var suffix = m[3];
    if (name === GUEST) return;
    if (game === 'room') {
      if (suffix === 'equipped') scheduleSync(name);
      return;
    }
    if (!SCORE_SUFFIX_RE.test(suffix)) return;
    scheduleSync(name);
  }

  function installStorageHook() {
    try {
      if (!window.Storage || !window.Storage.prototype) return;
      if (window.Storage.prototype.__gsCloudHooked) return;
      var origSet = window.Storage.prototype.setItem;
      if (typeof origSet !== 'function') return;
      window.Storage.prototype.setItem = function (key, value) {
        var res = origSet.apply(this, arguments);
        try {
          if (this === window.localStorage) handleKeyWrite(String(key));
        } catch (e) {}
        return res;
      };
      window.Storage.prototype.__gsCloudHooked = true;
    } catch (e) {}
  }

  function currentStudent() {
    try {
      if (window.GS && typeof window.GS.resolveStudent === 'function') return window.GS.resolveStudent();
      return window.localStorage.getItem(LS_STUDENT) || '';
    } catch (e) { return ''; }
  }

  function installLifecycleHooks() {
    try {
      if (typeof window.addEventListener !== 'function') return;
      window.addEventListener('online', function () {
        if (!isEnabled()) return;
        flushPendingTimers();
        flushQueue().then(function () { scheduleSync(currentStudent()); });
      });
      window.addEventListener('pagehide', function () {
        if (!isEnabled()) return;
        flushPendingTimers();
        flushQueue();
      });
      document.addEventListener('visibilitychange', function () {
        if (document.hidden || !isEnabled()) return;
        flushPendingTimers();
        flushQueue().then(function () { scheduleSync(currentStudent()); });
      });
      window.addEventListener('load', function () {
        if (!isEnabled()) return;
        flushQueue();
      });
    } catch (e) {}
  }

  installStorageHook();
  installLifecycleHooks();

  /* ---------- 공개 API ---------- */
  window.GSCloud = {
    isEnabled: isEnabled,
    collectLocalScore: collectLocalScore,
    syncScore: syncScore,
    fetchRanking: fetchRanking,
    syncAllLocal: syncAllLocal,
    flushQueue: flushQueue,
    notifyChange: notifyChange,
    getQueue: readQueue,
    _url: function () { return SUPABASE_URL; }
  };
})();
