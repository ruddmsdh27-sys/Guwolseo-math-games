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
  DEMO_ENABLED: false
};
