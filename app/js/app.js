/* =========================================================
   구월서 공부방 — 앱 화면 (app.js)
   ---------------------------------------------------------
   하단 3탭: 출결·관리(원장님) / 학부모 / 수학게임
   화면은 모두 이 파일 하나에서 그린다. 데이터는 store.js.
   ========================================================= */
(function () {
  'use strict';

  var Store = window.GWStore;
  var RC = window.GWReportCard;
  var CFG = window.GUWOLSEO_CONFIG || {};

  /* ---------------------------------------------------- 작은 도구 */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function todayStr() { return Store.todayStr(); }
  function monthOf(dateStr) { return String(dateStr || '').slice(0, 7); }

  function addDays(dateStr, n) {
    var p = dateStr.split('-');
    var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]) + n);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function addMonths(ym, n) {
    var p = ym.split('-');
    var d = new Date(Number(p[0]), Number(p[1]) - 1 + n, 1);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1);
  }
  function ymLabel(ym) {
    var p = String(ym || '').split('-');
    if (p.length < 2) return ym || '';
    return p[0] + '년 ' + parseInt(p[1], 10) + '월';
  }
  function shortDate(dateStr) {
    var p = String(dateStr || '').split('-');
    if (p.length < 3) return dateStr || '';
    return parseInt(p[1], 10) + '.' + p[2];
  }
  function weekdayOf(dateStr) {
    var p = dateStr.split('-');
    var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    return ['일', '월', '화', '수', '목', '금', '토'][d.getDay()];
  }
  function koDate(dateStr) {
    var p = String(dateStr || '').split('-');
    if (p.length < 3) return dateStr || '';
    return parseInt(p[1], 10) + '월 ' + parseInt(p[2], 10) + '일 (' + weekdayOf(dateStr) + ')';
  }
  function dateFromYmd(ym, day) { return ym + '-' + pad2(day); }
  function daysInMonth(ym) {
    var p = ym.split('-');
    return new Date(Number(p[0]), Number(p[1]), 0).getDate();
  }
  function firstWeekday(ym) {
    var p = ym.split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, 1).getDay();
  }
  function isoToLocalDate(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { window.localStorage.setItem(k, String(v)); } catch (e) {} }
  function lsNum(k) {
    var v = parseInt(lsGet(k), 10);
    return (isFinite(v) && v > 0) ? Math.floor(v) : 0;
  }

  var toastTimer = null;
  function toast(msg) {
    var el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2400);
  }

  /* 클립보드 복사 + 차단 시 폴백 */
  function copyText(text) {
    function fallback() {
      return new Promise(function (resolve) {
        try {
          var ta = document.createElement('textarea');
          ta.value = text;
          ta.setAttribute('readonly', '');
          ta.style.position = 'fixed';
          ta.style.top = '-1000px';
          ta.style.left = '-1000px';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.focus();
          ta.select();
          ta.setSelectionRange(0, ta.value.length);
          var ok = false;
          try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
          document.body.removeChild(ta);
          resolve(!!ok);
        } catch (e) { resolve(false); }
      });
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(fallback);
    }
    return fallback();
  }

  function copyOrShow(text, okMsg, title) {
    return copyText(text).then(function (ok) {
      if (ok) { toast(okMsg || '복사했어요'); return; }
      openSheet({
        title: title || '복사할 문구',
        bodyHtml:
          '<p class="sheet-msg">이 브라우저에서는 자동 복사가 막혀 있어요. 아래 글을 길게 눌러 전체 선택한 뒤 복사해 주세요.</p>' +
          '<textarea class="textarea copy-box" id="copyBox" readonly>' + esc(text) + '</textarea>' +
          '<div class="sheet-actions"><button type="button" class="btn btn-primary" data-close>확인</button></div>',
        onMount: function (sheet) {
          var box = $('#copyBox', sheet);
          if (box) { box.focus(); box.select(); }
        }
      });
    });
  }

  /* ---------------------------------------------------- 시트(바텀 모달) */
  function openSheet(opts) {
    var root = $('#modalRoot');
    root.innerHTML =
      '<div class="modal">' +
        '<div class="modal-backdrop" data-close></div>' +
        '<div class="sheet" role="dialog" aria-modal="true" aria-label="' + esc(opts.title || '') + '">' +
          '<div class="sheet-head">' +
            '<h2 class="sheet-title">' + esc(opts.title || '') + '</h2>' +
            '<button type="button" class="sheet-close" data-close aria-label="닫기">✕</button>' +
          '</div>' +
          opts.bodyHtml +
        '</div>' +
      '</div>';
    var sheet = $('.sheet', root);
    $$('[data-close]', root).forEach(function (b) { b.addEventListener('click', closeSheet); });
    if (typeof opts.onMount === 'function') opts.onMount(sheet);
    return sheet;
  }
  function closeSheet() { $('#modalRoot').innerHTML = ''; }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if ($('#modalRoot').innerHTML) { closeSheet(); return; }
      if (!$('#gameOverlay').hidden) closeGameOverlay(false);
    }
  });

  /* ---------------------------------------------------- 상태 */
  var State = {
    tab: 'teacher',
    /* v5 — 지금 로그인한 교사 역할: 'owner'(원장님) | 'teacher'(선생님) */
    role: 'teacher',
    roleMemo: '',
    teacher: {
      phase: 'checking', /* checking | gate | workspace */
      session: null,
      gateError: '',
      busy: false,
      sub: 'students',
      students: [],
      attendance: [],
      scores: [],
      loadedMonths: {},
      dataLoading: true,
      dataError: '',
      attDate: todayStr(),
      scoreStudentId: null,
      reportStudentId: null,
      reportMonth: monthOf(todayStr()),
      reportComment: '',
      reportCommentFor: '',
      reportSaving: false,
      reportSaveMsg: '',
      pendingNotes: {},
      /* v3 — 수강료 납부 (원장님 전용) */
      tuitionMonth: monthOf(todayStr()),
      tuition: [],
      tuitionSource: '',       /* 'cloud' | 'local' */
      tuitionLoading: false,
      tuitionLoaded: '',
      /* v3 — 숙제 완료 (+30🪙) */
      homework: [],
      homeworkSource: '',
      homeworkLoadedDate: '',
      /* v5 — 게임 관리 (원장님·선생님 공용) */
      gameRows: [],
      gameStudentId: null,
      /* v5 — 선생님 관리 (원장님 전용) */
      staffList: [],
      staffLoading: false,
      staffLoaded: false,
      staffSchemaReady: true,
      staffError: '',
      staffEmail: '',
      staffMemo: ''
    },
    parent: {
      phase: 'login', /* checking | login | dashboard */
      session: null,
      error: '',
      busy: false,
      name: '',
      code: '',
      remember: true,
      calMonth: monthOf(todayStr()),
      hwCheckedKey: '',
      hwDoneToday: false
    },
    games: {
      phase: 'login', /* login | lobby */
      session: null,
      name: '',
      code: '',
      error: '',
      busy: false,
      queue: [],
      activeGame: null,
      frameReady: false,
      overlayStatus: { cls: '', text: '' },
      hwCheckedKey: '',
      hwDoneToday: false
    },
    /* v4 — 공부방 일정·휴원 (모든 탭이 함께 읽는다) */
    events: { items: [], source: '', loaded: false, loading: false }
  };

  /* 게임 안의 game-bridge.js 가 '통합 앱 안(iframe)에서 열렸다'는 것을 알아채는 표식 */
  window.GWGameHost = { app: 'guwolseo', version: 1 };

  var GAMES = {
    gugudan: { key: 'gugudan', short: '무한의 구구단 계단', fallbackTitle: '구월서 무한의 구구단 계단', src: 'gugudan/index.html', icon: '🪜', cls: 'gc-gugudan', icoCls: 'gugudan' },
    racing: { key: 'racing', short: '블록 레이싱', fallbackTitle: '구월서 블록 레이싱', src: 'racing/index.html', icon: '🏎️', cls: 'gc-racing', icoCls: 'racing' },
    addsub: { key: 'addsub', short: '팡팡 덧셈·뺄셈', fallbackTitle: '구월서 팡팡 덧셈·뺄셈', src: 'addsub/index.html', icon: '🎈', cls: 'gc-addsub', icoCls: 'addsub' },
    /* 아래 5종은 루트(v11)에 이미 배포된 게임·방·랭킹을 같은 출처 상대 경로로 연다. */
    division: { key: 'division', short: '나눗셈 성 구출 대작전', fallbackTitle: '구월서 나눗셈 성 구출 대작전', src: '../division/index.html', icon: '⚔️', cls: 'gc-division', icoCls: 'division', external: true },
    /* v3 — 게임 3종에서 틀린 문제를 모아 다시 푸는 전용 페이지 (내부 페이지) */
    review: { key: 'review', short: '오답 다시 풀기', fallbackTitle: '구월서 오답 다시 풀기', src: 'review/index.html', icon: '🔥', cls: 'gc-review', icoCls: 'review' },
    multiply: { key: 'multiply', short: '로얄 곱셈 왕국', fallbackTitle: '구월서 로얄 곱셈 왕국', src: '../multiply/index.html', icon: '👑', cls: 'gc-multiply', icoCls: 'multiply', external: true },
    geometry: { key: 'geometry', short: '입체도형 챌린지', fallbackTitle: '구월서 입체도형 챌린지', src: '../geometry/index.html', icon: '🧊', cls: 'gc-geometry', icoCls: 'geometry', external: true },
    room: { key: 'room', short: '내 방 꾸미기', fallbackTitle: '내 방 꾸미기', src: '../room/index.html', icon: '🏠', cls: 'gc-room', icoCls: 'room', external: true },
    ranking: { key: 'ranking', short: '실시간 전체 랭킹', fallbackTitle: '공부방 랭킹 보드', src: '../ranking/index.html', icon: '🏆', cls: 'gc-ranking', icoCls: 'ranking', external: true }
  };
  var GAME_ORDER = ['addsub', 'gugudan', 'racing', 'division', 'multiply', 'geometry', 'room', 'ranking'];
  var ADDSUB_LEVELS = [
    { key: 'lv1', name: '10 이하', desc: '더하기·빼기 기초 (결과 0~10)' },
    { key: 'lv2', name: '20 이하', desc: '받아올림·내림 없는 1~2자리' },
    { key: 'lv3', name: '받아올림·내림', desc: '합 11~18 · 차 1~9 집중' },
    { key: 'lv4', name: '두 자리 도전', desc: '두 자리 ± 한/두 자리' }
  ];
  var ATT_STATUS = {
    present: { label: '출석', color: '#15803D' },
    late: { label: '지각', color: '#B45309' },
    absent: { label: '결석', color: '#DC2626' },
    makeup: { label: '보강', color: '#0369A1' }
  };
  var STATUS_ORDER = ['present', 'late', 'absent', 'makeup'];

  /* ---------------------------------------------------- 공용: 탭 */
  function setTab(tab, fromInit) {
    if (['teacher', 'parent', 'games'].indexOf(tab) < 0) tab = 'teacher';
    State.tab = tab;
    if (!fromInit) {
      try { history.replaceState(history.state, '', location.pathname + location.search + '#' + tab); } catch (e) {}
    }
    render();
    window.scrollTo(0, 0);
  }

  function renderTabbar() {
    $$('#tabbar .tab').forEach(function (b) {
      var on = b.getAttribute('data-tab') === State.tab;
      b.classList.toggle('active', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
  }

  function renderModeChip() {
    var chip = $('#modeChip');
    if (!chip) return;
    if (Store.isCloud) {
      chip.className = 'mode-chip cloud';
      chip.innerHTML = '<span class="dot"></span>클라우드';
      chip.title = 'Supabase 와 연결되어 있어요';
    } else {
      chip.className = 'mode-chip demo';
      chip.innerHTML = '<span class="dot"></span>데모';
      chip.title = '이 기기에만 저장되는 데모 모드예요';
    }
  }

  /* ---------- v5: 역할 ------------------------------------------------ */
  function isOwner() { return State.role === 'owner'; }
  function roleName() { return isOwner() ? '원장님' : '선생님'; }
  function roleBadgeText() { return isOwner() ? '👑 원장님' : '👩‍🏫 선생님'; }
  function roleMemoSuffix() {
    var m = String(State.roleMemo || '').trim();
    if (!m || m === '원장님' || m === '선생님') return '';
    return ' · ' + m;
  }
  function renderRoleChip() {
    var chip = $('#roleChip');
    if (!chip) return;
    var t = State.teacher;
    if (t.phase !== 'workspace' || !t.session) { chip.hidden = true; chip.innerHTML = ''; return; }
    var owner = isOwner();
    chip.hidden = false;
    chip.className = 'mode-chip role ' + (owner ? 'owner' : 'teacher');
    chip.innerHTML = '<span class="rc-txt">' + esc(roleBadgeText() + roleMemoSuffix()) + '</span>';
    chip.title = owner ? '원장님 권한 · 수강료 · 학생 삭제 · 선생님 관리' : '선생님 권한 · 출결 · 성적 · 숙제 · 리포트 · 일정 · 게임 관리';
    chip.setAttribute('aria-label', (owner ? '원장님' : '선생님') + ' 권한으로 로그인됨');
  }

  function render() {
    renderTabbar();
    renderModeChip();
    renderRoleChip();
    var main = $('#main');
    if (State.tab === 'teacher') { main.innerHTML = teacherHtml(); afterTeacherRender(); }
    else if (State.tab === 'parent') { main.innerHTML = parentHtml(); afterParentRender(); }
    else { main.innerHTML = gamesHtml(); afterGamesRender(); }
  }

  function demoBannerHtml() {
    if (!Store.isDemo) return '';
    return '<div class="banner"><span class="b-ico" aria-hidden="true">🧪</span>' +
      '<span class="b-body">데모 모드로 둘러보는 중이에요 · 이 기기의 브라우저에만 저장돼요.' +
      '<button type="button" class="link" data-act="show-setup">실제 저장소 연결 방법</button></span></div>';
  }

  function openSetupSheet() {
    openSheet({
      title: '실제 저장소(Supabase) 연결 방법',
      bodyHtml:
        '<p class="sheet-msg">지금은 데모 모드라서 학생·출결·성적이 <b>이 기기의 브라우저에만</b> 저장돼요. ' +
        '여러 기기에서 함께 쓰고 학부모가 자기 폰으로 조회하려면 무료 Supabase 를 연결하세요.</p>' +
        '<div class="info-box" style="line-height:1.7">' +
        '<b>1.</b> config.js 의 SUPABASE_URL · SUPABASE_ANON_KEY 에 값을 넣어요.<br>' +
        '<b>2.</b> supabase/schema.sql 을 Supabase SQL Editor 에서 한 번 실행해요.<br>' +
        '<b>3.</b> Authentication 에서 원장님 이메일 계정을 만들고 admins 에 등록해요.<br>' +
        '<b>4.</b> 다시 열면 원장님 이메일 로그인으로 바뀌어요.' +
        '</div>' +
        '<p class="sheet-msg" style="margin-top:12px">자세한 그림 순서는 README.md 에 그대로 적어 두었어요.</p>' +
        '<div class="sheet-actions"><button type="button" class="btn btn-primary" data-close>알겠어요</button></div>'
    });
  }

  /* =========================================================
     1) 원장님(출결·관리) 탭
     ========================================================= */
  function initTeacherAuth() {
    Store.getTeacherSession().then(function (s) {
      if (s && s.signedIn && s.isAdmin) {
        enterTeacherWorkspace(s);
      } else {
        State.teacher.phase = 'gate';
        State.teacher.session = s || null;
        State.role = 'teacher';
        State.roleMemo = '';
        if (s && s.signedIn && s.unknown) {
          State.teacher.gateError = '계정 정보를 확인하지 못했어요. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.';
        } else if (s && s.signedIn && !s.isAdmin) {
          State.teacher.gateError = '이 계정은 선생님(admins)으로 등록되어 있지 않아요. 원장님께 계정 등록을 요청해 주세요.';
        } else if (s && s.expired) {
          State.teacher.gateError = '로그인이 만료됐어요. 다시 로그인해 주세요.';
        }
        if (State.tab === 'teacher') render();
      }
    }).catch(function (err) {
      State.teacher.phase = 'gate';
      State.teacher.gateError = (err && err.message) || '로그인 상태를 확인하지 못했어요.';
      if (State.tab === 'teacher') render();
    });
  }

  function enterTeacherWorkspace(session) {
    State.teacher.session = session;
    State.teacher.phase = 'workspace';
    State.teacher.busy = false;
    State.teacher.sub = 'students';
    State.teacher.dataLoading = true;
    State.teacher.dataError = '';
    State.teacher.attDate = todayStr();
    State.teacher.reportMonth = monthOf(todayStr());
    State.teacher.loadedMonths = {};
    State.teacher.reportComment = '';
    State.teacher.reportCommentFor = '';
    State.teacher.tuitionMonth = monthOf(todayStr());
    State.teacher.tuition = [];
    State.teacher.tuitionSource = '';
    State.teacher.tuitionLoaded = '';
    State.teacher.tuitionLoading = false;
    State.teacher.homework = [];
    State.teacher.homeworkSource = '';
    State.teacher.homeworkLoadedDate = '';
    State.teacher.gameRows = [];
    State.teacher.gameStudentId = null;
    State.teacher.staffList = [];
    State.teacher.staffLoading = false;
    State.teacher.staffLoaded = false;
    State.teacher.staffSchemaReady = true;
    State.teacher.staffError = '';
    State.teacher.staffEmail = '';
    State.teacher.staffMemo = '';
    /* v5 — 역할: 'owner'(원장님) | 'teacher'(선생님). 미확인이면 안전하게 teacher */
    State.role = (session && session.role === 'owner') ? 'owner' : 'teacher';
    State.roleMemo = (session && session.memo) ? String(session.memo) : '';
    State.events.loaded = false;
    State.events.source = '';
    render();
    loadTeacherData();
    loadEvents({ pushLocal: true });
  }

  function monthRange(ym) {
    return { from: ym + '-01', to: ym + '-' + pad2(daysInMonth(ym)) };
  }

  function loadTeacherData() {
    State.teacher.dataLoading = true;
    State.teacher.dataError = '';
    var month = monthOf(State.teacher.attDate);
    var range = monthRange(month);
    var tuiMonth = State.teacher.tuitionMonth || monthOf(todayStr());
    var hwDate = State.teacher.attDate || todayStr();
    /* v5 — 수강료는 원장님만 불러온다 (선생님은 RLS 로도 0행). 게임 기록은 둘 다. */
    var tuitionP = isOwner() ? Store.listTuition(tuiMonth) : Promise.resolve({ ok: true, source: 'local', records: [] });
    var gameP = Store.listGameProgress().catch(function () { return []; });
    Promise.all([
      Store.listStudents(),
      Store.listScores(),
      Store.listAttendanceRange(range.from, range.to),
      tuitionP,
      Store.listHomework(hwDate),
      gameP
    ]).then(function (res) {
      var t = State.teacher;
      t.students = res[0] || [];
      t.scores = res[1] || [];
      t.attendance = res[2] || [];
      t.loadedMonths[month] = true;
      t.tuition = (res[3] && res[3].records) || [];
      t.tuitionSource = (res[3] && res[3].source) || 'local';
      t.tuitionLoaded = isOwner() ? tuiMonth : '';
      t.tuitionLoading = false;
      t.homework = (res[4] && res[4].records) || [];
      t.homeworkSource = (res[4] && res[4].source) || 'local';
      t.homeworkLoadedDate = hwDate;
      t.gameRows = res[5] || [];
      t.dataLoading = false;
      t.scoreStudentId = t.scoreStudentId || (t.students[0] && t.students[0].id) || null;
      t.reportStudentId = t.reportStudentId || (t.students[0] && t.students[0].id) || null;
      if (t.scoreStudentId && !findStudent(t.scoreStudentId)) t.scoreStudentId = (t.students[0] && t.students[0].id) || null;
      if (t.reportStudentId && !findStudent(t.reportStudentId)) t.reportStudentId = (t.students[0] && t.students[0].id) || null;
      if (t.gameStudentId && !findStudent(t.gameStudentId)) t.gameStudentId = null;
      if (State.tab === 'teacher') render();
      if (t.sub === 'report') loadReportComment();
    }).catch(function (err) {
      State.teacher.dataLoading = false;
      State.teacher.dataError = (err && err.message) || '데이터를 불러오지 못했어요.';
      if (State.tab === 'teacher') render();
    });
  }

  function ensureAttendanceMonth(ym) {
    var t = State.teacher;
    if (t.loadedMonths[ym] === true || t.loadedMonths[ym] === 'loading') return Promise.resolve();
    t.loadedMonths[ym] = 'loading';
    var range = monthRange(ym);
    return Store.listAttendanceRange(range.from, range.to).then(function (rows) {
      t.attendance = t.attendance.filter(function (a) { return a.date.slice(0, 7) !== ym; }).concat(rows || []);
      t.loadedMonths[ym] = true;
    }).catch(function () {
      delete t.loadedMonths[ym];
    });
  }

  function findStudent(id) {
    for (var i = 0; i < State.teacher.students.length; i++) if (State.teacher.students[i].id === id) return State.teacher.students[i];
    return null;
  }
  function attRecord(studentId, date) {
    for (var i = 0; i < State.teacher.attendance.length; i++) {
      var a = State.teacher.attendance[i];
      if (a.studentId === studentId && a.date === date) return a;
    }
    return null;
  }

  function teacherHtml() {
    var t = State.teacher;
    var html = demoBannerHtml();
    if (t.phase === 'checking') {
      return html + '<div class="card"><div class="empty"><div class="spinner" style="margin:0 auto 10px"></div>선생님 로그인 상태를 확인하고 있어요…</div></div>';
    }
    if (t.phase === 'gate') return html + teacherGateHtml();
    return html + teacherWorkspaceHtml();
  }

  function teacherGateHtml() {
    var t = State.teacher;
    var err = t.gateError ? '<div class="err-box" role="alert"><span aria-hidden="true">⚠️</span><span>' + esc(t.gateError) + '</span></div>' : '';
    if (Store.isDemo) {
      return '<div class="card gate">' +
        '<div class="gate-seal" aria-hidden="true">구</div>' +
        '<h2>원장님 모드</h2>' +
        '<p>출결 체크, 성적 기록, 월간 리포트를 만들 수 있는 선생님 화면이에요.<br>데모에서는 버튼 한 번으로 바로 체험할 수 있어요.</p>' +
        err +
        '<button type="button" class="btn btn-primary btn-block" id="gateDemoBtn" data-act="gate-demo"' + (t.busy ? ' disabled' : '') + '>' + (t.busy ? '여는 중…' : '체험 시작하기') + '</button>' +
        '<p class="gate-note">체험용 학생 3명(김하늘 · 박민준 · 이서준)과 출결·성적이 미리 들어 있어요.<br>기록은 이 기기의 브라우저에만 저장돼요.</p>' +
        '</div>';
    }
    return '<div class="card gate">' +
      '<div class="gate-seal" aria-hidden="true">구</div>' +
      '<h2>선생님 로그인</h2>' +
      '<p>원장님 또는 선생님 이메일과 비밀번호로 로그인하세요.</p>' +
      err +
      '<form id="teacherLoginForm" autocomplete="on">' +
        '<div class="field"><label class="label" for="tEmail">이메일</label>' +
          '<input class="input" id="tEmail" name="email" type="email" inputmode="email" autocomplete="username" placeholder="teacher@example.com" required></div>' +
        '<div class="field"><label class="label" for="tPw">비밀번호</label>' +
          '<input class="input" id="tPw" name="password" type="password" autocomplete="current-password" placeholder="비밀번호" required></div>' +
        '<button type="submit" class="btn btn-primary btn-block" id="tLoginBtn"' + (t.busy ? ' disabled' : '') + '>' + (t.busy ? '로그인 중…' : '로그인') + '</button>' +
      '</form>' +
      '<p class="gate-note">계정이 선생님(admins)으로 등록되어 있어야 들어올 수 있어요.<br>원장님은 수강료·학생 삭제·선생님 관리까지, 선생님은 출결·성적·숙제·리포트·일정·게임 관리를 할 수 있어요.</p>' +
      ((t.session && t.session.signedIn) ? '<div class="mt-12"><button type="button" class="btn btn-line btn-block" data-act="t-logout">다른 계정으로 로그인</button></div>' : '') +
      '</div>';
  }

  function teacherWorkspaceHtml() {
    var t = State.teacher;
    var sub = t.sub;
    var session = t.session || {};
    var owner = isOwner();
    var subLabel = session.demo ? '체험 모드 · 이 기기에만 저장' : (session.email || roleName());
    var roleLine = roleBadgeText() + roleMemoSuffix();
    var segItems = [
      { id: 'students', ico: '👧', label: '학생 관리' },
      { id: 'attendance', ico: '✔', label: '오늘 출결' },
      { id: 'scores', ico: '📝', label: '성적·평가' },
      { id: 'report', ico: '💌', label: '월간 리포트' },
      { id: 'games', ico: '🎮', label: '게임 관리' },
      { id: 'events', ico: '📅', label: '일정·휴원' }
    ];
    /* v5 — 수강료 · 선생님 관리는 원장님(owner) 메뉴에만 보인다 */
    if (owner) {
      segItems.push({ id: 'tuition', ico: '💰', label: '수강료' });
      segItems.push({ id: 'staff', ico: '👑', label: '선생님 관리' });
    }
    var seg = segItems.map(function (s) {
      return '<button type="button" class="' + (sub === s.id ? 'active' : '') + '" data-act="t-sub" data-sub="' + s.id + '"' +
        (sub === s.id ? ' aria-pressed="true"' : ' aria-pressed="false"') + '>' +
        '<span class="seg-ico" aria-hidden="true">' + s.ico + '</span><span>' + s.label + '</span></button>';
    }).join('');

    var body = '';
    if (t.dataError) {
      body += '<div class="err-box" role="alert"><span aria-hidden="true">⚠️</span><span>' + esc(t.dataError) + '</span></div>' +
        '<button type="button" class="btn btn-soft btn-block" data-act="t-reload">다시 불러오기</button>';
    } else if (t.dataLoading) {
      body += '<div class="card"><div class="empty"><div class="spinner" style="margin:0 auto 10px"></div>학생과 기록을 불러오는 중이에요…</div></div>';
    } else {
      if (sub === 'students') body += studentsViewHtml();
      else if (sub === 'attendance') body += attendanceViewHtml();
      else if (sub === 'scores') body += scoresViewHtml();
      else if (sub === 'games') body += gamesAdminViewHtml();
      else if (sub === 'tuition') body += owner ? tuitionViewHtml() : ownerOnlyViewHtml('수강료');
      else if (sub === 'staff') body += owner ? staffViewHtml() : ownerOnlyViewHtml('선생님 관리');
      else if (sub === 'events') body += eventsViewHtml();
      else body += reportViewHtml();
    }

    return '<div class="teacher-head">' +
      '<div class="th-hello">' +
        '<div class="th-title">' + roleName() + ', 안녕하세요!</div>' +
        '<div class="th-sub"><span class="role-pill ' + (owner ? 'owner' : 'teacher') + '">' + esc(roleLine) + '</span> · ' + esc(subLabel) + '</div>' +
      '</div>' +
      '<button type="button" class="btn btn-sm btn-line" data-act="t-logout">로그아웃</button>' +
      '</div>' +
      '<div class="segment" role="group" aria-label="선생님 메뉴">' + seg + '</div>' +
      body;
  }

  /* v5 — 선생님(teacher)이 직접 들어온 원장님 전용 메뉴: 잠금 안내만 보여 준다 */
  function ownerOnlyViewHtml(feature) {
    return '<div class="card locked-card" id="ownerOnlyNotice" role="alert">' +
      '<div class="empty"><span class="e-ico" aria-hidden="true">🔒</span>' +
      '<b class="lk-title">원장님 전용 메뉴예요</b><br>' +
      esc(feature) + '는 원장님 계정에서만 볼 수 있어요.<br>출결·성적·숙제·리포트·일정·게임 관리는 그대로 사용할 수 있어요.' +
      '</div>' +
      '<div class="btn-row" style="margin-top:10px"><button type="button" class="btn btn-primary btn-block" data-act="t-sub" data-sub="students">학생 관리로 돌아가기</button></div>' +
      '</div>';
  }

  /* ---------- 학생 관리 ---------- */
  function studentsViewHtml() {
    var t = State.teacher;
    if (!t.students.length) {
      return '<div class="sec-head"><h2 class="sec-title">우리 학생</h2>' +
        '<button type="button" class="btn btn-primary btn-sm" data-act="add-student">＋ 학생 추가</button></div>' +
        '<div class="card"><div class="empty"><span class="e-ico" aria-hidden="true">👧</span>아직 등록한 학생이 없어요.<br>‘학생 추가’를 눌러 첫 학생을 등록해 보세요.</div></div>';
    }
    var cards = t.students.map(function (s, i) {
      var initial = Array.from(s.name || '?')[0] || '?';
      var sub = [s.school, s.grade].filter(function (x) { return x; }).join(' · ') || '학교 · 학년 정보 없음';
      return '<div class="card stu-card" data-student-id="' + esc(s.id) + '">' +
        '<div class="stu-top">' +
          '<div class="avatar a' + (i % 6) + '" aria-hidden="true">' + esc(initial) + '</div>' +
          '<div class="stu-id">' +
            '<div class="stu-name">' + esc(s.name) + '</div>' +
            '<div class="stu-sub">' + esc(sub) + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="code-row">' +
          '<span class="code-label">접속 코드</span>' +
          '<span class="code-value" data-code-for="' + esc(s.id) + '" aria-label="접속 코드 ' + esc(s.code) + '">' + esc(s.code) + '</span>' +
          '<button type="button" class="code-copy" data-act="copy-code" data-id="' + esc(s.id) + '" aria-label="' + esc(s.name) + ' 접속 코드 복사" title="코드 복사">📋</button>' +
        '</div>' +
        (s.memo ? '<p class="stu-memo">' + esc(s.memo) + '</p>' : '') +
        (s.phone ? '<div class="stu-phone">학부모 연락처 · ' + esc(s.phone) + '</div>' : '') +
        '<div class="stu-actions">' +
          '<button type="button" class="btn btn-sm btn-soft" data-act="share-code" data-id="' + esc(s.id) + '">💬 안내 문구 복사</button>' +
          '<button type="button" class="btn btn-sm btn-line" data-act="reissue-code" data-id="' + esc(s.id) + '">코드 재발급</button>' +
          '<button type="button" class="btn btn-sm btn-line" data-act="edit-student" data-id="' + esc(s.id) + '">수정</button>' +
          (isOwner() ? '<button type="button" class="btn btn-sm btn-danger" data-act="delete-student" data-id="' + esc(s.id) + '">삭제</button>' : '') +
        '</div>' +
      '</div>';
    }).join('');
    return '<div class="sec-head"><h2 class="sec-title">우리 학생 <span class="sec-sub">' + t.students.length + '명</span></h2>' +
      '<button type="button" class="btn btn-primary btn-sm" data-act="add-student">＋ 학생 추가</button></div>' +
      cards +
      '<p class="hint" style="margin:2px 4px 0">접속 코드는 학부모 조회와 수학게임 로그인에 함께 쓰는 6자리 열쇠예요. 학생·학부모에게만 알려 주세요.</p>';
  }

  function openStudentSheet(student) {
    var isEdit = !!student;
    var s = student || { name: '', school: '', grade: '', memo: '', phone: '' };
    openSheet({
      title: isEdit ? '학생 정보 수정' : '학생 추가',
      bodyHtml:
        '<form id="studentForm" autocomplete="off">' +
          '<div class="field"><label class="label" for="sfName">이름 <span class="opt">(필수)</span></label>' +
            '<input class="input big-name" id="sfName" maxlength="20" placeholder="예: 김하늘" value="' + esc(s.name) + '" required></div>' +
          '<div class="field-row">' +
            '<div class="field"><label class="label" for="sfSchool">학교 <span class="opt">(선택)</span></label>' +
              '<input class="input" id="sfSchool" maxlength="30" placeholder="예: 구월초등학교" value="' + esc(s.school) + '"></div>' +
            '<div class="field"><label class="label" for="sfGrade">학년 <span class="opt">(선택)</span></label>' +
              '<input class="input" id="sfGrade" maxlength="20" placeholder="예: 4학년" value="' + esc(s.grade) + '"></div>' +
          '</div>' +
          '<div class="field"><label class="label" for="sfPhone">학부모 연락처 <span class="opt">(선택 · 비공개)</span></label>' +
            '<input class="input" id="sfPhone" type="tel" maxlength="20" placeholder="예: 010-1234-5678" value="' + esc(s.phone) + '"></div>' +
          '<div class="field"><label class="label" for="sfMemo">메모 <span class="opt">(선택 · 선생님만 봐요)</span></label>' +
            '<textarea class="textarea" id="sfMemo" maxlength="240" rows="2" placeholder="예: 분수 계산을 좋아하고 숙제를 성실히 해와요.">' + esc(s.memo) + '</textarea></div>' +
          '<div class="err-box" id="sfErr" role="alert" hidden></div>' +
          '<div class="sheet-actions">' +
            '<button type="button" class="btn btn-line" data-close>취소</button>' +
            '<button type="submit" class="btn btn-primary" id="sfSave">' + (isEdit ? '저장' : '학생 추가') + '</button>' +
          '</div>' +
        '</form>',
      onMount: function (sheet) {
        var form = $('#studentForm', sheet);
        var errBox = $('#sfErr', sheet);
        var saveBtn = $('#sfSave', sheet);
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          var data = {
            name: $('#sfName', sheet).value.trim(),
            school: $('#sfSchool', sheet).value.trim(),
            grade: $('#sfGrade', sheet).value.trim(),
            phone: $('#sfPhone', sheet).value.trim(),
            memo: $('#sfMemo', sheet).value.trim()
          };
          if (!data.name) { showErr(errBox, '학생 이름을 입력해 주세요.'); return; }
          errBox.hidden = true;
          saveBtn.disabled = true; saveBtn.textContent = '저장 중…';
          var p = isEdit ? Store.updateStudent(student.id, data) : Store.addStudent(data);
          p.then(function (rec) {
            var t = State.teacher;
            if (isEdit) {
              t.students = t.students.map(function (x) { return x.id === rec.id ? rec : x; });
              toast(rec.name + ' 학생 정보를 저장했어요');
            } else {
              t.students.push(rec);
              if (!t.scoreStudentId) t.scoreStudentId = rec.id;
              if (!t.reportStudentId) t.reportStudentId = rec.id;
              toast(rec.name + ' 학생을 추가했어요 · 코드 ' + rec.code);
            }
            closeSheet();
            render();
          }).catch(function (err) {
            saveBtn.disabled = false; saveBtn.textContent = isEdit ? '저장' : '학생 추가';
            showErr(errBox, (err && err.message) || '저장하지 못했어요.');
          });
        });
        setTimeout(function () { var n = $('#sfName', sheet); if (n) n.focus(); }, 60);
      }
    });
  }

  function showErr(el, msg) {
    if (!el) return;
    el.innerHTML = '<span aria-hidden="true">⚠️</span><span>' + esc(msg) + '</span>';
    el.hidden = false;
  }

  function buildShareText(student) {
    var appUrl = String(CFG.APP_URL || '').trim();
    if (!appUrl && location.protocol.indexOf('http') === 0) {
      appUrl = location.origin + location.pathname.replace(/index\.html?$/i, '');
    }
    var lines = [
      '[구월서 공부방] 학부모님 안내',
      '',
      student.name + ' 학생의 학부모 조회 코드는 ' + student.code + ' 입니다.',
      '',
      "👉 구월서 공부방 앱 아래 '학부모' 탭에서",
      "   이름 '" + student.name + "', 코드 '" + student.code + "'를 입력하시면",
      '   우리 아이의 출결·성적·수학게임 현황을 보실 수 있어요.',
      '',
      '· 다른 친구 정보는 보이지 않아요.',
      '· 코드는 가족끼리만 공유해 주세요.'
    ];
    if (appUrl) { lines.push(''); lines.push('앱 주소: ' + appUrl); }
    return lines.join('\n');
  }

  function copyCode(id) {
    var s = findStudent(id);
    if (!s) return;
    copyOrShow(s.code, s.name + ' 코드 ' + s.code + ' 를 복사했어요', '접속 코드');
  }

  function shareCode(id) {
    var s = findStudent(id);
    if (!s) return;
    copyOrShow(buildShareText(s), s.name + ' 학부모 안내 문구를 복사했어요', '학부모 안내 문구');
  }

  function confirmReissue(id) {
    var s = findStudent(id);
    if (!s) return;
    openSheet({
      title: '접속 코드를 새로 발급할까요?',
      bodyHtml:
        '<p class="sheet-msg"><b>' + esc(s.name) + '</b> 학생의 지금 코드 <b>' + esc(s.code) + '</b> 는 더 이상 쓸 수 없게 돼요.<br>' +
        '학부모님께 새 코드를 다시 안내해 주세요.</p>' +
        '<div class="err-box" id="reissueErr" role="alert" hidden></div>' +
        '<div class="sheet-actions">' +
          '<button type="button" class="btn btn-line" data-close>취소</button>' +
          '<button type="button" class="btn btn-primary" id="reissueYes">새 코드 발급</button>' +
        '</div>',
      onMount: function (sheet) {
        var btn = $('#reissueYes', sheet);
        var errBox = $('#reissueErr', sheet);
        btn.addEventListener('click', function () {
          btn.disabled = true; btn.textContent = '발급 중…';
          Store.reissueCode(id).then(function (rec) {
            var t = State.teacher;
            t.students = t.students.map(function (x) { return x.id === rec.id ? rec : x; });
            closeSheet();
            render();
            toast('새 코드를 발급했어요 · ' + rec.code);
          }).catch(function (err) {
            btn.disabled = false; btn.textContent = '새 코드 발급';
            showErr(errBox, (err && err.message) || '코드를 발급하지 못했어요.');
          });
        });
      }
    });
  }

  function confirmDeleteStudent(id) {
    /* v5 — 학생 완전 삭제는 원장님(owner) 전용 */
    if (!isOwner()) { toast('원장님 전용 메뉴예요'); return; }
    var s = findStudent(id);
    if (!s) return;
    openSheet({
      title: '학생을 삭제할까요?',
      bodyHtml:
        '<p class="sheet-msg"><b>' + esc(s.name) + '</b> 학생을 삭제하면 이 학생의 출결·성적·월간 한마디·게임 기록이 모두 함께 지워져요.<br>되돌릴 수 없어요.</p>' +
        '<div class="err-box" id="delErr" role="alert" hidden></div>' +
        '<div class="sheet-actions">' +
          '<button type="button" class="btn btn-line" data-close>취소</button>' +
          '<button type="button" class="btn btn-danger" id="delYes">삭제</button>' +
        '</div>',
      onMount: function (sheet) {
        var btn = $('#delYes', sheet);
        var errBox = $('#delErr', sheet);
        btn.addEventListener('click', function () {
          btn.disabled = true; btn.textContent = '삭제 중…';
          Store.deleteStudent(id).then(function () {
            var t = State.teacher;
            t.students = t.students.filter(function (x) { return x.id !== id; });
            t.attendance = t.attendance.filter(function (a) { return a.studentId !== id; });
            t.scores = t.scores.filter(function (x) { return x.studentId !== id; });
            if (t.scoreStudentId === id) t.scoreStudentId = (t.students[0] && t.students[0].id) || null;
            if (t.reportStudentId === id) { t.reportStudentId = (t.students[0] && t.students[0].id) || null; t.reportCommentFor = ''; }
            closeSheet();
            render();
            toast(s.name + ' 학생을 삭제했어요');
          }).catch(function (err) {
            btn.disabled = false; btn.textContent = '삭제';
            showErr(errBox, (err && err.message) || '삭제하지 못했어요.');
          });
        });
      }
    });
  }

  /* ---------- 오늘 출결 ---------- */
  function attendanceCounts(studentId, ym) {
    var c = { present: 0, late: 0, absent: 0, makeup: 0, total: 0 };
    State.teacher.attendance.forEach(function (a) {
      if (a.studentId === studentId && a.date.slice(0, 7) === ym && c[a.status] != null) {
        c[a.status]++; c.total++;
      }
    });
    return c;
  }

  function attendanceViewHtml() {
    var t = State.teacher;
    var date = t.attDate;
    var ym = monthOf(date);
    var isToday = date === todayStr();
    var rows = t.students.map(function (s, i) {
      var rec = attRecord(s.id, date);
      var initial = Array.from(s.name || '?')[0] || '?';
      var btns = STATUS_ORDER.map(function (st) {
        var on = rec && rec.status === st;
        return '<button type="button" class="att-btn ' + st + (on ? ' on' : '') + '" data-act="att-status" data-student-id="' + esc(s.id) + '" data-status="' + st + '" aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="' + esc(s.name) + ' ' + ATT_STATUS[st].label + '">' + ATT_STATUS[st].label + '</button>';
      }).join('');
      var pendingKey = s.id + '|' + date;
      var noteVal = rec ? (rec.note || '') : (t.pendingNotes[pendingKey] || '');
      var hwRec = homeworkRecordOf(s.id, date);
      var hwOn = !!hwRec;
      return '<div class="card att-card" data-att-card="' + esc(s.id) + '">' +
        '<div class="att-head">' +
          '<div class="avatar sm a' + (i % 6) + '" aria-hidden="true">' + esc(initial) + '</div>' +
          '<div class="grow"><div class="att-name">' + esc(s.name) + '</div>' +
          '<div class="att-sub">' + esc([s.school, s.grade].filter(Boolean).join(' · ') || '학생') + '</div></div>' +
        '</div>' +
        '<div class="att-btns" role="group" aria-label="' + esc(s.name) + ' 출결 선택">' + btns + '</div>' +
        '<input class="input att-note" type="text" maxlength="80" data-act="att-note" data-student-id="' + esc(s.id) + '" ' +
          'placeholder="비고 한 줄 (예: 교재 2쪽까지)" aria-label="' + esc(s.name) + ' 비고" value="' + esc(noteVal) + '">' +
        '<div class="hw-row" data-hw-card="' + esc(s.id) + '">' +
          '<button type="button" class="hw-btn' + (hwOn ? ' on' : '') + '" data-act="hw-toggle" data-student-id="' + esc(s.id) + '" aria-pressed="' + (hwOn ? 'true' : 'false') + '">' +
            (hwOn ? '✅ 숙제 완료 (+30🪙 지급됨)' : '📚 숙제 완료 (+30🪙)') +
          '</button>' +
          (hwOn ? '<span class="hw-state">' + esc(shortDate(date)) + ' · +30🪙 지급 완료 · 다시 누르면 취소</span>'
                 : '<span class="hw-state off">누르면 숙제 기록 + 게임 코인 +30🪙</span>') +
        '</div>' +
      '</div>';
    }).join('');

    var sum = '';
    if (t.loadedMonths[ym] === 'loading' || t.loadedMonths[ym] === undefined) {
      sum = '<div class="empty">이번 달 출결을 불러오는 중이에요…</div>';
    } else {
      var body = t.students.map(function (s) {
        var c = attendanceCounts(s.id, ym);
        function cell(k) { return '<span class="sum-n ' + k + (c[k] === 0 ? ' zero' : '') + '">' + c[k] + '</span>'; }
        return '<div class="sum-row">' +
          '<span class="sum-name">' + esc(s.name) + '</span>' +
          cell('present') + cell('late') + cell('absent') + cell('makeup') +
        '</div>';
      }).join('');
      sum = '<div class="sum-row head"><span class="sum-name">학생</span><span>출석</span><span>지각</span><span>결석</span><span>보강</span></div>' + body;
    }

    return '<div class="date-bar">' +
        '<button type="button" class="icon-btn" data-act="att-prev-day" aria-label="이전 날">‹</button>' +
        '<input type="date" data-act="att-date" value="' + esc(date) + '" aria-label="출결 날짜 선택">' +
        '<button type="button" class="icon-btn" data-act="att-next-day" aria-label="다음 날">›</button>' +
        '<button type="button" class="btn btn-sm ' + (isToday ? 'btn-primary' : 'btn-soft') + ' today-btn" data-act="att-today">오늘</button>' +
      '</div>' +
      '<div class="row between" style="margin:0 4px 10px">' +
        '<span class="sec-title" style="font-size:17px">' + esc(koDate(date)) + '</span>' +
        '<span class="sec-sub">' + (isToday ? '오늘' : (date > todayStr() ? '예정' : '지난 날')) + ' · 원터치로 저장</span>' +
      '</div>' +
      (t.students.length ? rows : '<div class="card"><div class="empty"><span class="e-ico" aria-hidden="true">👧</span>먼저 ‘학생 관리’에서 학생을 등록해 주세요.</div></div>') +
      '<div class="card sum-card">' +
        '<h3 class="card-title">' + esc(ymLabel(ym)) + ' 출결 현황</h3>' +
        sum +
      '</div>' +
      '<p class="hint" style="margin:0 4px">같은 버튼을 한 번 더 누르면 그 날의 출결 표시가 지워져요. 비고는 입력칸을 벗어날 때 저장돼요.</p>';
  }

  function onAttendanceStatus(studentId, status) {
    var t = State.teacher;
    var date = t.attDate;
    var rec = attRecord(studentId, date);
    var pendingKey = studentId + '|' + date;
    var noteInput = $('.att-note[data-student-id="' + studentId + '"]');
    var note = noteInput ? noteInput.value.trim() : (rec ? rec.note : '');
    if (rec && rec.status === status) {
      /* 같은 상태 다시 누르면 취소 */
      Store.clearAttendance(studentId, date).then(function () {
        t.attendance = t.attendance.filter(function (a) { return !(a.studentId === studentId && a.date === date); });
        delete t.pendingNotes[pendingKey];
        render();
        toast('출결 표시를 지웠어요');
      }).catch(function (err) { toast((err && err.message) || '저장하지 못했어요'); });
      return;
    }
    /* optimistic */
    var prev = rec ? { status: rec.status, note: rec.note } : null;
    if (rec) { rec.status = status; rec.note = note; }
    else {
      t.attendance.push({ studentId: studentId, date: date, status: status, note: note });
      delete t.pendingNotes[pendingKey];
    }
    render();
    Store.setAttendance(studentId, date, status, note).then(function () {
      /* 성공 — 화면은 이미 맞다 */
    }).catch(function (err) {
      /* 되돌리기 */
      t.attendance = t.attendance.filter(function (a) { return !(a.studentId === studentId && a.date === date); });
      if (prev) t.attendance.push({ studentId: studentId, date: date, status: prev.status, note: prev.note });
      render();
      toast((err && err.message) || '출결을 저장하지 못했어요');
    });
  }

  function onAttendanceNoteChange(studentId, value) {
    var t = State.teacher;
    var date = t.attDate;
    var rec = attRecord(studentId, date);
    var note = String(value || '').trim();
    var key = studentId + '|' + date;
    if (!rec) { t.pendingNotes[key] = note; return; }
    if ((rec.note || '') === note) return;
    var old = rec.note || '';
    rec.note = note;
    Store.setAttendance(studentId, date, rec.status, note).then(function () {
      toast('비고를 저장했어요');
    }).catch(function (err) {
      rec.note = old;
      toast((err && err.message) || '비고를 저장하지 못했어요');
    });
  }

  function moveAttDate(newDate) {
    var t = State.teacher;
    if (!newDate) return;
    t.attDate = newDate;
    var ym = monthOf(newDate);
    if (!t.loadedMonths[ym]) {
      render();
      ensureAttendanceMonth(ym).then(function () { if (State.tab === 'teacher' && State.teacher.sub === 'attendance') render(); });
    } else {
      render();
    }
    ensureHomeworkDate(newDate);
  }

  /* ---------- v3: 숙제 완료 기록 (+30🪙 보상) ---------- */
  function homeworkRecordOf(studentId, date) {
    var t = State.teacher;
    if (t.homeworkLoadedDate === date) {
      for (var i = 0; i < t.homework.length; i++) {
        var r = t.homework[i];
        if (r && r.done && r.studentId === studentId && r.date === date) return r;
      }
    }
    if (window.GW3) {
      var local = GW3.getHomework(studentId, date);
      if (local) return local;
    }
    return null;
  }

  function ensureHomeworkDate(date) {
    var t = State.teacher;
    if (t.homeworkLoadedDate === date) return Promise.resolve();
    return Store.listHomework(date).then(function (res) {
      if (t.attDate !== date) return;
      t.homework = (res && res.records) || [];
      t.homeworkSource = (res && res.source) || 'local';
      t.homeworkLoadedDate = date;
      if (State.tab === 'teacher' && State.teacher.sub === 'attendance') render();
    });
  }

  function onHomeworkToggle(studentId) {
    var t = State.teacher;
    var date = t.attDate;
    var st = findStudent(studentId);
    if (!st) return;
    var existing = homeworkRecordOf(studentId, date);
    var name = st.name;
    if (existing) {
      /* 같은 날 다시 누르면 취소 — +30🪙도 함께 회수한다 */
      if (window.GW3) {
        GW3.setHomeworkRecord(studentId, name, date, false, 0);
        GW3.addBonus(name, -30, 'homework', date);
      }
      t.homework = t.homework.filter(function (r) { return !(r.studentId === studentId && r.date === date); });
      Store.saveHomework({ studentId: studentId, studentName: name, date: date, done: false, coins: 0 }).then(function (res) {
        if (res && res.source === 'local' && Store.isCloud) t.homeworkSource = 'local';
      }).catch(function () {});
      if (Store.isCloud && Store.grantHomeworkCoins) Store.grantHomeworkCoins(st, -30);
      render();
      toast(name + ' 숙제 완료를 취소했어요 · +30🪙 회수');
      return;
    }
    var rec = { studentId: studentId, studentName: name, date: date, done: true, coins: 30, note: '' };
    if (window.GW3) {
      GW3.setHomeworkRecord(studentId, name, date, true, 30);
      GW3.addBonus(name, 30, 'homework', date);
    }
    t.homework = t.homework.filter(function (r) { return !(r.studentId === studentId && r.date === date); }).concat([rec]);
    if (t.homeworkLoadedDate !== date) { t.homeworkLoadedDate = date; t.homeworkSource = 'local'; }
    Store.saveHomework(rec).then(function (res) {
      if (res && res.source === 'local' && Store.isCloud) t.homeworkSource = 'local';
    }).catch(function () {});
    if (Store.isCloud && Store.grantHomeworkCoins) Store.grantHomeworkCoins(st, 30);
    render();
    toast('📚 ' + name + ' 숙제 완료! +30🪙 지급했어요');
  }

  /* ---------- 성적·평가 ---------- */
  function scoresOf(studentId) {
    return State.teacher.scores.filter(function (s) { return s.studentId === studentId; })
      .slice().sort(function (a, b) {
        if (a.date !== b.date) return a.date < b.date ? 1 : -1;
        var ca = a.createdAt || '', cb = b.createdAt || '';
        if (ca !== cb) return ca < cb ? 1 : -1;
        return String(a.id) < String(b.id) ? 1 : -1;
      });
  }

  function scoresViewHtml() {
    var t = State.teacher;
    if (!t.students.length) {
      return '<div class="card"><div class="empty"><span class="e-ico" aria-hidden="true">👧</span>먼저 ‘학생 관리’에서 학생을 등록해 주세요.</div></div>';
    }
    if (!t.scoreStudentId) t.scoreStudentId = t.students[0].id;
    var sid = t.scoreStudentId;
    var chips = t.students.map(function (s) {
      return '<button type="button" class="chip' + (s.id === sid ? ' active' : '') + '" data-act="score-student" data-id="' + esc(s.id) + '">' + esc(s.name) + '</button>';
    }).join('');
    var list = scoresOf(sid);
    var body = list.length ? list.map(function (sc) {
      return '<div class="card score-card">' +
        '<div class="score-top">' +
          '<span class="score-date">' + esc(shortDate(sc.date)) + '</span>' +
          (sc.score ? '<span class="score-val">' + esc(sc.score) + '</span>' : '') +
        '</div>' +
        '<div class="score-title">' + esc(sc.title) + '</div>' +
        (sc.comment ? '<p class="score-comment">' + esc(sc.comment) + '</p>' : '') +
        '<div class="score-actions">' +
          '<button type="button" class="btn btn-xs btn-line" data-act="edit-score" data-id="' + esc(sc.id) + '">수정</button>' +
          '<button type="button" class="btn btn-xs btn-danger" data-act="delete-score" data-id="' + esc(sc.id) + '">삭제</button>' +
        '</div>' +
      '</div>';
    }).join('') : '<div class="card"><div class="empty"><span class="e-ico" aria-hidden="true">📝</span>이 학생의 성적 기록이 아직 없어요.<br>‘성적 추가’로 첫 기록을 남겨 보세요.</div></div>';

    /* v4 — 선택한 학생의 숫자 점수만 이어 그리는 성취도 꺾은선 그래프 */
    var chartCard = '<div class="card sc-card" id="teacherScoreChart" data-score-student="' + esc(sid) + '">' +
      '<h3 class="card-title">📈 성취도 변화 그래프 <span class="ct-right">' + esc((findStudent(sid) || {}).name || '') + '</span></h3>' +
      scoreChartHtml(list, 'teacher') +
      '</div>';

    return '<div class="chip-row" role="group" aria-label="학생 선택">' + chips + '</div>' +
      '<div class="sec-head"><h2 class="sec-title">성적 · 단원 평가</h2>' +
      '<button type="button" class="btn btn-primary btn-sm" data-act="add-score">＋ 성적 추가</button></div>' +
      chartCard +
      body;
  }

  function scoreSheet(score) {
    var t = State.teacher;
    var isEdit = !!score;
    var sid = isEdit ? score.studentId : t.scoreStudentId;
    var st = findStudent(sid);
    if (!st) { toast('학생을 먼저 골라 주세요'); return; }
    var sc = score || { date: todayStr(), title: '', score: '', comment: '' };
    openSheet({
      title: st.name + ' · 성적 ' + (isEdit ? '수정' : '추가'),
      bodyHtml:
        '<form id="scoreForm" autocomplete="off">' +
          '<div class="field-row">' +
            '<div class="field"><label class="label" for="scDate">날짜</label>' +
              '<input class="input" id="scDate" type="date" value="' + esc(sc.date) + '" required></div>' +
            '<div class="field"><label class="label" for="scScore">점수 · 등급 <span class="opt">(선택)</span></label>' +
              '<input class="input" id="scScore" maxlength="20" placeholder="예: 92점, A" value="' + esc(sc.score) + '"></div>' +
          '</div>' +
          '<div class="field"><label class="label" for="scTitle">과목 · 단원명 <span class="opt">(필수)</span></label>' +
            '<input class="input" id="scTitle" maxlength="60" placeholder="예: 분수 덧셈과 뺄셈 단원평가" value="' + esc(sc.title) + '" required></div>' +
          '<div class="field"><label class="label" for="scComment">선생님 코멘트 <span class="opt">(선택)</span></label>' +
            '<textarea class="textarea" id="scComment" maxlength="300" rows="3" placeholder="예: 통분을 정확하게 하고 계산 과정을 꼼꼼히 적었어요.">' + esc(sc.comment) + '</textarea></div>' +
          '<div class="err-box" id="scErr" role="alert" hidden></div>' +
          '<div class="sheet-actions">' +
            '<button type="button" class="btn btn-line" data-close>취소</button>' +
            '<button type="submit" class="btn btn-primary" id="scSave">' + (isEdit ? '저장' : '추가') + '</button>' +
          '</div>' +
        '</form>',
      onMount: function (sheet) {
        var form = $('#scoreForm', sheet);
        var errBox = $('#scErr', sheet);
        var btn = $('#scSave', sheet);
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          var rec = {
            id: isEdit ? score.id : '',
            studentId: sid,
            date: $('#scDate', sheet).value || todayStr(),
            title: $('#scTitle', sheet).value.trim(),
            score: $('#scScore', sheet).value.trim(),
            comment: $('#scComment', sheet).value.trim()
          };
          if (!rec.title) { showErr(errBox, '과목이나 단원명을 입력해 주세요.'); return; }
          errBox.hidden = true;
          btn.disabled = true; btn.textContent = '저장 중…';
          Store.saveScore(rec).then(function (saved) {
            var t2 = State.teacher;
            if (isEdit) t2.scores = t2.scores.map(function (x) { return x.id === saved.id ? saved : x; });
            else t2.scores.push(saved);
            closeSheet();
            render();
            toast(isEdit ? '성적을 수정했어요' : '성적을 추가했어요');
          }).catch(function (err) {
            btn.disabled = false; btn.textContent = isEdit ? '저장' : '추가';
            showErr(errBox, (err && err.message) || '저장하지 못했어요.');
          });
        });
        setTimeout(function () { var f = $('#scTitle', sheet); if (f && !isEdit) f.focus(); }, 60);
      }
    });
  }

  function confirmDeleteScore(id) {
    var sc = null;
    State.teacher.scores.forEach(function (x) { if (x.id === id) sc = x; });
    if (!sc) return;
    openSheet({
      title: '성적 기록을 삭제할까요?',
      bodyHtml:
        '<p class="sheet-msg"><b>' + esc(sc.title) + '</b> (' + esc(shortDate(sc.date)) + ') 기록을 지울까요?<br>되돌릴 수 없어요.</p>' +
        '<div class="err-box" id="scDelErr" role="alert" hidden></div>' +
        '<div class="sheet-actions">' +
          '<button type="button" class="btn btn-line" data-close>취소</button>' +
          '<button type="button" class="btn btn-danger" id="scDelYes">삭제</button>' +
        '</div>',
      onMount: function (sheet) {
        var btn = $('#scDelYes', sheet);
        var errBox = $('#scDelErr', sheet);
        btn.addEventListener('click', function () {
          btn.disabled = true; btn.textContent = '삭제 중…';
          Store.deleteScore(id).then(function () {
            State.teacher.scores = State.teacher.scores.filter(function (x) { return x.id !== id; });
            closeSheet();
            render();
            toast('성적 기록을 삭제했어요');
          }).catch(function (err) {
            btn.disabled = false; btn.textContent = '삭제';
            showErr(errBox, (err && err.message) || '삭제하지 못했어요.');
          });
        });
      }
    });
  }

  /* ---------- 월간 리포트 ---------- */
  function reportViewHtml() {
    var t = State.teacher;
    if (!t.students.length) {
      return '<div class="card"><div class="empty"><span class="e-ico" aria-hidden="true">👧</span>먼저 ‘학생 관리’에서 학생을 등록해 주세요.</div></div>';
    }
    if (!t.reportStudentId) t.reportStudentId = t.students[0].id;
    var sid = t.reportStudentId, ym = t.reportMonth;
    var chips = t.students.map(function (s) {
      return '<button type="button" class="chip' + (s.id === sid ? ' active' : '') + '" data-act="report-student" data-id="' + esc(s.id) + '">' + esc(s.name) + '</button>';
    }).join('');
    var monthLoading = !t.loadedMonths[ym];
    return '<div class="chip-row" role="group" aria-label="학생 선택">' + chips + '</div>' +
      '<div class="month-nav">' +
        '<button type="button" class="icon-btn" data-act="report-prev-month" aria-label="이전 달">‹</button>' +
        '<div class="month-label">' + esc(ymLabel(ym)) + '</div>' +
        '<button type="button" class="icon-btn" data-act="report-next-month" aria-label="다음 달">›</button>' +
      '</div>' +
      '<div class="card">' +
        '<label class="label" for="reportComment">이번 달 선생님 한마디 <span class="opt">(리포트 카드에 들어가요)</span></label>' +
        '<textarea class="textarea" id="reportComment" maxlength="400" rows="4" data-act="report-comment" placeholder="예: 이번 달 하늘 학생은 분수 덧셈과 뺄셈을 차분히 익혀 갔어요. 풀이 과정을 또박또박 적는 습관이 잘 잡혀가고 있어요.">' + esc(t.reportComment) + '</textarea>' +
        '<div class="save-state ' + (t.reportSaving ? 'saving' : '') + '" id="reportSaveState">' + esc(t.reportSaveMsg) + '</div>' +
      '</div>' +
      '<div class="report-preview-wrap">' +
        (monthLoading ? '<div class="empty">이 달의 출결을 불러오는 중이에요…</div>' : '') +
        '<canvas id="reportCanvas" width="1080" height="1350" aria-label="' + esc((findStudent(sid) || {}).name || '') + ' ' + esc(ymLabel(ym)) + ' 월간 리포트 카드 미리보기"></canvas>' +
      '</div>' +
      '<div class="report-actions">' +
        '<button type="button" class="btn btn-gold btn-block" data-act="report-image">🖼️ 카드 이미지 저장 · 공유</button>' +
        '<button type="button" class="btn btn-sky btn-block" data-act="report-text">💬 카톡용 텍스트 복사</button>' +
      '</div>' +
      '<p class="hint" style="margin:0 4px">카드에는 이 달의 출결 집계, 성적 목록(최대 4개), 선생님 한마디가 담겨요. 카톡에 이미지를 붙여넣거나 텍스트를 그대로 보내세요.</p>';
  }

  function reportData() {
    var t = State.teacher;
    var sid = t.reportStudentId, ym = t.reportMonth;
    var st = findStudent(sid) || { name: '', school: '', grade: '' };
    var c = attendanceCounts(sid, ym);
    var rate = c.total ? Math.round((c.total - c.absent) / c.total * 100) : 0;
    var scores = t.scores.filter(function (s) { return s.studentId === sid && s.date.slice(0, 7) === ym; })
      .slice().sort(function (a, b) {
        if (a.date !== b.date) return a.date < b.date ? -1 : 1;
        return (a.createdAt || '') < (b.createdAt || '') ? -1 : 1;
      });
    return {
      student: { name: st.name, school: st.school, grade: st.grade },
      yearMonth: ym,
      attendance: { present: c.present, late: c.late, absent: c.absent, makeup: c.makeup, total: c.total, rate: rate },
      scores: scores,
      comment: t.reportComment || '',
      commentMonth: ym
    };
  }

  var fontsLoading = null;
  function ensureFonts() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    if (!fontsLoading) {
      fontsLoading = Promise.all([
        document.fonts.load('400 48px Jua', '구월서 공부방 0123456789'),
        document.fonts.load('700 24px Pretendard', '구월서 공부방')
      ]).catch(function () {});
    }
    return fontsLoading;
  }

  function redrawReport() {
    var canvas = $('#reportCanvas');
    if (!canvas) return Promise.resolve();
    return ensureFonts().then(function () {
      var live = $('#reportCanvas');
      if (!live) return;
      try { RC.draw(live, reportData()); } catch (e) {}
    });
  }

  var reportCommentTimer = null;
  var reportSaveTimer = null;
  function loadReportComment() {
    var t = State.teacher;
    var sid = t.reportStudentId, ym = t.reportMonth;
    if (!sid) return Promise.resolve();
    var key = sid + '|' + ym;
    t.reportCommentFor = key;
    t.reportComment = '';
    t.reportSaveMsg = '';
    return Store.getMonthlyComment(sid, ym).then(function (text) {
      if (t.reportCommentFor !== key) return; /* 그사이 다른 학생/달로 바뀜 */
      t.reportComment = text || '';
      if (!text) {
        /* 저장된 한마디가 없으면 이 달 마지막 성적 코멘트를 살짝 제안 (저장은 선생님이 누를 때) */
        var lastWithComment = null;
        t.scores.forEach(function (s) {
          if (s.studentId === sid && s.date.slice(0, 7) === ym && (s.comment || '').trim()) {
            if (!lastWithComment || s.date > lastWithComment.date) lastWithComment = s;
          }
        });
        if (lastWithComment) t.reportSuggestion = lastWithComment.comment.trim();
        else t.reportSuggestion = '';
      } else {
        t.reportSuggestion = '';
      }
      if (State.tab === 'teacher' && State.teacher.sub === 'report') {
        var ta = $('#reportComment');
        if (ta && document.activeElement !== ta) ta.value = t.reportComment;
        var ss = $('#reportSaveState');
        if (ss) ss.textContent = '';
        redrawReport();
      }
    }).catch(function () {});
  }

  function saveReportComment() {
    var t = State.teacher;
    var sid = t.reportStudentId, ym = t.reportMonth;
    if (!sid) return;
    var key = sid + '|' + ym;
    t.reportCommentFor = key;
    var text = t.reportComment || '';
    var ss = $('#reportSaveState');
    t.reportSaving = true;
    t.reportSaveMsg = '저장 중…';
    if (ss) { ss.className = 'save-state saving'; ss.textContent = '저장 중…'; }
    Store.saveMonthlyComment(sid, ym, text).then(function () {
      if (t.reportCommentFor !== key) return;
      t.reportSaving = false;
      var now = new Date();
      t.reportSaveMsg = '저장됨 ✓ ' + pad2(now.getHours()) + ':' + pad2(now.getMinutes());
      if (ss) { ss.className = 'save-state'; ss.textContent = t.reportSaveMsg; }
    }).catch(function (err) {
      t.reportSaving = false;
      t.reportSaveMsg = (err && err.message) || '저장하지 못했어요';
      if (ss) { ss.className = 'save-state error'; ss.textContent = t.reportSaveMsg; }
    });
  }

  function onReportCommentInput(value) {
    var t = State.teacher;
    t.reportComment = String(value || '');
    if (t.reportSaving) return;
    if (reportCommentTimer) clearTimeout(reportCommentTimer);
    reportCommentTimer = setTimeout(function () { redrawReport(); }, 250);
    if (reportSaveTimer) clearTimeout(reportSaveTimer);
    var ss = $('#reportSaveState');
    if (ss) { ss.className = 'save-state saving'; ss.textContent = '입력 중…'; }
    reportSaveTimer = setTimeout(function () { saveReportComment(); }, 900);
  }

  function changeReportPeriod(studentId, ym) {
    var t = State.teacher;
    /* 지난 학생/달의 한마디가 아직 저장 전이면 먼저 저장한 뒤에 바꾼다 */
    if (reportSaveTimer) {
      clearTimeout(reportSaveTimer); reportSaveTimer = null;
      if (reportCommentTimer) { clearTimeout(reportCommentTimer); reportCommentTimer = null; }
      saveReportComment();
    }
    if (studentId) t.reportStudentId = studentId;
    if (ym) t.reportMonth = ym;
    t.reportCommentFor = '';
    render();
    if (t.loadedMonths[t.reportMonth] !== true) {
      ensureAttendanceMonth(t.reportMonth).then(function () {
        if (State.tab === 'teacher' && State.teacher.sub === 'report') { render(); }
      });
    } else {
      redrawReport();
    }
    loadReportComment().then(function () {
      if (State.tab === 'teacher' && State.teacher.sub === 'report') redrawReport();
    });
  }

  function reportImageBlob(canvas) {
    return new Promise(function (resolve, reject) {
      if (canvas.toBlob) {
        canvas.toBlob(function (b) { b ? resolve(b) : reject(new Error('이미지를 만들지 못했어요')); }, 'image/png');
      } else {
        try {
          var dataUrl = canvas.toDataURL('image/png');
          var bin = atob(dataUrl.split(',')[1]);
          var arr = new Uint8Array(bin.length);
          for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
          resolve(new Blob([arr], { type: 'image/png' }));
        } catch (e) { reject(e); }
      }
    });
  }

  function saveReportImage() {
    var data = reportData();
    return ensureFonts().then(redrawReport).then(function () {
      var canvas = $('#reportCanvas');
      if (!canvas) throw new Error('미리보기를 찾을 수 없어요');
      return reportImageBlob(canvas);
    }).then(function (blob) {
      var name = RC.fileName(data);
      var file = null;
      try { file = new File([blob], name, { type: 'image/png' }); } catch (e) { file = null; }
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
        return navigator.share({ files: [file], title: '구월서 공부방 월간 리포트' }).then(function () {
          toast('리포트 카드를 공유할게요');
        });
      }
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        try { document.body.removeChild(a); URL.revokeObjectURL(url); } catch (e) {}
      }, 1500);
      toast('리포트 카드 이미지를 저장했어요 · ' + name);
    }).catch(function (err) {
      if (err && err.name === 'AbortError') return; /* 공유 취소 */
      toast((err && err.message) || '이미지를 저장하지 못했어요');
    });
  }

  function copyReportText() {
    var data = reportData();
    return copyOrShow(RC.buildText(data), '카톡용 문구를 복사했어요', '카톡용 리포트 문구');
  }

  /* ---------- v3: 수강료 납부 체크 (원장님 전용 · 학부모·공개 영역에 절대 노출 안 함) ---------- */
  var TUITION_METHODS = [
    { key: 'transfer', label: '계좌이체' },
    { key: 'cash', label: '현금' },
    { key: 'card', label: '카드' },
    { key: 'other', label: '기타' }
  ];
  function methodLabel(key) {
    for (var i = 0; i < TUITION_METHODS.length; i++) if (TUITION_METHODS[i].key === key) return TUITION_METHODS[i].label;
    return '계좌이체';
  }
  function wonFmt(n) {
    n = Math.max(0, Math.round(Number(n) || 0));
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '원';
  }
  function tuitionRecordOf(studentId, ym) {
    var list = State.teacher.tuition || [];
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      if (r && r.studentId === studentId && r.yearMonth === ym) return r;
    }
    return null;
  }
  function tuitionDefaultOf(studentId) {
    try { return (Store.getTuitionDefault && Store.getTuitionDefault(studentId)) || null; } catch (e) { return null; }
  }
  /* 학생별 이번 달 수강료·납부 상태 (기록이 없으면 지난달 금액을 기억해 미납으로 본다) */
  function tuitionRowOf(s, ym) {
    var rec = tuitionRecordOf(s.id, ym);
    var def = tuitionDefaultOf(s.id);
    var amount = rec ? Number(rec.amount) || 0 : (def ? Number(def.amount) || 0 : 0);
    var status = rec ? (rec.status === 'paid' ? 'paid' : 'unpaid') : 'unpaid';
    var method = rec ? (rec.method || (def && def.method) || 'transfer') : ((def && def.method) || 'transfer');
    return {
      student: s, rec: rec, amount: amount, status: status, method: method,
      paidOn: rec ? (rec.paidOn || '') : '', memo: rec ? (rec.memo || '') : ''
    };
  }
  function tuitionSummary(ym) {
    var t = State.teacher;
    var out = { paidTotal: 0, paidCount: 0, unpaidCount: 0, unpaidTotal: 0, total: t.students.length };
    t.students.forEach(function (s) {
      var row = tuitionRowOf(s, ym);
      if (row.status === 'paid') { out.paidCount++; out.paidTotal += row.amount; }
      else { out.unpaidCount++; out.unpaidTotal += row.amount; }
    });
    return out;
  }

  function tuitionViewHtml() {
    var t = State.teacher;
    var ym = t.tuitionMonth;
    if (!t.students.length) {
      return '<div class="month-nav">' +
          '<button type="button" class="icon-btn" data-act="tuition-prev-month" aria-label="이전 달">‹</button>' +
          '<div class="month-label" id="tuitionMonthLabel">' + esc(ymLabel(ym)) + '</div>' +
          '<button type="button" class="icon-btn" data-act="tuition-next-month" aria-label="다음 달">›</button>' +
        '</div>' +
        '<div class="card"><div class="empty"><span class="e-ico" aria-hidden="true">💰</span>먼저 ‘학생 관리’에서 학생을 등록해 주세요.</div></div>';
    }
    var sum = tuitionSummary(ym);
    var src = t.tuitionSource || 'local';
    var badgeHtml = src === 'cloud'
      ? '<div class="cloud-note" id="tuitionSourceBadge"><span aria-hidden="true">☁️</span><span>클라우드에 자동 저장돼요</span></div>'
      : '<div class="cloud-note pending" id="tuitionSourceBadge"><span aria-hidden="true">💾</span><span>기기에 저장 중 · DB SQL 실행 시 클라우드 동기화</span></div>';

    var cards = t.students.map(function (s, i) {
      var row = tuitionRowOf(s, ym);
      var initial = Array.from(s.name || '?')[0] || '?';
      var sub = [s.school, s.grade].filter(Boolean).join(' · ') || '학생';
      var paid = row.status === 'paid';
      var opts = TUITION_METHODS.map(function (m) {
        return '<option value="' + m.key + '"' + (row.method === m.key ? ' selected' : '') + '>' + m.label + '</option>';
      }).join('');
      return '<div class="card tui-card' + (paid ? ' paid' : '') + '" data-tui-card="' + esc(s.id) + '" data-student-id="' + esc(s.id) + '">' +
        '<div class="tui-head">' +
          '<div class="avatar sm a' + (i % 6) + '" aria-hidden="true">' + esc(initial) + '</div>' +
          '<div class="grow"><div class="tui-name">' + esc(s.name) + '</div><div class="tui-sub">' + esc(sub) + '</div></div>' +
          '<span class="tui-chip ' + row.status + '" data-tui="status-chip">' + (paid ? '납부' : '미납') + '</span>' +
        '</div>' +
        '<label class="tui-amount-row">' +
          '<span class="tui-lbl">월 수강료</span>' +
          '<span class="tui-amount-wrap"><input class="input tui-amount" type="number" inputmode="numeric" min="0" step="1000" data-act="tuition-amount" data-student-id="' + esc(s.id) + '" value="' + (row.amount || '') + '" placeholder="0" aria-label="' + esc(s.name) + ' 월 수강료"><span class="tui-won">원</span></span>' +
        '</label>' +
        '<div class="tui-btns" role="group" aria-label="' + esc(s.name) + ' 납부 상태">' +
          '<button type="button" class="tui-st-btn paid' + (paid ? ' on' : '') + '" data-act="tuition-status" data-student-id="' + esc(s.id) + '" data-status="paid" aria-pressed="' + (paid ? 'true' : 'false') + '">✓ 납부</button>' +
          '<button type="button" class="tui-st-btn unpaid' + (!paid ? ' on' : '') + '" data-act="tuition-status" data-student-id="' + esc(s.id) + '" data-status="unpaid" aria-pressed="' + (!paid ? 'true' : 'false') + '">미납</button>' +
        '</div>' +
        '<div class="tui-fields">' +
          '<label class="tui-field"><span class="tui-lbl">납부일</span>' +
            '<input class="input tui-date" type="date" data-act="tuition-paid-on" data-student-id="' + esc(s.id) + '" value="' + esc(row.paidOn) + '" aria-label="' + esc(s.name) + ' 납부일"></label>' +
          '<label class="tui-field"><span class="tui-lbl">결제 방법</span>' +
            '<select class="select tui-method" data-act="tuition-method" data-student-id="' + esc(s.id) + '" aria-label="' + esc(s.name) + ' 결제 방법">' + opts + '</select></label>' +
        '</div>' +
        '<input class="input tui-memo" type="text" maxlength="120" data-act="tuition-memo" data-student-id="' + esc(s.id) + '" value="' + esc(row.memo) + '" placeholder="메모 (예: 현금영수증 발급 · 1월 5일 입금)" aria-label="' + esc(s.name) + ' 수강료 메모">' +
      '</div>';
    }).join('');

    return '<div class="month-nav">' +
        '<button type="button" class="icon-btn" data-act="tuition-prev-month" aria-label="이전 달">‹</button>' +
        '<div class="month-label" id="tuitionMonthLabel">' + esc(ymLabel(ym)) + '</div>' +
        '<button type="button" class="icon-btn" data-act="tuition-next-month" aria-label="다음 달">›</button>' +
        '<button type="button" class="btn btn-sm btn-soft today-btn" data-act="tuition-this-month">이번 달</button>' +
      '</div>' +
      badgeHtml +
      '<div class="card tui-sum" id="tuitionSummary">' +
        '<div class="tui-sum-grid">' +
          '<div class="tui-tile total"><div class="tt-cap">이번 달 총 수입</div><div class="tt-num" data-tui="paid-total">' + wonFmt(sum.paidTotal) + '</div><div class="tt-sub">납부 합계</div></div>' +
          '<div class="tui-tile paid"><div class="tt-cap">납부 완료</div><div class="tt-num"><span data-tui="paid-count">' + sum.paidCount + '</span>명</div><div class="tt-sub">전체 ' + sum.total + '명</div></div>' +
          '<div class="tui-tile unpaid"><div class="tt-cap">미납</div><div class="tt-num"><span data-tui="unpaid-count">' + sum.unpaidCount + '</span>명</div><div class="tt-sub" data-tui="unpaid-total">' + wonFmt(sum.unpaidTotal) + '</div></div>' +
        '</div>' +
      '</div>' +
      '<div class="sec-head"><h2 class="sec-title">' + esc(ymLabel(ym)) + ' 수강료</h2><span class="sec-sub">원장님 전용</span></div>' +
      cards +
      '<p class="hint" style="margin:2px 4px 0">수강료 납부 기록은 원장님 화면에만 보여요. 학부모·학생 화면과 공개 영역에는 나타나지 않아요.' +
      ' 입력하는 즉시 이 기기에 저장되고, Supabase 에 수강료 표(migration_v3.sql)를 만들면 클라우드로도 동기화돼요.</p>';
  }

  function updateTuitionSummaryDom() {
    var el = $('#tuitionSummary');
    if (!el) return;
    var sum = tuitionSummary(State.teacher.tuitionMonth);
    var set = function (k, v) { var n = $('[data-tui="' + k + '"]', el); if (n) n.textContent = v; };
    set('paid-total', wonFmt(sum.paidTotal));
    set('paid-count', String(sum.paidCount));
    set('unpaid-count', String(sum.unpaidCount));
    set('unpaid-total', wonFmt(sum.unpaidTotal));
  }

  function updateTuitionSourceBadge() {
    var el = $('#tuitionSourceBadge');
    if (!el) return;
    if ((State.teacher.tuitionSource || 'local') === 'cloud') {
      el.className = 'cloud-note';
      el.innerHTML = '<span aria-hidden="true">☁️</span><span>클라우드에 자동 저장돼요</span>';
    } else {
      el.className = 'cloud-note pending';
      el.innerHTML = '<span aria-hidden="true">💾</span><span>기기에 저장 중 · DB SQL 실행 시 클라우드 동기화</span>';
    }
  }

  function updateTuitionCardDom(studentId) {
    var card = document.querySelector('.tui-card[data-student-id="' + String(studentId).replace(/"/g, '\\"') + '"]');
    if (!card) return;
    var ym = State.teacher.tuitionMonth;
    var st = findStudent(studentId);
    if (!st) return;
    var row = tuitionRowOf(st, ym);
    var paid = row.status === 'paid';
    card.classList.toggle('paid', paid);
    var chip = $('[data-tui="status-chip"]', card);
    if (chip) { chip.className = 'tui-chip ' + row.status; chip.textContent = paid ? '납부' : '미납'; }
    var pb = $('.tui-st-btn.paid', card), ub = $('.tui-st-btn.unpaid', card);
    if (pb) { pb.classList.toggle('on', paid); pb.setAttribute('aria-pressed', paid ? 'true' : 'false'); }
    if (ub) { ub.classList.toggle('on', !paid); ub.setAttribute('aria-pressed', !paid ? 'true' : 'false'); }
  }

  function readTuitionCardInputs(studentId) {
    var card = document.querySelector('.tui-card[data-student-id="' + String(studentId).replace(/"/g, '\\"') + '"]');
    if (!card) return {};
    var out = {};
    var amtEl = $('[data-act="tuition-amount"]', card);
    var paidEl = $('[data-act="tuition-paid-on"]', card);
    var methEl = $('[data-act="tuition-method"]', card);
    var memoEl = $('[data-act="tuition-memo"]', card);
    if (amtEl) out.amount = Math.max(0, Math.min(10000000, parseInt(String(amtEl.value).replace(/[^0-9-]/g, ''), 10) || 0));
    if (paidEl) out.paidOn = paidEl.value || '';
    if (methEl) out.method = methEl.value || '';
    if (memoEl) out.memo = String(memoEl.value || '').trim().slice(0, 120);
    return out;
  }

  function upsertTuitionRecord(studentId, patch) {
    /* v5 — 선생님은 수강료를 저장할 수 없다 (원장님 전용) */
    if (!isOwner()) return null;
    var t = State.teacher;
    var ym = t.tuitionMonth;
    var st = findStudent(studentId);
    if (!st) return null;
    var cur = tuitionRecordOf(studentId, ym);
    var def = tuitionDefaultOf(studentId);
    var base = cur ? {
      id: cur.id || '', studentId: studentId, studentName: st.name, yearMonth: ym,
      amount: Number(cur.amount) || 0, status: cur.status === 'paid' ? 'paid' : 'unpaid',
      paidOn: cur.paidOn || '', method: cur.method || (def && def.method) || 'transfer',
      memo: cur.memo || '', updatedAt: cur.updatedAt || ''
    } : {
      id: '', studentId: studentId, studentName: st.name, yearMonth: ym,
      amount: def ? (Number(def.amount) || 0) : 0, status: 'unpaid',
      paidOn: '', method: (def && def.method) || 'transfer', memo: '', updatedAt: ''
    };
    var fromDom = readTuitionCardInputs(studentId);
    Object.keys(fromDom).forEach(function (k) { if (fromDom[k] !== undefined) base[k] = fromDom[k]; });
    if (patch) Object.keys(patch).forEach(function (k) { if (patch[k] !== undefined) base[k] = patch[k]; });
    base.amount = Math.max(0, Math.min(10000000, Math.round(Number(base.amount) || 0)));
    base.status = base.status === 'paid' ? 'paid' : 'unpaid';
    if (base.status === 'paid' && !base.paidOn) base.paidOn = todayStr();
    if (base.status !== 'paid') base.paidOn = '';
    var mKeys = TUITION_METHODS.map(function (m) { return m.key; });
    if (mKeys.indexOf(base.method) < 0) base.method = 'transfer';
    base.memo = String(base.memo || '').slice(0, 120);
    base.updatedAt = new Date().toISOString();

    t.tuition = t.tuition.filter(function (r) { return !(r && r.studentId === studentId && r.yearMonth === ym); }).concat([base]);
    updateTuitionSummaryDom();
    updateTuitionCardDom(studentId);
    Store.saveTuition(base).then(function (res) {
      if (!res) return;
      if (res.source === 'cloud' || res.source === 'local') {
        var prev = t.tuitionSource;
        t.tuitionSource = res.source;
        if (prev !== res.source) updateTuitionSourceBadge();
      }
      /* 기억된 기본값이 바뀌었을 수 있으니 요약을 다시 계산 */
      updateTuitionSummaryDom();
    }).catch(function () {});
    return base;
  }

  function loadTuitionMonth(ym) {
    /* v5 — 선생님은 수강료를 불러오지 않는다 (원장님 전용) */
    if (!isOwner()) return;
    var t = State.teacher;
    if (!/^\d{4}-\d{2}$/.test(String(ym))) return;
    t.tuitionMonth = ym;
    t.tuitionLoading = true;
    render();
    Store.listTuition(ym).then(function (res) {
      if (t.tuitionMonth !== ym) return;
      t.tuition = (res && res.records) || [];
      t.tuitionSource = (res && res.source) || 'local';
      t.tuitionLoaded = ym;
      t.tuitionLoading = false;
      if (State.tab === 'teacher' && State.teacher.sub === 'tuition') render();
    }).catch(function () {
      if (t.tuitionMonth !== ym) return;
      t.tuitionLoading = false;
      t.tuitionLoaded = ym;
      if (State.tab === 'teacher' && State.teacher.sub === 'tuition') render();
    });
  }

  function afterTeacherRender() {
    var t = State.teacher;
    if (t.phase === 'workspace' && t.sub === 'report') {
      redrawReport();
    }
    /* v5 — 수강료·선생님 관리는 원장님(owner)만 불러온다 */
    if (isOwner() && t.phase === 'workspace' && t.sub === 'tuition' && t.tuitionLoaded !== t.tuitionMonth && !t.tuitionLoading) {
      loadTuitionMonth(t.tuitionMonth);
    }
    if (isOwner() && t.phase === 'workspace' && t.sub === 'staff' && !t.staffLoaded && !t.staffLoading) {
      loadStaff();
    }
    if (t.phase === 'workspace' && t.sub === 'events' && !State.events.loaded && !State.events.loading) {
      loadEvents({ pushLocal: true });
    }
  }

  /* =========================================================
     v5 — ① 게임 관리 (원장님·선생님 공용)  ② 선생님 관리 (원장님 전용)
     ========================================================= */
  var GAME_ADMIN_META = {
    gugudan: { ico: '🪜', name: '무한의 구구단 계단', cls: 'gc-gugudan' },
    racing: { ico: '🏎️', name: '블록 레이싱', cls: 'gc-racing' },
    addsub: { ico: '🎈', name: '팡팡 덧셈·뺄셈', cls: 'gc-addsub' }
  };
  var GUGUDAN_MODE_LABELS = {
    counting: '수 세기', mul25: '2~5단', mul34: '3~4단', mul67: '6~7단', mul89: '8~9단', mulAll: '전체',
    dan2: '2단', dan3: '3단', dan4: '4단', dan5: '5단', dan6: '6단', dan7: '7단', dan8: '8단', dan9: '9단'
  };
  var CHAR_KO = {
    cat: '고양이', rabbit: '토끼', dog: '강아지', robot: '로봇', dino: '공룡', capybara: '카피바라',
    quokka: '쿼카', panda: '판다', shark: '상어', slime: '슬라임', unicorn: '유니콘', astronaut: '우주인'
  };
  var EXTRA_GAME_LINKS = [
    { key: 'review', ico: '🔥', label: '오답 다시 풀기' },
    { key: 'room', ico: '🏠', label: '내 방 꾸미기' },
    { key: 'ranking', ico: '🏆', label: '실시간 랭킹' },
    { key: 'division', ico: '⚔️', label: '나눗셈 성 구출' },
    { key: 'multiply', ico: '👑', label: '로얄 곱셈 왕국' },
    { key: 'geometry', ico: '🧊', label: '입체도형 챌린지' }
  ];

  function gameRowOf(studentId, game) {
    var rows = State.teacher.gameRows || [];
    for (var i = 0; i < rows.length; i++) {
      if (rows[i] && rows[i].studentId === studentId && rows[i].game === game) return rows[i];
    }
    return null;
  }

  function gamesAdminViewHtml() {
    var t = State.teacher;
    if (!t.students.length) {
      return '<div class="sec-head"><h2 class="sec-title">🎮 게임 관리</h2></div>' +
        '<div class="card"><div class="empty"><span class="e-ico" aria-hidden="true">🎮</span>먼저 ‘학생 관리’에서 학생을 등록해 주세요.</div></div>';
    }
    var st = findStudent(t.gameStudentId) || t.students[0];
    var chips = t.students.map(function (s) {
      var on = s.id === st.id;
      return '<button type="button" class="chip' + (on ? ' active' : '') + '" data-act="game-student" data-id="' + esc(s.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
        '<span>' + esc(s.name) + '</span>' + (s.grade ? '<span class="c-sub">' + esc(s.grade) + '</span>' : '') + '</button>';
    }).join('');

    function coinBox(game) {
      var row = gameRowOf(st.id, game);
      var coins = row ? (Number(row.coins) || 0) : 0;
      return '<div class="gma-coin-row">' +
        '<label class="gma-coin-lbl" for="gameCoins_' + game + '">🪙 코인</label>' +
        '<input class="input gma-coin-input" id="gameCoins_' + game + '" type="number" inputmode="numeric" min="0" max="10000000" step="1" value="' + coins + '" data-act="game-coins-input" data-game="' + game + '" aria-label="' + esc(st.name) + ' ' + GAME_ADMIN_META[game].name + ' 코인">' +
        '<button type="button" class="btn btn-sm btn-primary" data-act="game-coins-save" data-game="' + game + '" data-id="' + esc(st.id) + '">저장</button>' +
      '</div>';
    }

    var gg = gameRowOf(st.id, 'gugudan');
    var rc = gameRowOf(st.id, 'racing');
    var ab = gameRowOf(st.id, 'addsub');

    var ggBody;
    if (gg) {
      var bm = gg.best_by_mode || {};
      var modeChips = Object.keys(GUGUDAN_MODE_LABELS).filter(function (m) { return Number(bm[m]) > 0; }).map(function (m) {
        return '<span class="gma-chip">' + esc(GUGUDAN_MODE_LABELS[m]) + ' <b>' + (Number(bm[m]) || 0) + '</b></span>';
      }).join('');
      ggBody = '<div class="gma-stats">' +
          '<span class="gma-chip">최고 계단 <b>' + (Number(gg.best_stairs) || 0) + '계단</b></span>' +
          '<span class="gma-chip">보유 캐릭터 <b>' + ((gg.owned_chars || []).length) + '종</b></span>' +
          '<span class="gma-chip">현재 캐릭터 <b>' + esc(CHAR_KO[gg.current_char] || gg.current_char || '고양이') + '</b></span>' +
        '</div>' + (modeChips ? '<div class="gma-stats gma-modes">' + modeChips + '</div>' : '');
    } else {
      ggBody = '<div class="gma-empty">아직 게임 기록이 없어요.</div>';
    }

    var rcBody;
    if (rc) {
      var starsTotal = Store.starsTotal(rc.stars);
      var stageStars = (rc.stars || []).slice(0, 12).map(function (v, i) {
        var n = Math.min(3, Math.max(0, Number(v) || 0));
        return n ? '<span class="gma-star">' + (i + 1) + '단계 ' + new Array(n + 1).join('★') + '</span>' : '';
      }).join('');
      rcBody = '<div class="gma-stats">' +
          '<span class="gma-chip">완주 <b>' + (Number(rc.clears) || 0) + '판</b></span>' +
          '<span class="gma-chip">별 <b>' + starsTotal + ' / 36개</b></span>' +
        '</div>' + (stageStars ? '<div class="gma-stats gma-modes">' + stageStars + '</div>' : '');
    } else {
      rcBody = '<div class="gma-empty">아직 게임 기록이 없어요.</div>';
    }

    var abBody;
    if (ab) {
      var bm2 = ab.best_by_mode || {};
      abBody = '<div class="gma-stats">' + ADDSUB_LEVELS.map(function (lv) {
        var v = Number(bm2[lv.key]) || 0;
        return '<span class="gma-chip' + (v ? '' : ' dim') + '">' + esc(lv.name) + ' <b>' + (v ? v + '점' : '–') + '</b></span>';
      }).join('') + '</div>';
    } else {
      abBody = '<div class="gma-empty">아직 게임 기록이 없어요.</div>';
    }

    function gameCard(game, body) {
      var meta = GAME_ADMIN_META[game];
      return '<div class="card gma-card ' + meta.cls + '" data-game-card="' + game + '">' +
        '<div class="gma-head"><span class="gma-ico" aria-hidden="true">' + meta.ico + '</span>' +
          '<div class="grow"><div class="gma-name">' + meta.name + '</div><div class="gma-sub">' + esc(st.name) + ' 학생 기록</div></div>' +
          '<button type="button" class="btn btn-xs btn-primary" data-act="open-student-game" data-game="' + game + '" data-id="' + esc(st.id) + '">▶ 열기</button></div>' +
        body + coinBox(game) +
      '</div>';
    }

    var quickLinks = EXTRA_GAME_LINKS.map(function (g) {
      return '<button type="button" class="gma-link" data-act="open-student-game" data-game="' + g.key + '" data-id="' + esc(st.id) + '"><span aria-hidden="true">' + g.ico + '</span>' + g.label + '</button>';
    }).join('');

    return '<div class="sec-head"><h2 class="sec-title">🎮 게임 관리</h2><span class="sec-sub">원장님 · 선생님 공용</span></div>' +
      '<div class="chip-row" aria-label="학생 선택">' + chips + '</div>' +
      '<div class="cloud-note"><span aria-hidden="true">☁️</span><span>학생들이 게임을 하면 기록이 여기에 바로 보여요. 코인은 여기서 고칠 수 있어요.</span></div>' +
      gameCard('gugudan', ggBody) + gameCard('racing', rcBody) + gameCard('addsub', abBody) +
      '<div class="card gma-links-card">' +
        '<div class="card-title">🎯 게임 바로가기 <span class="ct-right">' + esc(st.name) + ' 학생으로 열기</span></div>' +
        '<div class="gma-links">' + quickLinks + '</div>' +
        '<p class="hint" style="margin-top:8px">게임을 열면 이 학생의 이름과 코드로 들어가요. 게임 화면 위 <b>← 나가기</b>를 누르면 여기로 돌아와요.</p>' +
      '</div>' +
      '<p class="hint" style="margin:2px 4px 0">코인을 고치면 클라우드의 게임 기록에 바로 저장돼요. 최고 계단·별·완주 수 같은 기록은 게임을 하면서 자동으로 쌓여요.</p>';
  }

  function saveGameCoinsAction(studentId, game) {
    var t = State.teacher;
    var st = findStudent(studentId);
    if (!st || !GAME_ADMIN_META[game]) return;
    var input = document.getElementById('gameCoins_' + game);
    var coins = parseInt(input ? String(input.value).replace(/[^0-9-]/g, '') : '', 10);
    if (!isFinite(coins) || coins < 0) { toast('코인은 0 이상의 숫자로 입력해 주세요'); return; }
    if (coins > 10000000) coins = 10000000;
    if (input) input.disabled = true;
    Store.saveGameCoins(studentId, game, coins).then(function (row) {
      if (input) { input.disabled = false; input.value = String(coins); }
      t.gameRows = (t.gameRows || []).filter(function (r) { return !(r && r.studentId === studentId && r.game === game); }).concat([row]);
      toast(st.name + ' · ' + GAME_ADMIN_META[game].name + ' 코인을 ' + coins + '개로 저장했어요');
      /* 새 행이 생겼을 수 있으니 기록 카드도 다시 그린다 */
      if (State.tab === 'teacher' && State.teacher.sub === 'games') render();
    }).catch(function (err) {
      if (input) input.disabled = false;
      toast((err && err.message) || '코인을 저장하지 못했어요');
    });
  }

  /* 게임 관리 → 게임 바로가기: 이 학생(이름+코드)으로 게임 오버레이를 연다 */
  function openStudentGame(studentId, gameKey) {
    var st = findStudent(studentId);
    var g = GAMES[gameKey];
    if (!st || !g) return;
    var gname = gameKeyName(st.name);
    function launch(progress) {
      try { writeProgressToLocal(gname, progress || {}); } catch (e) {}
      State.games.session = { mode: 'code', name: st.name, code: st.code, gameName: gname, progress: progress || {} };
      State.games.phase = 'lobby';
      State.games.error = '';
      State.games.hwCheckedKey = '';
      State.games.hwDoneToday = false;
      openGameOverlay(gameKey);
    }
    Store.getGameProgress(st.name, st.code).then(function (res) {
      launch((res && res.ok && res.progress) || {});
    }).catch(function () {
      launch({});
    });
  }

  function refreshGameRows() {
    return Store.listGameProgress().then(function (rows) {
      State.teacher.gameRows = rows || [];
      if (State.tab === 'teacher' && State.teacher.phase === 'workspace' && State.teacher.sub === 'games') render();
    }).catch(function () {});
  }

  /* ---------- v5: 선생님 관리 (원장님 전용) ---------- */
  function staffSqlText() {
    var email = String(State.teacher.staffEmail || '').trim().toLowerCase() || 'teacher@example.com';
    var memo = String(State.teacher.staffMemo || '').trim().replace(/'/g, "''") || '선생님';
    return [
      '-- ① Supabase → Authentication → Users → Add user 로 아래 이메일 계정을 먼저 만듭니다. (Auto Confirm User 체크)',
      '-- ② 그다음 이 SQL 을 SQL Editor 에 붙여넣고 [Run] 한 번만 실행하세요.',
      'insert into public.admins (user_id, role, memo)',
      "select id, 'teacher', '" + memo + "'",
      '  from auth.users',
      " where lower(email) = lower('" + email + "')",
      'on conflict (user_id) do update',
      '  set role = excluded.role,',
      '      memo = excluded.memo;'
    ].join('\n');
  }

  function updateStaffSqlPreview() {
    var el = $('#staffSqlPreview');
    if (el) el.textContent = staffSqlText();
  }

  function loadStaff() {
    var t = State.teacher;
    if (t.staffLoading) return;
    t.staffLoading = true;
    t.staffError = '';
    if (State.tab === 'teacher' && State.teacher.sub === 'staff') render();
    Store.listAdmins().then(function (res) {
      t.staffLoading = false;
      t.staffLoaded = true;
      if (res && res.ok) {
        t.staffList = res.items || [];
        t.staffSchemaReady = res.schemaReady !== false;
      } else {
        t.staffList = [];
        t.staffError = (res && res.error) || '목록을 불러오지 못했어요.';
      }
      if (State.tab === 'teacher' && State.teacher.sub === 'staff') render();
    }).catch(function (err) {
      t.staffLoading = false;
      t.staffLoaded = true;
      t.staffError = (err && err.message) || '목록을 불러오지 못했어요.';
      if (State.tab === 'teacher' && State.teacher.sub === 'staff') render();
    });
  }

  function copyStaffSql() {
    var email = String(State.teacher.staffEmail || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      toast('선생님 이메일을 먼저 정확히 입력해 주세요');
      var el = $('#staffEmail');
      if (el) el.focus();
      return;
    }
    copyOrShow(staffSqlText(), '선생님 추가용 SQL을 복사했어요 · SQL Editor 에 붙여넣고 Run', '선생님 추가 SQL');
  }

  function staffViewHtml() {
    var t = State.teacher;
    var items = t.staffList || [];
    var listHtml;
    if (t.staffLoading) {
      listHtml = '<div class="empty"><div class="spinner" style="margin:0 auto 10px"></div>등록된 계정을 불러오는 중이에요…</div>';
    } else if (t.staffError) {
      listHtml = '<div class="err-box" role="alert"><span aria-hidden="true">⚠️</span><span>' + esc(t.staffError) + '</span></div>' +
        '<div class="mt-12"><button type="button" class="btn btn-soft btn-block" data-act="staff-reload">다시 불러오기</button></div>';
    } else {
      listHtml = items.map(function (a) {
        var own = a.role === 'owner';
        var me = t.session && t.session.userId && t.session.userId === a.userId;
        return '<div class="staff-row" data-staff-role="' + esc(a.role) + '">' +
          '<span class="staff-ico ' + (own ? 'owner' : 'teacher') + '" aria-hidden="true">' + (own ? '👑' : '👩‍🏫') + '</span>' +
          '<div class="grow">' +
            '<div class="staff-name">' + esc(a.memo || (own ? '원장님' : '선생님')) + (me ? ' <span class="staff-me">나</span>' : '') + '</div>' +
            '<div class="staff-sub">' + (own ? '원장님 (owner)' : '선생님 (teacher)') + ' · ID ' + esc(String(a.userId || '').slice(0, 8)) + '…</div>' +
          '</div>' +
        '</div>';
      }).join('') || '<div class="empty">등록된 계정이 없어요.</div>';
    }
    var schemaNote = (t.staffSchemaReady === false || (t.session && t.session.schemaReady === false))
      ? '<div class="info-box staff-schema-note"><b>아직 migration_v5.sql 실행 전이에요.</b><br>Supabase SQL Editor 에서 migration_v5.sql 을 한 번 실행하면 역할(원장님/선생님)이 켜져요. 그 전까지는 예전처럼 모든 admins 계정이 원장님으로 동작해요.</div>'
      : '';
    return '<div class="sec-head"><h2 class="sec-title">👑 선생님 관리</h2><span class="sec-sub">원장님 전용</span></div>' +
      schemaNote +
      '<div class="card">' +
        '<div class="card-title">등록된 계정 <span class="ct-right">' + items.length + '명</span></div>' +
        listHtml +
        '<p class="hint" style="margin-top:8px">이메일은 Supabase Authentication 에만 있어서 여기에는 표시 이름과 역할만 보여요.</p>' +
      '</div>' +
      '<div class="card staff-add-card">' +
        '<div class="card-title">👩‍🏫 새 선생님 추가</div>' +
        '<div class="info-box" style="margin-bottom:10px">선생님은 <b>출결 · 성적 · 숙제 · 월간 리포트 · 일정·휴원 · 게임 관리</b>를 할 수 있고, <b>수강료 · 학생 삭제 · 선생님 관리</b>는 원장님만 볼 수 있어요.</div>' +
        '<div class="field"><label class="label" for="staffEmail">선생님 이메일</label>' +
          '<input class="input" id="staffEmail" type="email" inputmode="email" autocomplete="off" spellcheck="false" placeholder="teacher@example.com" value="' + esc(t.staffEmail || '') + '" data-act="staff-email"></div>' +
        '<div class="field"><label class="label" for="staffMemo">표시 이름 <span class="opt">(선택 · 앱에 보이는 이름)</span></label>' +
          '<input class="input" id="staffMemo" maxlength="20" placeholder="예: 이지은 선생님" value="' + esc(t.staffMemo || '') + '" data-act="staff-memo"></div>' +
        '<div class="field"><label class="label" for="staffSqlPreview">복붙용 SQL</label>' +
          '<pre class="staff-sql" id="staffSqlPreview">' + esc(staffSqlText()) + '</pre></div>' +
        '<button type="button" class="btn btn-primary btn-block" id="staffCopyBtn" data-act="staff-copy-sql">📋 SQL 복사하기</button>' +
        '<div class="info-box staff-steps">' +
          '<b>순서</b><br>' +
          '1. Supabase Dashboard → <b>Authentication → Users → Add user</b> 에서 위 이메일과 비밀번호로 계정을 만들고 <b>Auto Confirm User</b> 를 켜요.<br>' +
          '2. 위 <b>SQL 복사하기</b> → SQL Editor → New query 에 붙여넣고 <b>Run</b>.<br>' +
          '3. 선생님께 이메일·비밀번호와 앱 주소를 알려 주면, 앱의 <b>출결·관리</b> 탭에서 로그인해 바로 쓸 수 있어요.' +
        '</div>' +
      '</div>';
  }

  /* =========================================================
     v4 — ① 성취도 꺾은선 그래프 · ② 공부방 일정·휴원 D-day
     ========================================================= */
  var EVENT_TYPES = {
    exam: { ico: '🎯', label: '시험·대회', cls: 'exam' },
    vacation: { ico: '🌴', label: '방학', cls: 'vacation' },
    closure: { ico: '⛔', label: '휴원', cls: 'closure' }
  };

  /* v4 — 학생 성적 → 순수 SVG 성취도 그래프 (score-chart.js) */
  function scoreChartHtml(scores, scope) {
    if (window.GWScoreChart) return window.GWScoreChart.chartHtml(scores, { scope: scope });
    return '';
  }

  function dayDiffYmd(fromYmd, toYmd) {
    var a = String(fromYmd || '').split('-'), b = String(toYmd || '').split('-');
    if (a.length < 3 || b.length < 3) return 0;
    var da = Date.UTC(Number(a[0]), Number(a[1]) - 1, Number(a[2]));
    var db = Date.UTC(Number(b[0]), Number(b[1]) - 1, Number(b[2]));
    return Math.round((db - da) / 86400000);
  }
  function isClosedType(ev) { return !!ev && (ev.type === 'vacation' || ev.type === 'closure'); }
  function isTodayClosedEvent(ev) {
    if (!isClosedType(ev)) return false;
    var t = todayStr();
    return ev.startDate <= t && t <= ev.endDate;
  }
  function activeTodayEvents() {
    return (State.events.items || []).filter(isTodayClosedEvent);
  }
  function upcomingEvents() {
    var t = todayStr();
    return (State.events.items || []).filter(function (ev) {
      if (!ev) return false;
      if (ev.type === 'exam') return ev.startDate >= t;
      return ev.endDate >= t;
    }).slice().sort(evSort);
  }
  function pastEvents() {
    var t = todayStr();
    return (State.events.items || []).filter(function (ev) {
      if (!ev) return false;
      return ev.type === 'exam' ? ev.startDate < t : ev.endDate < t;
    }).slice().sort(function (a, b) { return evSort(b, a); });
  }
  function evSort(a, b) {
    if (a.startDate !== b.startDate) return a.startDate < b.startDate ? -1 : 1;
    if ((a.endDate || '') !== (b.endDate || '')) return (a.endDate || '') < (b.endDate || '') ? -1 : 1;
    var ta = String(a.title || ''), tb = String(b.title || '');
    if (ta !== tb) return ta < tb ? -1 : 1;
    return String(a.id) < String(b.id) ? -1 : 1;
  }
  function ddayText(ev) {
    var t = todayStr();
    if (ev.startDate > t) return 'D-' + dayDiffYmd(t, ev.startDate);
    if (ev.startDate === t) return 'D-DAY';
    if (isClosedType(ev) && ev.endDate >= t) return (EVENT_TYPES[ev.type] || {}).label + ' 중';
    return 'D+' + dayDiffYmd(ev.startDate, t);
  }
  function ddayCls(ev) {
    var t = todayStr();
    if (ev.startDate === t) return 'ev-dday dday';
    if (ev.startDate > t) {
      var n = dayDiffYmd(t, ev.startDate);
      return 'ev-dday' + (n <= 3 ? ' soon' : '');
    }
    return 'ev-dday past';
  }
  function eventRangeLabel(ev) {
    var ty = todayStr().slice(0, 4);
    function full(d) {
      var p = String(d || '').split('-');
      if (p.length < 3) return d || '';
      return (p[0] !== ty ? p[0] + '년 ' : '') + parseInt(p[1], 10) + '월 ' + parseInt(p[2], 10) + '일 (' + weekdayOf(d) + ')';
    }
    if (ev.type === 'exam' || !ev.endDate || ev.endDate === ev.startDate) return full(ev.startDate);
    return full(ev.startDate) + ' ~ ' + full(ev.endDate);
  }
  function eventsTodayBadgeHtml() {
    var active = activeTodayEvents();
    if (!active.length) return '';
    var lines = active.map(function (ev) {
      return esc(ev.title) + (ev.note ? ' · ' + esc(ev.note) : '') + '<br>' + esc(eventRangeLabel(ev));
    }).join('<br>');
    return '<div class="ev-today-badge" id="eventsTodayBadge" role="status">' +
      '<div class="etb-main">🌴 오늘은 공부방 방학/휴원일이에요</div>' +
      '<div class="etb-sub">' + lines + '</div>' +
      '</div>';
  }

  function loadEvents(opts) {
    var e = State.events;
    if (e.loading) return Promise.resolve();
    e.loading = true;
    return Store.listEvents(opts || {}).then(function (res) {
      e.loading = false;
      e.loaded = true;
      e.items = (res && res.items) || [];
      e.source = (res && res.source) || 'local';
      if (State.tab === 'teacher' && State.teacher.phase === 'workspace' && State.teacher.sub === 'events') render();
      else if (State.tab === 'parent' && State.parent.phase === 'dashboard') render();
    }).catch(function () {
      e.loading = false;
      e.loaded = true;
    });
  }

  function eventsViewHtml() {
    var e = State.events || {};
    var up = upcomingEvents();
    var past = pastEvents();
    var src = e.source || 'local';
    var badgeHtml = src === 'cloud'
      ? '<div class="cloud-note" id="eventsSourceBadge"><span aria-hidden="true">☁️</span><span>클라우드에 자동 저장돼요</span></div>'
      : '<div class="cloud-note pending" id="eventsSourceBadge"><span aria-hidden="true">💾</span><span>기기에 저장 중 · DB SQL 실행 시 클라우드 동기화</span></div>';

    function cardHtml(ev) {
      var m = EVENT_TYPES[ev.type] || EVENT_TYPES.exam;
      return '<div class="card ev-card" data-ev-card="' + esc(ev.id) + '" data-ev-type="' + esc(ev.type) + '">' +
        '<div class="ev-card-top">' +
          '<span class="ev-type-chip ' + m.cls + '">' + m.ico + ' ' + m.label + '</span>' +
          '<span class="' + ddayCls(ev) + '">' + esc(ddayText(ev)) + '</span>' +
        '</div>' +
        '<div class="ev-name">' + esc(ev.title) + '</div>' +
        '<div class="ev-date">' + esc(eventRangeLabel(ev)) + '</div>' +
        (ev.note ? '<div class="ev-note">' + esc(ev.note) + '</div>' : '') +
        '<div class="ev-actions">' +
          '<button type="button" class="btn btn-xs btn-line" data-act="edit-event" data-id="' + esc(ev.id) + '">수정</button>' +
          '<button type="button" class="btn btn-xs btn-danger" data-act="delete-event" data-id="' + esc(ev.id) + '">삭제</button>' +
        '</div>' +
      '</div>';
    }

    var listHtml = up.length
      ? up.map(cardHtml).join('')
      : '<div class="card"><div class="empty"><span class="e-ico" aria-hidden="true">📅</span>' +
        (e.loaded ? '다가오는 일정이 없어요.<br>‘＋ 일정 추가’로 시험·대회·방학·휴원을 등록해 보세요.' : '일정을 불러오는 중이에요…') + '</div></div>';
    var pastHtml = past.length
      ? '<div class="sec-head ev-past-head"><h3 class="sec-title" style="font-size:16px">지난 일정</h3><span class="sec-sub">' + past.length + '건</span></div>' + past.map(cardHtml).join('')
      : '';

    return badgeHtml +
      '<div class="sec-head"><h2 class="sec-title">📅 일정 · 휴원</h2>' +
      '<button type="button" class="btn btn-primary btn-sm" data-act="add-event">＋ 일정 추가</button></div>' +
      eventsTodayBadgeHtml() +
      listHtml + pastHtml +
      '<p class="hint" style="margin:2px 4px 0">시험·대회(D-day), 방학·휴원 기간을 등록하면 학부모 화면과 수학게임 탭에 다가오는 일정과 <b>D-day</b>가 자동으로 표시돼요. 오늘이 방학·휴원 기간이면 ‘🌴 오늘은 공부방 방학/휴원일이에요’ 배지가 강조돼요.</p>';
  }

  function openEventSheet(ev) {
    var isEdit = !!ev;
    var cur = ev || { type: 'exam', title: '', startDate: todayStr(), endDate: '', note: '' };
    var PLACEHOLDERS = {
      exam: '예: KMA 한국수학평가, 12월 단원평가',
      vacation: '예: 겨울방학',
      closure: '예: 공휴일 휴원, 개인 사정 휴원'
    };
    openSheet({
      title: isEdit ? '일정 수정' : '일정 추가',
      bodyHtml:
        '<form id="eventForm" autocomplete="off">' +
          '<div class="field"><label class="label">일정 종류</label>' +
            '<div class="ev-type-row" id="evTypeRow" role="group" aria-label="일정 종류">' +
              ['exam', 'vacation', 'closure'].map(function (k) {
                var m = EVENT_TYPES[k];
                return '<button type="button" class="ev-type-btn ' + m.cls + (cur.type === k ? ' active' : '') + '" data-ev-type="' + k + '" aria-pressed="' + (cur.type === k ? 'true' : 'false') + '">' + m.ico + ' ' + m.label + '</button>';
              }).join('') +
            '</div></div>' +
          '<div class="field"><label class="label" for="evTitle">일정 이름 <span class="opt">(필수)</span></label>' +
            '<input class="input" id="evTitle" maxlength="60" placeholder="' + esc(PLACEHOLDERS[cur.type] || PLACEHOLDERS.exam) + '" value="' + esc(cur.title) + '" required></div>' +
          '<div class="field-row">' +
            '<div class="field"><label class="label" for="evStart">시작일</label>' +
              '<input class="input" id="evStart" type="date" value="' + esc(cur.startDate || todayStr()) + '" required></div>' +
            '<div class="field" id="evEndWrap"' + (cur.type === 'exam' ? ' hidden' : '') + '><label class="label" for="evEnd">종료일</label>' +
              '<input class="input" id="evEnd" type="date" value="' + esc(cur.endDate || cur.startDate || todayStr()) + '"></div>' +
          '</div>' +
          '<div class="field"><label class="label" for="evNote">메모 <span class="opt">(선택 · 예: 사유)</span></label>' +
            '<textarea class="textarea" id="evNote" maxlength="200" rows="2" placeholder="예: 공휴일이라 쉬어요 / 개인 사정">' + esc(cur.note) + '</textarea></div>' +
          '<div class="err-box" id="evErr" role="alert" hidden></div>' +
          '<div class="sheet-actions">' +
            '<button type="button" class="btn btn-line" data-close>취소</button>' +
            '<button type="submit" class="btn btn-primary" id="evSave">' + (isEdit ? '저장' : '추가') + '</button>' +
          '</div>' +
        '</form>',
      onMount: function (sheet) {
        var form = $('#eventForm', sheet);
        var errBox = $('#evErr', sheet);
        var saveBtn = $('#evSave', sheet);
        var typeRow = $('#evTypeRow', sheet);
        var endWrap = $('#evEndWrap', sheet);
        var titleEl = $('#evTitle', sheet);
        var startEl = $('#evStart', sheet);
        var endEl = $('#evEnd', sheet);
        var noteEl = $('#evNote', sheet);
        var type = cur.type || 'exam';
        function applyType(k) {
          type = k;
          $$('[data-ev-type]', typeRow).forEach(function (b) {
            var on = b.getAttribute('data-ev-type') === k;
            b.classList.toggle('active', on);
            b.setAttribute('aria-pressed', on ? 'true' : 'false');
          });
          if (endWrap) endWrap.hidden = (k === 'exam');
          if (titleEl) titleEl.placeholder = PLACEHOLDERS[k] || PLACEHOLDERS.exam;
          if (k !== 'exam' && endEl && startEl && (!endEl.value || endEl.value < startEl.value)) endEl.value = startEl.value;
        }
        typeRow.addEventListener('click', function (e) {
          var b = e.target && e.target.closest ? e.target.closest('[data-ev-type]') : null;
          if (b) applyType(b.getAttribute('data-ev-type'));
        });
        if (startEl && endEl) {
          startEl.addEventListener('change', function () {
            if (endEl.value && endEl.value < startEl.value) endEl.value = startEl.value;
          });
        }
        applyType(type);
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          var title = (titleEl.value || '').trim();
          var startDate = startEl.value || '';
          if (!title) { showErr(errBox, '일정 이름을 입력해 주세요.'); titleEl.focus(); return; }
          if (!startDate) { showErr(errBox, '시작일을 골라 주세요.'); return; }
          var endDate = type === 'exam' ? startDate : ((endEl && endEl.value) || startDate);
          if (endDate < startDate) { showErr(errBox, '종료일은 시작일보다 빠를 수 없어요.'); return; }
          errBox.hidden = true;
          saveBtn.disabled = true; saveBtn.textContent = '저장 중…';
          Store.saveEvent({
            id: isEdit ? ev.id : '', type: type, title: title,
            startDate: startDate, endDate: endDate, note: (noteEl.value || '').trim()
          }).then(function (res) {
            var saved = (res && res.record) || null;
            if (saved) {
              var eState = State.events;
              eState.items = (eState.items || []).filter(function (x) { return x.id !== saved.id; }).concat([saved]).sort(evSort);
              eState.loaded = true;
              if (res && res.source) eState.source = res.source;
            }
            closeSheet();
            render();
            toast(res && res.ok === false ? '일정을 기기에 저장했어요 · 클라우드 저장은 잠시 뒤 다시 시도해 주세요' : (isEdit ? '일정을 수정했어요' : '일정을 추가했어요'));
          }).catch(function (err) {
            saveBtn.disabled = false; saveBtn.textContent = isEdit ? '저장' : '추가';
            showErr(errBox, (err && err.message) || '일정을 저장하지 못했어요.');
          });
        });
        setTimeout(function () { if (titleEl && !isEdit) titleEl.focus(); }, 60);
      }
    });
  }

  function confirmDeleteEvent(id) {
    var ev = null;
    (State.events.items || []).forEach(function (x) { if (x.id === id) ev = x; });
    if (!ev) return;
    var m = EVENT_TYPES[ev.type] || EVENT_TYPES.exam;
    openSheet({
      title: '일정을 삭제할까요?',
      bodyHtml:
        '<p class="sheet-msg"><b>' + m.ico + ' ' + esc(ev.title) + '</b> (' + esc(eventRangeLabel(ev)) + ') 일정을 지울까요?<br>학부모 화면에서도 바로 사라져요.</p>' +
        '<div class="err-box" id="evDelErr" role="alert" hidden></div>' +
        '<div class="sheet-actions">' +
          '<button type="button" class="btn btn-line" data-close>취소</button>' +
          '<button type="button" class="btn btn-danger" id="evDelYes">삭제</button>' +
        '</div>',
      onMount: function (sheet) {
        var btn = $('#evDelYes', sheet);
        var errBox = $('#evDelErr', sheet);
        btn.addEventListener('click', function () {
          btn.disabled = true; btn.textContent = '삭제 중…';
          Store.deleteEvent(id).then(function (res) {
            State.events.items = (State.events.items || []).filter(function (x) { return x.id !== id; });
            if (res && res.source) State.events.source = res.source;
            closeSheet();
            render();
            toast('일정을 삭제했어요');
          }).catch(function (err) {
            btn.disabled = false; btn.textContent = '삭제';
            showErr(errBox, (err && err.message) || '일정을 삭제하지 못했어요.');
          });
        });
      }
    });
  }

  /* v4 — 학부모 화면: 다가오는 일정 카드 + 오늘 방학/휴원 배지 */
  function parentEventsCardHtml() {
    var e = State.events || {};
    var items = upcomingEvents().slice(0, 3);
    var listHtml;
    if (items.length) {
      listHtml = items.map(function (ev) {
        var m = EVENT_TYPES[ev.type] || EVENT_TYPES.exam;
        return '<div class="ev-item" data-ev-id="' + esc(ev.id) + '" data-ev-type="' + esc(ev.type) + '">' +
          '<span class="ev-ico ' + m.cls + '" aria-hidden="true">' + m.ico + '</span>' +
          '<span class="ev-body">' +
            '<span class="ev-name">' + esc(ev.title) + '</span>' +
            '<span class="ev-date">' + m.label + ' · ' + esc(eventRangeLabel(ev)) + '</span>' +
            (ev.note ? '<span class="ev-note">' + esc(ev.note) + '</span>' : '') +
          '</span>' +
          '<span class="' + ddayCls(ev) + '">' + esc(ddayText(ev)) + '</span>' +
        '</div>';
      }).join('');
    } else {
      listHtml = '<div class="empty" style="padding:12px 4px">' + (e.loaded ? '다가오는 일정이 없어요.' : '일정을 불러오는 중이에요…') + '</div>';
    }
    return '<div class="card" id="parentEventsCard">' +
      '<h3 class="card-title">📅 공부방 일정</h3>' +
      eventsTodayBadgeHtml() +
      '<div class="ev-list">' + listHtml + '</div>' +
      (items.length ? '<p class="hint" style="margin-top:8px">다가오는 일정을 가까운 순서로 최대 3개까지 보여 드려요.</p>' : '') +
      '</div>';
  }

  /* v4 — 수학게임 탭 상단 배너 (선택) */
  function eventsGamesBannerHtml() {
    var items = State.events.items || [];
    if (!items.length) return '';
    var active = activeTodayEvents();
    if (active.length) {
      return '<div class="ev-games-banner today" id="gamesEventsBanner">🌴 오늘은 공부방 방학/휴원일이에요' +
        (active[0].title ? ' · ' + esc(active[0].title) : '') + '</div>';
    }
    var up = upcomingEvents()[0];
    if (!up) return '';
    var m = EVENT_TYPES[up.type] || EVENT_TYPES.exam;
    return '<div class="ev-games-banner" id="gamesEventsBanner">' + m.ico + ' ' + esc(up.title) +
      ' · <b class="' + ddayCls(up) + '">' + esc(ddayText(up)) + '</b>' +
      ' <span class="egb-date">' + esc(eventRangeLabel(up)) + '</span></div>';
  }

  /* =========================================================
     2) 학부모 탭
     ========================================================= */
  var PARENT_REMEMBER_KEY = 'gw_parent_remember_v1';

  function initParentSession() {
    var raw = lsGet(PARENT_REMEMBER_KEY);
    if (raw) {
      try {
        var mem = JSON.parse(raw);
        if (mem && mem.name && mem.code) {
          State.parent.phase = 'checking';
          State.parent.name = mem.name;
          State.parent.code = mem.code;
          State.parent.remember = true;
          if (State.tab === 'parent') render();
          Store.getParentDashboard(mem.name, mem.code).then(function (res) {
            if (res && res.ok) {
              State.parent.session = { name: mem.name, code: mem.code, data: res, remembered: true };
              State.parent.phase = 'dashboard';
              State.parent.error = '';
              State.parent.calMonth = monthOf(todayStr());
              State.parent.hwCheckedKey = '';
              State.parent.hwDoneToday = false;
              State.events.loaded = false;
            } else {
              try { localStorage.removeItem(PARENT_REMEMBER_KEY); } catch (e) {}
              State.parent.phase = 'login';
              State.parent.error = '저장된 접속 코드가 더 이상 유효하지 않아요. 다시 입력해 주세요.';
              State.parent.code = '';
            }
            if (State.tab === 'parent') render();
          }).catch(function () {
            State.parent.phase = 'login';
            State.parent.error = '저장된 코드를 확인하지 못했어요. 인터넷 연결을 확인해 주세요.';
            if (State.tab === 'parent') render();
          });
          return;
        }
      } catch (e) {}
    }
    State.parent.phase = 'login';
  }

  function parentHtml() {
    var p = State.parent;
    var html = demoBannerHtml();
    if (p.phase === 'checking') {
      return html + '<div class="card"><div class="empty"><div class="spinner" style="margin:0 auto 10px"></div>우리 아이 정보를 불러오는 중이에요…</div></div>';
    }
    if (p.phase !== 'dashboard' || !p.session) return html + parentLoginHtml();
    return html + parentDashboardHtml();
  }

  function parentLoginHtml() {
    var p = State.parent;
    var err = p.error ? '<div class="err-box" role="alert"><span aria-hidden="true">⚠️</span><span>' + esc(p.error) + '</span></div>' : '';
    return '<div class="card gate">' +
      '<div class="gate-seal" style="background:linear-gradient(150deg,#38BDF8,#0EA5E9);color:#fff;box-shadow:0 5px 0 #0284C7" aria-hidden="true">💙</div>' +
      '<h2>학부모 조회</h2>' +
      '<p>아이 이름과 6자리 접속 코드를 입력해 주세요.<br>우리 아이의 출결·성적·수학게임 현황만 보여요.</p>' +
      err +
      '<form id="parentLoginForm" autocomplete="off">' +
        '<div class="field"><label class="label" for="pName">아이 이름</label>' +
          '<input class="input big-name" id="pName" maxlength="20" placeholder="예: 김하늘" value="' + esc(p.name) + '" required></div>' +
        '<div class="field"><label class="label" for="pCode">접속 코드 6자리</label>' +
          '<input class="input code-input" id="pCode" maxlength="6" inputmode="text" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="예: AB3K9P" value="' + esc(p.code) + '" required></div>' +
        '<label class="check"><input type="checkbox" id="pRemember"' + (p.remember ? ' checked' : '') + '> 이 기기에 내 아이 코드 기억하기</label>' +
        '<button type="submit" class="btn btn-primary btn-block" id="pLoginBtn"' + (p.busy ? ' disabled' : '') + '>' + (p.busy ? '확인 중…' : '우리 아이 확인하기') + '</button>' +
      '</form>' +
      '<p class="gate-note">접속 코드는 선생님이 나눠 드린 6자리 영문·숫자예요.<br>코드가 맞지 않으면 어떤 정보도 보이지 않아요.</p>' +
      '</div>';
  }

  function parentSubmit() {
    var p = State.parent;
    var nameEl = $('#pName'), codeEl = $('#pCode'), remEl = $('#pRemember');
    if (!nameEl || !codeEl) return;
    var name = nameEl.value.trim();
    var code = Store.normCode(codeEl.value);
    p.name = name; p.code = code;
    p.remember = remEl ? !!remEl.checked : true;
    if (!name) { p.error = '아이 이름을 입력해 주세요.'; render(); setTimeout(function () { var e = $('#pName'); if (e) e.focus(); }, 40); return; }
    if (!/^[A-Z0-9]{6}$/.test(code)) { p.error = '접속 코드는 영문·숫자 6자리예요. 선생님께 받은 코드를 확인해 주세요.'; render(); setTimeout(function () { var e = $('#pCode'); if (e) e.focus(); }, 40); return; }
    p.busy = true; p.error = '';
    render();
    Store.getParentDashboard(name, code).then(function (res) {
      p.busy = false;
      if (res && res.ok) {
        p.session = { name: name, code: code, data: res, remembered: p.remember };
        p.phase = 'dashboard';
        p.error = '';
        p.calMonth = monthOf(todayStr());
        p.hwCheckedKey = '';
        p.hwDoneToday = false;
        State.events.loaded = false;
        if (p.remember) lsSet(PARENT_REMEMBER_KEY, JSON.stringify({ name: name, code: code }));
        else { try { localStorage.removeItem(PARENT_REMEMBER_KEY); } catch (e) {} }
        render();
        window.scrollTo(0, 0);
        toast(res.student.name + ' 학생 정보를 불러왔어요');
      } else {
        p.error = '이름 또는 접속 코드가 일치하지 않아요. 선생님께 받은 코드를 다시 확인해 주세요.';
        render();
      }
    }).catch(function () {
      p.busy = false;
      p.error = '인터넷 연결을 확인해 주세요. 잠시 뒤 다시 시도해 주세요.';
      render();
    });
  }

  function parentLogout() {
    State.parent.session = null;
    State.parent.phase = 'login';
    State.parent.code = '';
    State.parent.error = '';
    State.parent.hwCheckedKey = '';
    State.parent.hwDoneToday = false;
    try { localStorage.removeItem(PARENT_REMEMBER_KEY); } catch (e) {}
    render();
    toast('로그아웃했어요. 이 기기에 저장된 코드도 지웠어요');
  }

  function parentMonthData(ym) {
    var att = (State.parent.session && State.parent.session.data.attendance) || [];
    var map = {};
    att.forEach(function (a) {
      if (String(a.date || '').slice(0, 7) === ym) map[parseInt(a.date.slice(8, 10), 10)] = a;
    });
    return map;
  }

  function parentDashboardHtml() {
    var p = State.parent;
    var s = p.session;
    var d = s.data;
    var st = d.student || {};
    var initial = Array.from(st.name || '?')[0] || '?';
    var sub = [st.school, st.grade].filter(Boolean).join(' · ') || '구월서 공부방';
    var ym = p.calMonth;
    var map = parentMonthData(ym);
    var counts = { present: 0, late: 0, absent: 0, makeup: 0 };
    Object.keys(map).forEach(function (k) { var stt = map[k].status; if (counts[stt] != null) counts[stt]++; });

    /* 달력 */
    var dow = ['일', '월', '화', '수', '목', '금', '토'].map(function (x, i) {
      return '<div class="cal-dow' + (i === 0 ? ' sun' : i === 6 ? ' sat' : '') + '">' + x + '</div>';
    }).join('');
    var cells = '';
    var blanks = firstWeekday(ym);
    for (var b = 0; b < blanks; b++) cells += '<div class="cal-cell blank" aria-hidden="true"></div>';
    var total = daysInMonth(ym);
    var today = todayStr();
    for (var day = 1; day <= total; day++) {
      var rec = map[day];
      var ymd = dateFromYmd(ym, day);
      var cls = 'cal-cell';
      var tag = '';
      if (rec && ATT_STATUS[rec.status]) { cls += ' st-' + rec.status; tag = '<span class="cal-tag">' + ATT_STATUS[rec.status].label + '</span>'; }
      if (ymd === today) cls += ' today';
      var aria = parseInt(ym.slice(5, 7), 10) + '월 ' + day + '일 ' + (rec && ATT_STATUS[rec.status] ? ATT_STATUS[rec.status].label : '출결 기록 없음') + (rec && rec.note ? ' · ' + rec.note : '');
      cells += '<div class="' + cls + '" role="listitem" aria-label="' + esc(aria) + '" title="' + esc(aria) + '">' +
        '<span class="cal-num">' + day + '</span>' + tag + '</div>';
    }
    var tiles = STATUS_ORDER.map(function (k) {
      return '<div class="stat-tile ' + k + '"><div class="st-num">' + counts[k] + '</div><div class="st-lab">' + ATT_STATUS[k].label + '</div></div>';
    }).join('');

    /* 선생님 한마디 */
    var lc = d.latest_comment;
    var commentHtml = lc && lc.comment
      ? '<div class="quote-meta">' + esc(ymLabel(lc.year_month)) + '</div><div class="quote-card">' + esc(lc.comment) + '</div>'
      : '<div class="empty" style="padding:14px 4px">아직 등록된 선생님 한마디가 없어요.</div>';

    /* 성적 */
    var scores = (d.scores || []).slice();
    var scoreHtml = scores.length ? scores.map(function (sc) {
      return '<div class="card score-card" style="box-shadow:none;margin-bottom:9px">' +
        '<div class="score-top"><span class="score-date">' + esc(shortDate(sc.date)) + '</span>' +
        (sc.score ? '<span class="score-val">' + esc(sc.score) + '</span>' : '') + '</div>' +
        '<div class="score-title">' + esc(sc.title) + '</div>' +
        (sc.comment ? '<p class="score-comment">' + esc(sc.comment) + '</p>' : '') +
      '</div>';
    }).join('') : '<div class="empty" style="padding:14px 4px">아직 기록된 성적이 없어요.</div>';

    /* 수학게임 현황 */
    var g = d.games || {};
    var gg = g.gugudan || {}, rc = g.racing || {}, ab = g.addsub || {};
    var abBest = ab.best_by_mode || {};
    var abLine1 = '최고 <b>' + (ab.best_max || 0) + '점</b> · 코인 <b>' + (ab.coins || 0) + '</b>';
    var abLine2 = ADDSUB_LEVELS.map(function (lv) {
      var v = Number(abBest[lv.key] || 0);
      return lv.name + ' ' + (v ? '<b>' + v + '</b>' : '–');
    }).join(' · ');

    var gameHtml =
      '<div class="game-stat">' +
        '<div class="gs-ico gugudan" aria-hidden="true">🪜</div>' +
        '<div class="gs-body"><div class="gs-name">무한의 구구단 계단</div>' +
        '<div class="gs-metrics">최고 <b>' + (gg.best_stairs || 0) + '계단</b> · 코인 <b>' + (gg.coins || 0) + '</b> · 보유 캐릭터 <b>' + (gg.owned_chars_count || 0) + '종</b></div></div>' +
      '</div>' +
      '<div class="game-stat">' +
        '<div class="gs-ico racing" aria-hidden="true">🏎️</div>' +
        '<div class="gs-body"><div class="gs-name">블록 레이싱</div>' +
        '<div class="gs-metrics">완주 <b>' + (rc.clears || 0) + '판</b> · 별 <b>' + (rc.stars_total || 0) + '개</b> · 코인 <b>' + (rc.coins || 0) + '</b></div></div>' +
      '</div>' +
      '<div class="game-stat">' +
        '<div class="gs-ico addsub" aria-hidden="true">🎈</div>' +
        '<div class="gs-body"><div class="gs-name">팡팡 덧셈·뺄셈</div>' +
        '<div class="gs-metrics">' + abLine1 + '<br>' + abLine2 + '</div></div>' +
      '</div>';

    var updated = [gg.updated_at, rc.updated_at, ab.updated_at].filter(Boolean).sort().pop();
    var updatedHtml = updated ? '<p class="hint" style="margin:8px 2px 0">게임 기록 최근 업데이트 · ' + esc(isoToLocalDate(updated)) + '</p>' : '';

    return '<div class="card navy">' +
        '<div class="parent-hero">' +
          '<div class="avatar lg" style="background:rgba(255,255,255,.18);color:#FFC53D" aria-hidden="true">' + esc(initial) + '</div>' +
          '<div class="grow">' +
            '<div class="ph-name">' + esc(st.name || s.name) + '</div>' +
            '<div class="ph-sub">' + esc(sub) + '</div>' +
          '</div>' +
          '<div class="ph-actions">' +
            '<button type="button" class="btn btn-sm btn-white-line" data-act="parent-logout">로그아웃</button>' +
          '</div>' +
        '</div>' +
      '</div>' +

      '<div class="hw-badge" id="parentHomeworkBadge"' + (p.hwDoneToday ? '' : ' hidden') + '>📚 오늘 숙제 보상 +30🪙 받았어요!</div>' +

      parentEventsCardHtml() +

      '<div class="card">' +
        '<div class="cal-head">' +
          '<button type="button" class="icon-btn" data-act="cal-prev" aria-label="이전 달">‹</button>' +
          '<div class="cal-month">' + esc(ymLabel(ym)) + ' 출결</div>' +
          '<button type="button" class="icon-btn" data-act="cal-next" aria-label="다음 달">›</button>' +
        '</div>' +
        '<div class="cal-grid" role="list" aria-label="' + esc(ymLabel(ym)) + ' 출결 달력">' + dow + cells + '</div>' +
        '<div class="legend">' +
          '<span><i class="present"></i>출석</span><span><i class="late"></i>지각</span>' +
          '<span><i class="absent"></i>결석</span><span><i class="makeup"></i>보강</span>' +
        '</div>' +
        '<div class="stat-row">' + tiles + '</div>' +
      '</div>' +

      '<div class="card">' +
        '<h3 class="card-title">💬 선생님 한마디</h3>' +
        commentHtml +
      '</div>' +

      '<div class="card sc-card" id="parentScoreChart">' +
        '<h3 class="card-title">📈 단원평가 성취도</h3>' +
        scoreChartHtml(scores, 'parent') +
      '</div>' +

      '<div class="card">' +
        '<h3 class="card-title">📚 최근 성적 · 단원 평가</h3>' +
        scoreHtml +
      '</div>' +

      '<div class="card">' +
        '<h3 class="card-title">🎮 수학게임 현황</h3>' +
        gameHtml +
        updatedHtml +
      '</div>' +

      '<p class="hint center" style="margin:2px 4px 0">우리 아이 정보만 보여요 · 다른 친구의 기록은 보이지 않아요.</p>' +
      '<div class="mt-12"><button type="button" class="btn btn-line btn-block" data-act="parent-logout">로그아웃</button></div>';
  }

  function afterParentRender() {
    var codeEl = $('#pCode');
    if (codeEl) {
      codeEl.addEventListener('input', function () {
        var pos = codeEl.selectionStart;
        codeEl.value = Store.normCode(codeEl.value).slice(0, 6);
        try { codeEl.setSelectionRange(pos, pos); } catch (e) {}
      });
    }
    parentCheckHomeworkBadge();
    /* v4 — 학부모 화면이 열리면 다가오는 일정·D-day 를 불러온다 */
    if (State.parent.phase === 'dashboard' && State.parent.session && !State.events.loaded && !State.events.loading) {
      loadEvents();
    }
  }

  /* ---------- v3: 오늘 숙제 보상 배지 (`📚 오늘 숙제 보상 +30🪙 받았어요!`) ---------- */
  function checkHomeworkToday(name, code) {
    var today = todayStr();
    if (window.GW3 && GW3.findHomeworkByName(name, today)) return Promise.resolve(true);
    if (!Store.getHomeworkStatus) return Promise.resolve(false);
    return Store.getHomeworkStatus(name, code, today).then(function (res) {
      return !!(res && res.ok && res.done);
    }).catch(function () {
      return !!(window.GW3 && GW3.findHomeworkByName(name, today));
    });
  }

  function parentCheckHomeworkBadge() {
    var p = State.parent;
    if (p.phase !== 'dashboard' || !p.session) return;
    var st = (p.session.data && p.session.data.student) || {};
    var name = st.name || p.session.name || '';
    var key = name + '|' + todayStr();
    if (p.hwCheckedKey === key) return;
    p.hwCheckedKey = key;
    checkHomeworkToday(name, p.session.code).then(function (done) {
      if (State.parent.phase !== 'dashboard' || State.parent.hwCheckedKey !== key) return;
      p.hwDoneToday = !!done;
      if (done) {
        var el = $('#parentHomeworkBadge');
        if (el) el.hidden = false;
        toast('📚 오늘 숙제 보상 +30🪙 받았어요!');
      }
    });
  }

  function gamesCheckHomeworkBadge() {
    var g = State.games;
    if (g.phase !== 'lobby' || !g.session) return;
    var name = g.session.mode === 'code' ? g.session.name : '게스트';
    var key = (g.session.gameName || name) + '|' + todayStr();
    if (g.hwCheckedKey === key) return;
    g.hwCheckedKey = key;
    checkHomeworkToday(name, g.session.code).then(function (done) {
      if (State.games.phase !== 'lobby' || State.games.hwCheckedKey !== key) return;
      g.hwDoneToday = !!done;
      if (done) {
        var el = $('#gamesHomeworkBadge');
        if (el) el.hidden = false;
        toast('📚 오늘 숙제 보상 +30🪙 받았어요!');
      }
    });
  }

  /* =========================================================
     3) 수학게임 탭 + 클라우드 저장 파이프라인
     ========================================================= */
  var QUEUE_KEY = 'gw_game_queue_v1';

  function gameKeyName(name) {
    return String(name == null ? '' : name).replace(/[^0-9A-Za-z가-힣ㄱ-ㅎㅏ-ㅣ]/g, '').slice(0, 10) || '게스트';
  }

  function loadQueue() {
    try {
      var q = JSON.parse(lsGet(QUEUE_KEY) || '[]');
      if (!Array.isArray(q)) return [];
      return q.filter(function (x) { return x && x.game && x.progress && x.gameName; });
    } catch (e) { return []; }
  }
  function saveQueue() {
    lsSet(QUEUE_KEY, JSON.stringify(State.games.queue.slice(-40)));
  }
  function enqueue(game, name, progress) {
    var gname = gameKeyName(name);
    State.games.queue = State.games.queue.filter(function (q) { return !(q.gameName === gname && q.game === game); });
    State.games.queue.push({ name: name, gameName: gname, game: game, progress: progress, ts: Date.now() });
    saveQueue();
    updateQueueUi();
  }
  function dequeue(gameName, game) {
    State.games.queue = State.games.queue.filter(function (q) { return !(q.gameName === gameName && q.game === game); });
    saveQueue();
    updateQueueUi();
  }
  function pendingCount(gname) {
    return State.games.queue.filter(function (q) { return q.gameName === gname; }).length;
  }

  function updateQueueUi() {
    var session = State.games.session;
    if (!session) return;
    var note = $('#cloudNote');
    if (note && session.mode === 'code') {
      var n = pendingCount(session.gameName);
      if (n > 0) {
        note.className = 'cloud-note pending';
        note.innerHTML = '<span aria-hidden="true">⏳</span><span>저장 대기 ' + n + '건 · 인터넷이 연결되면 자동으로 올려요</span>';
      } else {
        note.className = 'cloud-note';
        note.innerHTML = '<span aria-hidden="true">☁️</span><span>게임 기록이 클라우드에 자동으로 저장돼요</span>';
      }
    }
  }

  function readLocalSnapshot(game, gname) {
    if (game === 'gugudan') {
      var p = 'gugudan_' + gname + '_';
      var best = {};
      Store.GUGUDAN_MODES.forEach(function (m) { var v = lsNum(p + 'best_' + m); if (v > 0) best[m] = v; });
      var owned = ['cat'];
      try { var a = JSON.parse(lsGet(p + 'owned_chars') || 'null'); if (Array.isArray(a) && a.length) owned = a; } catch (e) {}
      if (owned.indexOf('cat') < 0) owned.unshift('cat');
      var ch = lsGet(p + 'char') || 'cat';
      if (owned.indexOf(ch) < 0) ch = 'cat';
      return { coins: lsNum(p + 'coins'), best_stairs: lsNum(p + 'best_all'), best_by_mode: best, owned_chars: owned, current_char: ch };
    }
    if (game === 'racing') {
      var q = 'yorisu_' + gname + '_';
      var stars = [], cbs = [];
      for (var i = 1; i <= 12; i++) { stars.push(Math.min(3, lsNum(q + 'stars_' + i))); cbs.push(lsNum(q + 'clears_' + i)); }
      var items = [];
      try { var it = JSON.parse(lsGet(q + 'owned_items') || '[]'); if (Array.isArray(it)) items = it; } catch (e) {}
      var eq = {};
      try { var e2 = JSON.parse(lsGet(q + 'equipped') || '{}'); if (e2 && typeof e2 === 'object' && !Array.isArray(e2)) eq = e2; } catch (e) {}
      return { coins: lsNum(q + 'coins'), clears: lsNum(q + 'clears'), stars: stars, clears_by_stage: cbs, owned_items: items, equipped: eq };
    }
    var r = 'addsub_' + gname + '_';
    var b = {};
    for (var lv = 1; lv <= 4; lv++) { var bv = lsNum(r + 'best_' + lv); if (bv > 0) b['lv' + lv] = bv; }
    return { coins: lsNum(r + 'coins'), best_by_mode: b };
  }

  function writeProgressToLocal(gname, progress) {
    if (!progress || typeof progress !== 'object') return;
    if (progress.gugudan) {
      var g = progress.gugudan, p = 'gugudan_' + gname + '_';
      lsSet(p + 'coins', Number(g.coins) || 0);
      lsSet(p + 'best_all', Number(g.best_stairs) || 0);
      var bm = g.best_by_mode || {};
      Object.keys(bm).forEach(function (m) { if (Store.GUGUDAN_MODES.indexOf(m) >= 0) lsSet(p + 'best_' + m, Number(bm[m]) || 0); });
      var owned = Array.isArray(g.owned_chars) && g.owned_chars.length ? g.owned_chars.slice() : ['cat'];
      if (owned.indexOf('cat') < 0) owned.unshift('cat');
      lsSet(p + 'owned_chars', JSON.stringify(owned));
      lsSet(p + 'char', owned.indexOf(g.current_char) >= 0 ? g.current_char : 'cat');
    }
    if (progress.racing) {
      var r = progress.racing, q = 'yorisu_' + gname + '_';
      lsSet(q + 'coins', Number(r.coins) || 0);
      lsSet(q + 'clears', Number(r.clears) || 0);
      var stars = Array.isArray(r.stars) ? r.stars : [];
      var cbs = Array.isArray(r.clears_by_stage) ? r.clears_by_stage : [];
      for (var i = 1; i <= 12; i++) {
        lsSet(q + 'stars_' + i, Math.min(3, Number(stars[i - 1]) || 0));
        lsSet(q + 'clears_' + i, Number(cbs[i - 1]) || 0);
      }
      if (Array.isArray(r.owned_items)) lsSet(q + 'owned_items', JSON.stringify(r.owned_items));
      if (r.equipped && typeof r.equipped === 'object') lsSet(q + 'equipped', JSON.stringify(r.equipped));
    }
    if (progress.addsub) {
      var a = progress.addsub, s = 'addsub_' + gname + '_';
      lsSet(s + 'coins', Number(a.coins) || 0);
      var ab = a.best_by_mode || {};
      for (var lv = 1; lv <= 4; lv++) lsSet(s + 'best_' + lv, Number(ab['lv' + lv]) || 0);
    }
  }

  function initGamesState() {
    State.games.queue = loadQueue();
  }

  function gamesHtml() {
    var g = State.games;
    var html = demoBannerHtml() + eventsGamesBannerHtml();
    if (g.phase !== 'lobby' || !g.session) return html + gamesLoginHtml();
    return html + gamesLobbyHtml();
  }

  function gamesLoginHtml() {
    var g = State.games;
    var err = g.error ? '<div class="err-box" role="alert"><span aria-hidden="true">⚠️</span><span>' + esc(g.error) + '</span></div>' : '';
    return '<div class="card">' +
        '<div class="game-login-title">' +
          '<span class="glt-ico" aria-hidden="true">🎮</span>' +
          '<h2>수학게임 시작하기</h2>' +
          '<p>선생님이 나눠 준 이름과 6자리 코드로 들어가요.</p>' +
        '</div>' +
        err +
        '<form id="gameLoginForm" autocomplete="off">' +
          '<div class="field"><label class="label" for="gName">학생 이름</label>' +
            '<input class="input big-name" id="gName" maxlength="20" placeholder="예: 김하늘" value="' + esc(g.name) + '" required></div>' +
          '<div class="field"><label class="label" for="gCode">접속 코드 6자리</label>' +
            '<input class="input code-input" id="gCode" maxlength="6" inputmode="text" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="예: AB3K9P" value="' + esc(g.code) + '" required></div>' +
          '<button type="submit" class="btn btn-primary btn-block" id="gLoginBtn"' + (g.busy ? ' disabled' : '') + '>' + (g.busy ? '코드 확인 중…' : '코드 확인하고 시작') + '</button>' +
        '</form>' +
      '</div>' +
      '<div class="or-line">또는</div>' +
      '<button type="button" class="btn btn-sky btn-block" data-act="play-guest"' + (g.busy ? ' disabled' : '') + '>🎈 게스트로 플레이</button>' +
      '<p class="hint center mt-12">코드 로그인을 하면 코인·최고 기록·캐릭터·별점이 클라우드에 자동 저장돼요.<br>게스트 기록은 이 기기에만 저장돼요.</p>';
  }

  function gamesLobbyHtml() {
    var g = State.games;
    var s = g.session;
    var gname = s.gameName;
    var isCode = s.mode === 'code';
    var initial = Array.from(s.name || '게')[0] || '게';
    var pending = pendingCount(gname);

    var noteCls = !isCode ? 'cloud-note guest' : (pending > 0 ? 'cloud-note pending' : 'cloud-note');
    var noteHtml = !isCode
      ? '<span aria-hidden="true">📱</span><span>게스트 기록은 이 기기에만 저장돼요</span>'
      : (pending > 0
        ? '<span aria-hidden="true">⏳</span><span>저장 대기 ' + pending + '건 · 인터넷이 연결되면 자동으로 올려요</span>'
        : '<span aria-hidden="true">☁️</span><span>게임 기록이 클라우드에 자동으로 저장돼요</span>');

    var gg = readLocalSnapshot('gugudan', gname);
    var rc = readLocalSnapshot('racing', gname);
    var ab = readLocalSnapshot('addsub', gname);
    var ggAny = gg.coins || gg.best_stairs || Object.keys(gg.best_by_mode).length;
    var rcAny = rc.coins || rc.clears || Store.starsTotal(rc.stars);
    var abAny = ab.coins || Object.keys(ab.best_by_mode).length;

    function stat(label, val, dim) {
      return '<span class="gc-stat' + (dim ? ' dim' : '') + '">' + label + ' <b>' + val + '</b></span>';
    }
    var ggStats = ggAny
      ? stat('최고', gg.best_stairs + '계단') + stat('코인', gg.coins) + stat('캐릭터', gg.owned_chars.length + '종')
      : '<span class="gc-stat dim">아직 기록이 없어요 · 첫 계단을 올라가 볼까요?</span>';
    var rcStats = rcAny
      ? stat('완주', rc.clears + '판') + stat('별', Store.starsTotal(rc.stars) + '개') + stat('코인', rc.coins)
      : '<span class="gc-stat dim">아직 기록이 없어요 · 첫 스테이지에 도전!</span>';
    var abB = ab.best_by_mode || {};
    var abStats = abAny
      ? ADDSUB_LEVELS.map(function (lv) {
          var v = Number(abB[lv.key] || 0);
          return '<span class="gc-stat' + (v ? '' : ' dim') + '">' + lv.name + ' <b>' + (v ? v + '점' : '–') + '</b></span>';
        }).join('') + stat('코인', ab.coins)
      : '<span class="gc-stat dim">아직 기록이 없어요 · 60초 동안 팡팡 터뜨려 봐요!</span>';

    function card(key, cls, ico, title, sub, stats) {
      return '<div class="game-card ' + cls + '">' +
        '<div class="gc-top"><div class="gc-ico" aria-hidden="true">' + ico + '</div>' +
          '<div class="gc-head"><div class="gc-title">' + title + '</div><div class="gc-sub">' + sub + '</div></div></div>' +
        (stats ? '<div class="gc-stats">' + stats + '</div>' : '') +
        '<button type="button" class="btn btn-primary btn-block" data-act="play-game" data-game="' + key + '">놀러 가기 ▶</button>' +
      '</div>';
    }

    return '<div class="card navy">' +
        '<div class="player-hero">' +
          '<div class="avatar lg" style="background:rgba(255,255,255,.18);color:#FFC53D" aria-hidden="true">' + esc(initial) + '</div>' +
          '<div class="grow">' +
            '<div class="pl-name">' + (isCode ? esc(s.name) + ' 학생' : '게스트로 노는 중') + '</div>' +
            '<div class="pl-sub">' + (isCode ? '코드 로그인 · 기록 자동 저장' : '로그인하면 기록이 클라우드에 저장돼요') + '</div>' +
          '</div>' +
          '<button type="button" class="btn btn-sm btn-white-line" data-act="game-switch">' + (isCode ? '학생 바꾸기' : '로그인하기') + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="' + noteCls + '" id="cloudNote">' + noteHtml + '</div>' +

      '<div class="hw-badge" id="gamesHomeworkBadge"' + (g.hwDoneToday ? '' : ' hidden') + '>📚 오늘 숙제 보상 +30🪙 받았어요!</div>' +

      (function () {
        var wn = (window.GW3 && GW3.readWrongNotes(gname)) || [];
        return '<button type="button" class="review-quick" id="reviewQuickBtn" data-act="play-game" data-game="review" aria-label="오답 다시 풀기">' +
          '<span class="rq-ico" aria-hidden="true">🔥</span>' +
          '<span class="rq-body">' +
            '<span class="rq-label">오답 다시 풀기</span>' +
            '<span class="rq-sub">' + (wn.length ? '틀린 문제 ' + wn.length + '개 · 맞히면 오답 졸업 +5🪙' : '틀린 문제 없음 · 체험용 복습 퀴즈로 연습해요') + '</span>' +
          '</span>' +
          '<span class="rq-go" aria-hidden="true">▶</span>' +
        '</button>';
      })() +

      '<div class="quick-grid" aria-label="내 방과 실시간 전체 랭킹">' +
        '<button type="button" class="quick-btn room" data-act="play-game" data-game="room">' +
          '<span class="qb-ico" aria-hidden="true">🏠</span>' +
          '<span class="qb-label">내 방 꾸미기</span>' +
          '<span class="qb-sub">31종 아이템 · 매달 1일 새 아이템</span>' +
        '</button>' +
        '<button type="button" class="quick-btn rank" data-act="play-game" data-game="ranking">' +
          '<span class="qb-ico" aria-hidden="true">🏆</span>' +
          '<span class="qb-label">실시간 전체 랭킹</span>' +
          '<span class="qb-sub">친구들과 코인·기록 순위</span>' +
        '</button>' +
      '</div>' +

      '<h2 class="games-title">🎮 어떤 게임을 할까요?</h2>' +

      '<section class="grade-section g12" aria-labelledby="grade12Title">' +
        '<h3 class="grade-title" id="grade12Title"><span class="grade-badge">1·2학년</span>계단과 풍선</h3>' +
        card('addsub', 'gc-addsub', '🎈', '팡팡 덧셈·뺄셈', '1·2학년 더하기 빼기 · 60초 타임어택', abStats) +
        card('gugudan', 'gc-gugudan', '🪜', '무한의 구구단 계단', '계단을 오르며 2~9단 구구단을 풀어요', ggStats) +
      '</section>' +

      '<section class="grade-section g34" aria-labelledby="grade34Title">' +
        '<h3 class="grade-title" id="grade34Title"><span class="grade-badge">3·4학년</span>카트·성·왕국</h3>' +
        card('racing', 'gc-racing', '🏎️', '블록 레이싱', '수학 문제를 풀고 3차선 게이트를 통과해 1등!', rcStats) +
        card('division', 'gc-division', '⚔️', '나눗셈 성 구출 대작전', '걷기 모험 RPG · 몬스터와 5보스를 물리쳐요', '') +
        card('multiply', 'gc-multiply', '👑', '로얄 곱셈 왕국', '곱셈 문제를 풀고 5구역 왕국을 되찾아요', '') +
      '</section>' +

      '<section class="grade-section g56" aria-labelledby="grade56Title">' +
        '<h3 class="grade-title" id="grade56Title"><span class="grade-badge">5·6학년</span>입체도형 도전</h3>' +
        card('geometry', 'gc-geometry', '🧊', '입체도형 챌린지', '전개도 · 도형 연산 · 혼합 마스터', '') +
      '</section>' +

      '<p class="hint center">게임을 다 놀고 나면 위의 <b>← 나가기</b>를 누르면 게임센터로 돌아와요.</p>';
  }

  function afterGamesRender() {
    var codeEl = $('#gCode');
    if (codeEl) {
      codeEl.addEventListener('input', function () {
        var pos = codeEl.selectionStart;
        codeEl.value = Store.normCode(codeEl.value).slice(0, 6);
        try { codeEl.setSelectionRange(pos, pos); } catch (e) {}
      });
    }
    gamesCheckHomeworkBadge();
  }

  /* ---------- 게임 세션 ---------- */
  var saveState = { busy: false, next: null };

  function setOverlayStatus(cls, text) {
    State.games.overlayStatus = { cls: cls || '', text: text || '' };
    var el = $('#gobStatus');
    if (el) { el.className = 'gob-status ' + (cls || ''); el.textContent = text || ''; }
  }

  function updateOverlayStatus() {
    var s = State.games.session;
    if (!s) return;
    if (s.mode !== 'code') { setOverlayStatus('', '게스트 · 기기에 저장'); return; }
    var n = pendingCount(s.gameName);
    if (n > 0) setOverlayStatus('pending', '저장 대기 ' + n + '건');
    else setOverlayStatus('ok', '☁ 클라우드 저장');
  }

  function pumpSave() {
    if (saveState.busy || !saveState.next) return;
    var session = State.games.session;
    var item = saveState.next;
    saveState.next = null;
    if (!session || session.mode !== 'code') return;
    saveState.busy = true;
    setOverlayStatus('saving', '저장 중…');
    Store.saveGameProgress(session.name, session.code, item.game, item.progress).then(function (res) {
      saveState.busy = false;
      if (res && res.ok) {
        dequeue(session.gameName, item.game);
        if (session.progress) session.progress[item.game] = item.progress;
        if (!saveState.next && State.games.activeGame) setOverlayStatus('ok', '☁ 저장됨 ✓');
      } else {
        enqueue(item.game, session.name, item.progress);
        if (State.games.activeGame) setOverlayStatus('pending', '저장 대기');
      }
      pumpSave();
    }).catch(function () {
      saveState.busy = false;
      enqueue(item.game, session.name, item.progress);
      if (State.games.activeGame) setOverlayStatus('pending', '오프라인 저장 대기');
      pumpSave();
    });
  }

  function requestCloudSave(game, progress) {
    var session = State.games.session;
    if (!session || session.mode !== 'code') return;
    if (navigator.onLine === false) {
      enqueue(game, session.name, progress);
      if (State.games.activeGame) setOverlayStatus('pending', '오프라인 저장 대기');
      return;
    }
    saveState.next = { game: game, progress: progress };
    pumpSave();
  }

  function flushQueue() {
    var session = State.games.session;
    if (!session || session.mode !== 'code' || navigator.onLine === false) return;
    var items = State.games.queue.filter(function (q) { return q.gameName === session.gameName; });
    if (!items.length) return;
    items.forEach(function (q) { saveState.next = { game: q.game, progress: q.progress }; pumpSave(); });
  }

  window.addEventListener('online', function () {
    var session = State.games.session;
    var hadPending = !!(session && session.mode === 'code' && pendingCount(session.gameName) > 0);
    flushQueue();
    if (State.games.activeGame && hadPending) {
      setOverlayStatus('saving', '다시 연결됨 · 저장 중…');
    }
  });

  function handleGameProgress(game, progress) {
    var session = State.games.session;
    if (!session || ['gugudan', 'racing', 'addsub'].indexOf(game) < 0) return;
    if (session.mode !== 'code') return; /* 게스트: 기기에만 저장 */
    if (progress && typeof progress === 'object') {
      if (session.progress) session.progress[game] = progress;
      requestCloudSave(game, progress);
    }
  }

  window.addEventListener('message', function (e) {
    if (e.origin !== location.origin) return;
    var d = e.data;
    if (!d || d.source !== 'guwolseo-game') return;
    if (d.type === 'ready') {
      if (!State.games.activeGame) return;
      if (State.games.session && d.student && d.student !== State.games.session.gameName) return;
      State.games.frameReady = true;
      var loading = $('#gameLoading');
      if (loading) loading.hidden = true;
      return;
    }
    if (d.type === 'exit') { closeGameOverlay(false); return; }
    if (d.type === 'progress') {
      if (!State.games.activeGame) return;
      var session = State.games.session;
      if (!session || d.student !== session.gameName) return;
      handleGameProgress(d.game, d.progress);
    }
  });

  function gameLoginSubmit() {
    var g = State.games;
    var nameEl = $('#gName'), codeEl = $('#gCode');
    if (!nameEl || !codeEl) return;
    var name = nameEl.value.trim();
    var code = Store.normCode(codeEl.value);
    g.name = name; g.code = code;
    if (!name) { g.error = '학생 이름을 입력해 주세요.'; render(); return; }
    if (!/^[A-Z0-9]{6}$/.test(code)) { g.error = '접속 코드는 영문·숫자 6자리예요.'; render(); return; }
    g.busy = true; g.error = '';
    render();
    startCodeGameSession(name, code);
  }

  function startCodeGameSession(name, code) {
    var g = State.games;
    return Store.getGameProgress(name, code).then(function (res) {
      g.busy = false;
      if (!res || !res.ok) {
        g.error = '이름 또는 접속 코드가 일치하지 않아요. 선생님께 받은 코드를 확인해 주세요.';
        render();
        return;
      }
      var realName = res.name || name;
      var gname = gameKeyName(realName);
      var pendingItems = g.queue.filter(function (q) { return q.gameName === gname; });
      var chain = Promise.resolve();
      var allFlushed = true;
      pendingItems.forEach(function (q) {
        chain = chain.then(function () {
          if (navigator.onLine === false) { allFlushed = false; return; }
          return Store.saveGameProgress(realName, code, q.game, q.progress).then(function (r) {
            if (r && r.ok) dequeue(gname, q.game); else allFlushed = false;
          }).catch(function () { allFlushed = false; });
        });
      });
      return chain.then(function () {
        /* 보내 둔 대기 기록이 없었을 때만 클라우드 기록을 이 기기의 게임 저장소에 내려받는다 */
        if (pendingItems.length === 0 || allFlushed) {
          if (pendingItems.length === 0) writeProgressToLocal(gname, res.progress);
        }
        g.session = { mode: 'code', name: realName, code: code, gameName: gname, progress: res.progress || {} };
        g.phase = 'lobby';
        g.error = '';
        g.name = ''; g.code = '';
        g.hwCheckedKey = ''; g.hwDoneToday = false;
        if (State.tab === 'games') render();
        toast(realName + ' 학생, 반가워요!');
      });
    }).catch(function () {
      g.busy = false;
      g.error = '인터넷 연결을 확인해 주세요. 잠시 뒤 다시 시도해 주세요.';
      render();
    });
  }

  function playAsGuest() {
    var g = State.games;
    g.session = { mode: 'guest', name: '게스트', code: null, gameName: '게스트', progress: null };
    g.phase = 'lobby';
    g.error = '';
    g.name = ''; g.code = '';
    g.hwCheckedKey = ''; g.hwDoneToday = false;
    render();
    window.scrollTo(0, 0);
  }

  function switchGameSession() {
    if (State.games.activeGame) closeGameOverlay(true);
    State.games.session = null;
    State.games.phase = 'login';
    State.games.error = '';
    State.games.name = '';
    State.games.code = '';
    State.games.hwCheckedKey = '';
    State.games.hwDoneToday = false;
    saveState.next = null;
    render();
    window.scrollTo(0, 0);
  }

  function gameFrameUrl(g, session) {
    var q = 'student=' + encodeURIComponent(session.gameName);
    /* 루트의 5종은 자체 저장·실시간 랭킹(cloud.js)을 쓰므로 student 만 넘긴다. */
    if (g.external) return g.src + '?' + q;
    return g.src + '?' + q + '&gw_embed=1';
  }

  function openGameOverlay(key) {
    var g = GAMES[key];
    var session = State.games.session;
    if (!g || !session) return;
    State.games.activeGame = key;
    State.games.frameReady = false;
    saveState.next = null;
    $('#gameOverlay').hidden = false;
    $('#gobTitle').textContent = g.short;
    $('#gameLoading').hidden = false;
    if (key === 'review') {
      setOverlayStatus('', session.mode === 'code' ? '🔥 오답 노트 · 기기에 저장' : '게스트 · 기기에 저장');
    } else if (g.external) {
      if (session.mode === 'code') setOverlayStatus('ok', '☁ 실시간 랭킹 저장');
      else setOverlayStatus('', '게스트 · 기기에 저장');
    } else {
      updateOverlayStatus();
    }
    var frame = $('#gameFrame');
    frame.src = gameFrameUrl(g, session);
    document.body.style.overflow = 'hidden';
    try { history.pushState({ gwGame: key }, '', location.pathname + location.search + '#games/' + key); } catch (e) {}
  }

  function closeGameOverlay(fromHistory) {
    var wasOpen = State.games.activeGame || !$('#gameOverlay').hidden;
    if (!wasOpen) return;
    State.games.activeGame = null;
    State.games.frameReady = false;
    saveState.next = null;
    $('#gameOverlay').hidden = true;
    var frame = $('#gameFrame');
    try { frame.src = 'about:blank'; } catch (e) {}
    document.body.style.overflow = '';
    if (!fromHistory) {
      if (history.state && history.state.gwGame) {
        try { history.back(); } catch (e) {}
      } else {
        try { history.replaceState(null, '', location.pathname + location.search + '#games'); } catch (e) {}
      }
    }
    if (State.games.session) flushQueue();
    if (State.tab === 'games') render();
    else if (State.tab === 'teacher' && State.teacher.phase === 'workspace' && State.teacher.sub === 'games') refreshGameRows();
  }

  window.addEventListener('popstate', function () {
    if (!$('#gameOverlay').hidden) closeGameOverlay(true);
  });

  $('#gobBack').addEventListener('click', function () { closeGameOverlay(false); });

  /* =========================================================
     4) 이벤트 연결
     ========================================================= */
  function handleMainClick(e) {
    var target = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
    if (!target) return;
    var act = target.getAttribute('data-act');
    var t = State.teacher;

    switch (act) {
      case 'show-setup': openSetupSheet(); break;

      /* --- 원장님 --- */
      case 'gate-demo':
        if (t.busy) break;
        t.busy = true; t.gateError = '';
        render();
        Store.teacherSignIn('', '').then(function (res) {
          t.busy = false;
          if (res && res.signedIn && res.isAdmin) enterTeacherWorkspace(res);
          else { t.phase = 'gate'; t.gateError = '체험 모드를 열지 못했어요.'; render(); }
        }).catch(function (err) {
          t.busy = false; t.gateError = (err && err.message) || '체험 모드를 열지 못했어요.'; render();
        });
        break;
      case 't-logout': {
        var oldSession = t.session;
        Store.teacherSignOut().then(function () {
          /* 로그아웃 기다리는 사이에 새로 로그인했다면 그 화면을 건드리지 않는다 */
          if (t.session && t.session !== oldSession && t.session.signedIn) return;
          t.phase = 'gate'; t.session = null; t.sub = 'students'; t.students = []; t.scores = []; t.attendance = [];
          t.gateError = ''; t.busy = false;
          State.role = 'teacher'; State.roleMemo = '';
          render();
          toast('로그아웃했어요');
        });
        break;
      }
      case 't-sub': {
        var wantedSub = target.getAttribute('data-sub') || 'students';
        /* v5 — 수강료·선생님 관리는 원장님 전용: 직접 눌러도 안내만 */
        if ((wantedSub === 'tuition' || wantedSub === 'staff') && !isOwner()) {
          t.sub = wantedSub;
          toast('원장님 전용 메뉴예요');
          render();
          window.scrollTo(0, 0);
          break;
        }
        t.sub = wantedSub;
        if (t.sub === 'events') { State.events.loaded = false; State.events.loading = false; loadEvents({ pushLocal: true }); }
        render();
        window.scrollTo(0, 0);
        if (t.sub === 'report') {
          if (t.loadedMonths[t.reportMonth] !== true) {
            ensureAttendanceMonth(t.reportMonth).then(function () {
              if (State.tab === 'teacher' && State.teacher.sub === 'report') { render(); }
            });
          }
          if (t.reportCommentFor !== t.reportStudentId + '|' + t.reportMonth) loadReportComment();
        }
        break;
      }
      case 't-reload': loadTeacherData(); break;
      case 'add-student': openStudentSheet(null); break;
      case 'edit-student': {
        var st = findStudent(target.getAttribute('data-id'));
        if (st) openStudentSheet(st);
        break;
      }
      case 'copy-code': copyCode(target.getAttribute('data-id')); break;
      case 'share-code': shareCode(target.getAttribute('data-id')); break;
      case 'reissue-code': confirmReissue(target.getAttribute('data-id')); break;
      case 'delete-student':
        if (!isOwner()) { toast('원장님 전용 메뉴예요'); break; }
        confirmDeleteStudent(target.getAttribute('data-id')); break;

      /* --- v5: 게임 관리 (원장님·선생님 공용) --- */
      case 'game-student': t.gameStudentId = target.getAttribute('data-id'); render(); break;
      case 'game-coins-save': saveGameCoinsAction(target.getAttribute('data-id'), target.getAttribute('data-game')); break;
      case 'open-student-game': openStudentGame(target.getAttribute('data-id'), target.getAttribute('data-game')); break;

      /* --- v5: 선생님 관리 (원장님 전용) --- */
      case 'staff-reload': t.staffLoaded = false; loadStaff(); break;
      case 'staff-copy-sql': copyStaffSql(); break;

      /* --- 출결 --- */
      case 'att-prev-day': moveAttDate(addDays(t.attDate, -1)); break;
      case 'att-next-day': moveAttDate(addDays(t.attDate, 1)); break;
      case 'att-today': moveAttDate(todayStr()); break;
      case 'att-status': onAttendanceStatus(target.getAttribute('data-student-id'), target.getAttribute('data-status')); break;
      case 'hw-toggle': onHomeworkToggle(target.getAttribute('data-student-id')); break;

      /* --- 성적 --- */
      case 'score-student': t.scoreStudentId = target.getAttribute('data-id'); render(); break;
      case 'add-score': scoreSheet(null); break;
      case 'edit-score': {
        var sc = null;
        t.scores.forEach(function (x) { if (x.id === target.getAttribute('data-id')) sc = x; });
        if (sc) scoreSheet(sc);
        break;
      }
      case 'delete-score': confirmDeleteScore(target.getAttribute('data-id')); break;

      /* --- 리포트 --- */
      case 'report-student': changeReportPeriod(target.getAttribute('data-id'), null); break;
      case 'report-prev-month': changeReportPeriod(null, addMonths(t.reportMonth, -1)); break;
      case 'report-next-month': changeReportPeriod(null, addMonths(t.reportMonth, 1)); break;
      case 'report-image': saveReportImage(); break;
      case 'report-text': copyReportText(); break;

      /* --- v4: 성취도 그래프 · 일정·휴원 --- */
      case 'sc-point': if (window.GWScoreChart) GWScoreChart.pick(target); break;
      case 'add-event': openEventSheet(null); break;
      case 'edit-event': {
        var evId = target.getAttribute('data-id');
        var evRec = null;
        (State.events.items || []).forEach(function (x) { if (x.id === evId) evRec = x; });
        if (evRec) openEventSheet(evRec);
        break;
      }
      case 'delete-event': confirmDeleteEvent(target.getAttribute('data-id')); break;

      /* --- 수강료 (v3 · 원장님 전용) --- */
      case 'tuition-prev-month':
        if (!isOwner()) { toast('원장님 전용 메뉴예요'); break; }
        loadTuitionMonth(addMonths(t.tuitionMonth, -1)); break;
      case 'tuition-next-month':
        if (!isOwner()) { toast('원장님 전용 메뉴예요'); break; }
        loadTuitionMonth(addMonths(t.tuitionMonth, 1)); break;
      case 'tuition-this-month':
        if (!isOwner()) { toast('원장님 전용 메뉴예요'); break; }
        loadTuitionMonth(monthOf(todayStr())); break;
      case 'tuition-status': {
        if (!isOwner()) { toast('원장님 전용 메뉴예요'); break; }
        var tSid = target.getAttribute('data-student-id');
        var tSt = target.getAttribute('data-status') === 'paid' ? 'paid' : 'unpaid';
        var curRec = tuitionRecordOf(tSid, t.tuitionMonth);
        var patch = { status: tSt };
        if (tSt === 'paid' && curRec && curRec.paidOn) patch.paidOn = curRec.paidOn;
        upsertTuitionRecord(tSid, patch);
        render();
        var stT = findStudent(tSid);
        if (stT) toast(stT.name + ' · ' + (tSt === 'paid' ? '납부 완료로 표시했어요' : '미납으로 표시했어요'));
        break;
      }

      /* --- 학부모 --- */
      case 'parent-logout': parentLogout(); break;
      case 'cal-prev': State.parent.calMonth = addMonths(State.parent.calMonth, -1); render(); break;
      case 'cal-next': State.parent.calMonth = addMonths(State.parent.calMonth, 1); render(); break;

      /* --- 수학게임 --- */
      case 'play-guest': if (!State.games.busy) playAsGuest(); break;
      case 'play-game': openGameOverlay(target.getAttribute('data-game')); break;
      case 'game-switch': switchGameSession(); break;
    }
  }

  function handleMainChange(e) {
    var target = e.target;
    if (!target || !target.getAttribute) return;
    var act = target.getAttribute('data-act');
    var t = State.teacher;
    if (act === 'att-date') {
      moveAttDate(target.value || todayStr());
    } else if (act === 'att-note') {
      onAttendanceNoteChange(target.getAttribute('data-student-id'), target.value);
    } else if (act === 'tuition-amount') {
      if (!isOwner()) return;
      var amt = parseInt(String(target.value).replace(/[^0-9-]/g, ''), 10);
      if (!isFinite(amt) || amt < 0) amt = 0;
      upsertTuitionRecord(target.getAttribute('data-student-id'), { amount: Math.min(10000000, amt) });
    } else if (act === 'tuition-paid-on') {
      if (!isOwner()) return;
      upsertTuitionRecord(target.getAttribute('data-student-id'), { paidOn: target.value || '' });
    } else if (act === 'tuition-method') {
      if (!isOwner()) return;
      upsertTuitionRecord(target.getAttribute('data-student-id'), { method: target.value || 'transfer' });
    } else if (act === 'tuition-memo') {
      if (!isOwner()) return;
      upsertTuitionRecord(target.getAttribute('data-student-id'), { memo: String(target.value || '').trim() });
    }
  }

  function handleMainInput(e) {
    var target = e.target;
    if (!target || !target.getAttribute) return;
    var act = target.getAttribute('data-act');
    if (act === 'report-comment') onReportCommentInput(target.value);
    else if (act === 'staff-email') { State.teacher.staffEmail = target.value; updateStaffSqlPreview(); }
    else if (act === 'staff-memo') { State.teacher.staffMemo = target.value; updateStaffSqlPreview(); }
  }

  function handleMainSubmit(e) {
    var form = e.target;
    if (!form || !form.id) return;
    if (form.id === 'teacherLoginForm') {
      e.preventDefault();
      var t = State.teacher;
      if (t.busy) return;
      var email = ($('#tEmail') || {}).value || '';
      var pw = ($('#tPw') || {}).value || '';
      if (!email.trim() || !pw) { t.gateError = '이메일과 비밀번호를 모두 입력해 주세요.'; render(); return; }
      t.busy = true; t.gateError = '';
      render();
      Store.teacherSignIn(email.trim(), pw).then(function (res) {
        t.busy = false;
        if (res && res.signedIn && res.isAdmin) enterTeacherWorkspace(res);
        else if (res && res.signedIn && !res.isAdmin) {
          t.phase = 'gate';
          t.session = res;
          t.gateError = res.unknown
            ? '계정 정보를 확인하지 못했어요. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.'
            : '이 계정은 선생님(admins)으로 등록되어 있지 않아요. 원장님께 계정 등록을 요청해 주세요.';
          render();
        } else { t.phase = 'gate'; render(); }
      }).catch(function (err) {
        t.busy = false;
        t.gateError = (err && err.message) || '로그인하지 못했어요.';
        render();
      });
    } else if (form.id === 'parentLoginForm') {
      e.preventDefault();
      if (State.parent.busy) return;
      parentSubmit();
    } else if (form.id === 'gameLoginForm') {
      e.preventDefault();
      if (State.games.busy) return;
      gameLoginSubmit();
    }
  }

  /* ---------------------------------------------------- 시작 */
  function initServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').catch(function () {});
    });
  }

  function tabFromHash() {
    var h = String(location.hash || '').replace(/^#/, '');
    if (h.indexOf('games') === 0) return 'games';
    if (h.indexOf('parent') === 0) return 'parent';
    if (h.indexOf('teacher') === 0) return 'teacher';
    return 'teacher';
  }

  function init() {
    initGamesState();
    renderModeChip();
    /* v4 — 기기에 캐시된 일정으로 시작(네트워크 요청 없음). 학부모·원장님 화면을 열면 새로 고쳐 불러온다. */
    try { State.events.items = (Store.peekEventsLocal && Store.peekEventsLocal()) || []; } catch (e) { State.events.items = []; }
    /* v4 — 성취도 그래프 점 선택을 키보드(Enter/Space)로도 */
    $('#main').addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var t = e.target && e.target.closest ? e.target.closest('[data-act="sc-point"]') : null;
      if (!t) return;
      e.preventDefault();
      if (window.GWScoreChart) GWScoreChart.pick(t);
    });
    /* 루트 게임 5종은 game-bridge 가 없어 ready 메시지를 보내지 않으므로
       iframe 의 load 로도 로딩 가리개를 반드시 걷어 준다. */
    $('#gameFrame').addEventListener('load', function () {
      if (!State.games.activeGame) return;
      var f = $('#gameFrame');
      if (!f || !f.src || f.src === 'about:blank') return;
      State.games.frameReady = true;
      var loading = $('#gameLoading');
      if (loading) loading.hidden = true;
    });
    $('#main').addEventListener('click', handleMainClick);
    $('#main').addEventListener('change', handleMainChange);
    $('#main').addEventListener('input', handleMainInput);
    $('#main').addEventListener('submit', handleMainSubmit);
    $$('#tabbar .tab').forEach(function (btn) {
      btn.addEventListener('click', function () { setTab(btn.getAttribute('data-tab')); });
    });
    initTeacherAuth();
    initParentSession();
    setTab(tabFromHash(), true);
    initServiceWorker();
  }

  /* 테스트·디버그용으로 현재 상태를 열어 둔다 (읽기 위주) */
  window.GWApp = { state: State, render: render, gameKeyName: gameKeyName };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
