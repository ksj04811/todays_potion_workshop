# 오늘의 포션공방

데스크톱 화면에서 하루의 기록을 재료로 포션을 만들어 보관하는 웹사이트입니다. 현재 웹앱은 여러 기록 항목을 담는 시제품입니다. 화면의 그림과 공방 분위기는 구매한 **Candlelit Grimoire**를 기준으로 만들었습니다. 자세한 에셋 활용 원칙은 [CANDLELIT_PLAN.md](CANDLELIT_PLAN.md)에 있습니다.

## 현재 구현된 웹앱

새 구현은 `web/`에 있습니다. 공개 저장소의 루트 `index.html`, `styles.css`, `app.js`, `colors.js`는 이전 정적 데모이며 새 앱의 디자인 기준이 아닙니다. 기존 GitHub Pages가 새 배포 전까지 유지되도록 남겨 두었습니다.

- 첫 방문에는 가게 외관에서 이름과 네 가지 테마를 정하고, 등록 후에는 공방 내부 메인 화면으로 이동합니다. 개발 체험 모드의 설정은 해당 브라우저에, Google 로그인 모드의 설정은 계정 정보에 저장됩니다.
- 공방 메인은 Figma의 1440×900 화면을 기준으로 왼쪽 물약장과 작업대 위 일기 쓰기를 보여 줍니다. 물약장에서도 공방으로 바로 돌아올 수 있습니다. 공방의 커서 빛은 지원 브라우저에서 Figma 셰이더로 표시하며, 지원하지 않는 브라우저에서는 기본 화면을 표시합니다.
- Candlelit의 밤 공방, 기록 항목마다 좌우 두 쪽을 쓰고 다음 기록을 펼치는 노트, 가마솥, 양피지 달력이 들어간 물약장 화면.
- 사진 또는 글만으로 시작하고 사진·동영상 링크·음성/음악 파일 또는 링크·위치 좌표·글을 순서대로 최대 8항목까지 추가합니다. 항목마다 날짜·시간·이야기·기분·날씨·함께한 사람을 기록하며, 사진에서 대표색을 추출합니다. 위치는 다시 읽을 때 지도에 표시합니다.
- 사진·동영상은 꽃, 음성·음악은 열매, 위치는 잎, 글만 있는 항목은 올빼미 깃털로 자동 연결됩니다. 같은 종류의 항목도 각각 따로 가공하며 버튼과 터치로 진행할 수 있습니다. 가공 표현은 아직 매체별로 세밀하게 구분되지 않은 시제품입니다.
- 원형 젓기와 소리·상태 변화, 사진 색을 반영한 가마솥 액체와 포션 병. `potion_hero`는 Figma에서 다듬은 액체 외곽 마스크·중성 유리층·반사광을 같은 좌표계로 겹쳐 색을 바꿉니다.
- 이름·효과 초안 수정, 비공개 보관, 물약장 달력에서 월·날짜별 포션 찾기와 기록 다시 읽기·삭제. 달력은 별도 `web/potion-cabinet.js`와 `web/potion-cabinet.css`로 묶었습니다.
- Google 로그인과 기기 간 동기화를 위한 Supabase Auth·Database·비공개 Storage 코드
- **사용자가 선택한 경우에만** Gemini API로 문구 초안 생성. 사진과 일기 원문은 보내지 않고 색·감정·재료·가공 요약만 전송합니다. 호출이 실패하면 편집 가능한 기본 문구를 사용합니다.

로그인·동기화·AI 호출은 Supabase 프로젝트와 API 키를 설정해야 실제 작동합니다. 설정이 없는 개발 서버에서는 IndexedDB를 사용하는 **로컬 체험 모드**로 작동하며, 기록은 그 브라우저에만 남습니다. 설정이 없는 배포 빌드는 공개 사용자 기록을 받지 않습니다.

## 전체 기획과 이후 기능

전체 기획의 기록은 사진, 음성, 음악 파일·링크, 임베드된 지도에서 고른 위치, 동영상 링크, 매체 없는 글을 여러 항목으로 추가하는 방식입니다. 각 항목마다 이야기, 시간, 기분·날씨, 함께한 사람을 기록합니다. 항목을 추가하면 사진·동영상은 꽃, 음성·음악은 열매, 위치는 잎·풀, 글만 있는 항목은 올빼미 깃털이 자동으로 가공 대기 목록에 생깁니다. 식물 재료를 별도로 선택하지 않습니다. 매체별 상세 가공 방식은 후속 설계가 필요합니다.

현재 구현에서는 위치를 지도에서 검색해 고르거나 기록 항목의 순서를 바꿀 수 없습니다. 이전 기록으로 돌아가 내용을 수정하거나 항목을 삭제할 수 있습니다. 동영상·음악 링크는 외부 페이지로 열립니다. 여러 병 형태와 테마의 화면 전체 적용·변경 기능도 아직 없습니다. 화면별 차이와 작업 목록은 [초기기획_수정사항.md](초기기획_수정사항.md)에 있습니다.

## 로컬 실행과 확인

Node.js와 구매한 `assets/Candlelit-Grimoire-Apothecary-UI-Kit.zip`, 그리고 비공개 Figma 내보내기 파일인 `assets/candlelit-source/potion-hero/`와 `assets/candlelit-source/figma-mockup/cabinet-parchment.png`와 `assets/candlelit-source/figma-home/`의 SVG 14개가 필요합니다. 원본 ZIP·Figma 파생 에셋·변환 이미지는 공개 저장소에 포함하지 않습니다.

```powershell
npm ci
npm run dev
```

브라우저에서 `http://localhost:5173`을 엽니다. 첫 `assets` 실행은 구매 ZIP에서 필요한 그림만 WebP로 변환합니다. 이후 원본과 변환 코드가 바뀌지 않았다면 생성된 이미지를 재사용합니다.

```powershell
npm test
npm run smoke
npm run build
```

`smoke`는 Windows Edge를 기본으로 사용하며 `BROWSER_PATH`로 다른 Chromium 실행 파일을 지정할 수 있습니다. 최초 등록·메인 버튼 그림·물약장 복귀·여러 매체의 재료 자동 생성·제조·저장·새로고침·재열람·글만 있는 기록·삭제를 검사합니다. `node scripts/check-figma-home.mjs`는 1440×900 데스크톱 화면에서 Figma 배치와 탐색을 확인합니다.

## 공개 서비스 설정

1. Supabase 프로젝트를 만들고 `supabase/migrations/202612110001_initial.sql`, `supabase/migrations/202612120002_record_items.sql`을 순서대로 SQL Editor에서 실행합니다. 또는 Supabase CLI로 프로젝트를 연결한 뒤 `npx supabase db push`를 실행합니다. 두 번째 스키마는 사진 없는 기록과 항목별 첨부 저장을 설정합니다.
2. Google Auth Platform에서 웹 OAuth 클라이언트를 만듭니다. 승인된 JavaScript 출처에 실제 사이트 주소를, 승인된 리디렉션 URI에 Supabase Google 제공자 화면에 표시된 콜백 주소를 넣습니다. Supabase의 Google 제공자에 Client ID·Secret을 설정하고, Auth의 Site URL·Redirect URLs에 실제 사이트 주소와 개발 주소를 등록합니다. 첫 공개 시 Google OAuth 동의 화면도 게시 상태로 설정합니다.
3. `.env.example`을 복사해 `.env`에 Supabase 프로젝트 URL과 **publishable** 키를 입력합니다. Secret 키와 Gemini 키는 여기에 넣지 않습니다.
4. Supabase Edge Function 비밀값에 `GEMINI_API_KEY`와 쉼표로 구분한 `APP_ORIGINS`(예: `https://your-site.pages.dev,http://localhost:5173`)를 설정합니다. `npx supabase functions deploy generate-potion-copy`와 `npx supabase functions deploy delete-account`를 실행합니다. AI 요청은 로그인 계정당 24시간 동안 10회로 제한합니다.
5. `npm run build` 후 Cloudflare Pages **Direct Upload** 프로젝트에 `dist/`만 업로드합니다. CLI 예: `npx wrangler pages deploy dist --project-name=YOUR_PROJECT`. 구매 에셋을 넣은 빌드만 정적 호스팅에 배포하고, 원본·변환 에셋·`dist/`를 공개 GitHub에 올리지 않습니다.
6. 실제 사이트에서 Google 로그인, 기록과 사진의 접근 차단, 두 기기 간 동기화, Gemini 성공·실패와 계정 삭제를 확인한 뒤 공개합니다.

Google 로그인으로 시작하므로 현재 버전에는 이메일 가입 확인 메일 발송이 필요하지 않습니다. Google 계정의 이메일 주소는 계정 표시와 인증에 사용됩니다.

## 데이터와 에셋

버튼 시범 적용: Figma `버튼 에셋 · 편집`의 테두리 없는 바탕을 비공개 `assets/candlelit-source/button-slate/btn-slate-borderless.png`로 내보냈습니다. `config/figma-button-states.json`이 `공방 문 열기` 버튼 한 개의 기본·호버·눌림·비활성 표시를 정의하고, `npm run assets`가 이를 웹용 이미지와 CSS로 변환합니다. 나머지 버튼은 구매 팩의 기존 상태 이미지를 사용합니다.

이름·테마는 Google 로그인 모드에서 계정 정보에, 로컬 체험 모드에서 브라우저에 저장합니다. 사진은 브라우저에서 최대 긴 변 1280px, JPEG 1MB로 줄인 뒤 비공개 Storage에 저장합니다. 음성·음악 파일은 최대 10MB까지 별도 비공개 Storage에 보관합니다. 날짜·시간·감정·날씨·함께한 사람·이야기·링크·위치 좌표·재료·색·포션 문구는 사용자별 데이터베이스 행에 저장합니다. 계정 화면에서 전체 기록을 삭제할 수 있습니다. [데이터 안내](web/privacy.html)에서 사용자에게 저장·AI 전송 내용을 보여 줍니다. Gemini 무료 등급의 입력이 Google 제품 개선에 사용될 수 있다는 조건을 표시하고 동의를 기본 해제 상태로 둡니다.

Candlelit 원본 ZIP의 `LICENSE.txt`는 구매자가 자신의 앱에 포함해 배포하고 그림을 수정할 수 있도록 허용하지만, 원본이나 파생 그림을 독립 에셋·팩·템플릿 또는 공개 저장소에 올리는 것은 금지합니다. `scripts/build-assets.mjs`는 사용 장면에 필요한 이미지만 줄여서 `web/public/candlelit/`에 생성하며, 이 폴더와 구매 ZIP, 압축 해제한 원본 폴더는 `.gitignore`에 있습니다. 에셋 출처: **Candlelit Grimoire Witch Apothecary & Potion Craft UI Kit**, © 2026 판매자. 서체는 시스템 한글 글꼴을 사용합니다.
