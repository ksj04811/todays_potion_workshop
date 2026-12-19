# 오늘의 포션공방

휴대폰과 데스크톱 브라우저에서 하루의 기록을 재료로 포션을 만들어 보관하는 웹사이트입니다. 현재 웹앱은 여러 기록 항목을 담는 시제품입니다. 화면의 그림과 공방 분위기는 구매한 **Candlelit Grimoire**를 기준으로 만들었습니다. 자세한 에셋 활용 원칙은 [CANDLELIT_PLAN.md](CANDLELIT_PLAN.md)에 있습니다.

## 현재 구현된 웹앱

새 구현은 `web/`에 있습니다. 공개 저장소의 루트 `index.html`, `styles.css`, `app.js`, `colors.js`는 이전 정적 데모이며 새 앱의 디자인 기준이 아닙니다. 기존 GitHub Pages가 새 배포 전까지 유지되도록 남겨 두었습니다.

- 첫 방문에는 가게 외관에서 이름과 네 가지 테마를 정하고, 등록 후에는 공방 내부 메인 화면으로 이동합니다. 개발 체험 모드의 설정은 해당 브라우저에, Google 로그인 모드의 설정은 계정 정보에 저장됩니다.
- 공방 메인은 Figma의 1440×900 화면을 기준으로 왼쪽 물약장과 작업대 위 일기 쓰기를 보여 줍니다. 물약장에서도 공방으로 바로 돌아올 수 있습니다. 공방의 커서 빛은 지원 브라우저에서 Figma 셰이더로 표시하며, 지원하지 않는 브라우저에서는 기본 화면을 표시합니다.
- Candlelit의 밤 공방, 기록 항목마다 좌우 두 쪽을 쓰고 다음 기록을 펼치는 노트, 가마솥, 양피지 달력이 들어간 물약장 화면.
- 포션 노트에서 파일을 드래그앤드롭하거나 직접 첨부하고, 글만 적을 수도 있습니다. 기록마다 날짜·시간·이야기·감정·강도·날씨·함께한 사람을 입력합니다. 감정은 11개 축 중 하나를 고르고 연속 슬라이더로 강도를 정하며, 축별 4단계 명칭을 표시합니다. 현재 페이지와 전체 페이지 수를 표시하고, 첫 페이지의 이전 버튼은 숨기며 마지막 페이지에서만 `페이지 추가` 버튼을 보여 줍니다. 페이지는 애니메이션 없이 전환됩니다.
- 재료 화면은 Candlelit의 종이 패널과 재료 그림 16종을 사용합니다. [재료 조건 문서](https://docs.google.com/document/d/131AJ7KjfCI1nrXJidQpF-mWrIzCV6Ir6Hk3eigdKPjs/edit)의 조건을 일기 전체와 이전 기록에 적용해, 충족한 재료를 문서 표 순서대로 최대 8개 보여 줍니다. 한 조건당 재료는 하나씩 생기며, 맞는 조건이 없으면 노트로 돌아가 기록을 더할 수 있습니다. 카드 아래에는 문서의 `등록 조건 (문학 ver.)`을 표시합니다. 다음 화면에서는 재료 이미지를 가마솥 수면으로 드래그해 하나씩 넣습니다. 수면에 닿으면 물 색이 밝아지고, 잘못 놓으면 재료가 제자리로 돌아옵니다. 넣은 카드는 1.5초에 걸쳐 사라집니다. 재료가 하나만 남아도 카드가 왼쪽에 놓이며, 세 개 이상일 때는 좌우 화살표로 목록을 넘깁니다. 모두 넣으면 끓이기 버튼이 나타납니다. 키보드에서는 재료 이미지에 초점을 맞추고 Enter나 Space로 넣을 수 있습니다.
- 감정 축 11개에는 강도별 4단계 색을 지정했습니다. 기록에서 강도가 가장 높은 서로 다른 감정 최대 세 가지를 골라 강한 순서대로 배치합니다. 재료를 넣는 동안 가마솥 물은 중성색을 유지하며, 모두 넣고 끓이기 화면에서 점선 소용돌이를 저을 때 첫 번째 색부터 차례로 수면에 드러납니다. 손을 떼거나 가마솥 밖으로 나가도 젓기 진행 위치가 남고 키보드 오른쪽·위쪽 화살표로도 진행할 수 있습니다. 포션 완성 버튼을 누르면 재료 투입 때의 황금빛이 가마솥에서 화면 전체로 퍼진 뒤 완성 화면이 나타납니다.
- 이름·효과 초안 수정, 비공개 보관, 물약장 달력에서 월·날짜별 포션 찾기와 기록 다시 읽기·삭제. 물약장은 Figma의 배경·프레임·양피지·복귀 버튼에 맞춰 배치했고, 날짜 호버와 기록일의 은색 별, 즐겨찾기 기록일의 금색 별을 표시합니다. 양피지는 프레임 안쪽 여백에 맞추고 날짜 숫자는 피그마의 칸 좌표에 맞췄습니다. 월 이동 버튼은 양피지의 월 숫자 양옆에 있습니다. 기록 상세에서 즐겨찾기를 바꿀 수 있습니다. 달력 동작은 `web/potion-cabinet.js`, 화면 배치는 `web/cabinet-figma.css`에 있습니다.
- Google 로그인과 기기 간 동기화를 위한 Supabase Auth·Database·비공개 Storage 코드
- 포션 이름과 효과의 초안은 브라우저에서 만듭니다. 현재 노트 화면은 Gemini API를 호출하지 않습니다.

로그인·동기화는 Supabase 프로젝트와 API 키를 설정해야 실제 작동합니다. 설정이 없는 개발 서버에서는 IndexedDB를 사용하는 **로컬 체험 모드**로 작동하며, 기록은 그 브라우저에만 남습니다. 설정이 없는 배포 빌드는 공개 사용자 기록을 받지 않습니다.

## 전체 기획과 이후 기능

전체 기획의 기록은 사진, 음성, 음악 파일·링크, 임베드된 지도에서 고른 위치, 동영상 링크, 매체 없는 글을 여러 항목으로 추가하는 방식입니다. 각 항목마다 이야기, 시간, 기분·날씨, 함께한 사람을 기록합니다. 재료는 사용자가 직접 고르지 않고 일기 전체의 등록 조건으로 결정합니다. 현재 노트 화면에 없는 링크·지도 위치 입력에 해당하는 조건은 해당 입력 기능이 구현된 뒤 실제 화면에서 충족될 수 있습니다. 재료별 상세 가공 방식은 후속 설계가 필요하며, 현재는 가마솥에 넣기 동작으로 표시합니다.

현재 노트 화면에는 링크·위치 입력, 항목 순서 변경, 항목 삭제 기능이 없습니다. 이전 기록으로 돌아가 내용을 수정할 수 있습니다. 여러 병 형태와 테마의 화면 전체 적용·변경 기능도 아직 없습니다. 우편함은 사용자 요청에 따라 구현하지 않았습니다. 화면별 차이와 작업 목록은 [초기기획_수정사항.md](초기기획_수정사항.md)에 있습니다.

## 로컬 실행과 확인

Node.js와 구매한 `assets/Candlelit-Grimoire-Apothecary-UI-Kit.zip`, 양피지 원본 `assets/assets/parchment.webp`, 그리고 비공개 Figma 내보내기 파일인 `assets/candlelit-source/potion-hero/`와 `assets/candlelit-source/figma-home/`의 SVG 14개가 필요합니다. 가마솥 수면의 단순 타원 마스크는 `assets/candlelit-source/figma-brew/cauldron-liquid.svg`에 있습니다. 원본 ZIP·다른 Figma 파생 에셋·변환 이미지는 공개 저장소에 포함하지 않습니다.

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

`smoke`는 이전 전체 흐름을 검사하던 스크립트로, 최신 노트·재료 화면에 맞춘 보정이 필요합니다. `node scripts/check-figma-home.mjs`는 1440×900 데스크톱 화면에서 Figma 배치와 탐색을 확인합니다.
`node scripts/check-figma-ingredients.mjs`는 등록 조건으로 생긴 5개 카드의 3·2 배치, 문학 버전 설명, 모바일 텍스트 수용을 확인합니다. `tests/ingredient-rules.test.js`는 16개 조건의 경계값과 최대 8개 제한을 검사합니다.
`node scripts/check-figma-cauldron.mjs`는 새 가마솥 재료 화면의 데스크톱·모바일 배치, 재료 목록 이동, 잘못 놓았을 때 복귀, 수면 투입, 빈 패널 크기와 끓이기 전환을 확인합니다.
`node scripts/check-figma-cabinet.mjs`는 로컬 개발 서버에서 1440×900 화면 배치, 390px 모바일 표시, 날짜 호버, 은색·금색 별, 즐겨찾기 저장과 달 이동을 확인합니다. 기본 주소는 `http://127.0.0.1:5173`이며 `CABINET_CHECK_URL`로 바꿀 수 있습니다.
물약장 즐겨찾기를 Google 로그인 모드에서 사용하려면 `supabase/migrations/202612190002_cabinet_favorites.sql`을 적용해야 합니다.

## 공개 서비스 설정

1. Supabase 프로젝트를 만들고 `supabase/migrations/202612110001_initial.sql`, `supabase/migrations/202612120002_record_items.sql`, `supabase/migrations/202612190001_figma_journal.sql`, `supabase/migrations/202612190002_cabinet_favorites.sql`을 순서대로 SQL Editor에서 실행합니다. 또는 Supabase CLI로 프로젝트를 연결한 뒤 `npx supabase db push`를 실행합니다. 이후 스키마는 사진 없는 기록과 항목별 첨부, 확장된 감정 축, 즐겨찾기를 설정합니다.
2. Google Auth Platform에서 웹 OAuth 클라이언트를 만듭니다. 승인된 JavaScript 출처에 실제 사이트 주소를, 승인된 리디렉션 URI에 Supabase Google 제공자 화면에 표시된 콜백 주소를 넣습니다. Supabase의 Google 제공자에 Client ID·Secret을 설정하고, Auth의 Site URL·Redirect URLs에 실제 사이트 주소와 개발 주소를 등록합니다. 첫 공개 시 Google OAuth 동의 화면도 게시 상태로 설정합니다.
3. `.env.example`을 복사해 `.env`에 Supabase 프로젝트 URL과 **publishable** 키를 입력합니다. Secret 키와 Gemini 키는 여기에 넣지 않습니다.
4. Supabase Edge Function 비밀값에 쉼표로 구분한 `APP_ORIGINS`(예: `https://your-site.pages.dev,http://localhost:5173`)를 설정합니다. `npx supabase functions deploy delete-account`를 실행합니다.
5. `npm run build` 후 Cloudflare Pages **Direct Upload** 프로젝트에 `dist/`만 업로드합니다. CLI 예: `npx wrangler pages deploy dist --project-name=YOUR_PROJECT`. 구매 에셋을 넣은 빌드만 정적 호스팅에 배포하고, 원본·변환 에셋·`dist/`를 공개 GitHub에 올리지 않습니다.
6. 실제 사이트에서 Google 로그인, 기록과 사진의 접근 차단, 두 기기 간 동기화, Gemini 성공·실패와 계정 삭제를 확인한 뒤 공개합니다.

Google 로그인으로 시작하므로 현재 버전에는 이메일 가입 확인 메일 발송이 필요하지 않습니다. Google 계정의 이메일 주소는 계정 표시와 인증에 사용됩니다.

## 데이터와 에셋

버튼 시범 적용: Figma `버튼 에셋 · 편집`의 중앙 테두리 없는 바탕을 비공개 `assets/candlelit-source/button-slate/btn-slate-borderless.png`로 내보냈습니다. 공용 `sprite-button borderless-button` 클래스가 이 바탕과 기본·호버·눌림·비활성 상태를 적용합니다. 공방 입장 버튼과 재료 화면의 두 버튼에서 재사용하며, `npm run assets`가 웹용 이미지와 CSS를 생성합니다. 나머지 버튼은 구매 팩의 기존 상태 이미지를 사용합니다.

이름·테마는 Google 로그인 모드에서 계정 정보에, 로컬 체험 모드에서 브라우저에 저장합니다. 사진은 가능한 경우 긴 변 1280px, JPEG 1MB 정도로 줄여 비공개 Storage에 저장하고, 변환할 수 없는 경우 원본을 첨부합니다. 다른 파일 종류도 비공개 Storage에 보관합니다. 첨부 파일의 형식이나 크기에 앱 자체 제한은 없지만 브라우저 저장 용량과 서버 전체 업로드 한도는 적용될 수 있습니다. 날짜·시간·감정·강도·날씨·함께한 사람·이야기·재료·포션 문구·즐겨찾기 상태는 사용자별 데이터베이스 행에 저장합니다. 계정 화면에서 전체 기록을 삭제할 수 있습니다. [데이터 안내](web/privacy.html)에서 저장 내용을 보여 줍니다. 현재 화면은 AI 요청을 보내지 않습니다.

Candlelit 원본 ZIP의 `LICENSE.txt`는 구매자가 자신의 앱에 포함해 배포하고 그림을 수정할 수 있도록 허용하지만, 원본이나 파생 그림을 독립 에셋·팩·템플릿 또는 공개 저장소에 올리는 것은 금지합니다. `scripts/build-assets.mjs`는 사용 장면에 필요한 이미지만 줄여서 `web/public/candlelit/`에 생성하며, 이 폴더와 구매 ZIP, 압축 해제한 원본 폴더는 `.gitignore`에 있습니다. 에셋 출처: **Candlelit Grimoire Witch Apothecary & Potion Craft UI Kit**, © 2026 판매자. 서체는 시스템 한글 글꼴을 사용합니다.
