/* =========================================================
   구월서 공부방 — v3 공용 도우미 (v3-lib.js)
   ---------------------------------------------------------
   · 오답 노트  localStorage `gw_wrong_notes_<학생>` (최대 최근 50문항)
     - 통합 앱 안의 게임 3종(addsub·gugudan·racing)이 틀린 문제를 기록
     - 오답 다시 풀기(review/index.html)에서 맞히면 '오답 졸업'으로 삭제
   · 숙제 보상  localStorage `gw_homework_v1` + `gw_hw_bonus_<학생>`
     - 숙제 완료 1회당 +30🪙 (같은 날 중복 지급 방지)
     - 보너스 코인은 학생별 보너스 키에 누적하고, 게임에서 바로 보이도록
       addsub 코인 키(addsub_<학생>_coins)에도 함께 더한다.
   · 통합 앱(app.js) · 게임 3종 · 오답 다시 풀기 페이지가 함께 쓴다.
   ========================================================= */
(function () {
  'use strict';

  var WRONG_PREFIX = 'gw_wrong_notes_';
  var BONUS_PREFIX = 'gw_hw_bonus_';
  var HOMEWORK_KEY = 'gw_homework_v1';
  var MAX_NOTES = 50;
  var HW_COINS = 30;
  var REVIEW_COINS = 5;

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function todayStr(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function normName(s) { return String(s == null ? '' : s).trim().toLowerCase().replace(/\s+/g, ' '); }

  /* 게임 저장소의 studentKey 와 같은 규칙: 한글·영문·숫자만, 10자까지 */
  function sanitizeName(name) {
    var s = String(name == null ? '' : name).replace(/[^0-9A-Za-z가-힣ㄱ-ㅎㅏ-ㅣ]/g, '').slice(0, 10);
    return s || '게스트';
  }

  function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { window.localStorage.setItem(k, String(v)); return true; } catch (e) { return false; } }
  function lsRemove(k) { try { window.localStorage.removeItem(k); } catch (e) {} }
  function readJson(k, fb) {
    var raw = lsGet(k);
    if (raw === null || raw === '') return fb;
    try {
      var v = JSON.parse(raw);
      return (v === null || v === undefined) ? fb : v;
    } catch (e) { return fb; }
  }
  function writeJson(k, v) { return lsSet(k, JSON.stringify(v)); }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  /* ---------------------------------------------------- 오답 노트 */
  function cleanNote(item) {
    if (!item || typeof item !== 'object') return null;
    var id = String(item.id || '').slice(0, 90);
    if (!id) return null;
    var now = new Date().toISOString();
    var n = {
      id: id,
      game: String(item.game || '').slice(0, 16),
      key: String(item.key || '').slice(0, 90),
      label: String(item.label || '').slice(0, 40),
      prompt: String(item.prompt || '').slice(0, 240),
      html: item.html ? String(item.html).slice(0, 6000) : '',
      choices: Array.isArray(item.choices) ? item.choices.slice(0, 4).map(function (x) { return String(x == null ? '' : x).slice(0, 40); }) : null,
      choiceHtml: Array.isArray(item.choiceHtml) ? item.choiceHtml.slice(0, 4).map(function (x) { return String(x == null ? '' : x).slice(0, 900); }) : null,
      answer: String(item.answer == null ? '' : item.answer).slice(0, 40),
      hint: String(item.hint || '').slice(0, 240),
      wrongCount: Math.max(1, Math.min(999, parseInt(item.wrongCount, 10) || 1)),
      addedAt: String(item.addedAt || now).slice(0, 40),
      lastWrongAt: String(item.lastWrongAt || item.addedAt || now).slice(0, 40)
    };
    if (!n.choices) n.choiceHtml = null;
    return n;
  }

  function wrongKey(name) { return WRONG_PREFIX + sanitizeName(name); }

  function readWrongNotes(name) {
    var raw = readJson(wrongKey(name), []);
    if (!Array.isArray(raw)) return [];
    var out = [];
    raw.forEach(function (x) { var c = cleanNote(x); if (c) out.push(c); });
    return out.slice(-MAX_NOTES);
  }
  function writeWrongNotes(name, list) {
    return writeJson(wrongKey(name), (list || []).slice(-MAX_NOTES));
  }
  /* 틀린 문제 기록 — 같은 문제(같은 id)는 중복 줄을 만들지 않고 횟수만 올린다 */
  function addWrongNote(name, item) {
    var c = cleanNote(item);
    if (!c) return null;
    var list = readWrongNotes(name);
    var idx = -1;
    for (var i = 0; i < list.length; i++) if (list[i].id === c.id) { idx = i; break; }
    if (idx >= 0) {
      var old = list[idx];
      c.wrongCount = Math.min(999, (old.wrongCount || 1) + 1);
      c.addedAt = old.addedAt || c.addedAt;
      list.splice(idx, 1);
    }
    list.push(c);
    writeWrongNotes(name, list);
    return c;
  }
  /* 정답을 맞히면(게임 또는 오답 다시 풀기) 목록에서 지운다 → '오답 졸업' */
  function removeWrongNote(name, id) {
    var list = readWrongNotes(name);
    var before = list.length;
    list = list.filter(function (x) { return x.id !== id; });
    if (list.length !== before) writeWrongNotes(name, list);
    return before - list.length;
  }
  function findWrongNote(name, id) {
    var list = readWrongNotes(name);
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function clearWrongNotes(name) { lsRemove(wrongKey(name)); }

  /* ---------------------------------------------------- 보너스 코인 (숙제 +30🪙 · 오답 졸업 +5🪙) */
  function bonusKey(name) { return BONUS_PREFIX + sanitizeName(name); }
  function readBonus(name) {
    var b = readJson(bonusKey(name), null);
    if (!b || typeof b !== 'object') b = {};
    return {
      total: Math.max(0, parseInt(b.total, 10) || 0),
      homework: Math.max(0, parseInt(b.homework, 10) || 0),
      review: Math.max(0, parseInt(b.review, 10) || 0),
      lastDate: String(b.lastDate || ''),
      lastHwDate: String(b.lastHwDate || ''),
      lastReviewDate: String(b.lastReviewDate || '')
    };
  }
  function addsubCoinKey(name) { return 'addsub_' + sanitizeName(name) + '_coins'; }
  function readAddsubCoins(name) {
    var v = parseInt(lsGet(addsubCoinKey(name)), 10);
    return (isFinite(v) && v > 0) ? Math.floor(v) : 0;
  }
  function addAddsubCoins(name, delta) {
    var cur = readAddsubCoins(name);
    var next = Math.max(0, cur + Math.round(Number(delta) || 0));
    lsSet(addsubCoinKey(name), String(next));
    return next;
  }
  function addBonus(name, amount, kind, date) {
    var b = readBonus(name);
    amount = Math.round(Number(amount) || 0);
    b.total = Math.max(0, b.total + amount);
    if (kind === 'homework') {
      b.homework = Math.max(0, b.homework + amount);
      if (amount > 0) b.lastHwDate = date || todayStr();
    } else if (kind === 'review') {
      b.review = Math.max(0, b.review + amount);
      if (amount > 0) b.lastReviewDate = date || todayStr();
    }
    if (amount > 0) b.lastDate = date || todayStr();
    writeJson(bonusKey(name), b);
    addAddsubCoins(name, amount);   /* 게임 3종이 읽는 addsub 코인 키에도 함께 반영 */
    return b;
  }

  /* ---------------------------------------------------- 숙제 완료 기록 (같은 날 1회) */
  function readHomeworkDb() {
    var db = readJson(HOMEWORK_KEY, null);
    if (!db || typeof db !== 'object' || !db.records || typeof db.records !== 'object' || Array.isArray(db.records)) {
      db = { version: 1, records: {} };
    }
    return db;
  }
  function writeHomeworkDb(db) { writeJson(HOMEWORK_KEY, db); }
  function hwKey(studentId, date) { return String(studentId) + '|' + String(date); }
  function getHomework(studentId, date) {
    var db = readHomeworkDb();
    var r = db.records[hwKey(studentId, date)];
    return (r && r.done) ? r : null;
  }
  function isHomeworkDone(studentId, date) { return !!getHomework(studentId, date); }
  function setHomeworkRecord(studentId, studentName, date, done, coins) {
    var db = readHomeworkDb();
    var k = hwKey(studentId, date);
    if (done) {
      db.records[k] = {
        studentId: studentId, studentName: String(studentName || ''), date: date,
        done: true, coins: (coins == null ? HW_COINS : coins), updatedAt: new Date().toISOString()
      };
    } else {
      delete db.records[k];
    }
    writeHomeworkDb(db);
    return done ? db.records[k] : null;
  }
  function listHomeworkByDate(date) {
    var db = readHomeworkDb();
    var out = [];
    Object.keys(db.records).forEach(function (k) {
      var r = db.records[k];
      if (r && r.done && r.date === date) out.push(r);
    });
    return out;
  }
  function findHomeworkByName(name, date) {
    var n = normName(name);
    if (!n) return null;
    var list = listHomeworkByDate(date);
    for (var i = 0; i < list.length; i++) if (normName(list[i].studentName) === n) return list[i];
    return null;
  }

  /* ---------------------------------------------------- 정답 확인 */
  function normAns(s) {
    return String(s == null ? '' : s).replace(/\s+/g, '').replace(/[−–—]/g, '-').toLowerCase();
  }
  /* 숫자·분수(3/4)·대분수(1 1/2 또는 1과 1/2)를 수로 바꾼다. 아니면 null */
  function parseNum(s) {
    if (s === null || s === undefined) return null;
    var t = String(s).trim().replace(/[−–—]/g, '-').replace(/와/g, ' ').replace(/\s+/g, ' ');
    var m = t.match(/^(-?\d+)\s+(\d+)\s*\/\s*(\d+)$/);
    if (m) { var d1 = Number(m[3]); if (d1) return Number(m[1]) + (Number(m[1]) < 0 ? -1 : 1) * Number(m[2]) / d1; }
    m = t.match(/^(-?\d+)\s*\/\s*(\d+)$/);
    if (m) { var d2 = Number(m[2]); if (d2) return Number(m[1]) / d2; }
    if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
    return null;
  }
  function checkAnswer(item, given) {
    if (!item) return false;
    var a = parseNum(item.answer), g = parseNum(given);
    if (a !== null && g !== null) return Math.abs(a - g) < 1e-9;
    return normAns(item.answer) !== '' && normAns(item.answer) === normAns(given);
  }

  /* ---------------------------------------------------- 연습용 복습 퀴즈 */
  function makePracticeQuiz(count) {
    count = Math.max(1, Math.min(12, parseInt(count, 10) || 5));
    var out = [];
    var rnd = function (a, b) { return a + Math.floor(Math.random() * (b - a + 1)); };
    for (var i = 0; i < count; i++) {
      var kind = i % 5;
      if (kind === 0 || kind === 2) {
        var a = rnd(2, 9), b = rnd(2, 9);
        out.push({
          id: 'practice:mul:' + a + 'x' + b + ':' + i, game: 'practice', key: a + 'x' + b,
          label: '연습 · 구구단', prompt: a + ' × ' + b + ' = ?', answer: String(a * b),
          hint: a + ' × ' + (b - 1) + ' = ' + (a * (b - 1)) + ' 에 ' + a + '을 한 번 더하면 ' + (a * b) + '이에요.'
        });
      } else if (kind === 1) {
        var x = rnd(2, 9), y = rnd(2, 9);
        if (x + y > 10 && Math.random() < 0.5) { var t = x; x = Math.max(2, 10 - y - 1); }
        out.push({
          id: 'practice:add:' + x + '+' + y + ':' + i, game: 'practice', key: x + '+' + y,
          label: '연습 · 덧셈', prompt: x + ' + ' + y + ' = ?', answer: String(x + y),
          hint: x + '에 ' + y + '를 더해요. ' + x + '에서 ' + (10 - x) + '을 채우면 10이에요.'
        });
      } else if (kind === 3) {
        var m = rnd(11, 18), n = rnd(2, 9);
        out.push({
          id: 'practice:sub:' + m + '-' + n + ':' + i, game: 'practice', key: m + '-' + n,
          label: '연습 · 뺄셈', prompt: m + ' − ' + n + ' = ?', answer: String(m - n),
          hint: m + '에서 ' + n + '만큼 거꾸로 세어 보세요. ' + m + ' − ' + (m - 10) + ' = 10, 여기서 ' + (n - (m - 10)) + '을 더 빼면 돼요.'
        });
      } else {
        var g = [2, 5, 10][rnd(0, 2)], groups = rnd(2, 6);
        out.push({
          id: 'practice:count:' + g + 'x' + groups + ':' + i, game: 'practice', key: g + 'x' + groups,
          label: '연습 · 묶어 세기', prompt: g + '개씩 ' + groups + '묶음 = ?', answer: String(g * groups),
          hint: g + '씩 ' + groups + '번 더해요: ' + g + ' × ' + groups + ' = ' + (g * groups)
        });
      }
    }
    return out;
  }

  window.GW3 = {
    MAX_NOTES: MAX_NOTES,
    HW_COINS: HW_COINS,
    REVIEW_COINS: REVIEW_COINS,
    todayStr: todayStr,
    sanitizeName: sanitizeName,
    normName: normName,
    esc: esc,

    wrongKey: wrongKey,
    readWrongNotes: readWrongNotes,
    writeWrongNotes: writeWrongNotes,
    addWrongNote: addWrongNote,
    removeWrongNote: removeWrongNote,
    findWrongNote: findWrongNote,
    clearWrongNotes: clearWrongNotes,
    countWrongNotes: function (name) { return readWrongNotes(name).length; },

    bonusKey: bonusKey,
    readBonus: readBonus,
    addBonus: addBonus,
    readAddsubCoins: readAddsubCoins,
    addAddsubCoins: addAddsubCoins,

    readHomeworkDb: readHomeworkDb,
    getHomework: getHomework,
    isHomeworkDone: isHomeworkDone,
    setHomeworkRecord: setHomeworkRecord,
    listHomeworkByDate: listHomeworkByDate,
    findHomeworkByName: findHomeworkByName,

    parseNum: parseNum,
    checkAnswer: checkAnswer,
    makePracticeQuiz: makePracticeQuiz
  };
})();
