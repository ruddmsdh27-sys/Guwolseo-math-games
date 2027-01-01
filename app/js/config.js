/* =========================================================
   구월서 공부방 — 설정 파일 (config.js)
   ---------------------------------------------------------
   운영 배포용 설정이 들어 있습니다. (GitHub Pages: Guwolseo-math-games/app/)
   · SUPABASE_URL · SUPABASE_ANON_KEY 가 채워져 있으면 앱은 '클라우드 모드'로 열립니다.
     (출결·관리 탭 = 원장님 이메일 로그인 / 학부모·게임 기록 = Supabase RPC)
   · 두 값을 비워 두면 '데모 모드'(이 기기의 브라우저 localStorage + 체험용 학생 3명)로 열립니다.

   ※ publishable(anon) key 는 웹페이지에 들어가도 되는 공개용 키입니다.
     진짜 비밀번호(service_role key)는 절대 여기에 넣지 마세요.
   ========================================================= */
window.GUWOLSEO_CONFIG = {
  /* Supabase 프로젝트 주소 (끝에 / 없이) */
  SUPABASE_URL: 'https://bfghwfekjwxfhlohowii.supabase.co',

  /* Supabase publishable(anon) 공개 키 */
  SUPABASE_ANON_KEY: 'sb_publishable_MJxCRoWEFKdIZeHT5f9W_w_ZYknoNnc',

  /* 학부모 안내 문구에 넣을 앱 주소 */
  APP_URL: 'https://ruddmsdh27-sys.github.io/Guwolseo-math-games/app/',

  /* 운영용: 원장님 로그인 화면이 기본 (데모 체험 버튼 숨김).
     참고: 현재 앱 코드는 위 SUPABASE_URL · SUPABASE_ANON_KEY 가 있으면 자동으로 클라우드 모드로 열립니다. */
  DEMO_ENABLED: false,

  /* v5 — 원장님(owner) 계정을 알아보는 폴백 지문 (이메일 원문이 아니라 SHA-256 해시).
     migration_v5.sql 실행 전(admins.role 컬럼 없음)이거나 계정 조회가 실패해도
     원장님 계정의 로그인이 막히지 않게 하는 마지막 안전장치입니다. */
  OWNER_EMAIL_SHA256: '65f4f65259828fc43d534474ccd4120df4c605763cf1529646ae1c02246fa73c'
};
