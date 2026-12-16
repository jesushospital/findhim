# 안전한 병원 만들기: 주사침 위험 행동을 찾아라!

병원 직원이 별도 로그인 없이 QR코드로 바로 접속해 참여할 수 있는 **주사침 찔림 예방 모바일 웹 게임**입니다.
순수 정적 웹(HTML/CSS/JS)으로 구성되어 있어 빌드 과정 없이 **Vercel**이나 **GitHub Pages**에 바로 배포할 수 있습니다.

---

## 폴더 구성

```text
find him/
├── index.html                   # 메인 웹 페이지 (시작 / 조감도 / 5개 구역 / 수료 완료)
├── css/
│   └── style.css                # 병원 블루·민트 테마 및 모바일 세로/가로 반응형 디자인
├── js/
│   ├── config.js                # ★ 관리자 설정 파일 (Apps Script URL, 5개 구역 이미지·좌표·힌트·피드백)
│   └── app.js                   # 게임 동작, 타이머, 핀치 줌/드래그, ?debug=true 모드, 시트 저장
├── assets/images/
│   ├── themeA/                  # 테마 A (깔끔한 일러스트 버전) PNG 이미지 폴더
│   │   ├── hospital-map.png     # 병원 조감도
│   │   ├── zone-er.png          # 1. 응급실
│   │   ├── zone-lab.png         # 2. 검사실
│   │   ├── zone-ward.png        # 3. 병동
│   │   ├── zone-or.png          # 4. 수술실
│   │   └── zone-icu.png         # 5. 중환자실
│   ├── themeB/                  # 테마 B (월리를 찾아라 버전) PNG 이미지 폴더
│   │   └── (themeA와 동일한 파일명)
│   └── hospital-map.svg         # PNG 없을 때 보여 주는 임시 병원 조감도
├── gas/
│   └── Code.gs                  # 구글 시트 자동 저장용 Google Apps Script 코드
└── vercel.json                  # Vercel 배포 설정
```

---

## 1. 실제 일러스트로 교체 & 정답 좌표 맞추는 방법 (`?debug=true`)

1. 실제 일러스트 이미지(PNG/JPG/WebP 등)를 `assets/images/` 폴더에 넣습니다.
2. `js/config.js`에서 `hospitalMapImage`와 각 구역의 `image` 파일 경로를 새 파일명으로 바꿉니다.
3. 웹 주소 뒤에 **`?debug=true`**를 붙여 접속합니다.
   - 예: `https://내주소.vercel.app/?debug=true` 또는 `index.html?debug=true`
4. 상단 검은색 **DEBUG 바**에서 `[테스트 자동입력]` → `[교육 시작하기]`를 누릅니다.
   - 조감도에서 원하는 위치를 클릭하면 하단에 `mapPos: { x: ..., y: ... }` 좌표가 뜹니다.
   - 구역 화면에서 `[타이머 정지]`를 누른 뒤 실제 위험 행동 위치를 클릭하면, 화면 아래에 `target: { x: 71.5, y: 54.0, radius: 7.5 }` 코드가 바로 표시됩니다.
5. `[복사]` 버튼을 눌러 `js/config.js` 해당 구역의 `target` 줄에 붙여넣으면 끝입니다!
   - `radius` 숫자를 키우면(예: `8.5` ~ `10`) 모바일에서 정답 터치 범위가 더 넓어집니다.

---

## 2. 구글 스프레드시트 자동 저장 연동 방법

1. 구글 드라이브에서 새 **Google 스프레드시트**를 만듭니다.
2. 상단 메뉴 **[확장 프로그램] → [Apps Script]**를 엽니다.
3. `gas/Code.gs` 파일의 전체 코드를 복사해 붙여넣고 저장(`Ctrl + S`)합니다.
4. 우측 상단 **[배포] → [새 배포]**를 누릅니다.
   - 유형: **웹 앱**
   - 다음 사용자 권한으로 실행: **나**
   - 액세스 권한이 있는 사용자: **모든 사용자**
5. **[배포]** 후 권한을 승인하면 발급되는 **웹 앱 URL**(`https://script.google.com/macros/s/.../exec`)을 복사합니다.
6. `js/config.js` 파일의 `appsScriptUrl` 값에 붙여넣고 저장합니다.

저장되는 컬럼(시트 이름: `수료기록`, 자동 생성):
`완료일시 | 부서 | 사번 | 이름 | 총 소요시간(초) | 힌트 사용 횟수`

---

## 3. 배포 방법 (QR코드 연결용)

### 방법 A: Vercel (가장 빠름)
1. [vercel.com](https://vercel.com) 로그인 → **Add New Project** (또는 폴더를 GitHub에 올린 뒤 연결)
2. Framework Preset은 **Other** 그대로 두고 **Deploy** 클릭 (별도 빌드 명령 불필요)
3. 생성된 `https://...vercel.app` 주소를 QR코드로 생성해 병원 내 게시하면 됩니다.

### 방법 B: GitHub Pages
1. 새 GitHub 저장소를 만들고 이 폴더 안의 모든 파일을 업로드합니다.
2. 저장소 **[Settings] → [Pages]**에서 Branch를 `main` / `/ (root)`로 선택해 저장합니다.
3. 몇 분 뒤 생성되는 `https://아이디.github.io/저장소명/` 주소로 접속할 수 있습니다.
