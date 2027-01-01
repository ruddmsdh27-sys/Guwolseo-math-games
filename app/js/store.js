/* =========================================================
   구월서 공부방 — 데이터 저장소 (store.js)
   ---------------------------------------------------------
   config.js 에 Supabase 주소·anon key 가 있으면 '클라우드 모드',
   비어 있으면 '데모 모드'(localStorage + 체험용 학생 3명)로 동작한다.
   두 모드 모두 같은 약속(함수 이름·반환 모양)을 쓴다.

   · 교사(원장님): 로그인 / 학생·출결·성적·월간한마디 CRUD
   · 학부모·학생: get_parent_dashboard · get_game_progress · save_game_progress
     → 클라우드 모드에서는 반드시 SECURITY DEFINER RPC 만 부른다.
   ========================================================= */
(function () {
  'use strict';

  var CFG = window.GUWOLSEO_CONFIG || {};
  var SUPABASE_URL = String(CFG.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  var SUPABASE_ANON_KEY = String(CFG.SUPABASE_ANON_KEY || '').trim();
  var IS_CLOUD = !!(SUPABASE_URL && SUPABASE_ANON_KEY);

  var DEMO_KEY = 'gw_demo_db_v1';
  var SESSION_KEY = 'gw_cloud_session_v1';
  var DEMO_TEACHER_KEY = 'gw_demo_teacher_v1';

  var CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var GUGUDAN_MODES = ['counting', 'mul25', 'mul34', 'mul67', 'mul89', 'mulAll',
    'dan2', 'dan3', 'dan4', 'dan5', 'dan6', 'dan7', 'dan8', 'dan9'];
  var CHAR_IDS = ['cat', 'rabbit', 'dog', 'robot', 'dino', 'capybara', 'quokka', 'panda', 'shark', 'slime', 'unicorn', 'astronaut'];
  var RACING_ITEMS = ['body_blue', 'body_pink', 'body_mint', 'body_orange', 'body_purple', 'body_gold',
    'sp_none', 'sp_wing', 'sp_double', 'wh_std', 'wh_gold', 'an_none', 'an_star', 'cr_none', 'cr_crown'];
  var ADDSUB_KEYS = ['lv1', 'lv2', 'lv3', 'lv4'];

  /* ---------------------------------------------------- 공용 도구 */
  function nowIso() { return new Date().toISOString(); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function todayStr() { return ymd(new Date()); }
  function monthStr(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1); }

  function uid() {
    try {
      if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
    } catch (e) {}
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  function randInt(n) {
    try {
      var arr = new Uint32Array(1);
      window.crypto.getRandomValues(arr);
      return arr[0] % n;
    } catch (e) { return Math.floor(Math.random() * n); }
  }

  function randomCode(len) {
    len = len || 6;
    var out = '';
    for (var i = 0; i < len; i++) out += CODE_ALPHABET.charAt(randInt(CODE_ALPHABET.length));
    return out;
  }

  function randomUniqueCode(used) {
    for (var i = 0; i < 60; i++) {
      var c = randomCode(6);
      if (!used || used.indexOf(c) < 0) return c;
    }
    return randomCode(6) + randInt(10);
  }

  function normName(s) { return String(s == null ? '' : s).trim().toLowerCase().replace(/\s+/g, ' '); }
  function normCode(s) { return String(s == null ? '' : s).replace(/\s+/g, '').toUpperCase(); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function clampInt(v, lo, hi, dflt) {
    var n = Number(v);
    if (!isFinite(n)) n = dflt || 0;
    n = Math.floor(n);
    if (n < lo) n = lo;
    if (n > hi) n = hi;
    return n;
  }

  /* 연속된 12칸(0~3 또는 0~∞) 배열을 항목별 max 로 합친다 */
  function mergeNumArray(oldArr, newArr, maxEach) {
    var out = [];
    for (var i = 0; i < 12; i++) {
      var a = (Array.isArray(oldArr) && isFinite(Number(oldArr[i]))) ? Number(oldArr[i]) : 0;
      var b = (Array.isArray(newArr) && isFinite(Number(newArr[i]))) ? Number(newArr[i]) : 0;
      var v = Math.max(a, b);
      if (v < 0) v = 0;
      if (maxEach && v > maxEach) v = maxEach;
      out.push(Math.floor(v));
    }
    return out;
  }

  /* 게임 기록 행(row) 하나를 기존 값과 서버(save_game_progress)와 같은 규칙으로 합친다 */
  function mergeGameRow(existing, game, raw) {
    raw = (raw && typeof raw === 'object') ? raw : {};
    var old = existing || null;
    var row = {
      game: game,
      coins: clampInt(raw.coins, 0, 10000000, 0),
      best_stairs: old ? clampInt(old.best_stairs, 0, 100000, 0) : 0,
      best_by_mode: old && old.best_by_mode ? clone(old.best_by_mode) : {},
      owned_chars: old && Array.isArray(old.owned_chars) ? old.owned_chars.slice() : ['cat'],
      current_char: old ? (old.current_char || 'cat') : 'cat',
      clears: old ? clampInt(old.clears, 0, 1000000, 0) : 0,
      stars: old && Array.isArray(old.stars) ? mergeNumArray(old.stars, [], 3) : mergeNumArray([], [], 3),
      clears_by_stage: old && Array.isArray(old.clears_by_stage) ? mergeNumArray(old.clears_by_stage, [], 0) : mergeNumArray([], [], 0),
      owned_items: old && Array.isArray(old.owned_items) ? old.owned_items.slice() : [],
      equipped: old && old.equipped && typeof old.equipped === 'object' ? clone(old.equipped) : {},
      updated_at: nowIso()
    };

    if (game === 'gugudan') {
      row.best_stairs = Math.max(row.best_stairs, clampInt(raw.best_stairs, 0, 100000, 0));
      if (raw.best_by_mode && typeof raw.best_by_mode === 'object') {
        GUGUDAN_MODES.forEach(function (m) {
          if (raw.best_by_mode[m] != null) {
            var v = clampInt(raw.best_by_mode[m], 0, 100000, 0);
            row.best_by_mode[m] = Math.max(clampInt(row.best_by_mode[m] || 0, 0, 100000, 0), v);
          }
        });
      }
      if (Array.isArray(raw.owned_chars)) {
        raw.owned_chars.forEach(function (c) {
          if (CHAR_IDS.indexOf(c) >= 0 && row.owned_chars.indexOf(c) < 0) row.owned_chars.push(c);
        });
      }
      if (row.owned_chars.indexOf('cat') < 0) row.owned_chars.unshift('cat');
      var ch = raw.current_char;
      if (CHAR_IDS.indexOf(ch) >= 0 && row.owned_chars.indexOf(ch) >= 0) row.current_char = ch;
      else if (row.owned_chars.indexOf(row.current_char) < 0) row.current_char = 'cat';
    } else if (game === 'racing') {
      row.clears = Math.max(row.clears, clampInt(raw.clears, 0, 1000000, 0));
      row.stars = mergeNumArray(old ? old.stars : [], raw.stars, 3);
      row.clears_by_stage = mergeNumArray(old ? old.clears_by_stage : [], raw.clears_by_stage, 0);
      if (Array.isArray(raw.owned_items)) {
        raw.owned_items.forEach(function (it) {
          if (RACING_ITEMS.indexOf(it) >= 0 && row.owned_items.indexOf(it) < 0) row.owned_items.push(it);
        });
      }
      if (raw.equipped && typeof raw.equipped === 'object') {
        ['body', 'spoiler', 'wheels', 'antenna', 'crown'].forEach(function (k) {
          var v = raw.equipped[k];
          if (typeof v === 'string' && RACING_ITEMS.indexOf(v) >= 0) row.equipped[k] = v;
        });
      }
    } else if (game === 'addsub') {
      ADDSUB_KEYS.forEach(function (k) {
        var cur = clampInt(row.best_by_mode[k] || 0, 0, 10000, 0);
        var inc = (raw.best_by_mode && raw.best_by_mode[k] != null) ? clampInt(raw.best_by_mode[k], 0, 10000, 0) : 0;
        row.best_by_mode[k] = Math.max(cur, inc);
      });
    }
    return row;
  }

  /* ---------------------------------------------------- 데모 DB (체험용) */
  function buildDemoSeed() {
    var db = { version: 1, students: [], attendance: [], scores: [], monthly_reports: [], game_progress: [] };
    var created = '2026-11-02T09:00:00.000Z';
    db.students = [
      { id: 'demo-stu-haneul', name: '김하늘', school: '구월초등학교', grade: '4학년', memo: '분수 계산을 좋아해요. 숙제를 늘 성실하게 해 와요.', phone: '', code: 'H7K2MP', createdAt: created, updatedAt: created },
      { id: 'demo-stu-minjun', name: '박민준', school: '간석초등학교', grade: '5학년', memo: '받아올림 실수를 줄이는 연습 중이에요.', phone: '', code: 'Q4W9RT', createdAt: created, updatedAt: created },
      { id: 'demo-stu-seojun', name: '이서준', school: '남동초등학교', grade: '2학년', memo: '', phone: '', code: 'X6N3VB', createdAt: created, updatedAt: created }
    ];

    /* 2026년 12월 평일 수업일 (12/1 화 ~ 12/28 월, 오늘 12/29 는 선생님이 아직 안 찍은 상태) */
    var classDays = [];
    for (var d = 1; d <= 28; d++) {
      var dt = new Date(2026, 11, d);
      var wd = dt.getDay();
      if (d === 28 || (wd >= 1 && wd <= 5)) classDays.push('2026-12-' + pad2(d));
    }
    var overrides = {
      'demo-stu-haneul': { '2026-12-09': ['late', '학원 버스가 늦어졌어요'], '2026-12-16': ['absent', '독감으로 결석'], '2026-12-18': ['makeup', '12/16 보강 수업'] },
      'demo-stu-minjun': { '2026-12-03': ['absent', '가족 행사'], '2026-12-10': ['late', '10분 지각'], '2026-12-17': ['makeup', '12/3 보강'] },
      'demo-stu-seojun': { '2026-12-22': ['late', ''], '2026-12-24': ['makeup', '보강 수업'] }
    };
    db.students.forEach(function (s) {
      classDays.forEach(function (day) {
        var ov = overrides[s.id] && overrides[s.id][day];
        db.attendance.push({
          id: 'demo-att-' + s.id + '-' + day,
          studentId: s.id,
          date: day,
          status: ov ? ov[0] : 'present',
          note: ov ? ov[1] : ''
        });
      });
    });

    db.scores = [
      { id: 'demo-sc-1', studentId: 'demo-stu-haneul', date: '2026-11-21', title: '약수와 배수', score: '90점', comment: '개념을 잘 이해하고 있어요.' },
      { id: 'demo-sc-2', studentId: 'demo-stu-haneul', date: '2026-12-05', title: '분수 덧셈과 뺄셈', score: '92점', comment: '통분을 정확하게 하고, 계산 과정을 꼼꼼히 적었어요.' },
      { id: 'demo-sc-3', studentId: 'demo-stu-haneul', date: '2026-12-12', title: '소수와 분수의 관계', score: '88점', comment: '문제를 끝까지 읽는 습관이 좋아요.' },
      { id: 'demo-sc-4', studentId: 'demo-stu-haneul', date: '2026-12-19', title: '분수 곱셈 기초', score: 'A', comment: '서술형 문제를 스스로 풀어냈어요.' },
      { id: 'demo-sc-5', studentId: 'demo-stu-minjun', date: '2026-12-06', title: '곱셈구구 복습', score: '85점', comment: '기본 구구단은 빠르고 정확해요.' },
      { id: 'demo-sc-6', studentId: 'demo-stu-minjun', date: '2026-12-13', title: '큰 수의 곱셈', score: 'B+', comment: '받아올림 실수를 한 번 더 확인해 봐요.' },
      { id: 'demo-sc-7', studentId: 'demo-stu-seojun', date: '2026-12-08', title: '받아올림 덧셈', score: '90점', comment: '수 모형으로 차근차근 잘 풀었어요.' },
      { id: 'demo-sc-8', studentId: 'demo-stu-seojun', date: '2026-12-15', title: '받아내림 뺄셈', score: '95점', comment: '실수가 많이 줄었어요!' }
    ];

    db.scores.forEach(function (sc, i) { sc.createdAt = sc.date + 'T09:' + pad2(i) + ':00.000Z'; });

    db.monthly_reports = [
      { studentId: 'demo-stu-haneul', yearMonth: '2026-12', teacherComment: '하늘 학생은 12월 동안 분수의 덧셈·뺄셈을 차분히 익혀 갔어요. 풀이 과정을 또박또박 적는 습관이 잘 잡혀가고 있고, 서술형 문제도 스스로 끝까지 풀어냈습니다. 내년에는 분수 곱셈까지 재미있게 이어가요!' },
      { studentId: 'demo-stu-minjun', yearMonth: '2026-12', teacherComment: '민준 학생은 큰 수의 곱셈에서 자리를 맞춰 쓰는 연습을 꾸준히 했어요. 받아올림 실수를 한 번 더 확인하는 습관을 들이면 훨씬 좋아질 거예요.' },
      { studentId: 'demo-stu-seojun', yearMonth: '2026-11', teacherComment: '서준 학생은 받아올림 덧셈을 안정적으로 해냈어요. 12월에는 받아내림 뺄셈도 도전했답니다.' }
    ];

    var gpRaw = [
      ['demo-stu-haneul', 'gugudan', { coins: 45, best_stairs: 18, best_by_mode: { counting: 24, mul25: 15, mul34: 12, dan7: 8 }, owned_chars: ['cat', 'rabbit'], current_char: 'rabbit' }],
      ['demo-stu-haneul', 'racing', { coins: 20, clears: 14, stars: [3, 2, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0], clears_by_stage: [5, 4, 3, 2, 0, 0, 0, 0, 0, 0, 0, 0], owned_items: ['body_blue', 'body_pink', 'sp_none', 'wh_std', 'an_none', 'cr_none'], equipped: { body: 'body_pink', spoiler: 'sp_none', wheels: 'wh_std', antenna: 'an_none', crown: 'cr_none' } }],
      ['demo-stu-haneul', 'addsub', { coins: 12, best_by_mode: { lv1: 14, lv2: 9, lv3: 6 } }],
      ['demo-stu-minjun', 'gugudan', { coins: 20, best_stairs: 9, best_by_mode: { mul25: 11 }, owned_chars: ['cat'], current_char: 'cat' }],
      ['demo-stu-minjun', 'addsub', { coins: 22, best_by_mode: { lv1: 11, lv2: 7 } }],
      ['demo-stu-seojun', 'gugudan', { coins: 8, best_stairs: 6, owned_chars: ['cat'], current_char: 'cat' }],
      ['demo-stu-seojun', 'addsub', { coins: 30, best_by_mode: { lv1: 18, lv2: 12 } }]
    ];
    db.game_progress = gpRaw.map(function (x) {
      var row = mergeGameRow(null, x[1], x[2]);
      row.studentId = x[0];
      return row;
    });
    return db;
  }

  function demoRead() {
    var raw = null;
    try { raw = window.localStorage.getItem(DEMO_KEY); } catch (e) {}
    if (raw) {
      try {
        var db = JSON.parse(raw);
        if (db && db.version === 1 && Array.isArray(db.students)) return db;
      } catch (e) {}
    }
    var fresh = buildDemoSeed();
    demoWrite(fresh);
    return fresh;
  }

  function demoWrite(db) {
    try { window.localStorage.setItem(DEMO_KEY, JSON.stringify(db)); } catch (e) {}
  }

  function demoReset() {
    try { window.localStorage.removeItem(DEMO_KEY); } catch (e) {}
    return demoRead();
  }

  function findStudentById(db, id) {
    for (var i = 0; i < db.students.length; i++) if (db.students[i].id === id) return db.students[i];
    return null;
  }

  function findStudentByCredential(db, name, code) {
    var n = normName(name), c = normCode(code);
    if (!n || !/^[A-Z0-9]{6}$/.test(c)) return null;
    for (var i = 0; i < db.students.length; i++) {
      if (normName(db.students[i].name) === n && normCode(db.students[i].code) === c) return db.students[i];
    }
    return null;
  }

  /* ---------------------------------------------------- 클라우드(Supabase) 저수준 요청 */
  var cloudSession = null;

  function loadCloudSession() {
    try {
      var raw = window.localStorage.getItem(SESSION_KEY);
      if (raw) {
        var s = JSON.parse(raw);
        if (s && s.access_token) { cloudSession = s; return s; }
      }
    } catch (e) {}
    cloudSession = null;
    return null;
  }

  function saveCloudSession(s) {
    cloudSession = s || null;
    try {
      if (s) window.localStorage.setItem(SESSION_KEY, JSON.stringify(s));
      else window.localStorage.removeItem(SESSION_KEY);
    } catch (e) {}
  }

  function authError(message, code) {
    var err = new Error(message || '로그인이 필요해요.');
    err.code = code || 'auth';
    return err;
  }

  function parseAuthPayload(data) {
    return {
      access_token: data.access_token,
      refresh_token: data.refresh_token || (cloudSession && cloudSession.refresh_token) || '',
      expires_at: Date.now() + ((data.expires_in || 3600) * 1000),
      user: {
        id: (data.user && data.user.id) || (cloudSession && cloudSession.user && cloudSession.user.id) || '',
        email: (data.user && data.user.email) || (cloudSession && cloudSession.user && cloudSession.user.email) || ''
      }
    };
  }

  function refreshCloudSession() {
    if (!cloudSession || !cloudSession.refresh_token) return Promise.reject(authError('다시 로그인해 주세요.', 'no_session'));
    return fetch(SUPABASE_URL + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      headers: { 'apikey': SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: cloudSession.refresh_token })
    }).then(function (res) {
      if (!res.ok) {
        saveCloudSession(null);
        throw authError('로그인이 만료됐어요. 다시 로그인해 주세요.', 'session_expired');
      }
      return res.json();
    }).then(function (data) {
      var s = parseAuthPayload(data);
      saveCloudSession(s);
      return s;
    });
  }

  function freshToken() {
    if (!cloudSession || !cloudSession.access_token) return Promise.reject(authError('로그인이 필요해요.', 'no_session'));
    if (cloudSession.expires_at && cloudSession.expires_at - 45000 > Date.now()) {
      return Promise.resolve(cloudSession.access_token);
    }
    return refreshCloudSession().then(function (s) { return s.access_token; });
  }

  function parseHttpJson(res) {
    if (res.status === 204) return Promise.resolve(null);
    return res.text().then(function (t) {
      var data = null;
      if (t) { try { data = JSON.parse(t); } catch (e) { data = t; } }
      if (!res.ok) {
        var err = new Error((data && data.message) || ('요청에 실패했어요 (' + res.status + ')'));
        err.status = res.status;
        err.body = data;
        throw err;
      }
      return data;
    });
  }

  /* 원장님(로그인 토큰) 요청: /rest/v1/... (RLS 가 원장님만 통과시킨다) */
  var authRetried = false;
  function rest(method, path, body, prefer) {
    function attempt(token) {
      var headers = {
        'apikey': SUPABASE_ANON_KEY,
        'Authorization': 'Bearer ' + token,
        'Content-Type': 'application/json'
      };
      if (prefer) headers['Prefer'] = prefer;
      return fetch(SUPABASE_URL + path, {
        method: method,
        headers: headers,
        body: body === undefined ? undefined : JSON.stringify(body)
      });
    }
    return freshToken().then(function (token) {
      return attempt(token).then(function (res) {
        if (res.status === 401 && !authRetried) {
          authRetried = true;
          return refreshCloudSession().then(function (s) {
            authRetried = false;
            return attempt(s.access_token);
          }).then(parseHttpJson);
        }
        return parseHttpJson(res);
      });
    });
  }

  /* 공개 RPC(이름+코드로 검증) — anon key 로만 부른다. 토큰 만료와 무관 */
  function anonRpc(fnName, payload) {
    return fetch(SUPABASE_URL + '/rest/v1/rpc/' + fnName, {
      method: 'POST',
      headers: {
        'apikey': SUPABASE_ANON_KEY,
        'Authorization': 'Bearer ' + SUPABASE_ANON_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload || {})
    }).then(parseHttpJson);
  }

  /* ---------------------------------------------------- 변환 (snake ↔ 앱 모양) */
  function mapStudent(r) {
    return {
      id: r.id, name: r.name, school: r.school || '', grade: r.grade || '',
      memo: r.memo || '', phone: r.phone || '', code: r.code,
      createdAt: r.created_at || '', updatedAt: r.updated_at || ''
    };
  }
  function mapAttendance(r) {
    return { id: r.id, studentId: r.student_id, date: r.class_date, status: r.status, note: r.note || '' };
  }
  function mapScore(r) {
    return { id: r.id, studentId: r.student_id, date: r.assessed_on, title: r.title, score: r.score || '', comment: r.comment || '', createdAt: r.created_at || '' };
  }
  function mapGameRow(r) {
    return {
      studentId: r.student_id, game: r.game,
      coins: clampInt(r.coins, 0, 10000000, 0),
      best_stairs: clampInt(r.best_stairs, 0, 100000, 0),
      best_by_mode: (r.best_by_mode && typeof r.best_by_mode === 'object') ? r.best_by_mode : {},
      owned_chars: Array.isArray(r.owned_chars) ? r.owned_chars : ['cat'],
      current_char: r.current_char || 'cat',
      clears: clampInt(r.clears, 0, 1000000, 0),
      stars: Array.isArray(r.stars) ? r.stars : [],
      clears_by_stage: Array.isArray(r.clears_by_stage) ? r.clears_by_stage : [],
      owned_items: Array.isArray(r.owned_items) ? r.owned_items : [],
      equipped: (r.equipped && typeof r.equipped === 'object') ? r.equipped : {},
      updated_at: r.updated_at || ''
    };
  }

  function publicStudent(s) {
    return { name: s.name, school: s.school || '', grade: s.grade || '' };
  }

  function starsTotal(stars) {
    var t = 0;
    (stars || []).forEach(function (v) { var n = Number(v); if (isFinite(n)) t += Math.max(0, Math.min(3, Math.floor(n))); });
    return t;
  }

  function addsubBestMax(best) {
    var m = 0;
    ADDSUB_KEYS.forEach(function (k) { var n = Number(best && best[k]); if (isFinite(n) && n > m) m = n; });
    return Math.floor(m);
  }

  /* 학부모 대시보드 모양을 SQL 의 get_parent_dashboard 와 똑같이 만든다 (데모용) */
  function buildDemoDashboard(db, student) {
    var attendance = db.attendance
      .filter(function (a) { return a.studentId === student.id; })
      .slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; })
      .map(function (a) { return { date: a.date, status: a.status, note: a.note || '' }; });

    var scores = db.scores
      .filter(function (sc) { return sc.studentId === student.id; })
      .slice().sort(function (a, b) {
        if (a.date !== b.date) return a.date < b.date ? 1 : -1;
        return (a.createdAt || '') < (b.createdAt || '') ? 1 : -1;
      })
      .map(function (sc) { return { id: sc.id, date: sc.date, title: sc.title, score: sc.score || '', comment: sc.comment || '' }; });

    var comments = db.monthly_reports
      .filter(function (r) { return r.studentId === student.id && String(r.teacherComment || '').trim() !== ''; })
      .slice().sort(function (a, b) { return a.yearMonth < b.yearMonth ? 1 : -1; });
    var latestComment = comments.length ? { year_month: comments[0].yearMonth, comment: comments[0].teacherComment } : null;

    function rowOf(game) {
      for (var i = 0; i < db.game_progress.length; i++) {
        if (db.game_progress[i].studentId === student.id && db.game_progress[i].game === game) return db.game_progress[i];
      }
      return null;
    }
    var gg = rowOf('gugudan'), rc = rowOf('racing'), as = rowOf('addsub');

    var games = {
      gugudan: {
        coins: gg ? gg.coins : 0,
        best_stairs: gg ? gg.best_stairs : 0,
        owned_chars_count: gg ? (gg.owned_chars || []).length : 0,
        current_char: gg ? gg.current_char : 'cat',
        best_by_mode: gg ? gg.best_by_mode : {},
        updated_at: gg ? gg.updated_at : null
      },
      racing: {
        coins: rc ? rc.coins : 0,
        clears: rc ? rc.clears : 0,
        stars: rc ? rc.stars : [],
        stars_total: rc ? starsTotal(rc.stars) : 0,
        updated_at: rc ? rc.updated_at : null
      },
      addsub: {
        coins: as ? as.coins : 0,
        best_by_mode: as ? as.best_by_mode : {},
        best_max: as ? addsubBestMax(as.best_by_mode) : 0,
        updated_at: as ? as.updated_at : null
      }
    };

    return {
      ok: true,
      student: publicStudent(student),
      attendance: attendance,
      scores: scores,
      latest_comment: latestComment,
      games: games
    };
  }

  /* ---------------------------------------------------- v3: 수강료 · 숙제 (로컬 우선 + 클라우드 선택 연동)
     · 로컬(localStorage)에 항상 먼저 저장한다 → 오프라인·SQL 미실행이어도 안전.
     · 클라우드 모드에서 Supabase 에 public.tuition_payments / public.homework_logs
       테이블이 있으면 자동으로 sync 하고, 없으면(404 · PGRST205 등) 조용히
       기기 저장으로 폴백한다 (콘솔 에러 없음). */
  var TUITION_KEY = 'gw_tuition_v1';
  var HOMEWORK_KEY = 'gw_homework_v1';
  var TUITION_METHODS = ['transfer', 'cash', 'card', 'other'];
  var v3Cloud = { tuition: 'unknown', homework: 'unknown' }; /* unknown | cloud | local */

  function v3ReadJson(key, fb) {
    try {
      var raw = window.localStorage.getItem(key);
      if (raw === null || raw === '') return fb;
      var v = JSON.parse(raw);
      return (v === null || v === undefined) ? fb : v;
    } catch (e) { return fb; }
  }
  function v3WriteJson(key, v) {
    try { window.localStorage.setItem(key, JSON.stringify(v)); } catch (e) {}
  }

  function isMissingTableErr(err) {
    if (!err) return false;
    if (err.status === 404) return true;
    var code = String(err.code || (err.body && err.body.code) || '');
    if (code === 'PGRST205' || code === '42P01' || code === 'PGRST202') return true;
    var msg = String((err.body && err.body.message) || err.message || '');
    return /PGRST205|PGRST202|Could not find the table|relation .* does not exist|does not exist|schema cache/i.test(msg);
  }

  function readTuitionDb() {
    var db = v3ReadJson(TUITION_KEY, null);
    if (!db || typeof db !== 'object' || !db.items || typeof db.items !== 'object' || Array.isArray(db.items)) {
      db = { version: 1, items: {}, defaults: {} };
    }
    if (!db.defaults || typeof db.defaults !== 'object' || Array.isArray(db.defaults)) db.defaults = {};
    return db;
  }
  function writeTuitionDb(db) { v3WriteJson(TUITION_KEY, db); }
  function mapTuition(r) {
    return {
      id: r.id || '',
      studentId: r.student_id,
      studentName: r.student_name || '',
      yearMonth: r.year_month,
      amount: clampInt(r.amount, 0, 10000000, 0),
      status: r.status === 'paid' ? 'paid' : 'unpaid',
      paidOn: r.paid_on || '',
      method: TUITION_METHODS.indexOf(r.method) >= 0 ? r.method : '',
      memo: String(r.memo || '').slice(0, 120),
      updatedAt: r.updated_at || ''
    };
  }
  function readTuitionLocal(ym) {
    var db = readTuitionDb();
    var out = [];
    Object.keys(db.items).forEach(function (k) {
      var r = db.items[k];
      if (r && r.yearMonth === ym) out.push(clone(r));
    });
    return out;
  }

  /* 숙제 로컬 저장 모양은 v3-lib.js 의 GW3 와 같다: { version:1, records:{ 'studentId|date': {...} } } */
  function readHomeworkLocalDb() {
    var db = v3ReadJson(HOMEWORK_KEY, null);
    if (!db || typeof db !== 'object' || !db.records || typeof db.records !== 'object' || Array.isArray(db.records)) {
      db = { version: 1, records: {} };
    }
    return db;
  }
  function writeHomeworkLocalDb(db) { v3WriteJson(HOMEWORK_KEY, db); }
  function mapHomework(r) {
    return {
      id: r.id || '',
      studentId: r.student_id,
      studentName: r.student_name || '',
      date: r.hw_date,
      done: r.done !== false,
      coins: clampInt(r.coins_awarded, 0, 100000, 0),
      note: String(r.note || '').slice(0, 120),
      updatedAt: r.updated_at || ''
    };
  }
  function readHomeworkLocal(date) {
    var db = readHomeworkLocalDb();
    var out = [];
    Object.keys(db.records).forEach(function (k) {
      var r = db.records[k];
      if (r && r.done && r.date === date) out.push(clone(r));
    });
    return out;
  }

  /* ---------------------------------------------------- v4: 일정 · 휴원 (로컬 우선 + 클라우드 선택 연동)
     · 로컬 저장 키: gw_events_v1  { version:1, items:[{id,type,title,startDate,endDate,note,updatedAt}] }
     · type: 'exam'(시험·대회) | 'vacation'(방학) | 'closure'(휴원)
     · Supabase 에 public.study_events 표가 있으면 자동 sync(읽기 anon 공개 · 쓰기 is_admin()),
       없으면(404 · PGRST205) 조용히 기기 저장으로 폴백한다. */
  var EVENTS_KEY = 'gw_events_v1';
  var EVENT_TYPES = ['exam', 'vacation', 'closure'];
  var v4Cloud = { events: 'unknown' }; /* unknown | cloud | local */

  function readEventsDb() {
    var db = v3ReadJson(EVENTS_KEY, null);
    if (!db || typeof db !== 'object' || !Array.isArray(db.items)) db = { version: 1, items: [] };
    return db;
  }
  function writeEventsDb(db) { v3WriteJson(EVENTS_KEY, db); }

  function cleanEvent(rec) {
    if (!rec || typeof rec !== 'object') return null;
    var type = EVENT_TYPES.indexOf(rec.type) >= 0 ? rec.type : 'exam';
    var startDate = String(rec.startDate || rec.start_date || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return null;
    var endDate = String(rec.endDate || rec.end_date || startDate || '').slice(0, 10);
    if (type === 'exam' || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) endDate = startDate;
    if (endDate < startDate) endDate = startDate;
    var title = String(rec.title == null ? '' : rec.title).trim().slice(0, 60);
    if (!title) title = type === 'vacation' ? '방학' : (type === 'closure' ? '휴원' : '일정');
    return {
      id: String(rec.id || ''),
      type: type,
      title: title,
      startDate: startDate,
      endDate: endDate,
      note: String(rec.note == null ? '' : rec.note).trim().slice(0, 200),
      updatedAt: String(rec.updatedAt || rec.updated_at || '')
    };
  }
  function mapEvent(r) {
    return cleanEvent({
      id: r.id || '', type: r.type, title: r.title,
      startDate: r.start_date, endDate: r.end_date, note: r.note, updatedAt: r.updated_at || ''
    }) || { id: r.id || '', type: 'exam', title: String(r.title || '일정'), startDate: String(r.start_date || '').slice(0, 10), endDate: String(r.end_date || r.start_date || '').slice(0, 10), note: String(r.note || ''), updatedAt: r.updated_at || '' };
  }
  function sortEvents(list) {
    return (list || []).slice().sort(function (a, b) {
      if (a.startDate !== b.startDate) return a.startDate < b.startDate ? -1 : 1;
      if (a.endDate !== b.endDate) return a.endDate < b.endDate ? -1 : 1;
      var ta = String(a.title || ''), tb = String(b.title || '');
      if (ta !== tb) return ta < tb ? -1 : 1;
      return String(a.id) < String(b.id) ? -1 : 1;
    });
  }
  function readEventsLocal() {
    var out = [];
    readEventsDb().items.forEach(function (x) { var c = cleanEvent(x); if (c) out.push(c); });
    return sortEvents(out);
  }

  /* 공개 읽기(로그인 없이 anon key 로만) — study_events 는 공부방 일정이라 공개 읽기 허용 */
  function anonGet(path) {
    return fetch(SUPABASE_URL + path, {
      headers: { 'apikey': SUPABASE_ANON_KEY, 'Authorization': 'Bearer ' + SUPABASE_ANON_KEY }
    }).then(parseHttpJson);
  }

  /* ---------------------------------------------------- v5: 역할(원장님 owner / 선생님 teacher)
     · public.admins.role 을 읽어 role 을 정한다.
     · migration_v5.sql 을 아직 실행하지 않아 role 컬럼이 없거나 조회가 실패해도
       로그인이 막히지 않도록 단계별 폴백을 둔다:
         ① select user_id,role,memo 가 실패하면 → select user_id,memo 로 다시 조회
            (v5 전에는 admins 행이 곧 원장님이었으므로 그 행을 owner 로 본다)
         ② 둘 다 실패하면 → 이 기기에 저장해 둔 최근 확인 결과(같은 user_id)
         ③ 그것도 없으면 → 원장님 이메일 SHA-256(설정값, 이메일 원문은 저장하지 않음)과 비교 */
  var OWNER_EMAIL_SHA256 = String(CFG.OWNER_EMAIL_SHA256 || '65f4f65259828fc43d534474ccd4120df4c605763cf1529646ae1c02246fa73c').trim().toLowerCase();
  var PROFILE_KEY = 'gw_admin_profile_v1';
  var adminProfile = { role: '', memo: '' }; /* 이번에 로그인한 교사 역할 (데모 가드용) */

  function saveAdminProfileCache(p) {
    try { window.localStorage.setItem(PROFILE_KEY, JSON.stringify(p)); } catch (e) {}
  }
  function readAdminProfileCache(userId) {
    try {
      var p = JSON.parse(window.localStorage.getItem(PROFILE_KEY) || 'null');
      if (p && p.userId === userId && (p.role === 'owner' || p.role === 'teacher')) return p;
    } catch (e) {}
    return null;
  }
  function sha256Hex(text) {
    try {
      if (!(window.crypto && window.crypto.subtle && window.TextEncoder)) return Promise.resolve('');
      return window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then(function (buf) {
        return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
      }).catch(function () { return ''; });
    } catch (e) { return Promise.resolve(''); }
  }
  /* 역할 판단: role 값이 유효하면 그대로, 아니면(migration_v5 전·이상값)
     · memo 에 '원장' → owner
     · 원장님 이메일 해시와 일치 → owner
     · 그 밖에는 안전하게 teacher */
  function roleFromAdminRow(row, email) {
    if (!row) return Promise.resolve('teacher');
    if (row.role === 'owner' || row.role === 'teacher') return Promise.resolve(row.role);
    if (/원장/.test(String(row.memo || ''))) return Promise.resolve('owner');
    return sha256Hex(String(email || '').trim().toLowerCase()).then(function (h) {
      return (h && h === OWNER_EMAIL_SHA256) ? 'owner' : 'teacher';
    });
  }

  function fetchAdminProfile(userId, email) {
    /* select=* 로 조회하면 migration_v5 전(role 컬럼 없음)에도 에러 없이 행을 받는다. */
    return rest('GET', '/rest/v1/admins?select=*&user_id=eq.' + encodeURIComponent(userId))
      .then(function (rows) {
        var row = (Array.isArray(rows) && rows[0]) || null;
        return roleFromAdminRow(row, email).then(function (role) {
          var hasRole = !!(row && typeof row.role === 'string' && (row.role === 'owner' || row.role === 'teacher'));
          var prof = { isAdmin: !!row, role: role, memo: row ? String(row.memo || '') : '', schemaReady: !row || hasRole };
          if (row) {
            adminProfile = { role: prof.role, memo: prof.memo };
            saveAdminProfileCache({ userId: userId, role: prof.role, memo: prof.memo, ts: Date.now() });
          }
          return prof;
        });
      })
      .catch(function (err) {
        if (err && (err.status === 401 || err.code === 'session_expired' || err.code === 'no_session')) throw err;
        /* role 컬럼이 아직 없거나(migration_v5 전) 조회 실패 → 예전 컬럼만으로 한 번 더 */
        return rest('GET', '/rest/v1/admins?select=user_id,memo&user_id=eq.' + encodeURIComponent(userId))
          .then(function (rows) {
            var row = (Array.isArray(rows) && rows[0]) || null;
            return roleFromAdminRow(row, email).then(function (role) {
              var prof = { isAdmin: !!row, role: role, memo: row ? String(row.memo || '') : '', schemaReady: false };
              if (row) {
                adminProfile = { role: prof.role, memo: prof.memo };
                saveAdminProfileCache({ userId: userId, role: prof.role, memo: prof.memo, ts: Date.now() });
              }
              return prof;
            });
          })
          .catch(function (err2) {
            if (err2 && (err2.status === 401 || err2.code === 'session_expired' || err2.code === 'no_session')) throw err2;
            var cached = readAdminProfileCache(userId);
            if (cached) {
              adminProfile = { role: cached.role, memo: cached.memo || '' };
              return { isAdmin: true, role: cached.role, memo: cached.memo || '', schemaReady: false, fallback: 'cache' };
            }
            return sha256Hex(String(email || '').trim().toLowerCase()).then(function (h) {
              if (h && h === OWNER_EMAIL_SHA256) {
                adminProfile = { role: 'owner', memo: '원장님' };
                return { isAdmin: true, role: 'owner', memo: '원장님', schemaReady: false, fallback: 'owner-email' };
              }
              return { isAdmin: null, role: 'teacher', memo: '', schemaReady: false, fallback: 'unknown' };
            });
          });
      });
  }

  /* ---------------------------------------------------- 데모: 교사 인증 */
  function demoTeacherSession() {
    var on = false;
    try { on = window.sessionStorage.getItem(DEMO_TEACHER_KEY) === '1'; } catch (e) {}
    if (on) adminProfile = { role: 'owner', memo: '체험' };
    return { signedIn: on, email: on ? '체험 선생님' : '', isAdmin: on, demo: true, role: 'owner', memo: on ? '체험' : '', schemaReady: true };
  }

  /* ---------------------------------------------------- Store 공개 API */
  var Store = {
    mode: IS_CLOUD ? 'cloud' : 'demo',
    isCloud: IS_CLOUD,
    supabaseUrl: SUPABASE_URL,
    todayStr: todayStr,
    monthStr: monthStr,
    normName: normName,
    normCode: normCode,
    randomCode: randomCode,
    GUGUDAN_MODES: GUGUDAN_MODES,
    CHAR_IDS: CHAR_IDS,
    RACING_ITEMS: RACING_ITEMS,
    ADDSUB_KEYS: ADDSUB_KEYS,
    mergeGameRow: mergeGameRow,
    addsubBestMax: addsubBestMax,
    starsTotal: starsTotal,

    /* ---------- 교사 로그인 ---------- */
    getTeacherSession: function () {
      if (!IS_CLOUD) return Promise.resolve(demoTeacherSession());
      var s = cloudSession || loadCloudSession();
      if (!s || !s.access_token) return Promise.resolve({ signedIn: false, isAdmin: false });
      return fetchAdminProfile(s.user.id, s.user.email)
        .then(function (p) {
          if (p.isAdmin === null) {
            /* 계정 정보를 확인하지 못함 — 안전하게 일반 authenticated 취급 (원장님 이메일 해시도 불일치) */
            return { signedIn: true, isAdmin: false, unknown: true, email: s.user.email, userId: s.user.id, role: 'teacher', memo: '', schemaReady: p.schemaReady };
          }
          return { signedIn: true, isAdmin: p.isAdmin, email: s.user.email, userId: s.user.id, role: p.role, memo: p.memo, schemaReady: p.schemaReady, fallback: p.fallback || '' };
        })
        .catch(function (err) {
          if (err && (err.code === 'session_expired' || err.code === 'no_session' || err.status === 401)) {
            saveCloudSession(null);
            return { signedIn: false, isAdmin: false, expired: true };
          }
          throw err;
        });
    },

    teacherSignIn: function (email, password) {
      if (!IS_CLOUD) {
        try { window.sessionStorage.setItem(DEMO_TEACHER_KEY, '1'); } catch (e) {}
        adminProfile = { role: 'owner', memo: '체험' };
        return Promise.resolve({ signedIn: true, isAdmin: true, email: '체험 선생님', demo: true, role: 'owner', memo: '체험', schemaReady: true });
      }
      var loginEmail = String(email || '').trim();
      return fetch(SUPABASE_URL + '/auth/v1/token?grant_type=password', {
        method: 'POST',
        headers: { 'apikey': SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail, password: String(password || '') })
      }).then(function (res) {
        return res.text().then(function (t) {
          var data = null; try { data = t ? JSON.parse(t) : null; } catch (e) {}
          if (!res.ok) {
            var msg = '이메일 또는 비밀번호가 맞지 않아요.';
            if (data && data.error_description) {
              if (/confirm/i.test(data.error_description)) msg = '이메일 인증이 아직 안 됐어요. Supabase Authentication 에서 확인해 주세요.';
              else if (/invalid/i.test(data.error_description)) msg = '이메일 또는 비밀번호가 맞지 않아요.';
            }
            throw authError(msg, 'invalid_login');
          }
          saveCloudSession(parseAuthPayload(data));
          if (!cloudSession.user.email) cloudSession.user.email = loginEmail;
          return fetchAdminProfile(cloudSession.user.id, cloudSession.user.email);
        });
      }).then(function (p) {
        var out = { signedIn: true, email: cloudSession.user.email, userId: cloudSession.user.id, role: p.role, memo: p.memo, schemaReady: p.schemaReady, fallback: p.fallback || '' };
        if (p.isAdmin === null) { out.isAdmin = false; out.unknown = true; } else { out.isAdmin = p.isAdmin; }
        return out;
      });
    },

    teacherSignOut: function () {
      var s = cloudSession || loadCloudSession();
      adminProfile = { role: '', memo: '' };
      if (!IS_CLOUD) {
        try { window.sessionStorage.removeItem(DEMO_TEACHER_KEY); } catch (e) {}
        return Promise.resolve();
      }
      saveCloudSession(null);
      if (!s || !s.access_token) return Promise.resolve();
      return fetch(SUPABASE_URL + '/auth/v1/logout', {
        method: 'POST',
        headers: { 'apikey': SUPABASE_ANON_KEY, 'Authorization': 'Bearer ' + s.access_token }
      }).catch(function () {}).then(function () {});
    },

    /* ---------- 학생 ---------- */
    listStudents: function () {
      if (!IS_CLOUD) {
        return Promise.resolve(clone(demoRead().students));
      }
      return rest('GET', '/rest/v1/students?select=*&order=created_at.asc').then(function (rows) {
        return (rows || []).map(mapStudent);
      });
    },

    addStudent: function (data) {
      var clean = {
        name: String(data.name || '').trim(),
        school: String(data.school || '').trim(),
        grade: String(data.grade || '').trim(),
        memo: String(data.memo || '').trim(),
        phone: String(data.phone || '').trim()
      };
      if (!clean.name) return Promise.reject(new Error('학생 이름을 입력해 주세요.'));
      if (!IS_CLOUD) {
        var db = demoRead();
        if (db.students.some(function (s) { return normName(s.name) === normName(clean.name); })) {
          return Promise.reject(new Error('같은 이름의 학생이 이미 있어요. 구분이 필요하면 이름 뒤에 반이나 별명을 붙여 주세요.'));
        }
        var used = db.students.map(function (s) { return s.code; });
        var rec = {
          id: uid(), name: clean.name, school: clean.school, grade: clean.grade,
          memo: clean.memo, phone: clean.phone, code: randomUniqueCode(used),
          createdAt: nowIso(), updatedAt: nowIso()
        };
        db.students.push(rec);
        demoWrite(db);
        return Promise.resolve(clone(rec));
      }
      return Store.listStudents().then(function (students) {
        if (students.some(function (s) { return normName(s.name) === normName(clean.name); })) {
          throw new Error('같은 이름의 학생이 이미 있어요. 구분이 필요하면 이름 뒤에 반이나 별명을 붙여 주세요.');
        }
        var used = students.map(function (s) { return s.code; });
        var tries = 0;
        function tryInsert() {
          tries++;
          var code = randomUniqueCode(used);
          var body = {
            name: clean.name, school: clean.school, grade: clean.grade,
            memo: clean.memo, phone: clean.phone, code: code
          };
          return rest('POST', '/rest/v1/students', body, 'return=representation').then(function (rows) {
            return mapStudent(rows[0]);
          }).catch(function (err) {
            if (err && err.status === 409 && tries < 4) { used.push(code); return tryInsert(); }
            if (err && err.status === 403) throw new Error('원장님 계정만 학생을 추가할 수 있어요. (schema.sql 의 admins 등록을 확인해 주세요)');
            throw err;
          });
        }
        return tryInsert();
      });
    },

    updateStudent: function (id, patch) {
      var clean = {};
      ['name', 'school', 'grade', 'memo', 'phone'].forEach(function (k) {
        if (patch[k] !== undefined) clean[k] = String(patch[k] == null ? '' : patch[k]).trim();
      });
      if (clean.name !== undefined && !clean.name) return Promise.reject(new Error('학생 이름을 입력해 주세요.'));
      if (!IS_CLOUD) {
        var db = demoRead();
        var rec = findStudentById(db, id);
        if (!rec) return Promise.reject(new Error('학생을 찾을 수 없어요.'));
        if (clean.name !== undefined) {
          var dup = db.students.some(function (s) { return s.id !== id && normName(s.name) === normName(clean.name); });
          if (dup) return Promise.reject(new Error('같은 이름의 학생이 이미 있어요.'));
        }
        Object.keys(clean).forEach(function (k) { rec[k] = clean[k]; });
        rec.updatedAt = nowIso();
        demoWrite(db);
        return Promise.resolve(clone(rec));
      }
      if (clean.name !== undefined) {
        return Store.listStudents().then(function (students) {
          if (students.some(function (s) { return s.id !== id && normName(s.name) === normName(clean.name); })) {
            throw new Error('같은 이름의 학생이 이미 있어요.');
          }
          clean.updated_at = nowIso();
          return rest('PATCH', '/rest/v1/students?id=eq.' + encodeURIComponent(id), clean, 'return=representation');
        }).then(function (rows) { return mapStudent(rows[0]); });
      }
      clean.updated_at = nowIso();
      return rest('PATCH', '/rest/v1/students?id=eq.' + encodeURIComponent(id), clean, 'return=representation')
        .then(function (rows) { return mapStudent(rows[0]); });
    },

    reissueCode: function (id) {
      if (!IS_CLOUD) {
        var db = demoRead();
        var rec = findStudentById(db, id);
        if (!rec) return Promise.reject(new Error('학생을 찾을 수 없어요.'));
        rec.code = randomUniqueCode(db.students.map(function (s) { return s.code; }));
        rec.updatedAt = nowIso();
        demoWrite(db);
        return Promise.resolve(clone(rec));
      }
      return Store.listStudents().then(function (students) {
        var used = students.map(function (s) { return s.code; });
        var target = null;
        students.forEach(function (s) { if (s.id === id) target = s; });
        if (!target) throw new Error('학생을 찾을 수 없어요.');
        var tries = 0;
        function attempt() {
          tries++;
          var code = randomUniqueCode(used);
          return rest('PATCH', '/rest/v1/students?id=eq.' + encodeURIComponent(id), { code: code, updated_at: nowIso() }, 'return=representation')
            .then(function (rows) { return mapStudent(rows[0]); })
            .catch(function (err) {
              if (err && err.status === 409 && tries < 4) { used.push(code); return attempt(); }
              throw err;
            });
        }
        return attempt();
      });
    },

    deleteStudent: function (id) {
      if (!IS_CLOUD) {
        if (adminProfile.role && adminProfile.role !== 'owner') return Promise.reject(new Error('원장님 전용 메뉴예요.'));
        var db = demoRead();
        db.students = db.students.filter(function (s) { return s.id !== id; });
        db.attendance = db.attendance.filter(function (a) { return a.studentId !== id; });
        db.scores = db.scores.filter(function (s) { return s.studentId !== id; });
        db.monthly_reports = db.monthly_reports.filter(function (r) { return r.studentId !== id; });
        db.game_progress = db.game_progress.filter(function (g) { return g.studentId !== id; });
        demoWrite(db);
        return Promise.resolve(true);
      }
      return rest('DELETE', '/rest/v1/students?id=eq.' + encodeURIComponent(id), undefined, 'return=minimal').then(function () { return true; });
    },

    /* ---------- 출결 ---------- */
    listAttendanceRange: function (fromDate, toDate) {
      if (!IS_CLOUD) {
        var db = demoRead();
        return Promise.resolve(db.attendance.filter(function (a) {
          return a.date >= fromDate && a.date <= toDate;
        }).map(function (a) { return clone(a); }));
      }
      return rest('GET', '/rest/v1/attendance?select=*&class_date=gte.' + fromDate + '&class_date=lte.' + toDate + '&order=class_date.asc')
        .then(function (rows) { return (rows || []).map(mapAttendance); });
    },

    setAttendance: function (studentId, date, status, note) {
      if (['present', 'late', 'absent', 'makeup'].indexOf(status) < 0) return Promise.reject(new Error('알 수 없는 출결 상태예요.'));
      note = String(note == null ? '' : note).slice(0, 80);
      if (!IS_CLOUD) {
        var db = demoRead();
        var found = null;
        db.attendance.forEach(function (a) { if (a.studentId === studentId && a.date === date) found = a; });
        if (found) { found.status = status; found.note = note; }
        else db.attendance.push({ id: uid(), studentId: studentId, date: date, status: status, note: note });
        demoWrite(db);
        return Promise.resolve({ studentId: studentId, date: date, status: status, note: note });
      }
      return rest('POST', '/rest/v1/attendance?on_conflict=student_id,class_date', {
        student_id: studentId, class_date: date, status: status, note: note, updated_at: nowIso()
      }, 'resolution=merge-duplicates,return=representation').then(function (rows) {
        return mapAttendance(rows[0]);
      });
    },

    clearAttendance: function (studentId, date) {
      if (!IS_CLOUD) {
        var db = demoRead();
        db.attendance = db.attendance.filter(function (a) { return !(a.studentId === studentId && a.date === date); });
        demoWrite(db);
        return Promise.resolve(true);
      }
      return rest('DELETE', '/rest/v1/attendance?student_id=eq.' + encodeURIComponent(studentId) + '&class_date=eq.' + date, undefined, 'return=minimal')
        .then(function () { return true; });
    },

    /* ---------- 성적 ---------- */
    listScores: function () {
      if (!IS_CLOUD) {
        var db = demoRead();
        return Promise.resolve(db.scores.slice().sort(function (a, b) {
          if (a.date !== b.date) return a.date < b.date ? 1 : -1;
          return (a.createdAt || '') < (b.createdAt || '') ? 1 : -1;
        }).map(function (s) { return clone(s); }));
      }
      return rest('GET', '/rest/v1/scores?select=*&order=assessed_on.desc,created_at.desc')
        .then(function (rows) { return (rows || []).map(mapScore); });
    },

    saveScore: function (score) {
      var rec = {
        id: score.id || '',
        studentId: score.studentId,
        date: score.date || todayStr(),
        title: String(score.title || '').trim(),
        score: String(score.score || '').trim().slice(0, 30),
        comment: String(score.comment || '').trim().slice(0, 400)
      };
      if (!rec.studentId) return Promise.reject(new Error('학생을 먼저 골라 주세요.'));
      if (!rec.title) return Promise.reject(new Error('과목이나 단원명을 입력해 주세요.'));
      if (!IS_CLOUD) {
        var db = demoRead();
        if (rec.id) {
          var found = null;
          db.scores.forEach(function (s) { if (s.id === rec.id) found = s; });
          if (!found) return Promise.reject(new Error('성적 기록을 찾을 수 없어요.'));
          found.studentId = rec.studentId; found.date = rec.date; found.title = rec.title; found.score = rec.score; found.comment = rec.comment;
          demoWrite(db);
          return Promise.resolve(clone(found));
        }
        rec.id = uid();
        rec.createdAt = nowIso();
        db.scores.push(clone(rec));
        demoWrite(db);
        return Promise.resolve(clone(rec));
      }
      if (rec.id) {
        return rest('PATCH', '/rest/v1/scores?id=eq.' + encodeURIComponent(rec.id), {
          student_id: rec.studentId, assessed_on: rec.date, title: rec.title, score: rec.score, comment: rec.comment, updated_at: nowIso()
        }, 'return=representation').then(function (rows) { return mapScore(rows[0]); });
      }
      return rest('POST', '/rest/v1/scores', {
        student_id: rec.studentId, assessed_on: rec.date, title: rec.title, score: rec.score, comment: rec.comment
      }, 'return=representation').then(function (rows) { return mapScore(rows[0]); });
    },

    deleteScore: function (id) {
      if (!IS_CLOUD) {
        var db = demoRead();
        db.scores = db.scores.filter(function (s) { return s.id !== id; });
        demoWrite(db);
        return Promise.resolve(true);
      }
      return rest('DELETE', '/rest/v1/scores?id=eq.' + encodeURIComponent(id), undefined, 'return=minimal').then(function () { return true; });
    },

    /* ---------- 월간 리포트 선생님 한마디 ---------- */
    getMonthlyComment: function (studentId, yearMonth) {
      if (!IS_CLOUD) {
        var db = demoRead();
        var hit = '';
        db.monthly_reports.forEach(function (r) { if (r.studentId === studentId && r.yearMonth === yearMonth) hit = r.teacherComment || ''; });
        return Promise.resolve(hit);
      }
      return rest('GET', '/rest/v1/monthly_reports?select=teacher_comment&student_id=eq.' + encodeURIComponent(studentId) + '&year_month=eq.' + encodeURIComponent(yearMonth))
        .then(function (rows) { return (rows && rows[0] && rows[0].teacher_comment) || ''; });
    },

    saveMonthlyComment: function (studentId, yearMonth, text) {
      var comment = String(text == null ? '' : text).slice(0, 1000);
      if (!IS_CLOUD) {
        var db = demoRead();
        var found = null;
        db.monthly_reports.forEach(function (r) { if (r.studentId === studentId && r.yearMonth === yearMonth) found = r; });
        if (found) found.teacherComment = comment;
        else db.monthly_reports.push({ studentId: studentId, yearMonth: yearMonth, teacherComment: comment });
        demoWrite(db);
        return Promise.resolve(comment);
      }
      return rest('POST', '/rest/v1/monthly_reports?on_conflict=student_id,year_month', {
        student_id: studentId, year_month: yearMonth, teacher_comment: comment, updated_at: nowIso()
      }, 'resolution=merge-duplicates,return=representation').then(function () { return comment; });
    },

    /* ---------- 학부모 · 학생(공개 RPC) ---------- */
    getParentDashboard: function (name, code) {
      var n = String(name || '').trim();
      var c = normCode(code);
      if (!n || !/^[A-Z0-9]{6}$/.test(c)) return Promise.resolve({ ok: false, error: 'invalid_credentials' });
      if (!IS_CLOUD) {
        var db = demoRead();
        var s = findStudentByCredential(db, n, c);
        if (!s) return Promise.resolve({ ok: false, error: 'invalid_credentials' });
        return Promise.resolve(buildDemoDashboard(db, s));
      }
      return anonRpc('get_parent_dashboard', { p_name: n, p_code: c }).then(function (res) {
        if (!res || typeof res !== 'object') return { ok: false, error: 'bad_response' };
        return res;
      });
    },

    getGameProgress: function (name, code) {
      var n = String(name || '').trim();
      var c = normCode(code);
      if (!n || !/^[A-Z0-9]{6}$/.test(c)) return Promise.resolve({ ok: false, error: 'invalid_credentials' });
      if (!IS_CLOUD) {
        var db = demoRead();
        var s = findStudentByCredential(db, n, c);
        if (!s) return Promise.resolve({ ok: false, error: 'invalid_credentials' });
        function rowOut(game) {
          for (var i = 0; i < db.game_progress.length; i++) {
            if (db.game_progress[i].studentId === s.id && db.game_progress[i].game === game) {
              var r = db.game_progress[i];
              if (game === 'gugudan') return { coins: r.coins, best_stairs: r.best_stairs, best_by_mode: r.best_by_mode, owned_chars: r.owned_chars, current_char: r.current_char, updated_at: r.updated_at };
              if (game === 'racing') return { coins: r.coins, clears: r.clears, stars: r.stars, clears_by_stage: r.clears_by_stage, owned_items: r.owned_items, equipped: r.equipped, updated_at: r.updated_at };
              return { coins: r.coins, best_by_mode: r.best_by_mode, updated_at: r.updated_at };
            }
          }
          return null;
        }
        return Promise.resolve({
          ok: true, name: s.name,
          progress: { gugudan: rowOut('gugudan'), racing: rowOut('racing'), addsub: rowOut('addsub') }
        });
      }
      return anonRpc('get_game_progress', { p_name: n, p_code: c }).then(function (res) {
        if (!res || typeof res !== 'object') return { ok: false, error: 'bad_response' };
        return res;
      });
    },

    saveGameProgress: function (name, code, game, progress) {
      var n = String(name || '').trim();
      var c = normCode(code);
      if (!n || !/^[A-Z0-9]{6}$/.test(c)) return Promise.resolve({ ok: false, error: 'invalid_credentials' });
      if (['gugudan', 'racing', 'addsub'].indexOf(game) < 0) return Promise.resolve({ ok: false, error: 'invalid_game' });
      if (!IS_CLOUD) {
        var db = demoRead();
        var s = findStudentByCredential(db, n, c);
        if (!s) return Promise.resolve({ ok: false, error: 'invalid_credentials' });
        var oldRow = null;
        db.game_progress.forEach(function (g) { if (g.studentId === s.id && g.game === game) oldRow = g; });
        var merged = mergeGameRow(oldRow, game, progress);
        merged.id = oldRow ? oldRow.id : uid();
        merged.studentId = s.id;
        db.game_progress = db.game_progress.filter(function (g) { return !(g.studentId === s.id && g.game === game); });
        db.game_progress.push(merged);
        demoWrite(db);
        return Promise.resolve({ ok: true, game: game, updated_at: merged.updated_at });
      }
      return anonRpc('save_game_progress', { p_name: n, p_code: c, p_game: game, p_progress: progress || {} })
        .then(function (res) {
          if (!res || typeof res !== 'object') return { ok: false, error: 'bad_response' };
          return res;
        });
    },

    /* ---------- v3: 수강료 납부 (원장님 전용 · 로컬 우선 + 클라우드 선택) ---------- */
    listTuition: function (ym) {
      ym = String(ym || monthStr(new Date())).slice(0, 7);
      var local = readTuitionLocal(ym);
      if (!IS_CLOUD || v3Cloud.tuition === 'local') {
        return Promise.resolve({ ok: true, source: 'local', records: local });
      }
      return rest('GET', '/rest/v1/tuition_payments?select=*&year_month=eq.' + encodeURIComponent(ym)).then(function (rows) {
        v3Cloud.tuition = 'cloud';
        var list = (rows || []).map(mapTuition);
        /* 클라우드에서 받은 이번 달 기록을 기기 캐시에도 반영 */
        var db = readTuitionDb();
        Object.keys(db.items).forEach(function (k) { if (db.items[k] && db.items[k].yearMonth === ym) delete db.items[k]; });
        list.forEach(function (r) { db.items[r.studentId + '|' + ym] = r; });
        writeTuitionDb(db);
        return { ok: true, source: 'cloud', records: list };
      }).catch(function (err) {
        if (isMissingTableErr(err)) v3Cloud.tuition = 'local';
        return { ok: true, source: 'local', records: local, fallback: true, error: (err && err.message) || '' };
      });
    },

    saveTuition: function (rec) {
      if (!rec || !rec.studentId) return Promise.reject(new Error('학생을 먼저 골라 주세요.'));
      var clean = {
        id: rec.id || '',
        studentId: String(rec.studentId),
        studentName: String(rec.studentName || '').slice(0, 30),
        yearMonth: String(rec.yearMonth || monthStr(new Date())).slice(0, 7),
        amount: clampInt(rec.amount, 0, 10000000, 0),
        status: rec.status === 'paid' ? 'paid' : 'unpaid',
        paidOn: rec.status === 'paid' ? String(rec.paidOn || '').slice(0, 10) : '',
        method: TUITION_METHODS.indexOf(rec.method) >= 0 ? rec.method : '',
        memo: String(rec.memo || '').slice(0, 120),
        updatedAt: nowIso()
      };
      var db = readTuitionDb();
      db.items[clean.studentId + '|' + clean.yearMonth] = clone(clean);
      if (clean.amount > 0) db.defaults[clean.studentId] = { amount: clean.amount, method: clean.method || 'transfer' };
      writeTuitionDb(db);
      if (!IS_CLOUD || v3Cloud.tuition === 'local') return Promise.resolve({ ok: true, source: 'local', record: clean, fallback: IS_CLOUD });
      return rest('POST', '/rest/v1/tuition_payments?on_conflict=student_id,year_month', {
        student_id: clean.studentId, year_month: clean.yearMonth, amount: clean.amount,
        status: clean.status, paid_on: clean.paidOn || null, method: clean.method,
        memo: clean.memo, updated_at: nowIso()
      }, 'resolution=merge-duplicates,return=representation').then(function (rows) {
        v3Cloud.tuition = 'cloud';
        return { ok: true, source: 'cloud', record: rows && rows[0] ? mapTuition(rows[0]) : clean };
      }).catch(function (err) {
        if (isMissingTableErr(err)) { v3Cloud.tuition = 'local'; return { ok: true, source: 'local', record: clean, fallback: true }; }
        return { ok: false, source: 'local', record: clean, error: (err && err.message) || 'save_failed' };
      });
    },

    getTuitionDefault: function (studentId) {
      var db = readTuitionDb();
      var d = db.defaults[String(studentId)];
      return (d && typeof d === 'object') ? { amount: clampInt(d.amount, 0, 10000000, 0), method: TUITION_METHODS.indexOf(d.method) >= 0 ? d.method : '' } : null;
    },

    /* ---------- v3: 숙제 완료 기록 (+30🪙) ---------- */
    listHomework: function (date) {
      date = String(date || todayStr()).slice(0, 10);
      var local = readHomeworkLocal(date);
      if (!IS_CLOUD || v3Cloud.homework === 'local') {
        return Promise.resolve({ ok: true, source: 'local', records: local });
      }
      return rest('GET', '/rest/v1/homework_logs?select=*&hw_date=eq.' + date).then(function (rows) {
        v3Cloud.homework = 'cloud';
        var list = (rows || []).map(mapHomework);
        var db = readHomeworkLocalDb();
        Object.keys(db.records).forEach(function (k) { if (db.records[k] && db.records[k].date === date) delete db.records[k]; });
        list.forEach(function (r) { db.records[r.studentId + '|' + date] = r; });
        writeHomeworkLocalDb(db);
        return { ok: true, source: 'cloud', records: list };
      }).catch(function (err) {
        if (isMissingTableErr(err)) v3Cloud.homework = 'local';
        return { ok: true, source: 'local', records: local, fallback: true, error: (err && err.message) || '' };
      });
    },

    saveHomework: function (rec) {
      if (!rec || !rec.studentId) return Promise.reject(new Error('학생을 먼저 골라 주세요.'));
      var clean = {
        id: rec.id || '',
        studentId: String(rec.studentId),
        studentName: String(rec.studentName || '').slice(0, 30),
        date: String(rec.date || todayStr()).slice(0, 10),
        done: rec.done !== false,
        coins: clampInt(rec.coins, 0, 100000, 0),
        note: String(rec.note || '').slice(0, 120),
        updatedAt: nowIso()
      };
      var db = readHomeworkLocalDb();
      var k = clean.studentId + '|' + clean.date;
      if (clean.done) db.records[k] = clone(clean); else delete db.records[k];
      writeHomeworkLocalDb(db);
      if (!IS_CLOUD || v3Cloud.homework === 'local') return Promise.resolve({ ok: true, source: 'local', record: clean, fallback: IS_CLOUD });
      if (!clean.done) {
        return rest('DELETE', '/rest/v1/homework_logs?student_id=eq.' + encodeURIComponent(clean.studentId) + '&hw_date=eq.' + clean.date, undefined, 'return=minimal')
          .then(function () { return { ok: true, source: 'cloud', record: clean }; })
          .catch(function (err) {
            if (isMissingTableErr(err)) { v3Cloud.homework = 'local'; return { ok: true, source: 'local', record: clean, fallback: true }; }
            return { ok: false, source: 'local', record: clean, error: (err && err.message) || 'save_failed' };
          });
      }
      return rest('POST', '/rest/v1/homework_logs?on_conflict=student_id,hw_date', {
        student_id: clean.studentId, hw_date: clean.date, done: true, coins_awarded: clean.coins,
        note: clean.note, updated_at: nowIso()
      }, 'resolution=merge-duplicates,return=representation').then(function (rows) {
        v3Cloud.homework = 'cloud';
        return { ok: true, source: 'cloud', record: rows && rows[0] ? mapHomework(rows[0]) : clean };
      }).catch(function (err) {
        if (isMissingTableErr(err)) { v3Cloud.homework = 'local'; return { ok: true, source: 'local', record: clean, fallback: true }; }
        return { ok: false, source: 'local', record: clean, error: (err && err.message) || 'save_failed' };
      });
    },

    /* 학부모·학생: 오늘 숙제 보상 배지용 확인 (없는 RPC 면 null → 기기 기록으로 폴백) */
    getHomeworkStatus: function (name, code, date) {
      var n = String(name || '').trim();
      var c = normCode(code);
      date = String(date || todayStr()).slice(0, 10);
      if (!IS_CLOUD || !/^[A-Z0-9]{6}$/.test(c)) {
        var hit = null;
        var ldb = readHomeworkLocalDb();
        Object.keys(ldb.records).forEach(function (k) {
          var r = ldb.records[k];
          if (r && r.done && r.date === date && normName(r.studentName) === normName(n)) hit = r;
        });
        return Promise.resolve({ ok: true, date: date, done: !!hit, coins: hit ? (hit.coins || 30) : 0, source: 'local' });
      }
      return anonRpc('get_homework_status', { p_name: n, p_code: c, p_date: date }).then(function (res) {
        if (!res || typeof res !== 'object') return null;
        return res;
      }).catch(function () { return null; });
    },

    /* 숙제 보상 코인을 클라우드 game_progress(addsub)에도 반영한다 (실패해도 조용히 무시) */
    grantHomeworkCoins: function (student, amount) {
      amount = Math.round(Number(amount) || 0);
      if (!IS_CLOUD || !student || !student.name || !student.code || !amount) return Promise.resolve({ ok: false, skipped: true });
      return Store.getGameProgress(student.name, student.code).then(function (res) {
        if (!res || !res.ok) return { ok: false };
        var prog = res.progress || {};
        var cur = prog.addsub;
        if (!cur && amount < 0) return { ok: true, skipped: true };
        var nextCoins = Math.max(0, ((cur && Number(cur.coins)) || 0) + amount);
        return Store.saveGameProgress(student.name, student.code, 'addsub', {
          coins: nextCoins,
          best_by_mode: (cur && cur.best_by_mode) || {}
        }).then(function (r) { return r || { ok: false }; });
      }).catch(function () { return { ok: false }; });
    },

    v3Status: function () { return { tuition: v3Cloud.tuition, homework: v3Cloud.homework }; },

    /* ---------- v4: 일정 · 휴원 (로컬 우선 + 클라우드 선택) ---------- */
    /* 기기에 캐시된 일정만 동기로 읽는다 (네트워크 요청 없음) */
    peekEventsLocal: function () {
      return clone(readEventsLocal());
    },

    listEvents: function (opts) {
      opts = opts || {};
      var local = readEventsLocal();
      if (!IS_CLOUD || v4Cloud.events === 'local') {
        return Promise.resolve({ ok: true, source: 'local', items: local });
      }
      return anonGet('/rest/v1/study_events?select=*&order=start_date.asc,end_date.asc').then(function (rows) {
        v4Cloud.events = 'cloud';
        var cloud = sortEvents((rows || []).map(mapEvent).filter(function (e) { return e && e.startDate; }));
        /* 클라우드에 아직 없는 기기 저장 일정은 지우지 않고 합친다 (SQL 실행 전에 적어 둔 일정 보호) */
        var cloudIds = {};
        cloud.forEach(function (e) { if (e.id) cloudIds[e.id] = true; });
        var localOnly = local.filter(function (e) { return e.id && !cloudIds[e.id]; });
        var merged = sortEvents(cloud.concat(localOnly));
        var db = readEventsDb();
        db.items = clone(merged);
        writeEventsDb(db);
        if (opts.pushLocal && localOnly.length) {
          localOnly.forEach(function (e) { Store.saveEvent(e).catch(function () {}); });
        }
        return { ok: true, source: 'cloud', items: merged, localOnly: localOnly.length };
      }).catch(function (err) {
        if (isMissingTableErr(err)) v4Cloud.events = 'local';
        return { ok: true, source: 'local', items: local, fallback: true, error: (err && err.message) || '' };
      });
    },

    saveEvent: function (rec) {
      var clean = cleanEvent(rec);
      if (!clean) return Promise.reject(new Error('일정 날짜를 확인해 주세요.'));
      if (!clean.id) clean.id = uid();
      clean.updatedAt = nowIso();
      var db = readEventsDb();
      db.items = sortEvents(db.items.map(function (x) { return cleanEvent(x); }).filter(Boolean).filter(function (x) { return x.id !== clean.id; }).concat([clone(clean)]));
      writeEventsDb(db);
      if (!IS_CLOUD || v4Cloud.events === 'local') return Promise.resolve({ ok: true, source: 'local', record: clean, fallback: IS_CLOUD });
      return rest('POST', '/rest/v1/study_events?on_conflict=id', {
        id: clean.id, type: clean.type, title: clean.title,
        start_date: clean.startDate, end_date: clean.endDate,
        note: clean.note, updated_at: nowIso()
      }, 'resolution=merge-duplicates,return=representation').then(function (rows) {
        v4Cloud.events = 'cloud';
        return { ok: true, source: 'cloud', record: rows && rows[0] ? mapEvent(rows[0]) : clean };
      }).catch(function (err) {
        if (isMissingTableErr(err)) { v4Cloud.events = 'local'; return { ok: true, source: 'local', record: clean, fallback: true }; }
        return { ok: false, source: 'local', record: clean, error: (err && err.message) || 'save_failed' };
      });
    },

    deleteEvent: function (id) {
      id = String(id || '');
      var db = readEventsDb();
      db.items = sortEvents(db.items.map(function (x) { return cleanEvent(x); }).filter(Boolean).filter(function (x) { return x.id !== id; }));
      writeEventsDb(db);
      if (!IS_CLOUD || v4Cloud.events === 'local') return Promise.resolve({ ok: true, source: 'local', fallback: IS_CLOUD });
      return rest('DELETE', '/rest/v1/study_events?id=eq.' + encodeURIComponent(id), undefined, 'return=minimal')
        .then(function () { v4Cloud.events = 'cloud'; return { ok: true, source: 'cloud' }; })
        .catch(function (err) {
          if (isMissingTableErr(err)) { v4Cloud.events = 'local'; return { ok: true, source: 'local', fallback: true }; }
          return { ok: false, source: 'local', error: (err && err.message) || 'delete_failed' };
        });
    },

    v4Status: function () { return { events: v4Cloud.events }; },

    /* ---------- v5: 역할 · 선생님 관리 · 게임 관리 ---------- */
    getAdminRole: function () { return adminProfile.role || 'teacher'; },

    /* 등록된 admins 목록 (원장님 계정만 전체 조회 — RLS: 본인 행 또는 is_owner()) */
    listAdmins: function () {
      if (!IS_CLOUD) {
        return Promise.resolve({ ok: true, schemaReady: true, items: [{ userId: 'demo-owner', role: 'owner', memo: '원장님 (체험)', createdAt: '' }] });
      }
      return rest('GET', '/rest/v1/admins?select=*&order=created_at.asc')
        .then(function (rows) {
          var list = rows || [];
          var hasRole = list.some(function (r) { return r && (r.role === 'owner' || r.role === 'teacher'); });
          return {
            ok: true, schemaReady: hasRole,
            items: list.map(function (r) {
              var role = (r.role === 'owner' || r.role === 'teacher') ? r.role : (/원장/.test(String(r.memo || '')) ? 'owner' : 'teacher');
              return { userId: r.user_id, role: role, memo: r.memo || '', createdAt: r.created_at || '' };
            })
          };
        })
        .catch(function (err) {
          if (err && (err.status === 401 || err.code === 'session_expired' || err.code === 'no_session')) throw err;
          return { ok: false, schemaReady: false, items: [], error: (err && err.message) || '목록을 불러오지 못했어요.' };
        });
    },

    /* 전체 학생의 게임 기록 (원장님·선생님 공용 — RLS: is_admin()) */
    listGameProgress: function () {
      if (!IS_CLOUD) {
        return Promise.resolve(demoRead().game_progress.map(function (r) { return clone(r); }));
      }
      return rest('GET', '/rest/v1/game_progress?select=*').then(function (rows) {
        return (rows || []).map(mapGameRow);
      });
    },

    /* 학생·게임별 코인 수정 (없는 행이면 새로 만들고, 나머지 기록은 그대로) */
    saveGameCoins: function (studentId, game, coins) {
      coins = clampInt(coins, 0, 10000000, 0);
      if (!studentId) return Promise.reject(new Error('학생을 먼저 골라 주세요.'));
      if (['gugudan', 'racing', 'addsub'].indexOf(game) < 0) return Promise.reject(new Error('알 수 없는 게임이에요.'));
      if (!IS_CLOUD) {
        var db = demoRead();
        var found = null;
        db.game_progress.forEach(function (g) { if (g.studentId === studentId && g.game === game) found = g; });
        if (found) {
          found.coins = coins;
          found.updated_at = nowIso();
        } else {
          var row = mergeGameRow(null, game, { coins: coins });
          row.studentId = studentId;
          db.game_progress.push(row);
          found = row;
        }
        demoWrite(db);
        return Promise.resolve(clone(found));
      }
      var now = nowIso();
      return rest('POST', '/rest/v1/game_progress?on_conflict=student_id,game', {
        student_id: studentId, game: game, coins: coins, updated_at: now
      }, 'resolution=merge-duplicates,return=representation').then(function (rows) {
        return rows && rows[0] ? mapGameRow(rows[0]) : { studentId: studentId, game: game, coins: coins, updated_at: now };
      });
    },

    /* 데모 모드 전용 도우미 */
    demoReset: demoReset,
    isDemo: !IS_CLOUD
  };

  window.GWStore = Store;
})();
