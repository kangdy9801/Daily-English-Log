# My English Diary — 개인용 AI 영어 일기

GitHub Pages + Supabase Auth/PostgreSQL/Edge Functions + Gemini API. PC, 노트북, 스마트폰의 브라우저에서 같은 계정으로 접근합니다. 개인 서버를 계속 실행할 필요가 없습니다.

## 0. 웹 브라우저로 설치 (권장)
Git, Node.js, VS Code 설치 없이 진행하는 방법입니다.
1. ZIP을 풀고 GitHub에서 `ai-english-diary` 공개 저장소를 생성합니다. Add README는 선택하지 않습니다.
2. Upload files에서 압축 내부의 docs, supabase, tests 폴더와 README.md, package.json, .gitignore를 드래그하고 Commit changes를 누릅니다. ZIP 자체나 바깥쪽 폴더를 올리지 않습니다. 숨김 파일 docs/.nojekyll 및 .gitignore도 확인합니다. 빠졌다면 Add file → Create new file에서 직접 생성합니다.
3. 아래 2절대로 Supabase 계정과 SQL을 설정합니다. SQL은 GitHub에 올린 파일을 수정할 필요 없이 SQL Editor에 붙여넣은 복사본의 UUID만 바꿔 실행해도 됩니다.
4. GitHub에서 docs/config.js를 열어 연필(Edit) 버튼을 눌러 URL과 공개 키만 수정하고 Commit changes를 누릅니다.
5. Google AI Studio에서 API 키를 발급하고 아래 3절의 Secrets 4개를 Supabase에 등록합니다.
6. Supabase Dashboard → Edge Functions → Deploy a new function → Via Editor (메뉴명은 변경될 수 있음)에서 함수 이름을 correct-diary로 지정합니다. 이 저장소의 supabase/functions/correct-diary/index.ts 전체를 편집기의 index.ts에 복사하여 배포합니다. JWT 검증을 활성화하고 함수의 자체 토큰/UID 검증 코드를 유지합니다. 웹 편집기에서 배포가 지원되지 않는 경우 아래 CLI 절차를 사용합니다.
7. GitHub Settings → Pages → Deploy from a branch → main → /docs → Save. Actions 배포 성공 후 사이트에 접속합니다.
8. 로그인, 저장, AI 교정, 휴대폰 조회 및 로그아웃 상태의 접근 차단을 확인합니다.

## 1. 준비
- GitHub 계정, Supabase 계정, Google AI Studio 계정.
- Node.js 22 이상 및 Git (CLI로 배포할 경우).
- 무료 플랜을 선택하되 실제 한도는 각 서비스에서 확인합니다. Gemini 무료 티어에 보낸 일기는 서비스 개선에 쓰일 수 있습니다. 민감정보는 보내지 마세요.

## 2. Supabase — 본인 전용 계정
1. https://supabase.com/dashboard 에서 새 프로젝트를 만듭니다.
2. Authentication → Users → Add user에서 본인의 이메일/강력한 비밀번호로 계정을 생성하고 이메일 확인을 완료합니다 (관리자가 직접 생성할 경우 Auto Confirm 선택 가능).
3. 생성한 사용자 UID(UUID)를 복사합니다.
4. Authentication 설정에서 신규 회원가입(Allow new users to sign up)을 비활성화하고 사용하지 않는 외부 로그인 및 익명 로그인을 끕니다. 설정 명칭은 대시보드 버전에 따라 다를 수 있습니다.
5. SQL Editor에서 `supabase/setup.sql` 전체를 열고, 맨 위 `diary_owner()` 안의 UUID **한 곳**을 본인의 UID로 바꾼 뒤 실행합니다. 일기장·메모장·외웠어요 체크 테이블이 한 번에 만들어집니다. 여러 번 실행해도 기존 데이터는 지워지지 않으므로, 나중에 기능이 추가되면 새 setup.sql을 그대로 다시 실행하면 됩니다.
6. 프로젝트 Connect 또는 Settings → API Keys에서 Project URL과 Publishable key(또는 legacy anon key)를 복사해 `docs/config.js`의 두 값을 변경합니다. service_role/secret key는 절대 넣지 않습니다. 이 공개 키는 RLS를 전제로 공개 가능하며 계정 비밀번호는 포함하지 않습니다.

## 3. Gemini API 연결 (웹 배포 또는 CLI 대안)
1. https://aistudio.google.com/apikey 에서 키를 발급합니다. 프로젝트의 무료 모델 및 쿼터를 확인합니다.
2. Supabase CLI에서 프로젝트 연결. 프로젝트 ref는 프로젝트 URL의 `https://<ref>.supabase.co` 중 ref 부분입니다.

```bash
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
```

3. Supabase Dashboard → Edge Functions → Secrets에서 아래 4개 값을 설정합니다 (비밀 값은 이 문서나 GitHub에 쓰지 않습니다).

| 이름 | 값 |
|---|---|
| GEMINI_API_KEY | 발급받은 Gemini 키 |
| GEMINI_MODEL | AI Studio에서 사용 가능한 모델 ID (예: gemini-2.5-flash, 현재 제공 여부 및 무료 한도 확인) |
| OWNER_USER_ID | 본인 사용자 UUID |
| ALLOWED_ORIGIN | https://YOUR_GITHUB_USERNAME.github.io |

Origin에는 저장소 경로나 끝 슬래시를 포함하지 않습니다. 모델명에는 `models/` 접두사를 넣지 마세요. 실제 배포할 모델이 JSON structured output을 지원하는지 확인하세요.

```bash
npx supabase functions deploy correct-diary
```

JWT 검증은 켠 상태로 유지합니다. 함수가 추가로 실제 사용자 토큰과 고정 OWNER_USER_ID를 검증합니다. 401 문제를 해결하려고 인증을 무조건 끄지 마세요. Supabase 함수 기본 환경 변수 SUPABASE_URL/SUPABASE_ANON_KEY가 있는지 확인하세요.

## 4. GitHub Pages (CLI 업로드 대안)
1. GitHub에서 `ai-english-diary`라는 새 공개 저장소를 만듭니다. GitHub Free에서 Pages를 쓰기 위한 선택입니다. 소스는 공개되지만 DB는 RLS로 보호됩니다. API 키, 계정 비밀번호, 일기, 백업은 커밋하지 마세요.
2. 압축을 해제하고 해당 폴더로 이동합니다. 위 설정을 적용한 뒤 다음 명령을 실행합니다.

```bash
git init
git add .
git diff --cached --stat
git commit -m "Initial private diary app"
git branch -M main
git remote add origin https://github.com/YOUR_GITHUB_USERNAME/ai-english-diary.git
git push -u origin main
```

3. 저장소 Settings → Pages → Build and deployment → Deploy from a branch → main → /docs → Save.
4. https://YOUR_GITHUB_USERNAME.github.io/ai-english-diary/ 에 접속합니다.
5. 본인 이메일과 비밀번호로 로그인합니다. 메모와 영어 일기를 작성 → AI 교정 → 일기 저장. 다른 기기에서 같은 날짜를 선택하면 저장된 결과가 표시됩니다.

## 5. 테스트
- `npm test`: 날짜, 교정 JSON 검증, 단어 diff 테스트.
- `node --check docs/app.js`: 브라우저 JS 문법 검사.
- 배포 후 로그인 실패/성공, 새 날짜 저장, 새로고침, 다른 기기 조회, 교정 결과·IPA·TTS, 다른 기기에서 수정한 후 충돌 경고, 삭제, JSON 내보내기를 확인합니다.
- 로그인하지 않은 요청은 DB 조회 및 AI 함수에서 차단되어야 합니다. 다른 사용자 계정을 만들었다면 본인 UID 외의 조회/삽입 및 AI 교정 요청도 거부되는지 확인합니다. 테스트 계정은 삭제하세요.
- 429는 AI 한도 초과 가능성이 있습니다. 401/403은 인증/UID/Origin 확인, 502는 모델 또는 공급자 오류를 확인합니다.
- 메모 옵션을 끄면 한국어 메모가 AI 요청 본문에 없는지 확인하세요.

## 6. 저장/보안 정책
- 날짜별 1개 일기, 선택 날짜 수동 저장, 과거 날짜 변경/삭제 가능. 날짜는 접속 기기의 현지 날짜입니다.
- DB가 원본이며 기기 간 자동 실시간 반영은 하지 않습니다. 다시 불러오기 또는 날짜 선택으로 동기화됩니다. 동시 수정은 updated_at 기반으로 저장 충돌을 검출합니다.
- 전체 백업은 다운로드만 지원합니다. 복원 기능은 포함하지 않았습니다. 백업 JSON은 민감정보이므로 보호하세요.
- GitHub Pages 주소 및 로그인 화면 자체는 공개입니다. RLS와 함수의 고정 UID를 사용해 내용 및 AI 호출을 개인 계정으로 제한합니다. Supabase 관리자에게는 데이터가 보일 수 있고 종단간 암호화는 적용하지 않았습니다.
- 로그인 세션은 브라우저에 저장됩니다. 공용 PC에서는 로그아웃하고 브라우저 데이터를 지우세요. 무료 Supabase 프로젝트의 휴면 및 사용량 제한을 확인하세요.
- TTS는 브라우저/OS 음성에 의존하며 로컬 음성을 우선 선택합니다. 일부 음성은 외부 서비스로 전송될 수 있습니다. AI IPA/문법 설명은 오류가 있을 수 있습니다.
- "한국어 메모도 참고" 옵션은 기본으로 켜져 있으며(선택은 브라우저에 기억), 켜져 있을 때만 한국어 메모가 AI로 전송됩니다. 영어 일기에 섞인 한국어도 메모를 참고해 영어로 바꿔 교정합니다.

## 파일 구성
```
docs/                GitHub Pages 공개 배포 파일
  index.html         로그인 및 일기 화면 (지난 일기 월별 달력)
  study.html/js      문법·단어 모음 페이지 (HTML/CSV 다운로드, 인쇄)
  notes.html/js      메모장(비고)
  nav.js             왼쪽 색깔 탭
  style.css          반응형 스타일
  config.js          공개 URL/키 설정
  app.js             인증/저장/교정/음성/UI
  logic.js           날짜, 교정 검증, 단어 diff
  .nojekyll          정적 파일 배포
supabase/
  setup.sql          DB 설정 전체 (일기장·메모장·외웠어요 체크, RLS). 이 파일 하나만 실행
  config.toml        함수 설정
  functions/correct-diary/index.ts  인증된 AI 중계
 tests/              단위 테스트
```

공식 문서:
- https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site
- https://supabase.com/docs/guides/database/postgres/row-level-security
- https://supabase.com/docs/guides/functions/deploy
- https://supabase.com/docs/guides/functions/auth
- https://ai.google.dev/gemini-api/docs/pricing
- https://ai.google.dev/gemini-api/docs/structured-output


## 디자인 업데이트
종이 일기장 스타일: 미색 배경, 줄 노트 입력창, 빨간 밑줄 및 아래쪽 교정 표현, 전체 교정문과 문법 설명. 기존 설정 및 데이터베이스 변경 없이 docs/index.html, docs/style.css, docs/app.js만 교체해도 됩니다.

## 업데이트 (2026-12)
1. **메모 중심 첨삭**: 한국어 메모가 본문이고 영어 일기는 초안입니다. 메모 한 문장이 첨삭 한 칸이 되고(영어 문장이 여러 개면 묶음), 교정문은 메모의 뜻·순서·뉘앙스를 그대로 영어로 옮깁니다. 메모에 없는 내용은 덧붙이지 않고, 영어에서 빠진 메모 내용은 추가합니다. 문장 카드 제목에는 메모 문장이 그대로 표시되고, '메모 뜻대로' 표시로 뜻을 바로잡은 곳을 보여 줍니다. '더 원어민스럽게, 이렇게도 말해요'는 같은 뜻의 더 원어민다운 표현입니다. 모든 문장은 ①메모의 뜻 ②영어 일기에서 하려던 표현(인사·관용구·감탄·질문 등)과 말투 ③상황(직접 만남/전화·문자, 관계, 일기체)을 함께 보고, 그 상황에서 원어민이 실제로 쓰는 표현으로 고칩니다(예: 전화로 연락한 이야기에 Long time no see → It's been a while).
2. **한국어 섞인 일기**: 영어 일기에 모르는 부분을 한국어로 적어도 메모를 참고해 영어로 바꾸고, 첨삭표에 '한국어 → 영어' 이유를 보여 줍니다.
3. **지난 일기 달력**: 월별 달력에서 일기를 쓴 날이 표시되며, 날짜를 누르면 해당 일기를 열거나 새로 씁니다. 아래의 월 버튼(예: 11월 · 3편)으로 이동할 수 있습니다.
4. **문법·단어 모음 페이지 (study.html)**: 저장된 모든 일기의 핵심 문법과 단어를 중복 없이 모으고, 기간·검색·정렬을 지원합니다. 정리본 HTML 다운로드, 단어장 CSV(엑셀/Anki), 인쇄/PDF 저장이 가능합니다.

**반영 방법**: `docs/` 폴더 전체(신규 study.html, study.js, .nojekyll 포함)를 GitHub에 업로드하고, Supabase의 correct-diary 함수에 새 `index.ts`를 다시 배포하세요. DB 스키마는 변경되지 않았습니다.

### 모음 페이지 정리 기능 (항목이 많아질 때)
- **탭**: 핵심 문법 / 단어를 탭으로 나눠 한 번에 하나만 표시합니다.
- **월별 묶기**: 처음 등장한 달 기준으로 묶어 보여 줍니다(끄기 가능).
- **접이식 문법 카드**: 한 줄에 패턴·뜻·등장 횟수만 보이고, 누르면 설명과 예문이 펼쳐집니다. 예문은 3개까지 보이고 나머지는 "더 보기"로 엽니다.
- **30개씩 표시**: 아래 "더 보기"로 이어서 봅니다. 검색·기간·정렬·보기 조건을 바꾸면 처음부터 다시 표시합니다.
- **외웠어요 체크**: 외운 문법·단어를 표시하고 "외울 것만 / 외운 것만"으로 거를 수 있습니다. 체크 기록은 이 브라우저에만 저장되므로, 기기마다 따로 표시됩니다.
- **내려받기**: 정리본 HTML은 월별 목차로 구성되며, 현재 기간·검색 조건이 적용되고, 누를 때 전체 / 외울 것만 / 외운 것만을 고릅니다.

## 왼쪽 탭 · 메모장 (2026-12 추가)
- 모든 페이지 왼쪽에 색깔 탭(01 일기장 · 02 문법·단어 · 03 메모장)이 붙습니다. 화면이 좁으면 위쪽 탭으로 바뀝니다. 탭 목록과 색은 `docs/nav.js`의 `TABS`에서 바꿉니다.
- **메모장(notes.html)**: 일기와 별개로 적어 두는 비고 메모입니다. 고정(📌)·수정·삭제·검색이 가능하고 클라우드에 저장되어 다른 기기에서도 보입니다.
  - 테이블은 `supabase/setup.sql`에 들어 있습니다.
  - 메모는 "전체 JSON 백업"에는 포함되지 않습니다.

## 첨삭 스타일을 바꾸고 싶을 때
| 바꾸고 싶은 것 | 고칠 파일 / 위치 | 재배포 |
|---|---|---|
| 얼마나 고칠지, 어떤 영어로 고칠지 (현재: 원어민이 일기에 쓸 법한 자연스러운 영어) | `supabase/functions/correct-diary/index.ts` → `STYLE_RULES` | 함수 재배포 |
| 한국어 메모를 얼마나 반영할지 | 같은 파일 → `MEMO_RULES` | 함수 재배포 |
| 일기 속 한국어 처리 방식 | 같은 파일 → `KOREAN_IN_DIARY_RULES` | 함수 재배포 |
| 첨삭 이유·문법 설명·단어 설명 말투와 방식 | 같은 파일 → `EXPLANATION_RULES` | 함수 재배포 |
| 문법 포인트·단어 최대 개수 | 같은 파일 → `MAX_GRAMMAR`, `MAX_VOCAB` | 함수 재배포 |
| 사용하는 AI 모델 | Supabase Secrets → `GEMINI_MODEL` | 재배포 불필요 |
| 결과 화면 제목·배치 | `docs/index.html`(섹션 제목), `docs/app.js`의 `render()`·`renderStudy()` | GitHub 업로드 |

- 규칙은 영어로 되어 있지만 한국어로 한 줄 추가해도 됩니다. 예: `STYLE_RULES` 끝에 `` 비즈니스 이메일처럼 정중한 표현은 피하고 친구에게 말하듯 자연스럽게 고쳐 주세요. `` 추가.
- `FORMAT_RULES`와 `responseSchema`, `validate()`는 앱이 결과를 읽는 형식이라 바꾸면 "Invalid AI result" 오류가 날 수 있습니다. 새 항목(예: 예문 추가)을 받고 싶다면 이 셋과 `docs/app.js` 화면 코드를 함께 바꿔야 합니다.
- 함수 코드를 바꾼 뒤에는 Supabase Dashboard → Edge Functions → correct-diary 편집기에 전체를 붙여넣고 Deploy 하거나 `npx supabase functions deploy correct-diary`를 실행하세요. 이미 저장된 일기는 다시 "AI 영어 교정"을 눌러야 새 스타일이 적용됩니다.

## 넓은 화면 레이아웃 (2026-12)
- 종이 폭을 최대 1240px로 넓혔습니다. 일기장 페이지는 달력이 쓰기 칸 오른쪽에 붙고, 결과는 두 칸씩 나란히 보입니다(전체 첨삭 | 교정된 일기, 문장별 첨삭 카드 2열, 핵심 문법 | 단어).
- 폭을 바꾸려면 `docs/style.css` 맨 아래 "Wide paper" 구역의 `1240px` 숫자를, 달력 칸 폭은 `.diary-top`의 `300px`를 고칩니다.

## 원어민 수준 첨삭 · 결과 탭 (2026-12)
- 문법 오류뿐 아니라 "문법은 맞지만 원어민은 그렇게 말하지 않는" 표현도 고칩니다. 문장별 첨삭 표에 **문법 오류 / 더 자연스럽게** 구분이 표시되고, 문장마다 **"원어민은 이렇게도 말해요"** 대체 표현이 나옵니다(듣기 가능).
- 결과는 **1 전체 첨삭 · 2 문장별 첨삭 · 3 핵심 문법 · 4 오늘의 단어** 탭으로 나뉩니다. 마지막으로 본 탭을 기억하고, 새로 교정하면 1번 탭으로 돌아갑니다. 인쇄하면 네 탭이 모두 출력됩니다.
- 함수(`index.ts`)를 다시 배포해야 적용되며, 이전에 저장된 일기는 다시 교정해야 구분 배지와 대체 표현이 생깁니다.
- 배포가 됐는지 확인: Supabase → Edge Functions → correct-diary → Code에 `STYLE_RULES`라는 글자가 보이면 새 버전입니다. 새로 교정했는데도 "원어민은 이렇게도 말해요"가 안 나오면 아직 옛 버전이 배포된 상태입니다.

## 문장별 핵심 문법 (2026-12)
- **2 문장별 첨삭** 탭의 각 문장 카드에, 첨삭 표 아래로 그 문장의 **핵심 문법** 상자가 붙습니다(문장당 최대 2개). 패턴(예: `used to + 동사원형`) · 뜻 · 쓰임 설명 · 예문(듣기 가능) · 예문 해석이 함께 나옵니다. 철자·대소문자처럼 사소한 수정만 있는 문장에는 나오지 않습니다.
- **3 핵심 문법** 탭과 문법·단어 모음 페이지는 그대로입니다.
- 함수(`index.ts`)를 다시 배포하고 `docs/app.js`, `docs/style.css`를 업로드해야 적용됩니다. 이전에 저장된 일기는 다시 "AI 영어 교정"을 눌러야 상자가 생깁니다.
- 문장당 개수는 `index.ts`의 `MAX_SENTENCE_GRAMMAR`에서 바꿉니다.


## 외웠어요 체크 동기화 · 내려받기
- `supabase/setup.sql`을 실행해 두면 그 뒤로는 노트북·컴퓨터·핸드폰 어디서 체크해도 똑같이 보입니다. 각 브라우저에 남아 있던 예전 체크는 그 브라우저로 처음 열 때 자동으로 올라갑니다.
- 문법·단어 페이지의 내려받기는 누를 때마다 전체 / 외울 것만 / 외운 것만을 고릅니다.
- 메모장도 ⬇ 내려받기로 txt / csv / 인쇄용 html을 받을 수 있습니다.

## 첨삭 규칙 보강 (2026-12-10)
- **이름·숫자·고유명사는 오류로 잡지 않음**: 이름, 이니셜/X 같은 대명칭, 숫자, 날짜·시간, 학원·장소·브랜드 이름은 쓴 그대로 둡니다. 메모의 "전 남친"과 일기의 "X"처럼 이름만 다른 것은 차이로 보지 않습니다. (`index.ts` → `NAMES_AND_NUMBERS_RULES`)
- **한국어 메모 기준**: 뜻과 흐름(사건 순서·연결)은 한국어 메모로 정합니다. 영어 일기는 메모 문장이 정말 애매할 때(오타, 주어 빠짐, 두 뜻으로 읽힘)만 해석에 참고하고, 영어에만 있는 뉘앙스(예: running out of time = 시간이 부족함)는 메모 뜻대로 고칩니다. (`MEMO_RULES`)
- **문법 오류 / 더 자연스럽게를 하나씩**: 작은 오류(전치사·시제·관사 등)도 따로 한 줄씩, '더 자연스럽게'는 "원어민은 보통 ~라고 말함"으로 이유를 답니다. (`EXPLANATION_RULES`)
- **메모와 다르게 쓴 표현은 쓰임새까지 설명**: "메모 뜻대로" 첨삭 이유에 "작성자 표현은 ~할 때 쓰는 표현. 메모처럼 '~'는 ~로 씀" 형식으로 나옵니다.
- 반영: correct-diary 함수 재배포 + `docs/app.js` GitHub 업로드. DB(SQL) 변경 없음.

## 자동 재시도 · 예비 모델 (2026-12-10)
- Gemini가 503(서버 바쁨)·500·시간 초과를 내면 기다리지 않고 바로 다음 무료 모델로 넘어갑니다(바쁜 상태는 보통 오래 가기 때문). 결과 형식이 깨지면(INVALID_AI_RESULT) 같은 모델로 한 번 더 시도한 뒤 다음 모델로 넘어갑니다.
- 모두 실패하면 화면에 시도한 모델 목록이 함께 표시됩니다. 4개 모두 바쁘면 "무료 AI 모델이 모두 바빠요"라고 나옵니다.
- 429(그 모델 무료 한도 초과)·404(없는 모델)·400이면 바로 다음 모델로, 401/403(API 키 문제)이면 바로 멈춥니다.
- 순서: `GEMINI_MODEL` → `gemini-3.1-flash-lite` → `gemini-2.5-flash` → `gemini-3.5-flash` (모두 무료 티어 모델). 503은 바로 돌아오므로 넘어가는 데 보통 몇 초면 됩니다.
- 예비 모델을 바꾸려면 Supabase Secrets에 `GEMINI_FALLBACK_MODELS`를 쉼표로 넣습니다(예: `gemini-2.5-flash,gemini-2.5-flash-lite`). 비워 두면(값 없이 등록) 예비 모델을 쓰지 않습니다. 등록하지 않으면 코드의 기본값을 씁니다.
- 로그: `GEMINI_TRY_FAILED`(시도 실패, 자동으로 다시 시도함), `USED_FALLBACK_MODEL`(예비 모델로 성공).
