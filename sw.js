/* =========================================================
   구월서 수학게임 — 서비스 워커 (오프라인 캐시)
   ---------------------------------------------------------
   · 설치 시 포털·여섯 게임·방 꾸미기·랭킹 보드·cloud.js·bgm.js·폰트·아이콘·매니페스트와
     기본 아바타·대표 가구와 2027년 1월 신상 6장(방 2 + 아바타 4), v21 모자 착용 전용 헤어(tuck) 기본 4장(기본 남·여 × 털모자·볼캡)만 미리 캐시한다. 나머지 동화풍 가구·소품 WebP·tuck 헤어는
     처음 볼 때 런타임 캐시(같은 주소 정적 파일은 캐시 우선 → 없으면 네트워크)로 가볍게 받는다.
   · 페이지 이동(navigation)은 네트워크 우선 → 실패하면 캐시.
     (?student=이름 같은 쿼리는 캐시 키에서 빼서 경로별로 하나만 둔다.)
   · 그 밖의 같은 주소 정적 파일은 캐시 우선 → 없으면 네트워크.
   · 내용을 바꿔 배포하면 CACHE 이름의 버전만 올리면 된다.
   ========================================================= */
const CACHE = 'guwolseo-games-v21';
const CORE = [
  './',
  './index.html',
  './student.js',
  './cloud.js',
  './bgm.js',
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
  './geometry/',
  './geometry/index.html',
  './division/',
  './division/index.html',
  './multiply/',
  './multiply/index.html',
  './room/',
  './room/index.html',
  './room/avatar/base_girl.webp',
  './room/avatar/base_boy.webp',
  './room/avatar/hair_girl_basic.webp',
  './room/avatar/hair_boy_basic.webp',
  './room/avatar/hair_girl_basic_tuck_snow.webp',
  './room/avatar/hair_boy_basic_tuck_snow.webp',
  './room/avatar/hair_girl_basic_tuck_cap.webp',
  './room/avatar/hair_boy_basic_tuck_cap.webp',
  './room/avatar/hat_snow_girl.webp',
  './room/avatar/hat_snow_boy.webp',
  './room/avatar/outfit_hanbok_girl.webp',
  './room/avatar/outfit_hanbok_boy.webp',
  './room/furniture/desk_basic.webp',
  './room/furniture/light_base.webp',
  './room/furniture/pet_cat.webp',
  './room/furniture/light_snow.webp',
  './room/furniture/pet_penguin.webp',
  './ranking/',
  './ranking/index.html'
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
          .filter((key) => key.indexOf('guwolseo-games-') === 0 && key !== CACHE)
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

async function handleAsset(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req, { ignoreSearch: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (res && res.ok) cache.put(req, res.clone());
  return res;
}
