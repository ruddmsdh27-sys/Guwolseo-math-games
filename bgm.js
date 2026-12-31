/*!
 * 구월서 수학게임 — 공통 자체 합성 배경음악 엔진 (bgm.js) v1.0.0
 * =========================================================
 * · 100% Web Audio API 자체 합성. 외부 mp3 / CDN / 네트워크 요청 0 (오프라인 완벽 동작)
 * · 이 파일 하나만 <script src="...bgm.js"></script> 로 불러오면 알아서 동작합니다.
 * · 현재 경로(location.pathname)를 자동 감지해 화면별 BGM을 재생:
 *     portal   ( / , /index.html )           밝고 설레는 게임센터 오프닝  118 BPM
 *     addsub   ( /addsub/ )                  통통 튀는 풍선 팝 멜로디     128 BPM
 *     gugudan  ( /gugudan/ )                 경쾌한 아케이드 점프 리듬    138 BPM
 *     racing   ( /racing/ )                  속도감 있는 8비트 카트 레이싱 150 BPM
 *     geometry ( /geometry/ )                반짝이는 마림바/벨 퍼즐      104 BPM
 *     room     ( /room/ )                    포근한 오르골 힐링             86 BPM
 *     ranking  ( /ranking/ )                 당당한 시상식 팡파르          122 BPM
 *     division ( /division/ ), multiply ( /multiply/ )
 *              → 각 게임에 이미 전용 BGM(div_*_bgm, mul_*_bgm)이 있으므로
 *                자동 감지해 아무것도 하지 않음(no-op, 버튼·AudioContext 미생성)
 * · 첫 사용자 터치/클릭(pointerdown/keydown) 때 AudioContext 생성·resume 후 재생 시작
 * · 탭이 백그라운드로 가면(visibilitychange) 자동 일시정지, 돌아오면 재개
 *   (단, 사용자가 버튼으로 꺼 둔 경우에는 절대 재개하지 않음)
 * · 공유 ON/OFF 토글 버튼을 자동 삽입 (v18: 페이지에 [data-gs-bgm-dock] 자리가 있으면
 *   그 안의 상단 헤더 칩으로 들어가 게임 버튼·분수·카드를 가리지 않음. 없으면 우하단 플로팅 알약)
 *   localStorage 키: gs_global_bgm ('on' 기본 / 'off') — 한 화면에서 끄면 모든 화면에서 유지
 * · 전역 API: window.GSBgm = { track, isEnabled(), toggle(), setEnabled(bool), play(), stop(), getState() }
 *   - toggle()/setEnabled()/play()/stop() 은 gs_global_bgm 에 즉시 저장
 *   - play()  = 켜고 재생,  stop() = 끄고 정지 (setEnabled(true/false) 와 동일)
 *   - isEnabled() = 지금 켜짐 여부,  getState() = 테스트·디버그용 상세 상태
 * · 학생 이름·개인정보·콘솔 출력 없음.
 * =========================================================
 */
(function (global) {
  'use strict';

  try {
    if (global.GSBgm && global.GSBgm.__guwolseoBgm) return; // 중복 로드 방지
  } catch (e) {
    return;
  }

  var VERSION = '1.0.0';
  var STORAGE_KEY = 'gs_global_bgm';
  var BUTTON_ID = 'gs-bgm-btn';
  var STYLE_ID = 'gs-bgm-style';
  var LOOKAHEAD = 0.16;   // 초 — 스케줄러가 미리 예약하는 시간 폭
  var TICK_MS = 40;       // ms — 스케줄러 주기

  var doc = (typeof document !== 'undefined') ? document : null;

  /* =========================================================
     1. 음이름 · 주파수 도우미
     ========================================================= */
  var NOTE_BASE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

  function noteToMidi(name) {
    var m = /^([A-Ga-g])([#b]?)(-?\d+)$/.exec(String(name));
    if (!m) return null;
    var base = NOTE_BASE[m[1].toUpperCase()];
    var acc = m[2] === '#' ? 1 : (m[2] === 'b' ? -1 : 0);
    return base + acc + (parseInt(m[3], 10) + 1) * 12; // C4 = 60
  }

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  /* =========================================================
     2. 악기 정의 (전부 위상 오실레이터 + 게인 엔벨로프 + 로우패스)
        kind: 'synth' = 음 길이만큼 유지 후 릴리스
              'pluck' = 공격 뒤 자연스럽게 지수 감쇠 (마림바·벨·오르골·팝)
     ========================================================= */
  var INST = {
    /* 포털 리드 — 밝은 삼각파 */
    lead: {
      kind: 'synth',
      partials: [{ type: 'triangle', mult: 1, gain: 1 }, { type: 'sine', mult: 2, gain: 0.10 }],
      attack: 0.018, decay: 0.14, sustain: 0.62, release: 0.11,
      filter: { freq: 3600, q: 0.6 }
    },
    /* 덧셈뺄셈 리드 — 귀여운 스타카토 팝 신스 */
    pop: {
      kind: 'pluck',
      partials: [{ type: 'square', mult: 1, gain: 0.40 }, { type: 'triangle', mult: 1, gain: 0.70 }],
      attack: 0.004, decayTime: 0.20, release: 0.05,
      filter: { freq: 2500, q: 1.4 }
    },
    /* 구구단 리드 — 레트로 사각파 */
    square: {
      kind: 'synth',
      partials: [{ type: 'square', mult: 1, gain: 0.55 }, { type: 'triangle', mult: 1, gain: 0.45 }],
      attack: 0.006, decay: 0.08, sustain: 0.58, release: 0.05,
      filter: { freq: 2300, q: 0.8 }
    },
    /* 경쾌한 아르페지오 삼각파 */
    tri: {
      kind: 'synth',
      partials: [{ type: 'triangle', mult: 1, gain: 1 }],
      attack: 0.008, decay: 0.10, sustain: 0.42, release: 0.07,
      filter: { freq: 3000, q: 0.6 }
    },
    /* 부드러운 사인 */
    soft: {
      kind: 'synth',
      partials: [{ type: 'sine', mult: 1, gain: 1 }],
      attack: 0.02, decay: 0.15, sustain: 0.5, release: 0.14
    },
    /* 따뜻한 베이스 */
    bass: {
      kind: 'synth',
      partials: [{ type: 'triangle', mult: 1, gain: 1 }, { type: 'sine', mult: 1, gain: 0.5 }],
      attack: 0.008, decay: 0.10, sustain: 0.5, release: 0.06,
      filter: { freq: 900, q: 0.8 }
    },
    /* 레이싱 바운스 베이스 — 톱니 + 삼각 */
    sawbass: {
      kind: 'synth',
      partials: [{ type: 'sawtooth', mult: 1, gain: 0.50 }, { type: 'triangle', mult: 1, gain: 0.80 }],
      attack: 0.006, decay: 0.09, sustain: 0.45, release: 0.05,
      filter: { freq: 1150, q: 1.1 }
    },
    /* 포근한 패드 (살짝 디튠) */
    pad: {
      kind: 'synth',
      partials: [
        { type: 'sine', mult: 1, gain: 1 },
        { type: 'sine', mult: 1, gain: 0.5, detune: 7 },
        { type: 'triangle', mult: 2, gain: 0.10 }
      ],
      attack: 0.16, decay: 0.30, sustain: 0.62, release: 0.36,
      filter: { freq: 1800, q: 0.5 }
    },
    /* 시상식 브라스 — 필터 스윕이 있는 톱니 */
    brass: {
      kind: 'synth',
      partials: [{ type: 'sawtooth', mult: 1, gain: 0.62 }, { type: 'triangle', mult: 1, gain: 0.42 }, { type: 'square', mult: 0.5, gain: 0.10 }],
      attack: 0.032, decay: 0.12, sustain: 0.72, release: 0.12,
      filter: { freq: 2600, q: 1.0 },
      filterSweep: { from: 320, to: 2600, time: 0.06 }
    },
    /* 반짝이는 벨 */
    bell: {
      kind: 'pluck',
      partials: [
        { type: 'sine', mult: 1, gain: 1 },
        { type: 'sine', mult: 2.76, gain: 0.20 },
        { type: 'sine', mult: 5.4, gain: 0.06 }
      ],
      attack: 0.003, decayTime: 0.80, release: 0.2,
      filter: { freq: 5200, q: 0.5 }
    },
    /* 맑은 마림바 */
    marimba: {
      kind: 'pluck',
      partials: [
        { type: 'sine', mult: 1, gain: 1 },
        { type: 'sine', mult: 4, gain: 0.15 },
        { type: 'triangle', mult: 1, gain: 0.22 }
      ],
      attack: 0.002, decayTime: 0.30, release: 0.1
    },
    /* 부드러운 오르골 */
    musicbox: {
      kind: 'pluck',
      partials: [
        { type: 'sine', mult: 1, gain: 1 },
        { type: 'sine', mult: 2, gain: 0.26 },
        { type: 'sine', mult: 3, gain: 0.07 }
      ],
      attack: 0.004, decayTime: 0.95, release: 0.25,
      filter: { freq: 4200, q: 0.5 }
    }
  };

  /* 드럼 타입별 기본 음량 */
  var DRUM_LEVEL = { kick: 0.95, snare: 0.50, hat: 0.20, shaker: 0.16, clap: 0.42, crash: 0.46, rim: 0.26 };

  /* =========================================================
     3. 트랙 7종 — 화면별 맞춤 멜로디/템포/음색 루프
        · 모든 트랙 64스텝(4마디 × 16스텝, 16분음표 그리드)
        · seq: 마디별 문자열 배열. 토큰 = "음이름:길이(스텝)" 또는 "-:쉼표길이"
               화음은 "C4+E4+G4:4", 길이 생략 시 1스텝
        · drums: 16스텝(1마디) 패턴 문자열(자동 반복), x=보통, X=강조, -=쉼
        · master: 0.14~0.18 범위 마스터 볼륨
     ========================================================= */
  var TRACK_DEFS = {

    /* ---------- 포털: 밝고 설레는 게임센터 오프닝 (118 BPM, 다장조) ---------- */
    portal: {
      label: '게임센터 오프닝',
      bpm: 118,
      steps: 64,
      master: 0.16,
      drumGain: 0.50,
      voices: [
        { name: 'arp', inst: 'tri', gain: 0.30, seq: [
          'C4:2 E4:2 G4:2 C5:2 E5:2 C5:2 G4:2 E4:2',
          'A3:2 E4:2 A4:2 C5:2 E5:2 C5:2 A4:2 E4:2',
          'F3:2 C4:2 F4:2 A4:2 C5:2 A4:2 F4:2 C4:2',
          'G3:2 D4:2 G4:2 B4:2 D5:2 B4:2 G4:2 D4:2'
        ] },
        { name: 'lead', inst: 'lead', gain: 0.42, seq: [
          'E5:2 G5:2 C6:4 B5:2 G5:2 E5:2 G5:2',
          'A5:2 C6:2 E6:4 D6:2 C6:2 A5:2 C6:2',
          'F5:2 A5:2 C6:4 B5:2 A5:2 G5:2 A5:2',
          'D6:2 B5:2 G5:4 A5:2 B5:2 D6:2 B5:2'
        ] },
        { name: 'pad', inst: 'pad', gain: 0.20, seq: [
          'C4+E4+G4:16',
          'A3+C4+E4:16',
          'F3+A3+C4:16',
          'G3+B3+D4:16'
        ] },
        { name: 'bass', inst: 'bass', gain: 0.42, seq: [
          'C3:4 G2:4 C3:4 G3:4',
          'A2:4 E3:4 A2:4 E3:4',
          'F2:4 C3:4 F2:4 C3:4',
          'G2:4 D3:4 G2:4 B2:4'
        ] }
      ],
      drums: [
        { type: 'kick', pattern: 'x-------x-------' },
        { type: 'clap', pattern: '----x-------x---' },
        { type: 'hat', pattern: 'x-x-x-x-x-x-x-x-' }
      ]
    },

    /* ---------- 덧셈·뺄셈: 통통 튀는 풍선 팝 멜로디 (128 BPM, 다장조) ---------- */
    addsub: {
      label: '풍선 팝 멜로디',
      bpm: 128,
      steps: 64,
      master: 0.16,
      drumGain: 0.48,
      voices: [
        { name: 'lead', inst: 'pop', gain: 0.46, seq: [
          'C5:2 -:1 C5:1 E5:2 G5:2 E5:2 C5:2 D5:2 E5:2',
          'A4:2 -:1 A4:1 C5:2 E5:2 C5:2 A4:2 B4:2 C5:2',
          'F5:2 -:1 F5:1 A5:2 C6:2 A5:2 F5:2 G5:2 A5:2',
          'G5:2 -:1 G5:1 B5:2 D6:2 B5:2 G5:2 A5:2 B5:2'
        ] },
        { name: 'arp', inst: 'tri', gain: 0.24, seq: [
          'C4:2 E4:2 G4:2 E4:2 C4:2 E4:2 G4:2 E4:2',
          'A3:2 C4:2 E4:2 C4:2 A3:2 C4:2 E4:2 C4:2',
          'F3:2 A3:2 C4:2 A3:2 F3:2 A3:2 C4:2 A3:2',
          'G3:2 B3:2 D4:2 B3:2 G3:2 B3:2 D4:2 B3:2'
        ] },
        { name: 'bass', inst: 'bass', gain: 0.42, seq: [
          'C3:2 -:2 C3:2 G3:2 C3:2 -:2 C3:2 G3:2',
          'A2:2 -:2 A2:2 E3:2 A2:2 -:2 A2:2 E3:2',
          'F2:2 -:2 F2:2 C3:2 F2:2 -:2 F2:2 C3:2',
          'G2:2 -:2 G2:2 D3:2 G2:2 -:2 G2:2 D3:2'
        ] }
      ],
      drums: [
        { type: 'kick', pattern: 'x---x---x---x---' },
        { type: 'snare', pattern: '----x-------x---' },
        { type: 'hat', pattern: 'x-x-x-x-x-x-x-x-' }
      ]
    },

    /* ---------- 구구단: 경쾌한 아케이드 점프 리듬 (138 BPM, 다장조) ---------- */
    gugudan: {
      label: '아케이드 점프 리듬',
      bpm: 138,
      steps: 64,
      master: 0.155,
      drumGain: 0.50,
      voices: [
        { name: 'lead', inst: 'square', gain: 0.34, seq: [
          'E5:1 G5:1 C6:1 G5:1 E5:1 G5:1 C6:2 B5:1 A5:1 G5:2 A5:1 B5:2 C6:1',
          'D5:1 G5:1 B5:1 G5:1 D5:1 G5:1 B5:2 A5:1 G5:1 F#5:2 G5:1 A5:2 B5:1',
          'E5:1 A5:1 C6:1 A5:1 E5:1 A5:1 C6:2 B5:1 A5:1 G5:2 E5:1 D5:2 E5:1',
          'F5:1 A5:1 C6:1 A5:1 F5:1 A5:1 C6:2 D6:1 C6:1 A5:1 B5:1 G5:4'
        ] },
        { name: 'arp', inst: 'tri', gain: 0.18, seq: [
          'C4:1 E4:1 G4:1 C5:1 E5:1 C5:1 G4:1 E4:1 C4:1 E4:1 G4:1 C5:1 E5:1 C5:1 G4:1 E4:1',
          'G3:1 B3:1 D4:1 G4:1 B4:1 G4:1 D4:1 B3:1 G3:1 B3:1 D4:1 G4:1 B4:1 G4:1 D4:1 B3:1',
          'A3:1 C4:1 E4:1 A4:1 C5:1 A4:1 E4:1 C4:1 A3:1 C4:1 E4:1 A4:1 C5:1 A4:1 E4:1 C4:1',
          'F3:1 A3:1 C4:1 F4:1 A4:1 F4:1 C4:1 A3:1 F3:1 A3:1 C4:1 F4:1 A4:1 F4:1 C4:1 A3:1'
        ] },
        { name: 'bass', inst: 'bass', gain: 0.44, seq: [
          'C3:2 C3:2 G3:2 C3:2 C3:2 C3:2 G3:2 C3:2',
          'G2:2 G2:2 D3:2 G2:2 G2:2 G2:2 D3:2 G2:2',
          'A2:2 A2:2 E3:2 A2:2 A2:2 A2:2 E3:2 A2:2',
          'F2:2 F2:2 C3:2 F2:2 F2:2 F2:2 C3:2 F2:2'
        ] }
      ],
      drums: [
        { type: 'kick', pattern: 'x---x-x-x---x-x-' },
        { type: 'snare', pattern: '----x-------x---' },
        { type: 'hat', pattern: 'x-x-x-x-x-x-x-x-' }
      ]
    },

    /* ---------- 레이싱: 속도감 있는 카트 레이싱 8비트 (150 BPM, 마단조) ---------- */
    racing: {
      label: '카트 레이싱 8비트',
      bpm: 150,
      steps: 64,
      master: 0.155,
      drumGain: 0.52,
      voices: [
        { name: 'lead', inst: 'square', gain: 0.32, seq: [
          'E5:2 B5:2 E6:2 D6:2 B5:2 G5:2 E5:2 G5:2',
          'C5:2 G5:2 C6:2 B5:2 A5:2 G5:2 E5:2 G5:2',
          'D6:2 B5:2 G5:2 B5:2 D6:2 E6:2 D6:2 B5:2',
          'D5:2 F#5:2 A5:2 D6:2 C6:2 B5:2 A5:2 F#5:2'
        ] },
        { name: 'arp', inst: 'tri', gain: 0.20, seq: [
          'E4:2 G4:2 B4:2 E5:2 B4:2 G4:2 E4:2 G4:2',
          'C4:2 E4:2 G4:2 C5:2 G4:2 E4:2 C4:2 E4:2',
          'G3:2 B3:2 D4:2 G4:2 D4:2 B3:2 G3:2 B3:2',
          'D4:2 F#4:2 A4:2 D5:2 A4:2 F#4:2 D4:2 F#4:2'
        ] },
        { name: 'bass', inst: 'sawbass', gain: 0.40, seq: [
          'E2:1 E3:1 E2:1 E3:1 E2:1 E3:1 E2:1 E3:1 E2:1 E3:1 E2:1 E3:1 E2:1 E3:1 F#2:1 G2:1',
          'C2:1 C3:1 C2:1 C3:1 C2:1 C3:1 C2:1 C3:1 C2:1 C3:1 C2:1 C3:1 C2:1 C3:1 D2:1 E2:1',
          'G2:1 G3:1 G2:1 G3:1 G2:1 G3:1 G2:1 G3:1 G2:1 G3:1 G2:1 G3:1 G2:1 G3:1 A2:1 B2:1',
          'D2:1 D3:1 D2:1 D3:1 D2:1 D3:1 D2:1 D3:1 D2:1 D3:1 D2:1 D3:1 D2:1 D3:1 C3:1 B2:1'
        ] }
      ],
      drums: [
        { type: 'kick', pattern: 'x--x--x-x--x--x-' },
        { type: 'snare', pattern: '----x-------x---' },
        { type: 'hat', pattern: 'x-x-x-x-x-x-x-x-' }
      ]
    },

    /* ---------- 입체도형: 반짝이는 퍼즐 마림바/벨 (104 BPM, 사장조) ---------- */
    geometry: {
      label: '반짝이는 마림바/벨',
      bpm: 104,
      steps: 64,
      master: 0.165,
      drumGain: 0.42,
      voices: [
        { name: 'marimba', inst: 'marimba', gain: 0.40, seq: [
          'G4:2 B4:2 D5:2 G5:2 D5:2 B4:2 D5:2 G5:2',
          'E4:2 G4:2 B4:2 E5:2 B4:2 G4:2 B4:2 E5:2',
          'C4:2 E4:2 G4:2 C5:2 G4:2 E4:2 G4:2 C5:2',
          'D4:2 F#4:2 A4:2 D5:2 A4:2 F#4:2 A4:2 D5:2'
        ] },
        { name: 'bell', inst: 'bell', gain: 0.22, seq: [
          'B5:2 -:2 D6:2 -:2 G6:2 -:2 D6:2 -:2',
          'E6:2 -:2 B5:2 -:2 G5:2 -:2 B5:2 -:2',
          'C6:2 -:2 E6:2 -:2 G6:2 -:2 E6:2 -:2',
          'D6:2 -:2 F#6:2 -:2 A6:2 -:2 F#6:2 -:2'
        ] },
        { name: 'pad', inst: 'pad', gain: 0.22, seq: [
          'G3+B3+D4:16',
          'E3+G3+B3:16',
          'C3+E3+G3:16',
          'D3+F#3+A3:16'
        ] },
        { name: 'bass', inst: 'bass', gain: 0.30, seq: [
          'G2:4 D3:4 G2:4 D3:4',
          'E2:4 B2:4 E2:4 B2:4',
          'C2:4 G2:4 C2:4 G2:4',
          'D2:4 A2:4 D2:4 A2:4'
        ] }
      ],
      drums: [
        { type: 'kick', pattern: 'x-------x-------' },
        { type: 'shaker', pattern: '-x-x-x-x-x-x-x-x' }
      ]
    },

    /* ---------- 내 방: 포근하고 아늑한 오르골 힐링 (86 BPM, 다장조) ---------- */
    room: {
      label: '포근한 오르골 힐링',
      bpm: 86,
      steps: 64,
      master: 0.17,
      drumGain: 0.40,
      voices: [
        { name: 'musicbox', inst: 'musicbox', gain: 0.42, seq: [
          'E5:2 G5:2 C6:4 G5:2 E5:2 D5:2 E5:2',
          'C5:2 E5:2 A5:4 G5:2 E5:2 C5:2 E5:2',
          'F5:2 A5:2 C6:4 A5:2 F5:2 G5:2 A5:2',
          'B4:2 D5:2 G5:4 F5:2 D5:2 B4:2 D5:2'
        ] },
        { name: 'arp', inst: 'musicbox', gain: 0.20, seq: [
          'C4:2 E4:2 G4:2 C5:2 G4:2 E4:2 G4:2 C5:2',
          'A3:2 C4:2 E4:2 A4:2 E4:2 C4:2 E4:2 A4:2',
          'F3:2 A3:2 C4:2 F4:2 C4:2 A3:2 C4:2 F4:2',
          'G3:2 B3:2 D4:2 G4:2 D4:2 B3:2 D4:2 G4:2'
        ] },
        { name: 'pad', inst: 'pad', gain: 0.24, seq: [
          'C4+E4+G4:16',
          'A3+C4+E4:16',
          'F3+A3+C4:16',
          'G3+B3+D4:16'
        ] },
        { name: 'bass', inst: 'bass', gain: 0.28, seq: [
          'C2:4 G2:4 C3:4 G2:4',
          'A1:4 E2:4 A2:4 E2:4',
          'F1:4 C2:4 F2:4 C2:4',
          'G1:4 D2:4 G2:4 D2:4'
        ] }
      ],
      drums: [
        { type: 'kick', pattern: 'x-------x-------' },
        { type: 'shaker', pattern: '--x---x---x---x-' }
      ]
    },

    /* ---------- 순위표: 당당하고 신나는 시상식 팡파르 루프 (122 BPM, 다장조) ---------- */
    ranking: {
      label: '시상식 팡파르',
      bpm: 122,
      steps: 64,
      master: 0.16,
      drumGain: 0.50,
      crashSteps: [0],
      voices: [
        { name: 'brassLead', inst: 'brass', gain: 0.42, seq: [
          'G4:2 C5:2 E5:2 G5:2 C6:4 G5:2 E5:2',
          'A5:2 F5:2 C5:2 F5:2 A5:4 G5:2 F5:2',
          'G5:2 D5:2 B4:2 D5:2 G5:4 F5:2 D5:2',
          'E5:2 G5:2 C6:2 E6:2 D6:2 C6:2 G5:4'
        ] },
        { name: 'brassChord', inst: 'brass', gain: 0.20, seq: [
          '-:2 C4+E4+G4:2 -:2 C4+E4+G4:2 -:2 C4+E4+G4:2 -:2 C4+E4+G4:2',
          '-:2 F4+A4+C5:2 -:2 F4+A4+C5:2 -:2 F4+A4+C5:2 -:2 F4+A4+C5:2',
          '-:2 G4+B4+D5:2 -:2 G4+B4+D5:2 -:2 G4+B4+D5:2 -:2 G4+B4+D5:2',
          '-:2 C4+E4+G4:2 -:2 C4+E4+G4:2 -:2 C4+E4+G4:2 -:2 C4+E4+G4:2'
        ] },
        { name: 'pad', inst: 'pad', gain: 0.22, seq: [
          'C3+G3:16',
          'F3+C4:16',
          'G3+D4:16',
          'C3+G3:16'
        ] },
        { name: 'bass', inst: 'bass', gain: 0.42, seq: [
          'C2:4 G2:4 C3:4 G2:4',
          'F2:4 C3:4 F2:4 C3:4',
          'G2:4 D3:4 G2:4 D3:4',
          'C2:4 G2:4 C2:4 G2:4'
        ] }
      ],
      drums: [
        { type: 'kick', pattern: 'x---x---x---x---' },
        { type: 'snare', pattern: '----x-------x---' },
        { type: 'hat', pattern: 'x-x-x-x-x-x-x-x-' }
      ]
    }
  };

  /* 전용 BGM이 이미 있는 게임 화면 — 절대 관여하지 않음(no-op) */
  var SKIP_PATHS = { division: true, multiply: true };

  /* =========================================================
     4. 현재 경로 자동 감지
        루트(/) · /index.html · (GitHub Pages 하위경로 포함) → portal
        /addsub/ · /gugudan/ · /racing/ · /geometry/ · /room/ · /ranking/ → 해당 트랙
        /division/ · /multiply/ → null (스킵)
     ========================================================= */
  function pathSegments(pathname) {
    var p = (pathname == null ? ((global.location && global.location.pathname) || '/') : pathname);
    p = String(p).split('?')[0].split('#')[0];
    try { p = decodeURIComponent(p); } catch (e) {}
    p = p.toLowerCase();
    var raw = p.split('/');
    var segs = [];
    for (var i = 0; i < raw.length; i++) if (raw[i]) segs.push(raw[i]);
    return segs;
  }

  function detectTrack(pathname) {
    var segs = pathSegments(pathname);
    var last = segs.length ? segs[segs.length - 1] : '';
    if (last === 'index.html' || last === 'index.htm') {
      segs.pop();
      last = segs.length ? segs[segs.length - 1] : '';
    } else if (/\.html?$/.test(last)) {
      // 폴더 안의 다른 html 파일 → 폴더 이름으로 판단
      segs.pop();
      last = segs.length ? segs[segs.length - 1] : '';
    }
    if (!last) return 'portal';
    if (SKIP_PATHS[last]) return null;
    if (TRACK_DEFS[last]) return last;
    return 'portal';
  }

  function detectSkipName(pathname) {
    var segs = pathSegments(pathname);
    var last = segs.length ? segs[segs.length - 1] : '';
    if (last === 'index.html' || last === 'index.htm' || /\.html?$/.test(last)) {
      segs.pop();
      last = segs.length ? segs[segs.length - 1] : '';
    }
    return SKIP_PATHS[last] ? last : null;
  }

  var trackName = detectTrack();
  var skipped = (trackName === null);
  var skipName = skipped ? detectSkipName() : null;

  /* =========================================================
     5. 시퀀스 파서 · 트랙 빌더
     ========================================================= */
  var buildWarnings = [];

  function parseSeqStr(str, label) {
    var out = [];
    var pos = 0;
    var tokens = String(str || '').trim().split(/\s+/);
    for (var i = 0; i < tokens.length; i++) {
      var tk = tokens[i];
      if (!tk) continue;
      var parts = tk.split(':');
      var head = parts[0];
      var dur = parts.length > 1 ? parseInt(parts[1], 10) : 1;
      if (!(dur > 0)) dur = 1;
      if (head !== '-' && head !== 'R' && head !== 'r') {
        var names = head.split('+');
        var midis = [];
        for (var j = 0; j < names.length; j++) {
          var m = noteToMidi(names[j]);
          if (m == null) buildWarnings.push(label + ': bad note "' + names[j] + '"');
          else midis.push(m);
        }
        if (midis.length) out.push({ step: pos, dur: dur, midis: midis });
      }
      pos += dur;
    }
    return { events: out, total: pos };
  }

  function buildTrack(name) {
    var def = TRACK_DEFS[name];
    var steps = def.steps;
    var byStep = [];
    var drumsAt = [];
    var i;
    for (i = 0; i < steps; i++) { byStep.push([]); drumsAt.push([]); }

    var voices = def.voices || [];
    for (i = 0; i < voices.length; i++) {
      var v = voices[i];
      if (!INST[v.inst]) { buildWarnings.push(name + '/' + (v.name || i) + ': unknown inst ' + v.inst); continue; }
      var bars = (v.seq instanceof Array) ? v.seq : [v.seq];
      var total = 0, baseStep = 0;
      for (var b = 0; b < bars.length; b++) {
        var parsed = parseSeqStr(bars[b], name + '/' + (v.name || i) + ' bar' + (b + 1));
        if (parsed.total !== 16) buildWarnings.push(name + '/' + (v.name || i) + ' bar' + (b + 1) + ' = ' + parsed.total + ' steps (need 16)');
        for (var e = 0; e < parsed.events.length; e++) {
          var ev = parsed.events[e];
          var st = baseStep + ev.step;
          if (st >= steps) { buildWarnings.push(name + '/' + (v.name || i) + ': event overflow at step ' + st); continue; }
          for (var k = 0; k < ev.midis.length; k++) {
            byStep[st].push({ voice: i, midi: ev.midis[k], dur: Math.min(ev.dur, steps - st) });
          }
        }
        baseStep += parsed.total;
        total += parsed.total;
      }
      if (total !== steps) buildWarnings.push(name + '/' + (v.name || i) + ': total ' + total + ' != ' + steps);
    }

    var dlist = def.drums || [];
    for (i = 0; i < dlist.length; i++) {
      var d = dlist[i];
      if (!DRUM_LEVEL[d.type]) { buildWarnings.push(name + ': unknown drum ' + d.type); continue; }
      var pat = String(d.pattern || '');
      if (pat.length !== 16 && (steps % pat.length) !== 0) buildWarnings.push(name + '/drum ' + d.type + ': pattern length ' + pat.length);
      for (var s = 0; s < steps; s++) {
        var ch = pat.charAt(s % pat.length);
        if (ch === 'x' || ch === 'X') drumsAt[s].push({ type: d.type, vel: ch === 'X' ? 1 : 0.72 });
      }
    }

    return { name: name, def: def, steps: steps, byStep: byStep, drumsAt: drumsAt, crashSteps: def.crashSteps || [] };
  }

  var built = skipped ? null : buildTrack(trackName);

  /* =========================================================
     6. 저장소 (gs_global_bgm)
     ========================================================= */
  function readStoredRaw() {
    try {
      if (!global.localStorage) return null;
      return global.localStorage.getItem(STORAGE_KEY);
    } catch (e) { return null; }
  }

  function readEnabled() {
    return readStoredRaw() !== 'off';
  }

  function writeStored(value) {
    try {
      if (global.localStorage) global.localStorage.setItem(STORAGE_KEY, value);
    } catch (e) {}
  }

  /* =========================================================
     7. 스킵 화면(division · multiply) — 완전 무동작
     ========================================================= */
  if (skipped) {
    var noopState = function () {
      return {
        version: VERSION,
        track: null,
        skipped: true,
        skipName: skipName,
        enabled: readEnabled(),
        unlocked: false,
        playing: false,
        pausedByHidden: false,
        hidden: !!(doc && doc.hidden),
        ctxState: 'none',
        ctxTime: 0,
        bpm: null,
        steps: null,
        step: 0,
        oscCount: 0,
        noteCount: 0,
        drumCount: 0,
        errors: 0,
        warnings: [],
        lastError: null,
        masterVolume: null,
        button: false,
        storage: readStoredRaw()
      };
    };
    global.GSBgm = {
      __guwolseoBgm: true,
      version: VERSION,
      storageKey: STORAGE_KEY,
      track: null,
      skipped: true,
      skipName: skipName,
      bpm: null,
      isEnabled: function () { return readEnabled(); },
      toggle: function () { return readEnabled(); },
      setEnabled: function () { return readEnabled(); },
      play: function () { return false; },
      stop: function () { return false; },
      getState: noopState,
      detectTrack: detectTrack
    };
    return;
  }

  /* =========================================================
     8. 런타임 상태
     ========================================================= */
  var enabled = readEnabled();
  var unlocked = false;
  var playing = false;
  var pausedByHidden = false;
  var gestureBound = false;
  var hiddenListenerBound = false;

  var ctx = null;
  var comp = null;
  var master = null;
  var session = null;      // 재생 세션 게인 (정지 시 30ms 페이드 후 분리)
  var voiceBuses = [];
  var drumBus = null;

  var step = 0;
  var nextStepTime = 0;
  var timer = null;

  var oscCount = 0;
  var noteCount = 0;
  var drumCount = 0;
  var errors = 0;
  var lastError = null;

  var noiseBuf = null;

  var def = built.def;
  var stepDur = 60 / def.bpm / 4; // 16분음표 1스텝 길이(초)

  /* =========================================================
     9. 오디오 그래프 · 합성
     ========================================================= */
  function ensureContext() {
    if (ctx) return ctx;
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      comp = ctx.createDynamicsCompressor();
      try {
        comp.threshold.value = -16;
        comp.knee.value = 14;
        comp.ratio.value = 3;
        comp.attack.value = 0.004;
        comp.release.value = 0.25;
      } catch (eC) {}
      master = ctx.createGain();
      master.gain.value = def.master;
      master.connect(comp);
      comp.connect(ctx.destination);
    } catch (e) {
      errors++; lastError = String(e);
      ctx = null; master = null; comp = null;
      return null;
    }
    return ctx;
  }

  function getNoise() {
    if (noiseBuf) return noiseBuf;
    var sr = ctx.sampleRate || 44100;
    var len = Math.floor(sr * 2);
    noiseBuf = ctx.createBuffer(1, len, sr);
    var data = noiseBuf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return noiseBuf;
  }

  function buildSession() {
    session = ctx.createGain();
    session.gain.value = 1;
    session.connect(master);

    voiceBuses = [];
    for (var i = 0; i < def.voices.length; i++) {
      var v = def.voices[i];
      var g = ctx.createGain();
      g.gain.value = (v.gain == null ? 0.4 : v.gain);
      g.connect(session);
      voiceBuses.push(g);
    }
    drumBus = ctx.createGain();
    drumBus.gain.value = (def.drumGain == null ? 0.5 : def.drumGain);
    drumBus.connect(session);
  }

  function teardownSession() {
    var old = session;
    session = null;
    voiceBuses = [];
    drumBus = null;
    if (!old) return;
    if (ctx) {
      try {
        var now = ctx.currentTime;
        old.gain.cancelScheduledValues(now);
        old.gain.setValueAtTime(1, now);
        old.gain.linearRampToValueAtTime(0.0001, now + 0.03);
      } catch (e) {}
    }
    global.setTimeout(function () {
      try { old.disconnect(); } catch (e) {}
    }, 240);
  }

  function playVoiceNote(midi, t, durSec, voice, bus) {
    if (!ctx || !bus) return;
    var inst = INST[voice.inst];
    if (!inst) return;
    try {
      var freq = midiToFreq(midi);
      var g = ctx.createGain();
      var filter = null;
      if (inst.filter) {
        filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        if (inst.filterSweep) {
          filter.frequency.setValueAtTime(Math.max(40, inst.filterSweep.from), t);
          filter.frequency.exponentialRampToValueAtTime(Math.max(60, inst.filterSweep.to || inst.filter.freq), t + Math.max(0.01, inst.filterSweep.time || 0.05));
        } else {
          filter.frequency.setValueAtTime(inst.filter.freq, t);
        }
        if (inst.filter.q != null) filter.Q.setValueAtTime(inst.filter.q, t);
        g.connect(filter);
        filter.connect(bus);
      } else {
        g.connect(bus);
      }

      var stopT;
      var aEnd = t + Math.max(0.001, inst.attack);

      if (inst.kind === 'pluck') {
        var decT = Math.max(0.05, inst.decayTime);
        stopT = t + decT + 0.08;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(1, aEnd);
        g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(decT, inst.attack + 0.02));
      } else {
        var sustain = (inst.sustain == null ? 0.5 : inst.sustain);
        var bodyEnd = t + Math.max(durSec, inst.attack + 0.012);
        var dEnd = aEnd + Math.max(0.01, inst.decay);
        var rel = Math.max(0.025, inst.release);
        var rEnd = bodyEnd + rel;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(1, aEnd);
        if (dEnd < bodyEnd) {
          g.gain.exponentialRampToValueAtTime(Math.max(0.02, sustain), dEnd);
        } else {
          g.gain.setValueAtTime(1, bodyEnd);
        }
        g.gain.exponentialRampToValueAtTime(0.0001, rEnd);
        stopT = rEnd + 0.06;
      }

      var partials = inst.partials;
      for (var p = 0; p < partials.length; p++) {
        var pt = partials[p];
        var o = ctx.createOscillator();
        o.type = pt.type || 'sine';
        var f = freq * (pt.mult == null ? 1 : pt.mult);
        if (f < 20) f = 20;
        if (f > 12000) f = 12000;
        o.frequency.setValueAtTime(f, t);
        if (pt.detune) {
          try { o.detune.setValueAtTime(pt.detune, t); } catch (eD) {}
        }
        var pg = ctx.createGain();
        pg.gain.value = (pt.gain == null ? 1 : pt.gain);
        o.connect(pg);
        pg.connect(g);
        o.start(t);
        o.stop(stopT);
        oscCount++;
      }
      noteCount++;
    } catch (e) {
      errors++; lastError = String(e);
    }
  }

  function playDrum(type, t, vel) {
    if (!ctx || !drumBus) return;
    try {
      var lv = (DRUM_LEVEL[type] == null ? 0.3 : DRUM_LEVEL[type]) * vel;
      if (type === 'kick') {
        var ko = ctx.createOscillator();
        ko.type = 'sine';
        ko.frequency.setValueAtTime(155, t);
        ko.frequency.exponentialRampToValueAtTime(46, t + 0.11);
        var kg = ctx.createGain();
        kg.gain.setValueAtTime(0.0001, t);
        kg.gain.linearRampToValueAtTime(lv, t + 0.004);
        kg.gain.exponentialRampToValueAtTime(0.0001, t + 0.21);
        ko.connect(kg); kg.connect(drumBus);
        ko.start(t); ko.stop(t + 0.25);
        oscCount++;
      } else if (type === 'snare') {
        var ns = ctx.createBufferSource();
        ns.buffer = getNoise();
        var bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1900, t);
        bp.Q.setValueAtTime(0.8, t);
        var sg = ctx.createGain();
        sg.gain.setValueAtTime(0.0001, t);
        sg.gain.linearRampToValueAtTime(lv, t + 0.003);
        sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
        ns.connect(bp); bp.connect(sg); sg.connect(drumBus);
        ns.start(t, Math.random() * 0.5); ns.stop(t + 0.2);

        var so = ctx.createOscillator();
        so.type = 'triangle';
        so.frequency.setValueAtTime(185, t);
        var sog = ctx.createGain();
        sog.gain.setValueAtTime(0.0001, t);
        sog.gain.linearRampToValueAtTime(lv * 0.55, t + 0.004);
        sog.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
        so.connect(sog); sog.connect(drumBus);
        so.start(t); so.stop(t + 0.12);
        oscCount++;
      } else if (type === 'hat' || type === 'shaker') {
        var nh = ctx.createBufferSource();
        nh.buffer = getNoise();
        var hf = ctx.createBiquadFilter();
        if (type === 'hat') {
          hf.type = 'highpass'; hf.frequency.setValueAtTime(7500, t); hf.Q.setValueAtTime(0.7, t);
        } else {
          hf.type = 'bandpass'; hf.frequency.setValueAtTime(6200, t); hf.Q.setValueAtTime(1.2, t);
        }
        var hg = ctx.createGain();
        var hAtt = type === 'shaker' ? 0.012 : 0.002;
        var hDec = type === 'shaker' ? 0.075 : 0.045;
        hg.gain.setValueAtTime(0.0001, t);
        hg.gain.linearRampToValueAtTime(lv, t + hAtt);
        hg.gain.exponentialRampToValueAtTime(0.0001, t + hDec);
        nh.connect(hf); hf.connect(hg); hg.connect(drumBus);
        nh.start(t, Math.random() * 0.5); nh.stop(t + hDec + 0.03);
      } else if (type === 'clap') {
        var nc = ctx.createBufferSource();
        nc.buffer = getNoise();
        var cf = ctx.createBiquadFilter();
        cf.type = 'bandpass';
        cf.frequency.setValueAtTime(1300, t);
        cf.Q.setValueAtTime(1.1, t);
        var cg = ctx.createGain();
        cg.gain.setValueAtTime(0.0001, t);
        cg.gain.linearRampToValueAtTime(lv, t + 0.004);
        cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
        nc.connect(cf); cf.connect(cg); cg.connect(drumBus);
        nc.start(t, Math.random() * 0.5); nc.stop(t + 0.17);
      } else if (type === 'crash') {
        var nr = ctx.createBufferSource();
        nr.buffer = getNoise();
        var rf = ctx.createBiquadFilter();
        rf.type = 'highpass';
        rf.frequency.setValueAtTime(4200, t);
        var rg = ctx.createGain();
        rg.gain.setValueAtTime(0.0001, t);
        rg.gain.linearRampToValueAtTime(lv, t + 0.004);
        rg.gain.exponentialRampToValueAtTime(0.0001, t + 1.05);
        nr.connect(rf); rf.connect(rg); rg.connect(drumBus);
        nr.start(t, Math.random() * 0.3); nr.stop(t + 1.12);
      } else if (type === 'rim') {
        var ro = ctx.createOscillator();
        ro.type = 'triangle';
        ro.frequency.setValueAtTime(880, t);
        var rg2 = ctx.createGain();
        rg2.gain.setValueAtTime(0.0001, t);
        rg2.gain.linearRampToValueAtTime(lv, t + 0.002);
        rg2.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
        ro.connect(rg2); rg2.connect(drumBus);
        ro.start(t); ro.stop(t + 0.06);
        oscCount++;
      }
      drumCount++;
    } catch (e) {
      errors++; lastError = String(e);
    }
  }

  /* =========================================================
     10. 스케줄러
     ========================================================= */
  function scheduleStep(stepIdx, t) {
    var s = stepIdx % built.steps;
    var evs = built.byStep[s];
    for (var i = 0; i < evs.length; i++) {
      var ev = evs[i];
      var v = def.voices[ev.voice];
      var bus = voiceBuses[ev.voice];
      var durSec = ev.dur * stepDur;
      playVoiceNote(ev.midi, t, durSec, v, bus);
    }
    var dls = built.drumsAt[s];
    for (var j = 0; j < dls.length; j++) {
      playDrum(dls[j].type, t, dls[j].vel);
    }
    if (built.crashSteps.length && built.crashSteps.indexOf(s) !== -1) {
      playDrum('crash', t, 1);
    }
  }

  function scheduleTick() {
    if (!playing || !ctx) return;
    try {
      var horizon = ctx.currentTime + LOOKAHEAD;
      var guard = 0;
      while (nextStepTime < horizon && guard < 64) {
        scheduleStep(step, nextStepTime);
        step++;
        nextStepTime += stepDur;
        guard++;
      }
    } catch (e) {
      errors++; lastError = String(e);
    }
  }

  function startPlayback() {
    if (skipped || !enabled || playing || pausedByHidden) return false;
    if (doc && doc.hidden) return false;
    var c = ensureContext();
    if (!c) return false;
    try {
      if (c.state === 'suspended' && c.resume) {
        var pr = c.resume();
        if (pr && pr.catch) pr.catch(function () {});
      }
    } catch (e) {}
    try {
      buildSession();
    } catch (e) {
      errors++; lastError = String(e);
      return false;
    }
    step = 0;
    nextStepTime = c.currentTime + 0.07;
    playing = true;
    scheduleTick();
    timer = global.setInterval(scheduleTick, TICK_MS);
    return true;
  }

  function stopPlayback() {
    if (timer) {
      global.clearInterval(timer);
      timer = null;
    }
    playing = false;
    teardownSession();
  }

  /* =========================================================
     11. 사용자 동작 · 탭 가시성
     ========================================================= */
  function onGesture() {
    if (skipped) return;
    if (!enabled) return; // 꺼 둔 상태에서는 AudioContext도 만들지 않음
    var c = ensureContext();
    if (!c) return;
    try {
      if (c.state === 'suspended' && c.resume) {
        var pr = c.resume();
        if (pr && pr.catch) pr.catch(function () {});
      }
    } catch (e) {}
    unlocked = true;
    if (!playing && !pausedByHidden && !(doc && doc.hidden)) {
      startPlayback();
    }
  }

  function onVisibility() {
    if (skipped) return;
    if (doc && doc.hidden) {
      if (playing) {
        pausedByHidden = true;
        stopPlayback();
      }
    } else if (pausedByHidden) {
      pausedByHidden = false;
      if (enabled && unlocked) startPlayback();
    }
  }

  /* =========================================================
     12. ON/OFF 버튼
       · 페이지에 [data-gs-bgm-dock] 자리가 있으면 그 안에 들어가는
         상단 헤더용 컴팩트 버튼을 만든다. (v18 — 화면 아래 버튼·분수·카드를
         절대 가리지 않도록 게임·포털 7개 화면 모두 헤더에 도킹)
         data-gs-bgm-dock="full" 이면 "🎵 음악 ON" 글자 배지,
         그 밖의 값(빈 값 포함)이면 아이콘 전용 칩(🎵 / 🔇).
       · 자리가 없는 다른 페이지에서는 기존처럼 우하단 플로팅 알약 버튼.
     ========================================================= */
  var CSS = [
    '#gs-bgm-btn{',
    '  position:fixed;',
    '  right:calc(14px + env(safe-area-inset-right, 0px));',
    '  bottom:calc(14px + env(safe-area-inset-bottom, 0px));',
    '  z-index:9000;',
    '  height:32px;',
    '  display:inline-flex; align-items:center; justify-content:center;',
    '  padding:0 12px; margin:0;',
    '  border-radius:999px;',
    '  border:1.5px solid rgba(124,92,255,0.35);',
    '  background:rgba(255,255,255,0.84);',
    '  color:#4C1D95;',
    '  font-family:"Jua","Pretendard","Apple SD Gothic Neo","Malgun Gothic",sans-serif;',
    '  font-size:12.5px; font-weight:700; line-height:1; letter-spacing:-0.01em;',
    '  white-space:nowrap;',
    '  box-shadow:0 2px 8px rgba(76,29,149,0.16);',
    '  -webkit-backdrop-filter:blur(6px); backdrop-filter:blur(6px);',
    '  cursor:pointer;',
    '  -webkit-tap-highlight-color:transparent;',
    '  touch-action:manipulation;',
    '  -webkit-user-select:none; user-select:none;',
    '  box-sizing:border-box;',
    '  max-width:calc(100vw - 28px);',
    '  appearance:none; -webkit-appearance:none;',
    '}',
    '#gs-bgm-btn:active{ transform:scale(0.95); }',
    '#gs-bgm-btn:focus-visible{ outline:2px solid #7C5CFF; outline-offset:2px; }',
    '#gs-bgm-btn.gs-off{ background:rgba(238,234,245,0.88); color:#6B6485; border-color:rgba(139,132,173,0.38); }',
    /* ---- v18: 상단 헤더 도킹 버튼 ---- */
    '.gs-bgm-dock{ display:inline-flex; align-items:center; justify-content:center; flex:0 0 auto; line-height:0; }',
    '#gs-bgm-btn.gs-bgm-docked{',
    '  position:static; right:auto; bottom:auto; left:auto; top:auto;',
    '  z-index:auto;',
    '  width:var(--gs-bgm-size, 34px); height:var(--gs-bgm-size, 34px);',
    '  max-width:none; min-width:0;',
    '  padding:0; margin:0;',
    '  gap:0;',
    '  font-size:var(--gs-bgm-font, 16px); line-height:1; letter-spacing:0;',
    '  border-radius:999px;',
    '  border:2px solid rgba(124,92,255,0.34);',
    '  background:#fff;',
    '  color:#4C1D95;',
    '  box-shadow:0 2px 0 rgba(76,29,149,0.14);',
    '  -webkit-backdrop-filter:none; backdrop-filter:none;',
    '}',
    '#gs-bgm-btn.gs-bgm-docked:active{ transform:translateY(1px); }',
    '#gs-bgm-btn.gs-bgm-docked.gs-off{ background:#EFEBF7; color:#8B84AD; border-color:rgba(139,132,173,0.38); }',
    /* 포털 히어로 위 배지형 (전체 라벨) */
    '#gs-bgm-btn.gs-bgm-docked.gs-bgm-dock-full{',
    '  width:auto; height:28px; min-height:26px; padding:0 11px; gap:4px;',
    '  font-family:"Pretendard","Jua","Apple SD Gothic Neo","Malgun Gothic",sans-serif;',
    '  font-size:11.5px; font-weight:800; line-height:1;',
    '  border-radius:999px; border:1px solid rgba(255,255,255,0.30);',
    '  background:rgba(255,255,255,0.16); color:#EAF3FF;',
    '  box-shadow:none;',
    '}',
    '#gs-bgm-btn.gs-bgm-docked.gs-bgm-dock-full.gs-off{ background:rgba(255,255,255,0.08); color:#C7D6F5; border-color:rgba(255,255,255,0.20); }'
  ].join('\n');

  function injectStyle() {
    if (!doc || doc.getElementById(STYLE_ID)) return;
    var st = doc.createElement('style');
    st.id = STYLE_ID;
    st.textContent = CSS;
    (doc.head || doc.documentElement).appendChild(st);
  }

  function findDock() {
    if (!doc || !doc.querySelector) return null;
    return doc.querySelector('[data-gs-bgm-dock]');
  }

  function ensureButton() {
    if (skipped || !doc) return null;
    var b = doc.getElementById(BUTTON_ID);
    if (b) return b;
    if (!doc.body) return null;
    injectStyle();
    b = doc.createElement('button');
    b.id = BUTTON_ID;
    b.type = 'button';
    b.className = 'gs-bgm-toggle';
    b.setAttribute('data-gs-bgm', '1');
    b.addEventListener('pointerdown', function (ev) {
      try { ev.stopPropagation(); } catch (e) {}
    }, false);
    b.addEventListener('click', function (ev) {
      try { ev.preventDefault(); ev.stopPropagation(); } catch (e) {}
      applyEnabled(!enabled);
    }, false);
    var dock = findDock();
    if (dock) {
      var full = String(dock.getAttribute('data-gs-bgm-dock') || '').toLowerCase() === 'full';
      if (dock.classList) dock.classList.add('gs-bgm-dock');
      b.className = 'gs-bgm-toggle gs-bgm-docked' + (full ? ' gs-bgm-dock-full' : '');
      b.setAttribute('data-gs-bgm-mode', full ? 'dock-full' : 'dock-icon');
      dock.appendChild(b);
    } else {
      b.setAttribute('data-gs-bgm-mode', 'float');
      doc.body.appendChild(b);
    }
    updateButton();
    return b;
  }

  function updateButton() {
    if (!doc) return;
    var b = doc.getElementById(BUTTON_ID);
    if (!b) return;
    var mode = b.getAttribute('data-gs-bgm-mode') || 'float';
    if (mode === 'dock-icon') {
      b.textContent = enabled ? '🎵' : '🔇';
    } else {
      b.textContent = enabled ? '🎵 음악 ON' : '🔇 음악 OFF';
    }
    if (b.classList) b.classList.toggle('gs-off', !enabled);
    b.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    b.setAttribute('aria-label', enabled ? '배경음악 끄기 (지금 켜짐)' : '배경음악 켜기 (지금 꺼짐)');
    b.setAttribute('title', enabled ? '배경음악 끄기' : '배경음악 켜기');
  }

  /* =========================================================
     13. 켜기/끄기 (전역 공유)
     ========================================================= */
  function applyEnabled(on) {
    if (skipped) return readEnabled();
    on = !!on;
    enabled = on;
    writeStored(on ? 'on' : 'off');
    updateButton();
    if (on) {
      pausedByHidden = false;
      if (!(doc && doc.hidden)) {
        var c = ensureContext();
        if (c) {
          try {
            if (c.state === 'suspended' && c.resume) {
              var pr = c.resume();
              if (pr && pr.catch) pr.catch(function () {});
            }
          } catch (e) {}
          unlocked = true;
          if (!playing) startPlayback();
        }
      }
    } else {
      stopPlayback();
    }
    return enabled;
  }

  /* =========================================================
     14. 초기화 · 이벤트 연결
     ========================================================= */
  function bindEvents() {
    if (!doc || gestureBound) return;
    gestureBound = true;
    try {
      doc.addEventListener('pointerdown', onGesture, true);
      doc.addEventListener('keydown', onGesture, true);
    } catch (e) {}
    if (!hiddenListenerBound) {
      hiddenListenerBound = true;
      try { doc.addEventListener('visibilitychange', onVisibility, false); } catch (e) {}
    }
  }

  function init() {
    if (skipped) return;
    ensureButton();
    bindEvents();
    updateButton();
  }

  if (doc) {
    if (doc.readyState === 'loading') {
      doc.addEventListener('DOMContentLoaded', init, false);
    } else {
      init();
    }
  }

  if (global.addEventListener) {
    try {
      global.addEventListener('pagehide', function () {
        if (skipped) return;
        stopPlayback();
      }, false);
      global.addEventListener('pageshow', function (ev) {
        if (skipped) return;
        ensureButton();
        if (ev && ev.persisted && enabled && unlocked && !pausedByHidden && !(doc && doc.hidden) && !playing) {
          startPlayback();
        }
      }, false);
    } catch (e) {}
  }

  /* =========================================================
     15. 전역 API (window.GSBgm)
     ========================================================= */
  function getState() {
    return {
      version: VERSION,
      track: trackName,
      trackLabel: def.label || '',
      skipped: false,
      skipName: null,
      enabled: enabled,
      unlocked: unlocked,
      playing: playing,
      pausedByHidden: pausedByHidden,
      hidden: !!(doc && doc.hidden),
      ctxState: ctx ? ctx.state : 'none',
      ctxTime: ctx ? ctx.currentTime : 0,
      bpm: def.bpm,
      steps: built.steps,
      step: step,
      oscCount: oscCount,
      noteCount: noteCount,
      drumCount: drumCount,
      errors: errors,
      warnings: buildWarnings.slice(),
      lastError: lastError,
      masterVolume: def.master,
      button: !!(doc && doc.getElementById(BUTTON_ID)),
      buttonMode: (function () {
        var b = doc && doc.getElementById(BUTTON_ID);
        return b ? (b.getAttribute('data-gs-bgm-mode') || 'float') : null;
      })(),
      buttonText: (function () {
        var b = doc && doc.getElementById(BUTTON_ID);
        return b ? b.textContent : null;
      })(),
      storage: readStoredRaw()
    };
  }

  global.GSBgm = {
    __guwolseoBgm: true,
    version: VERSION,
    storageKey: STORAGE_KEY,
    track: trackName,
    skipped: false,
    skipName: null,
    bpm: def.bpm,
    isEnabled: function () { return enabled; },
    toggle: function () { return applyEnabled(!enabled); },
    setEnabled: function (v) { return applyEnabled(!!v); },
    play: function () { return applyEnabled(true); },
    stop: function () { applyEnabled(false); return false; },
    getState: getState,
    detectTrack: detectTrack
  };

})(typeof window !== 'undefined' ? window : this);
