/* =========================================================
   구월서 공부방 — 서비스 워커 (오프라인 캐시)
   ---------------------------------------------------------
   · 설치 시 통합 앱 + 앱 내부 게임 3종 + 오답 다시 풀기(review/) + 아이콘 + 폰트를 미리 캐시한다.
     (캐시 버전: v5 — 원장님(owner)·선생님(teacher) 역할 권한 분리 + 게임 관리 · 선생님 관리)
     (v4: 성취도 꺾은선 그래프·일정/휴원 D-day + v3 수강료·숙제 보상·오답 노트)
     (루트의 나눗셈·곱셈·입체도형·내 방·랭킹은 루트 서비스 워커가 캐시한다.)
   · 페이지 이동(navigation)은 네트워크 우선 → 실패하면 캐시.
     (?student=... 같은 쿼리는 캐시 키에서 빼서 경로별로 하나만 둔다.)
   · js/config.js 는 네트워크 우선(설정을 바꾸면 바로 반영), 실패하면 캐시.
   · 그 밖의 같은 주소 정적 파일은 캐시 우선 → 없으면 네트워크.
   · Supabase 등 다른 주소(교차 출처) 요청은 건드리지 않는다.
   · 내용을 바꿔 배포하면 CACHE 이름의 버전만 올리면 된다.
   ========================================================= */
const CACHE = 'guwolseo-app-v5';
const CORE = [
  './',
  './index.html',
  './css/app.css',
  './js/config.js',
  './js/v3-lib.js',
  './js/score-chart.js',
  './js/store.js',
  './js/report-card.js',
  './js/app.js',
  './js/game-bridge.js',
  './student.js',
  './manifest.webmanifest',
  './fonts/Jua-Regular.woff2',
  './icons/icon-96.png',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './gugudan/',
  './gugudan/index.html',
  './racing/',
  './racing/index.html',
  './addsub/',
  './addsub/index.html',
  './review/',
  './review/index.html'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(CORE.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.indexOf('guwolseo-app-') === 0 && key !== CACHE)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(handleNavigate(req, url));
    return;
  }
  if (url.pathname.endsWith('/js/config.js')) {
    event.respondWith(handleConfig(req));
    return;
  }
  event.respondWith(handleAsset(req));
});

async function handleNavigate(req, url) {
  const cache = await caches.open(CACHE);
  const key = new Request(url.origin + url.pathname);
  try {
    const res = await fetch(req);
    if (res && res.ok) cache.put(key, res.clone());
    return res;
  } catch (err) {
    let hit = await cache.match(key);
    if (!hit && url.pathname.slice(-1) !== '/') {
      hit = await cache.match(new Request(url.origin + url.pathname + '/'));
    }
    if (!hit) hit = await cache.match('./index.html');
    if (hit) return hit;
    throw err;
  }
}

async function handleConfig(req) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(req);
    if (res && res.ok) cache.put(req, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    throw err;
  }
}

async function handleAsset(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req, { ignoreSearch: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (res && res.ok) cache.put(req, res.clone());
  return res;
}
