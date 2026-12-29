/* =========================================================
   구월서 공부방 — v4 성취도 꺾은선 그래프 (score-chart.js)
   ---------------------------------------------------------
   · 외부 차트 라이브러리 CDN 없이 100% 오프라인으로 도는 순수 SVG 그래프.
   · 숫자 점수가 있는 성적만 골라(‘95점’, ‘88’, ‘92/100’ 등 안전 파싱)
     날짜 오름차순으로 이어 그린다.
   · 0~100점 눈금 · 평균/최고/최근 변화 요약 칩 · 점마다 점수·날짜·단원명
     · 점을 터치/클릭하면 아래 툴팁에 단원명 · 점수 · 날짜 · 코멘트 표시.
   · 0건이면 안내 문구, 1건이면 점 1개를 크게 강조한다.
   ========================================================= */
(function () {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function clampScore(v) {
    if (v < 0) v = 0;
    if (v > 100) v = 100;
    return Math.round(v * 10) / 10;
  }

  /* "95점", "88", "92/100", "92 / 100점", "18/20" 같은 문자열에서 0~100 숫자 점수만 꺼낸다.
     "A", "B+", "상" 처럼 숫자가 없는 등급은 null. 실패해도 던지지 않는다. */
  function parseScore(raw) {
    if (raw === null || raw === undefined) return null;
    var s = String(raw).trim();
    if (!s) return null;
    s = s.replace(/[−–—]/g, '-').replace(/\s+/g, ' ');
    var m = s.match(/(\d+(?:\.\d+)?)\s*점?\s*\/\s*(\d+(?:\.\d+)?)\s*점?/);
    if (m) {
      var num = Number(m[1]), den = Number(m[2]);
      if (!isFinite(num) || !isFinite(den) || den <= 0) return null;
      var pct = (num / den) * 100;
      if (!isFinite(pct)) return null;
      return clampScore(pct);
    }
    m = s.match(/(\d+(?:\.\d+)?)/);
    if (!m) return null;
    var v = Number(m[1]);
    if (!isFinite(v)) return null;
    return clampScore(v);
  }

  /* 성적 목록 → 숫자 점수가 있는 것만 날짜 오름차순으로 */
  function buildSeries(scores) {
    var out = [];
    (scores || []).forEach(function (sc, i) {
      if (!sc) return;
      var value = parseScore(sc.score);
      if (value === null) return;
      out.push({
        id: sc.id || '',
        date: String(sc.date || '').slice(0, 10),
        title: String(sc.title || '').trim(),
        raw: String(sc.score || '').trim(),
        value: value,
        comment: String(sc.comment || '').trim(),
        _i: i
      });
    });
    out.sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      return a._i - b._i;
    });
    return out;
  }

  /* 합계 요약: 평균 · 최고 · 최근 변화(직전 기록과의 차이) */
  function summarize(series) {
    if (!series || !series.length) {
      return { count: 0, avg: null, max: null, change: null, latest: null, prev: null };
    }
    var sum = 0, max = -Infinity;
    series.forEach(function (p) { sum += p.value; if (p.value > max) max = p.value; });
    var latest = series[series.length - 1];
    var prev = series.length >= 2 ? series[series.length - 2] : null;
    var change = prev ? Math.round((latest.value - prev.value) * 10) / 10 : null;
    return {
      count: series.length,
      avg: Math.round((sum / series.length) * 10) / 10,
      max: max,
      change: change,
      latest: latest,
      prev: prev
    };
  }

  function fmtPts(v) {
    if (v === null || v === undefined || !isFinite(v)) return '–';
    var r = Math.round(v * 10) / 10;
    return (Math.abs(r - Math.round(r)) < 1e-9 ? String(Math.round(r)) : r.toFixed(1)) + '점';
  }
  function fmtChange(v) {
    if (v === null || v === undefined || !isFinite(v)) return '–';
    var r = Math.round(v * 10) / 10;
    if (Math.abs(r) < 1e-9) return '0점';
    var abs = Math.abs(r);
    var t = Math.abs(abs - Math.round(abs)) < 1e-9 ? String(Math.round(abs)) : abs.toFixed(1);
    return (r > 0 ? '+' : '-') + t + '점';
  }
  function shortDate(s) {
    var p = String(s || '').split('-');
    if (p.length < 3) return s || '';
    return parseInt(p[1], 10) + '.' + p[2];
  }
  function koShortDate(s) {
    var p = String(s || '').split('-');
    if (p.length < 3) return s || '';
    return parseInt(p[1], 10) + '월 ' + parseInt(p[2], 10) + '일';
  }
  function truncTitle(s, max) {
    var t = String(s || '').trim();
    var arr = Array.from(t);
    if (arr.length <= max) return t;
    return arr.slice(0, max).join('') + '…';
  }

  /* ---------- SVG ---------- */
  var VB_W = 340, VB_H = 214;
  var X0 = 66, X1 = 318;          /* 그래프 영역 가로 (왼쪽은 눈금 숫자와 겹치지 않게 여유) */
  var Y_TOP = 26, Y_BOT = 168;    /* 100점 y · 0점 y */
  var PLOT_W = X1 - X0, PLOT_H = Y_BOT - Y_TOP;

  function xAt(i, n) {
    if (n <= 1) return (X0 + X1) / 2;
    return X0 + (PLOT_W * i) / (n - 1);
  }
  function yAt(v) {
    var c = clampScore(v);
    return Y_TOP + (PLOT_H * (100 - c)) / 100;
  }

  function svgMarkup(series) {
    var n = series.length;
    var parts = [];
    parts.push('<svg class="sc-svg" viewBox="0 0 ' + VB_W + ' ' + VB_H + '" preserveAspectRatio="xMidYMid meet" role="img" aria-label="단원평가 성취도 꺾은선 그래프 · 점수 ' + n + '개">');
    parts.push('<defs><linearGradient id="scAreaGrad" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="#3B82F6" stop-opacity=".22"/>' +
      '<stop offset="100%" stop-color="#3B82F6" stop-opacity=".02"/></linearGradient></defs>');

    /* 0~100 눈금 (20점 간격) */
    [0, 20, 40, 60, 80, 100].forEach(function (g) {
      var y = yAt(g);
      parts.push('<line x1="' + X0 + '" y1="' + y.toFixed(1) + '" x2="' + X1 + '" y2="' + y.toFixed(1) + '" ' +
        'stroke="' + (g === 0 ? '#CBD5E1' : '#E5EBF5') + '" stroke-width="' + (g === 0 ? '1.6' : '1') + '"' +
        (g === 0 ? '' : ' stroke-dasharray="3 4"') + '/>');
      parts.push('<text x="' + (X0 - 10) + '" y="' + (y + 3).toFixed(1) + '" text-anchor="end" font-size="8.5" font-weight="700" fill="#94A3B8">' + g + '</text>');
    });

    /* 축 이름 */
    parts.push('<text x="' + (X0 - 10) + '" y="' + (Y_TOP - 12) + '" text-anchor="end" font-size="8.5" font-weight="800" fill="#94A3B8">점</text>');

    /* 꺾은선 + 아래 면 */
    var pts = series.map(function (p, i) { return xAt(i, n).toFixed(1) + ',' + yAt(p.value).toFixed(1); });
    if (n >= 2) {
      var area = 'M' + xAt(0, n).toFixed(1) + ',' + Y_BOT + ' ' +
        series.map(function (p, i) { return 'L' + xAt(i, n).toFixed(1) + ',' + yAt(p.value).toFixed(1); }).join(' ') +
        ' L' + xAt(n - 1, n).toFixed(1) + ',' + Y_BOT + ' Z';
      parts.push('<path d="' + area + '" fill="url(#scAreaGrad)" class="sc-area"/>');
      parts.push('<polyline class="sc-line" points="' + pts.join(' ') + '" fill="none" stroke="#1E3A8A" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>');
    }

    /* 점 · 점수 라벨 · 날짜/단원명 라벨 */
    var titleMax = n <= 4 ? 6 : (n <= 6 ? 5 : 4);
    series.forEach(function (p, i) {
      var cx = xAt(i, n), cy = yAt(p.value);
      var isLatest = i === n - 1;
      var aria = koShortDate(p.date) + ' ' + p.title + ' ' + fmtPts(p.value);
      parts.push('<g class="sc-pt' + (isLatest ? ' latest' : '') + (n === 1 ? ' single' : '') + '" data-act="sc-point" data-idx="' + i + '"' +
        ' data-title="' + esc(p.title) + '" data-value="' + esc(fmtPts(p.value)) + '" data-raw="' + esc(p.raw) + '"' +
        ' data-date="' + esc(shortDate(p.date)) + '" data-date-label="' + esc(koShortDate(p.date)) + '" data-comment="' + esc(p.comment) + '"' +
        ' tabindex="0" role="button" aria-label="' + esc(aria) + '">');
      parts.push('<title>' + esc(aria + (p.comment ? ' · ' + p.comment : '')) + '</title>');
      parts.push('<circle class="hit" cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="15" fill="transparent"/>');
      parts.push('<circle class="dot" cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="' + (n === 1 ? '7.5' : (isLatest ? '6' : '4.5')) + '" ' +
        'fill="' + (isLatest || n === 1 ? '#F59E0B' : '#FFFFFF') + '" stroke="' + (isLatest || n === 1 ? '#FFFFFF' : '#1D4ED8') + '" stroke-width="' + (n === 1 ? '3' : '2.6') + '"/>');
      if (isLatest || n === 1) {
        parts.push('<circle class="halo" cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="' + (n === 1 ? '12' : '10') + '" fill="none" stroke="#F59E0B" stroke-opacity=".35" stroke-width="2"/>');
      }
      /* 점수 라벨 (점 위) — 왼쪽 첫 점은 눈금 숫자(100 등)와 겹치지 않게 오른쪽으로 펴서 */
      var isFirstEdge = i === 0 && n > 1;
      parts.push('<text class="sc-val' + (isLatest || n === 1 ? ' latest' : '') + '" x="' + (isFirstEdge ? (cx - 2).toFixed(1) : cx.toFixed(1)) + '" y="' + (cy - (n === 1 ? 15 : 11)).toFixed(1) + '" text-anchor="' + (isFirstEdge ? 'start' : 'middle') + '" font-size="' + (n === 1 ? '12.5' : '10.5') + '" font-weight="800" fill="' + (isLatest || n === 1 ? '#B45309' : '#1E3A8A') + '">' + esc(fmtPts(p.value)) + '</text>');
      /* 날짜 */
      parts.push('<text class="sc-xdate" x="' + cx.toFixed(1) + '" y="' + (Y_BOT + 15) + '" text-anchor="middle" font-size="8.5" font-weight="700" fill="#64748B">' + esc(shortDate(p.date)) + '</text>');
      /* 단원명 (짧게 줄임) */
      parts.push('<text class="sc-xtitle" x="' + cx.toFixed(1) + '" y="' + (Y_BOT + 27) + '" text-anchor="middle" font-size="8" font-weight="700" fill="#94A3B8">' + esc(truncTitle(p.title, titleMax)) + '</text>');
      parts.push('</g>');
    });

    parts.push('</svg>');
    return parts.join('');
  }

  function chipHtml(label, cls, text, extraAttr) {
    return '<div class="sc-chip ' + cls + '"' + (extraAttr || '') + '>' +
      '<span class="sc-cap">' + esc(label) + '</span>' +
      '<span class="sc-val">' + esc(text) + '</span></div>';
  }

  function tipInner(seriesIdx, series) {
    var p = series[seriesIdx];
    return '<span class="sc-tip-title">' + esc(p.title || '단원 평가') + '</span>' +
      '<span class="sc-tip-score">' + esc(fmtPts(p.value)) + (p.raw && p.raw !== fmtPts(p.value) ? ' <small>(' + esc(p.raw) + ')</small>' : '') + '</span>' +
      '<span class="sc-tip-date">' + esc(koShortDate(p.date)) + '</span>' +
      (p.comment ? '<span class="sc-tip-comment">' + esc(p.comment) + '</span>' : '');
  }

  /* opts: { scope: 'teacher' | 'parent' } — 같은 화면에 하나만 쓰지만 구분용 */
  function chartHtml(scores, opts) {
    opts = opts || {};
    var series = buildSeries(scores);
    var scope = esc(opts.scope || 'score');
    if (!series.length) {
      return '<div class="sc-wrap sc-empty" data-sc-scope="' + scope + '" data-sc-count="0">' +
        '<span class="sc-empty-ico" aria-hidden="true">📈</span>' +
        '<span class="sc-empty-msg">아직 숫자 점수 기록이 없어요 (0건)<br>‘92점’, ‘88’, ‘92/100’처럼 숫자로 점수를 남기면 변화가 그래프로 보여요.</span>' +
        '</div>';
    }
    var sum = summarize(series);
    var chgCls = sum.change === null ? 'na' : (sum.change > 0 ? 'up' : (sum.change < 0 ? 'down' : 'same'));
    var chips =
      '<div class="sc-chips">' +
        chipHtml('평균 점수', 'avg', fmtPts(sum.avg), ' data-sc="avg"') +
        chipHtml('최고 점수', 'max', fmtPts(sum.max), ' data-sc="max"') +
        chipHtml('최근 변화', 'change ' + chgCls, fmtChange(sum.change), ' data-sc="change"') +
      '</div>';
    var last = series.length - 1;
    var singleNote = series.length === 1
      ? '<p class="sc-single-note">기록이 1건이에요 · 점 1개를 크게 강조했어요. 다음 평가를 남기면 변화가 이어져요.</p>'
      : '<p class="sc-foot">숫자 점수 기록 ' + series.length + '개를 날짜 순서로 이었어요 · 점을 누르면 단원명과 코멘트가 보여요.</p>';
    return '<div class="sc-wrap" data-sc-scope="' + scope + '" data-sc-count="' + series.length + '">' +
      chips +
      '<div class="sc-svgbox">' + svgMarkup(series) + '</div>' +
      '<div class="sc-tip" data-sc-tip aria-live="polite">' + tipInner(last, series) + '</div>' +
      singleNote +
      '</div>';
  }

  /* 점 터치/클릭 → 선택 표시 + 툴팁 갱신 (이미 렌더된 DOM 에서 동작) */
  function pick(ptEl) {
    if (!ptEl) return;
    var wrap = ptEl.closest ? ptEl.closest('.sc-wrap') : null;
    if (!wrap) return;
    var all = wrap.querySelectorAll('.sc-pt');
    for (var i = 0; i < all.length; i++) all[i].classList.remove('sel');
    ptEl.classList.add('sel');
    var tip = wrap.querySelector('[data-sc-tip]');
    if (!tip) return;
    tip.innerHTML = '';
    var title = document.createElement('span');
    title.className = 'sc-tip-title';
    title.textContent = ptEl.getAttribute('data-title') || '단원 평가';
    var score = document.createElement('span');
    score.className = 'sc-tip-score';
    score.textContent = ptEl.getAttribute('data-value') || '';
    var raw = ptEl.getAttribute('data-raw') || '';
    if (raw && raw !== score.textContent) {
      var small = document.createElement('small');
      small.textContent = ' (' + raw + ')';
      score.appendChild(small);
    }
    var date = document.createElement('span');
    date.className = 'sc-tip-date';
    date.textContent = ptEl.getAttribute('data-date-label') || '';
    tip.appendChild(title);
    tip.appendChild(score);
    tip.appendChild(date);
    var comment = ptEl.getAttribute('data-comment') || '';
    if (comment) {
      var c = document.createElement('span');
      c.className = 'sc-tip-comment';
      c.textContent = comment;
      tip.appendChild(c);
    }
  }

  window.GWScoreChart = {
    parseScore: parseScore,
    buildSeries: buildSeries,
    summarize: summarize,
    chartHtml: chartHtml,
    pick: pick,
    fmtPts: fmtPts,
    fmtChange: fmtChange
  };
})();
