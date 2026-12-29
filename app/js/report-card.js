/* =========================================================
   구월서 공부방 — 월간 리포트 카드 (report-card.js)
   ---------------------------------------------------------
   · draw(canvas, data) : 1080×1350 카드 이미지를 canvas 에 그린다.
   · buildText(data)    : 카톡으로 바로 붙여넣을 텍스트를 만든다.
   · fileName(data)     : 저장할 PNG 파일 이름.
   ========================================================= */
(function () {
  'use strict';

  var W = 1080, H = 1350;
  var FONT_TITLE = 'Jua, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
  var FONT_BODY = '"Pretendard", "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif';

  var STATUS = {
    present: { label: '출석', color: '#15803D', soft: '#E7F7EC', line: '#B7E4C4' },
    late: { label: '지각', color: '#B45309', soft: '#FEF3C7', line: '#F5D98E' },
    absent: { label: '결석', color: '#DC2626', soft: '#FEE9E9', line: '#F4BDBD' },
    makeup: { label: '보강', color: '#0369A1', soft: '#E0F2FE', line: '#A9D8F5' }
  };

  function roundRect(ctx, x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function fillRound(ctx, x, y, w, h, r, fill, stroke, lineWidth) {
    roundRect(ctx, x, y, w, h, r);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.lineWidth = lineWidth || 2; ctx.strokeStyle = stroke; ctx.stroke(); }
  }

  function monthLabel(ym) {
    var p = String(ym || '').split('-');
    if (p.length < 2) return ym || '';
    return p[0] + '년 ' + parseInt(p[1], 10) + '월';
  }

  function shortDate(d) {
    var p = String(d || '').split('-');
    if (p.length < 3) return d || '';
    return parseInt(p[1], 10) + '.' + (p[2].length === 1 ? '0' + p[2] : p[2]);
  }

  function ellipsize(ctx, text, maxWidth) {
    text = String(text == null ? '' : text);
    if (ctx.measureText(text).width <= maxWidth) return text;
    var t = text;
    while (t.length > 1 && ctx.measureText(t + '…').width > maxWidth) t = t.slice(0, -1);
    return t + '…';
  }

  function wrapLines(ctx, text, maxWidth) {
    var lines = [];
    String(text == null ? '' : text).replace(/\r/g, '').split('\n').forEach(function (para) {
      var p = para.trim();
      if (!p) { if (lines.length) lines.push(''); return; }
      var cur = '';
      for (var i = 0; i < p.length; i++) {
        var ch = p.charAt(i);
        var test = cur + ch;
        if (ctx.measureText(test).width > maxWidth && cur) {
          lines.push(cur);
          cur = ch === ' ' ? '' : ch;
        } else {
          cur = test;
        }
      }
      if (cur) lines.push(cur);
    });
    return lines;
  }

  /* data = {
       student: { name, school, grade },
       yearMonth: '2026-12',
       attendance: { present, late, absent, makeup, total, rate },
       scores: [{date, title, score}],
       comment: '선생님 한마디',
       commentMonth: '2026-12'
     } */
  function draw(canvas, data) {
    if (!canvas) return;
    canvas.width = W;
    canvas.height = H;
    var ctx = canvas.getContext('2d');
    data = data || {};
    var student = data.student || {};
    var att = data.attendance || { present: 0, late: 0, absent: 0, makeup: 0, total: 0, rate: 0 };
    var scores = Array.isArray(data.scores) ? data.scores : [];
    var comment = String(data.comment || '').trim();

    /* 배경 */
    ctx.fillStyle = '#FFF9EE';
    ctx.fillRect(0, 0, W, H);
    /* 은은한 하늘빛 원 */
    ctx.fillStyle = 'rgba(56,189,248,0.10)';
    ctx.beginPath(); ctx.arc(1010, 40, 220, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,197,61,0.14)';
    ctx.beginPath(); ctx.arc(60, 1300, 200, 0, Math.PI * 2); ctx.fill();

    /* 상단 네이비 헤더 */
    var grad = ctx.createLinearGradient(0, 0, W, 260);
    grad.addColorStop(0, '#1E3A8A');
    grad.addColorStop(1, '#2B4DB8');
    ctx.fillStyle = grad;
    roundRect(ctx, 0, -60, W, 310, 56);
    ctx.fill();

    /* 헤더 장식 점·별 */
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    [[900, 210, 46], [960, 178, 14], [60, 210, 30], [790, 40, 16], [1020, 96, 22]].forEach(function (p) {
      ctx.beginPath(); ctx.arc(p[0], p[1], p[2], 0, Math.PI * 2); ctx.fill();
    });

    /* 씰 + 제목 */
    fillRound(ctx, 64, 58, 96, 96, 28, '#FFC53D');
    ctx.fillStyle = '#1E3A8A';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 62px ' + FONT_TITLE;
    ctx.fillText('구', 112, 109);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '400 48px ' + FONT_TITLE;
    ctx.fillText('구월서 공부방', 186, 112);
    ctx.fillStyle = '#BFDBFE';
    ctx.font = '400 27px ' + FONT_TITLE;
    ctx.fillText('월간 학습 리포트', 188, 152);

    /* 연월 배지 */
    var ym = monthLabel(data.yearMonth);
    ctx.font = '400 32px ' + FONT_TITLE;
    var ymW = ctx.measureText(ym).width + 56;
    fillRound(ctx, W - 64 - ymW, 72, ymW, 66, 33, '#FFC53D');
    ctx.fillStyle = '#1E3A8A';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ym, W - 64 - ymW / 2, 107);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    /* 학생 이름 */
    ctx.fillStyle = '#1E2A4A';
    ctx.font = '400 66px ' + FONT_TITLE;
    var nameText = student.name || '우리 아이';
    ctx.fillText(nameText, 68, 350);
    var nameW = ctx.measureText(nameText).width;
    ctx.fillStyle = '#5C6A8A';
    ctx.font = '600 26px ' + FONT_BODY;
    var sub = [student.school, student.grade].filter(function (x) { return x; }).join(' · ');
    if (sub) ctx.fillText(ellipsize(ctx, sub, W - 120 - nameW - 30), 68 + nameW + 24, 344);

    /* ───────── 출결 카드 ───────── */
    var cardX = 60, cardW = 960;
    var yAtt = 392, hAtt = 222;
    fillRound(ctx, cardX, yAtt, cardW, hAtt, 34, '#FFFFFF', '#E3E9F5', 3);
    ctx.fillStyle = '#1E3A8A';
    ctx.font = '400 30px ' + FONT_TITLE;
    ctx.fillText('이번 달 출결', cardX + 34, yAtt + 52);
    ctx.fillStyle = '#5C6A8A';
    ctx.font = '600 24px ' + FONT_BODY;
    var rateText = att.total ? '출석률 ' + att.rate + '%' : '기록 없음';
    ctx.textAlign = 'right';
    ctx.fillText(rateText, cardX + cardW - 34, yAtt + 50);
    ctx.textAlign = 'left';

    var stats = [
      { k: 'present', n: att.present },
      { k: 'late', n: att.late },
      { k: 'absent', n: att.absent },
      { k: 'makeup', n: att.makeup }
    ];
    var tileW = 210, tileGap = 16, tileX0 = cardX + 34, tileY = yAtt + 76, tileH = 120;
    stats.forEach(function (st, i) {
      var s = STATUS[st.k];
      var x = tileX0 + i * (tileW + tileGap);
      fillRound(ctx, x, tileY, tileW, tileH, 22, s.soft, s.line, 2);
      ctx.fillStyle = s.color;
      ctx.textAlign = 'center';
      ctx.font = '400 56px ' + FONT_TITLE;
      ctx.fillText(String(st.n), x + tileW / 2, tileY + 68);
      ctx.font = '700 23px ' + FONT_BODY;
      ctx.fillText(s.label, x + tileW / 2, tileY + 102);
    });
    ctx.textAlign = 'left';

    /* ───────── 성적 카드 ───────── */
    var ySc = 636, hSc = 404;
    fillRound(ctx, cardX, ySc, cardW, hSc, 34, '#FFFFFF', '#E3E9F5', 3);
    ctx.fillStyle = '#1E3A8A';
    ctx.font = '400 30px ' + FONT_TITLE;
    ctx.fillText('성적 · 단원 평가', cardX + 34, ySc + 52);

    var maxRows = 4;
    if (!scores.length) {
      ctx.fillStyle = '#8A94AD';
      ctx.font = '600 27px ' + FONT_BODY;
      ctx.textAlign = 'center';
      ctx.fillText('이 달에 기록된 성적이 없어요.', cardX + cardW / 2, ySc + 210);
      ctx.textAlign = 'left';
    } else {
      var rows = scores.slice(0, maxRows);
      var rowY = ySc + 78;
      rows.forEach(function (sc, i) {
        if (i > 0) {
          ctx.strokeStyle = '#EEF2FA';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(cardX + 34, rowY - 10);
          ctx.lineTo(cardX + cardW - 34, rowY - 10);
          ctx.stroke();
        }
        /* 날짜 */
        ctx.fillStyle = '#5C6A8A';
        ctx.font = '700 24px ' + FONT_BODY;
        ctx.fillText(shortDate(sc.date), cardX + 34, rowY + 42);
        /* 점수 배지 (오른쪽) */
        var scText = String(sc.score || '-');
        ctx.font = '400 30px ' + FONT_TITLE;
        var pillW = Math.max(92, ctx.measureText(scText).width + 44);
        var pillX = cardX + cardW - 34 - pillW;
        fillRound(ctx, pillX, rowY + 4, pillW, 52, 26, '#FFF4CC', '#F2D57E', 2);
        ctx.fillStyle = '#1E3A8A';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ellipsize(ctx, scText, pillW - 28), pillX + pillW / 2, rowY + 31);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        /* 단원명 */
        var titleW = pillX - (cardX + 34 + 96) - 20;
        ctx.fillStyle = '#1E2A4A';
        ctx.font = '700 29px ' + FONT_BODY;
        ctx.fillText(ellipsize(ctx, sc.title || '', titleW), cardX + 34 + 96, rowY + 42);
        rowY += 74;
      });
      if (scores.length > maxRows) {
        ctx.fillStyle = '#5C6A8A';
        ctx.font = '600 22px ' + FONT_BODY;
        ctx.textAlign = 'right';
        ctx.fillText('외 ' + (scores.length - maxRows) + '건 더 있어요', cardX + cardW - 34, ySc + hSc - 22);
        ctx.textAlign = 'left';
      }
    }

    /* ───────── 선생님 한마디 카드 ───────── */
    var yCm = 1060, hCm = 232;
    fillRound(ctx, cardX, yCm, cardW, hCm, 34, '#F0F6FF', '#BFDBFE', 3);
    /* 별 장식 */
    ctx.fillStyle = '#FFC53D';
    ctx.font = '400 32px ' + FONT_TITLE;
    ctx.fillText('★', cardX + 30, yCm + 52);
    ctx.fillStyle = '#1E3A8A';
    ctx.font = '400 30px ' + FONT_TITLE;
    ctx.fillText('선생님 한마디', cardX + 70, yCm + 52);

    ctx.fillStyle = '#1E2A4A';
    ctx.font = '600 27px ' + FONT_BODY;
    var showComment = comment || '이 달의 한마디는 아직 준비 중이에요.';
    if (!comment) ctx.fillStyle = '#8A94AD';
    var lines = wrapLines(ctx, showComment, cardW - 76);
    var maxLines = 4;
    if (lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      lines[maxLines - 1] = ellipsize(ctx, lines[maxLines - 1] + '…', cardW - 76);
    }
    var lineH = 42;
    var textY = yCm + 102;
    lines.forEach(function (ln, i) {
      ctx.fillText(ln, cardX + 38, textY + i * lineH);
    });

    /* 푸터 */
    ctx.fillStyle = '#8A94AD';
    ctx.font = '600 21px ' + FONT_BODY;
    ctx.textAlign = 'center';
    ctx.fillText('구월서 공부방 · 학생 한 명 한 명의 성장을 함께 봅니다', W / 2, 1326);
    ctx.textAlign = 'left';
  }

  function buildText(data) {
    data = data || {};
    var student = data.student || {};
    var att = data.attendance || { present: 0, late: 0, absent: 0, makeup: 0, total: 0, rate: 0 };
    var scores = Array.isArray(data.scores) ? data.scores : [];
    var comment = String(data.comment || '').trim();
    var lines = [];
    lines.push('[구월서 공부방] ' + (student.name || '') + ' · ' + monthLabel(data.yearMonth) + ' 월간 리포트');
    lines.push('');
    lines.push('📅 출결: 출석 ' + att.present + ' · 지각 ' + att.late + ' · 결석 ' + att.absent + ' · 보강 ' + att.makeup + (att.total ? ' (출석률 ' + att.rate + '%)' : ''));
    lines.push('');
    lines.push('📚 성적 · 단원 평가');
    if (scores.length) {
      scores.forEach(function (sc) {
        var head = '· ' + shortDate(sc.date) + ' ' + (sc.title || '');
        if (sc.score) head += ' — ' + sc.score;
        lines.push(head);
        if (sc.comment) lines.push('  ' + sc.comment);
      });
    } else {
      lines.push('· 이 달에 기록된 성적이 없어요.');
    }
    lines.push('');
    lines.push('💬 선생님 한마디');
    lines.push(comment || '이 달의 한마디는 아직 준비 중이에요.');
    lines.push('');
    lines.push('— 구월서 공부방');
    return lines.join('\n');
  }

  function fileName(data) {
    var name = (data && data.student && data.student.name) || '학생';
    var ym = (data && data.yearMonth) || '';
    return '구월서_월간리포트_' + name + '_' + ym + '.png';
  }

  window.GWReportCard = {
    W: W, H: H,
    STATUS: STATUS,
    monthLabel: monthLabel,
    shortDate: shortDate,
    draw: draw,
    buildText: buildText,
    fileName: fileName
  };
})();
