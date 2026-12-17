# 멮패치핵심 (`maple-patch-core`)

메이플스토리 공식 패치노트(본섭·테섭·사후 수정 공지)를 **4-Tier 커뮤니티 가중치 루브릭**과 **10대 추출·판정 규칙**으로 구조화해, 장문 공지(수만 자)에서 핵심 변화를 10초 안에 스캔할 수 있도록 정리하는 브리핑 웹사이트입니다.

## 프로젝트 성격 & 설계 제약

- **문제 정의**: 메이플스토리 패치노트는 분량이 방대하고 경제/메소 너프·과금 제약·치명적 오류 수정이 단순 이펙트/스토리 안내와 섞여 있어 유저가 영향도를 빠르게 파악하기 어렵습니다.
- **아키텍처**: **정적 사이트(Astro SSG)** + **경량 Edge 텔레메트리(Cloudflare Workers + D1)** + **하이브리드 수집 파이프라인(LLM Pass1·Pass2 + 결정론적 검증·보정)**.
- **알고리즘 설계 제약**:
  - **익명·무로그인 뷰어쉽**: 로그인이나 개인 식별 없이 브라우저 체류/조회 비콘(`/api/focus`)만 D1에 `(patch_id, item_id)` 단위로 누적합니다. 세션당 상한·최소 체류·유휴 차단을 클라이언트와 Worker 양쪽에서 강제합니다.
  - **브라우저 즉시 실행**: 검색과 동적 랭킹은 외부 검색 엔진 없이 정적 JSON 데이터 위에서 클라이언트 순수 함수로 동작합니다(패치당 항목 수 수십 개 규모).
  - **UX 안정성**: 초기 로드 시 랭킹을 반영하되, 사용자가 카드를 탐색·조작하는 중에는 레이아웃 점프가 발생하지 않아야 합니다.
  - **LLM 출력 안전망**: LLM이 초기 분류·요약·`baseScore`를 생성하되, [patchScoring.ts](src/algorithms/patchScoring.ts)와 [validator.ts](src/pipeline/validator.ts)가 결정론적 가드레일로 최종 점수·카테고리·제약 조건을 정규화합니다.

## 주요 특징

- **기본 중요도 + 포커스 체류 랭킹**: 경제·밸런스·치명적 오류 수정을 우선 배치하고, Cloudflare D1(`/api/focus`) 기반 누적 체류 시간·조회수를 반영해 동적 정렬
- **클라이언트 즉시 검색**: 공백·구분자 무시 다중 토큰 AND 매칭, 필드 가중치 랭킹, 한글 초성 부분수열 검색(`ㅂㅁ` → 보우마스터), 메이플 직업·용어 약어 매핑(`보마`, `윈브`, `메포` 등)
- **카테고리 필터 & 5-슬롯 스와이프 모달**: 경제·메소 / 밸런스 / 오류 수정 / 편의성 / 보상 / 캐시·BM / 이벤트 / 코디 / PC방 / 기타 필터링과 터치·드래그·키보드 화살표로 넘기는 상세/전체 요약 모달
- **밸런스 이중 판정**: 단발 퍼뎀×타수 이론 총딜 변화율과 시전/생성 시간 단축·즉발화 등 실전 구조 태그를 분리 표시
- **주의 조건 분리 & BM 총비용 산출**: `메포 불가`, `교환 불가`, `기간제`, `염색 불가` 등 제약 조건을 분리 표기하고, 유료 BM 상품은 누적 보상 풀수령 총비용을 자동 검산 표시
- **사후 수정 공지 Diff & 대상별 영향**: 이전 버전·사후 수정 변경점을 요약 상단과 항목 카드에 표시하고, 단일월드·멀티월드 보돌·스펙 구간·직업별 영향을 정리
- **시스템·다크·화이트 테마 & 업데이트 감지**: OS 테마 연동, 스크롤 진행 게이지, `/version.json` 기반 새 배포 자동 안내

## 핵심 알고리즘 (`src/algorithms/`)

알고리즘 정책과 순수 계산 로직은 모두 `src/algorithms/`에 모여 있으며, LLM 프롬프트·검증기·프론트엔드·Cloudflare Worker가 이 모듈을 단일 출처로 참조합니다.

| 모듈 | 역할 | 핵심 규칙 / 수식 |
| --- | --- | --- |
| [patchScoring.ts](src/algorithms/patchScoring.ts) | 패치 분류·채점 정책 단일 설정 | 12개 카테고리 우선순위(`CATEGORY_PRIORITY_ORDER`), 4-Tier 중요도(`80~95` / `60~79` / `35~59` / `10~34`), 10개 추출 규칙(`EXTRACTION_RULES`), 오류수정 승격(`>= 75`, 확정/문맥 결합 이원화), 경제 너프(`>= 78`, 전 유저 파급 `>= 86`, 이벤트 종료 오탐 제외), 단일 직업 국소 상한(`<= 83`), `archive` 상한(`<= 34`) |
| [viewership.ts](src/algorithms/viewership.ts) | 뷰어쉽 측정·노출 파라미터 | 최소 체류 `3초`, 세션당 상한 `120초`, 유휴 차단 `30초`, 진입 유예 `2초`, 비콘당 최대 `50`항목 / `4096B`, 베이지안 콜드스타트(`K=30`, `M=15`), 상대 인기도(`×6.0`, cap `2.5`), 분량 보정 체류 비율(`×4.5`, cap `1.6`) |
| [ranking.ts](src/algorithms/ranking.ts) | 노출 순위 계산 | `focusScore = conf · (6.0·relPop + 4.5·dwellRatio) ∈ [0, 22.2]` (콜드스타트 감쇠 + 패치 중앙값 대비 상대 인기도 + 글자수 기반 기대 체류 보정)<br>`exposureScore = baseScore + focusScore` (내림차순, 동점 시 `baseScore` 우선) |
| [search.ts](src/algorithms/search.ts) | 클라이언트 검색·랭킹 | 다중 토큰 AND 매칭, 필드 가중치(제목 `100` > 직업·스킬 `60` > 부제 `50` > 요약 `35` > 주의 `30` > 상세 `25` > 영향 `20` > 기타 `10`), 도메인 동의어 사전(`SEARCH_SYNONYMS`), 고정밀 어절 제한 초성 매칭(`CHOSEONG_ALIASES` + 연속/제한 부분수열), 다중 토큰 구문 보너스(제목 `+40`, 요약 `+15`) |
| [revisions.ts](src/algorithms/revisions.ts) | 사후 수정 날짜·매칭 | 수정 괄호 우선 날짜 추출(한글·ISO·점·연도생략·문맥 검증 슬래시 + `HH:mm` 당일 정렬 + 미래 60일 상한), `added`/`modified` 추론, 조사 제거·동의어 확장·카테고리 교차 페널티 기반 Best-match 스코어링 |

## 디렉토리 구조

```text
src/
├─ algorithms/   # 순수 알고리즘·정책 (채점, 뷰어쉽 설정, 랭킹, 검색, 사후 수정 매칭)
├─ pipeline/     # 패치 수집(nexonApi, fetcher) → LLM 분석(prompt, analyzer) → 검증(validator)
├─ hooks/        # React 훅 (useFocusTracker, useMediaQuery, useModalSwipe)
├─ lib/          # 스키마(Zod), 저장소(repository), UI 라벨(labels), 보안/검증 유틸(csp, safeId, verifyLive)
├─ components/   # React UI 컴포넌트 (피드, 카드, 필터, 검색, 스와이프 모달)
├─ pages/        # Astro 정적 페이지 및 /version.json 엔드포인트
├─ scripts/      # Astro 정적 레이아웃용 바닐라 스크립트 (테마, 헤더 메뉴, 스크롤, 토스트, 업데이트 폴러)
└─ worker.ts     # Cloudflare Workers 엔트리 (/api/focus GET·POST, 보안 헤더, 정적 에셋 서빙)
scripts/         # CLI 실행 스크립트 (ingest.ts, verify-live.ts)
data/            # 수집 원문(data/raw/) 및 구조화 패치 JSON(data/patches/)
migrations/      # Cloudflare D1 SQL 마이그레이션
tests/           # Vitest 유닛 테스트
```

## 로컬 개발

```bash
npm install
npm run dev      # Astro 개발 서버 (GET /api/focus 프로덕션 읽기 전용 프록시, POST는 204 차단)
npm run preview  # Cloudflare Workers 로컬 프리뷰 (wrangler dev)
npm test         # Vitest 유닛 테스트
npm run check    # TypeScript / Astro 타입 체크
npm run build    # 정적 빌드 (dist/)
```

### Cloudflare D1 스키마 초기화 / 마이그레이션

```bash
# 로컬 D1 (wrangler dev용)
npx wrangler d1 migrations apply maple-patch-core-db --local
# 프로덕션 D1
npx wrangler d1 migrations apply maple-patch-core-db --remote
```

*(개별 SQL 파일: [0001_create_item_focus.sql](migrations/0001_create_item_focus.sql), [0002_drop_redundant_focus_index.sql](migrations/0002_drop_redundant_focus_index.sql))*

## 새 패치 수집 & LLM 요약

- **본섭(`--server live`)**: `NEXON_OPEN_API_KEY`가 설정되어 있으면 Nexon Open API(`/maplestory/v1/notice-update`)를 우선 사용하고, API 키가 없거나 API 요청에 실패하면 자동으로 공식 홈페이지 HTML 크롤링으로 폴백합니다. (`--crawl`로 크롤링 강제 가능)
- **테섭(`--server test`)**: Nexon Open API 대신 테스트월드 메인에서 최신 클라이언트 버전을 감지하고, 같은 버전으로 나뉘어 올라온 공지(이벤트·컨텐츠·직업 등)를 모아 크롤링합니다. 개별 URL 수집도 계속 지원합니다.
- **Gemini 모델 체인 + 일일 할당량 폴백 (활성, 무료 티어)**: 대형 공지·diff는 `gemini-4-hydrogen → gemini-3.8-flash → gemini-3.6-flash → gemini-3.5-flash-lite`, 소형 공지는 `gemini-3.6-flash → gemini-3.5-flash-lite` 체인으로 진입합니다. `quota_exceeded`(일일 할당량 소진) 시 대기 없이 다음 모델로 넘어가고, `rate_limit_exceeded`/`too_many_requests`(분당 제한)는 지수 백오프 후 같은 모델을 재시도합니다. 2차 보정(Pass2)도 본분석 승자 모델부터 같은 체인으로 수행합니다. (`--model <모델명>`으로 1순위 모델 직접 지정 가능)
- **OpenRouter 호출 로직 (롤백용 보존)**: 기존 OpenRouter 무료 폴백 체인 로직은 삭제하지 않고 보존되어 있으며, 필요 시 `LLM_PROVIDER=openrouter`로 즉시 복귀할 수 있습니다.

```bash
# 본섭 최신 업데이트 자동 수집 (버전·날짜 자동 추출)
npm run ingest -- --latest
# 본섭 특정 공지 ID 또는 URL 지정
npm run ingest -- --notice-id 816
npm run ingest -- --url https://maplestory.nexon.com/news/update/816 --version 1.2.421 --server live
# 테섭 최신 공지 자동 감지 수집
npm run ingest -- --latest --server test
# 테섭 특정 공지 URL 수집 및 본섭-테섭 비교(Diff)
npm run ingest -- --url https://maplestory.nexon.com/Testworld/Update/xxx --version 1.2.422 --server test
npm run ingest -- --url https://maplestory.nexon.com/news/update/816 --version 1.2.421 --server live --prev 1.2.421-test
```

## 도메인 및 검색엔진(SEO) 설정

- **서비스 도메인**: `https://maplepatch.yunyun.page` ([wrangler.jsonc](wrangler.jsonc)의 `custom_domain: true`, `workers_dev: false`)
- **사이트맵**: `https://maplepatch.yunyun.page/sitemap-index.xml` (구글 서치 콘솔·네이버 서치어드바이저에 등록)

## GitHub Actions 자동 배포 및 시크릿 설정

- `main`에 `git push`하면 [.github/workflows/deploy.yml](.github/workflows/deploy.yml)이 `npm test` → `npm run check` → `npm run build` → `npx wrangler deploy`를 실행해 `https://maplepatch.yunyun.page`에 자동 배포합니다.
- 본섭/테섭 수집은 `Sync Live Patch Notes`([.github/workflows/sync-live.yml](.github/workflows/sync-live.yml), `17,47 * * * *`), `Sync Test Patch Notes`([.github/workflows/sync-test.yml](.github/workflows/sync-test.yml), `7,37 * * * *`) 두 워크플로가 정각 혼잡을 피해 실행되며, 공용 로직은 재사용 워크플로([.github/workflows/_sync-patch.yml](.github/workflows/_sync-patch.yml))에 있습니다. 새 패치가 커밋·푸시되면 자동으로 `deploy.yml`까지 이어서 실행됩니다. 두 워크플로는 병렬로 돌되, 인덱스는 패치 파일 스캔으로 재생성하고 푸시는 rebase 재시도로 경합을 해소합니다.
- **GitHub 저장소 Secrets 설정**:
  - 배포용: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`
  - 수집/분석용: `GEMINI_API_KEY`, `NEXON_OPEN_API_KEY` *(미등록·실패 시 HTML 크롤링 자동 폴백; `OPENROUTER_API_KEY`는 롤백용으로 보존)*
- 중복 배포를 방지하려면 Cloudflare 대시보드(`maple-patch-core` → `Settings` → `Builds`)의 기존 Git 연동(Workers Builds)은 연결 해제해 두세요.

### 배포 검증 및 장애 확인 (런북)

- sync가 새 패치를 푸시하면 배포 잡이 **방금 푸시한 커밋 SHA**를 체크아웃·단언한 뒤 빌드하고, 이어서 `verify` 잡이 라이브와 대조합니다 (`npm run verify:live -- --sha <SHA> --server <live|test> --patch-id <ID>`로 수동 재확인 가능). 워크플로 성공만으로는 라이브 반영을 보장하지 않습니다. 다른 서버 워크플로가 먼저 배포해 라이브가 더 최신 커밋이더라도, 대상 패치 페이지가 반영돼 있으면 통과로 봅니다.
- "워크플로는 성공인데 라이브가 옛 버전"이면 가장 먼저 `https://maplepatch.yunyun.page/version.json`의 `buildId`와 기대 커밋 SHA를 비교하세요. `BUILD_ID`는 배포 시 체크아웃된 HEAD에서 도출되며, 트리거 커밋 SHA가 찍혀 있었다면 배포 ref 전달(`_sync-patch.yml` → `deploy.yml`)을 확인해야 합니다.
- 본섭과 테섭은 각자 워크플로에서 확인합니다. 사후 수정 공지 없이 본문 해시만 달라 재분석되면 ingest 요약에 주의 경고가 남습니다 (조회수 등 휘발성 메타가 섞인 전례).
