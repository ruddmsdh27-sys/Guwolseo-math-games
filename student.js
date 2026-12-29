/* =========================================================
   구월서 수학게임 — 학생(친구) 관리 공용 스크립트
   ---------------------------------------------------------
   · gs_student  : 지금 노는 학생 이름
   · gs_students : 이 기기에 추가된 학생 이름 목록(JSON)
   · 게임 기록은 각 게임이 gugudan_<학생>_*, yorisu_<학생>_*
     형태의 localStorage 키에 저장한다.
   · 서버 없이 이 기기에서만 동작한다.
   ========================================================= */
(function () {
  'use strict';

  var LS_STUDENT = 'gs_student';
  var LS_LIST = 'gs_students';
  var DEFAULT_STUDENT = '게스트';
  var PRESET = ['게스트', '김서아'];
  var MAX_LEN = 10;

  function sanitize(name) {
    return String(name == null ? '' : name)
      .replace(/[^0-9A-Za-z가-힣ㄱ-ㅎㅏ-ㅣ]/g, '')
      .slice(0, MAX_LEN);
  }

  function readList() {
    try {
      var raw = window.localStorage.getItem(LS_LIST);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {}
    return [];
  }

  function getStudents() {
    var out = [];
    function push(v) {
      var c = sanitize(v);
      if (c && out.indexOf(c) < 0) out.push(c);
    }
    readList().forEach(push);
    PRESET.forEach(push);
    return out;
  }

  function addStudent(name) {
    var clean = sanitize(name);
    if (!clean) return '';
    var list = [];
    readList().forEach(function (v) {
      var c = sanitize(v);
      if (c && list.indexOf(c) < 0) list.push(c);
    });
    if (list.indexOf(clean) < 0) {
      list.push(clean);
      try { window.localStorage.setItem(LS_LIST, JSON.stringify(list)); } catch (e) {}
    }
    return clean;
  }

  function getSaved() {
    try { return sanitize(window.localStorage.getItem(LS_STUDENT)); } catch (e) { return ''; }
  }

  function setCurrent(name) {
    var clean = sanitize(name) || DEFAULT_STUDENT;
    addStudent(clean);
    try { window.localStorage.setItem(LS_STUDENT, clean); } catch (e) {}
    return clean;
  }

  function queryStudent() {
    try {
      var qs = new URLSearchParams(window.location.search);
      return sanitize(qs.get('student') || '');
    } catch (e) { return ''; }
  }

  /* ?student=이름 → 저장된 이름 → '게스트' 순으로 지금 학생을 정한다. */
  function resolveStudent() {
    var q = queryStudent();
    if (q) return setCurrent(q);
    var saved = getSaved();
    if (saved) return setCurrent(saved);
    return DEFAULT_STUDENT;
  }

  function pageUrl(base, name) {
    var joiner = base.indexOf('?') < 0 ? '?' : '&';
    return base + joiner + 'student=' + encodeURIComponent(name || resolveStudent());
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  /* ---------- 학생 고르기 대화상자 (두 게임 공용) ---------- */
  var modal = null;
  var pickerCallback = null;

  var STYLE_ID = 'gs-student-style';
  var CSS = [
    '.gs-modal{position:fixed;inset:0;z-index:200;display:flex;align-items:center;justify-content:center;padding:18px;}',
    '.gs-modal[hidden]{display:none !important;}',
    '.gs-backdrop{position:absolute;inset:0;background:rgba(10,22,52,.55);}',
    '.gs-dialog{position:relative;width:min(360px,100%);max-height:84dvh;overflow-y:auto;background:#FFFDF5;color:#223055;border-radius:24px;padding:18px 16px 16px;box-shadow:0 5px 0 #C9D8EC, 0 16px 40px rgba(8,20,50,.42);display:flex;flex-direction:column;gap:10px;animation:gsPop .2s ease both;}',
    '@keyframes gsPop{from{transform:translateY(10px) scale(.95);opacity:.4}to{transform:none;opacity:1}}',
    '.gs-title{margin:0;font-family:"Jua","Pretendard",system-ui,sans-serif;font-size:22px;font-weight:800;line-height:1.2;display:flex;align-items:center;gap:6px;}',
    '.gs-sub{margin:0;font-size:12.5px;font-weight:700;color:#566688;line-height:1.45;}',
    '.gs-chips{display:flex;flex-wrap:wrap;gap:7px;}',
    '.gs-chip{min-height:42px;padding:0 14px;border-radius:999px;border:2px solid #CDE4F0;background:#EAF2FB;color:#223055;font:inherit;font-size:15px;font-weight:800;cursor:pointer;}',
    '.gs-chip.current{border-color:#6842D9;background:#6842D9;color:#fff;}',
    '.gs-chip:active{transform:translateY(1px);}',
    '.gs-form{display:flex;flex-direction:column;gap:8px;margin-top:2px;}',
    '.gs-input{width:100%;height:48px;border-radius:14px;border:2.5px solid #CDE4F0;background:#F4F8FD;color:#223055;font:inherit;font-size:17px;font-weight:700;padding:0 13px;outline:none;}',
    '.gs-input:focus{border-color:#6842D9;background:#fff;}',
    '.gs-hint{margin:0;font-size:11.5px;font-weight:700;color:#566688;line-height:1.45;}',
    '.gs-actions{display:flex;gap:8px;margin-top:2px;}',
    '.gs-btn{flex:1 1 0;min-height:46px;border-radius:14px;font:inherit;font-size:16px;font-weight:800;cursor:pointer;border:0;}',
    '.gs-btn.ghost{background:#EAF2FB;color:#223055;box-shadow:0 4px 0 #CDE4F0;}',
    '.gs-btn.primary{background:#6842D9;color:#fff;box-shadow:0 4px 0 #4827A8;}',
    '.gs-btn:active{transform:translateY(2px);box-shadow:none;}'
  ].join('\n');

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    var st = document.createElement('style');
    st.id = STYLE_ID;
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  function buildModal() {
    if (modal) return modal;
    injectStyles();
    var wrap = document.createElement('div');
    wrap.className = 'gs-modal';
    wrap.id = 'gsModal';
    wrap.hidden = true;
    wrap.innerHTML =
      '<div class="gs-backdrop" data-gs-close></div>' +
      '<div class="gs-dialog" role="dialog" aria-modal="true" aria-labelledby="gsTitle">' +
        '<h2 class="gs-title" id="gsTitle"><span aria-hidden="true">🧒</span> 누가 노나요?</h2>' +
        '<p class="gs-sub">이름마다 코인·최고 기록·캐릭터가 따로 저장돼요.</p>' +
        '<div class="gs-chips" id="gsChips"></div>' +
        '<form class="gs-form" id="gsForm" autocomplete="off">' +
          '<input class="gs-input" id="gsInput" type="text" maxlength="10" placeholder="새 친구 이름 (예: 박민준)" aria-label="학생 이름">' +
          '<p class="gs-hint">한글·영문·숫자 10자까지. 이름을 넣고 ‘이 친구로 놀기’를 눌러요.</p>' +
          '<div class="gs-actions">' +
            '<button class="gs-btn ghost" id="gsCancel" type="button">취소</button>' +
            '<button class="gs-btn primary" type="submit">이 친구로 놀기</button>' +
          '</div>' +
        '</form>' +
      '</div>';
    document.body.appendChild(wrap);

    wrap.addEventListener('click', function (e) {
      if (e.target && e.target.hasAttribute && e.target.hasAttribute('data-gs-close')) closePicker();
    });
    wrap.querySelector('#gsCancel').addEventListener('click', closePicker);
    wrap.querySelector('#gsForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var input = wrap.querySelector('#gsInput');
      var clean = sanitize(input.value);
      if (!clean) {
        input.focus();
        input.style.borderColor = '#D6336C';
        setTimeout(function () { input.style.borderColor = ''; }, 900);
        return;
      }
      choose(clean);
    });
    modal = wrap;
    return modal;
  }

  function renderChips(activeName) {
    var box = modal.querySelector('#gsChips');
    box.innerHTML = '';
    getStudents().forEach(function (name) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'gs-chip' + (name === activeName ? ' current' : '');
      b.setAttribute('data-gs-chip', name);
      b.setAttribute('aria-pressed', name === activeName ? 'true' : 'false');
      b.innerHTML = (name === DEFAULT_STUDENT ? '👦 ' : '🧒 ') + esc(name);
      b.addEventListener('click', function () { choose(name); });
      box.appendChild(b);
    });
  }

  function choose(name) {
    var clean = setCurrent(name);
    closePicker();
    if (typeof pickerCallback === 'function') {
      var cb = pickerCallback;
      pickerCallback = null;
      cb(clean);
    } else {
      window.location.href = pageUrl(window.location.pathname, clean);
    }
  }

  function openPicker(onPick) {
    pickerCallback = typeof onPick === 'function' ? onPick : null;
    buildModal();
    var active = resolveStudent();
    renderChips(active);
    var input = modal.querySelector('#gsInput');
    input.value = '';
    modal.hidden = false;
    document.documentElement.style.overflow = 'hidden';
    try { modal.querySelector('.gs-chip.current').focus(); } catch (e) {}
  }

  function closePicker() {
    if (!modal) return;
    modal.hidden = true;
    pickerCallback = null;
    document.documentElement.style.overflow = '';
  }

  /* [data-gs-student-picker] 버튼에 동작을 붙이고, [data-gs-student-name]에 이름을 쓴다. */
  function bind() {
    var name = resolveStudent();
    var names = document.querySelectorAll('[data-gs-student-name]');
    for (var i = 0; i < names.length; i++) names[i].textContent = name;
    var openers = document.querySelectorAll('[data-gs-student-picker]');
    for (var j = 0; j < openers.length; j++) {
      if (openers[j].getAttribute('data-gs-bound') === '1') continue;
      openers[j].setAttribute('data-gs-bound', '1');
      openers[j].addEventListener('click', function () { openPicker(); });
    }
    return name;
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && modal && !modal.hidden) closePicker();
  });

  window.GS = {
    LS_STUDENT: LS_STUDENT,
    LS_LIST: LS_LIST,
    DEFAULT_STUDENT: DEFAULT_STUDENT,
    MAX_LEN: MAX_LEN,
    sanitize: sanitize,
    getStudents: getStudents,
    addStudent: addStudent,
    setCurrent: setCurrent,
    resolveStudent: resolveStudent,
    pageUrl: pageUrl,
    openPicker: openPicker,
    closePicker: closePicker,
    bind: bind
  };
})();
