# 구월서 수학게임 — 외부 배포용 PWA

구월서 공부방 친구들을 위한 세 게임을 하나로 묶은 **설치형 웹앱(PWA)** 입니다.

- 🪜 **무한의 구구단 계단** — 왼쪽·오른쪽 계단을 골라 무한히 올라가며 구구단을 푸는 게임
- 🏎️ **블록 레이싱** — 분수·소수 등 수학 문제를 풀고 3차선 게이트를 통과해 1등을 노리는 게임
- 🎈 **팡팡 덧셈·뺄셈** — 1·2학년 덧셈·뺄셈 4단계, 60초 타임어택으로 정답 풍선을 터뜨리는 게임
- 🧒 **학생별 기록 분리** — 같은 태블릿/폰을 여러 아이가 돌려 써도 이름마다 코인·최고 기록·캐릭터가 따로 저장됩니다
- 📲 **바탕화면 설치 + 오프라인** — 안드로이드 크롬·삼성 인터넷·아이폰 사파리에서 홈 화면에 앱처럼 설치되고, 한 번 열면 인터넷 없이도 실행됩니다
- 🔒 **서버 없음 · 개인정보 없음** — 모든 기록은 그 기기의 브라우저(localStorage)에만 저장됩니다

## 파일 구성

```
guwolseo-games-pwa/
├─ index.html              게임센터 포털 (학생 고르기 + 게임 선택 + 홈 화면 설치 안내)
├─ manifest.webmanifest    앱 이름 "구월서 수학게임", standalone, 테마 색, 아이콘
├─ sw.js                   오프라인 캐시용 서비스 워커
├─ student.js              학생(친구) 목록·선택 공용 스크립트
├─ fonts/
│  └─ Jua-Regular.woff2    제목용 둥근 글꼴 (Jua)
├─ icons/
│  ├─ icon-192.png         (안드로이드 아이콘 192×192)
│  ├─ icon-512.png         (스플래시·마스커블 아이콘 512×512)
│  ├─ icon-180.png         (아이폰 홈 화면 아이콘 180×180)
│  └─ icon-96.png          (파비콘 96×96)
├─ gugudan/index.html      구월서 무한의 구구단 계단 (학생별 저장 기능 추가)
├─ racing/index.html       구월서 블록 레이싱 (학생별 저장 기능 추가)
├─ addsub/index.html       구월서 팡팡 덧셈·뺄셈 (학생별 저장 기능 추가)
└─ README.md               이 파일
```

> 폴더 이름과 파일 이름은 **소문자 그대로** 두세요. 대소문자를 구분하는 서버에서 경로가 어긋날 수 있습니다.
> 개인 전화번호·이메일·계정 정보는 전혀 들어 있지 않습니다.

---

## 3분 배포 가이드

두 방법 모두 **무료**이고, 공개 주소가 **HTTPS**로 나와서 홈 화면 설치·오프라인이 그대로 동작합니다.
둘 중 하나만 하면 됩니다.

### 방법 A — Netlify Drop (가장 빠름, 로그인 없이도 가능)

1. `guwolseo-games-pwa.zip`의 **압축을 풀어** `guwolseo-games-pwa` 폴더를 만듭니다.
2. 브라우저에서 <https://app.netlify.com/drop> 을 엽니다.
3. 압축을 푼 **폴더를 통째로** 페이지 가운데에 끌어다 놓습니다.
4. 잠시 뒤 `https://무작위이름.netlify.app` 주소가 나옵니다. 그 주소를 카톡으로 공유하면 끝!
   (사이트 이름을 바꾸고 싶으면 로그인 후 Site settings → Change site name)

### 방법 B — GitHub Pages

1. GitHub에서 새 **공개(Public)** 저장소를 만듭니다. (예: `guwolseo-math-games`)
2. 이 폴더 안의 파일 **전부**(`index.html`, `manifest.webmanifest`, `sw.js`, `student.js`, `fonts/`, `icons/`, `gugudan/`, `racing/`, `addsub/`, `README.md`)를 저장소 루트에 올립니다.
   - 웹에서 올리기: 저장소 → **Add file → Upload files** → 폴더째 끌어다 놓기 → Commit
   - 또는 명령줄:
     ```bash
     cd guwolseo-games-pwa
     git init -b main
     git add .
     git commit -m "구월서 수학게임 PWA"
     git remote add origin https://github.com/<아이디>/guwolseo-math-games.git
     git push -u origin main
     ```
3. 저장소 → **Settings → Pages → Build and deployment**
   - Source: **Deploy from a branch**
   - Branch: **main** / **/ (root)** → **Save**
4. 1~2분 기다린 뒤 `https://<아이디>.github.io/guwolseo-math-games/` 를 엽니다.

> 이 프로젝트의 현재 배포 주소: <https://ruddmsdh27-sys.github.io/Guwolseo-math-games/>
> 저장소: <https://github.com/ruddmsdh27-sys/Guwolseo-math-games>
>
> GitHub Pages 주소는 저장소 이름의 대소문자를 그대로 따릅니다(대문자 `G`). 주소를 소문자로 쓰고 싶으면 저장소 Settings → General → Repository name을 `guwolseo-math-games`로 바꾸면 새 주소가 소문자로 발급됩니다.

---

## 학생(친구)별 기록

- 포털 첫 화면 **"누가 노나요?"** 에서 `게스트`를 누르거나, 입력칸에 새 이름을 적어 **추가**하면 그 친구로 바뀝니다.
- 게임 안에서는 홈/로비 위쪽 **"지금 노는 친구"** 바를 누르면 같은 대화상자로 이름을 바꿀 수 있습니다.
- 이름을 주소에 담아 바로 열 수도 있습니다.
  - `.../gugudan/?student=이름`
  - `.../racing/?student=이름`
  - `.../addsub/?student=이름`
  - `.../?student=이름`
- 저장 키 규칙
  - 구구단: `gugudan_<학생이름>_coins`, `gugudan_<학생이름>_best_all` 처럼 `gugudan_<학생이름>_*`
  - 레이싱: `yorisu_<학생이름>_coins`, `yorisu_<학생이름>_clears`, `yorisu_<학생이름>_stars_1` 처럼 `yorisu_<학생이름>_*`
  - 덧셈·뺄셈: `addsub_<학생이름>_coins`, `addsub_<학생이름>_best_1`~`best_4` 처럼 `addsub_<학생이름>_*`
  - 공용: `gs_student`(지금 노는 친구), `gs_students`(이 기기에 추가한 친구 목록)
- 이름은 한글·영문·숫자 **10자까지** 쓸 수 있습니다. (공백·기호는 자동으로 빠집니다)
- 학생 칩 오른쪽 위의 **×** 를 누르면 그 친구를 지울 수 있습니다. (게스트는 지울 수 없고, 지우면 그 이름으로 저장된 코인·기록도 함께 지워집니다)
- 예전 버전에 들어 있던 예시 이름 **김서아**는 v3를 처음 열 때 기기에 남아 있던 것이 한 번만 자동으로 정리됩니다. (이후에 직접 추가한 이름은 그대로 유지됩니다)
- 기록은 **그 기기의 브라우저에만** 저장됩니다. 다른 기기·다른 브라우저와 자동으로 동기화되지 않으며, 브라우저 방문 기록/사이트 데이터를 지우면 함께 지워집니다.

## 홈 화면에 앱처럼 설치

- **안드로이드 크롬**: 포털의 **"📲 바탕화면에 앱 설치"** 버튼을 누르거나, 주소창 오른쪽 **⋮ → 앱 설치 / 홈 화면에 추가**
- **삼성 인터넷**: 아래 **≡ → 홈 화면에 추가**
- **아이폰 사파리**: 아래 **공유 → 홈 화면에 추가**
- 설치하면 주소창 없는 전체화면 앱처럼 열리고, 첫 방문 뒤에는 **인터넷 없이도** 포털과 세 게임이 열립니다.

## 고쳐서 다시 배포할 때

1. 파일을 수정한 뒤 같은 방법으로 다시 올립니다.
2. 바뀐 내용이 바로 반영되도록 `sw.js` 맨 위의 `CACHE` 이름을 올려 주세요. (예: `guwolseo-games-v4` → `guwolseo-games-v5`)
3. 이미 앱을 설치한 기기는 앱을 두 번 열면 새 버전으로 바뀝니다.
