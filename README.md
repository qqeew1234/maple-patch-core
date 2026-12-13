# 멮패치핵심 (`maple-patch-core`)

메이플스토리 공식 패치노트(본섭·테섭·사후 수정 공지)를 **4-Tier 커뮤니티 가중치 루브릭**과 **6대 함정 탐지 규칙**으로 구조화 요약하는 웹사이트입니다.

## 주요 특징
- **기본 중요도 + 포커스 체류 랭킹**: 경제·밸런스·치명적 오류 수정을 우선 배치하고, Cloudflare D1(`/api/focus`) 기반 누적 체류 시간·조회수를 반영해 동적 정렬(조작 중 레이아웃 점프 방지)
- **카테고리 필터 & 5-슬롯 스와이프 모달**: 경제·메소 / 밸런스 / 오류 수정 / 편의성 / 보상 / 캐시·BM / 이벤트 / 코디 / PC방 / 기타 필터링과 터치·드래그·키보드 화살표로 넘기는 상세/전체 요약 모달
- **밸런스 이중 판정**: 단발 퍼뎀×타수 이론 총딜 변화율과 시전/생성 시간 단축·즉발화 등 실전 구조 태그를 분리 표시
- **주의 조건 분리 & BM 총비용 산출**: `메포 불가`, `교환 불가`, `기간제`, `염색 불가` 등 제약 조건을 분리 표기하고, 유료 BM 상품은 누적 보상 풀수령 총비용을 자동 검산 표시
- **사후 수정 공지 Diff & 대상별 영향**: 이전 버전·사후 수정 변경점을 요약 상단과 항목 카드에 표시하고, 단일월드·멀티월드 보돌·스펙 구간·직업별 영향을 정리
- **시스템·다크·화이트 테마 & 업데이트 감지**: OS 테마 연동, 스크롤 진행 게이지, `/version.json` 기반 새 배포 자동 안내

## 로컬 개발

```bash
npm install
npm run dev      # Astro 개발 서버 (GET /api/focus 프로덕션 읽기 전용 프록시, POST는 204 차단)
npm run preview  # Cloudflare Workers 로컬 프리뷰 (wrangler dev)
npm test         # Vitest 유닛 테스트
npm run check    # TypeScript / Astro 타입 체크
npm run build    # 정적 빌드 (dist/)
```

### Cloudflare D1 스키마 초기화 (최초 1회)

```bash
# 로컬 D1 (wrangler dev용)
npx wrangler d1 execute maple-patch-core-db --local --file=./migrations/0001_create_item_focus.sql
# 프로덕션 D1
npx wrangler d1 execute maple-patch-core-db --remote --file=./migrations/0001_create_item_focus.sql
```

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
- `Sync MapleStory Patch Notes`([.github/workflows/sync-patches.yml](.github/workflows/sync-patches.yml)) 워크플로우가 매시간 정각(`0 * * * *`) 또는 수동 실행 시 본섭 최신 공지를 자동 체크하며, 새 패치가 커밋·푸시되면 자동으로 `deploy.yml`까지 이어서 실행됩니다.
- **GitHub 저장소 Secrets 설정**:
  - 배포용: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`
  - 수집/분석용: `GEMINI_API_KEY`, `NEXON_OPEN_API_KEY` *(미등록·실패 시 HTML 크롤링 자동 폴백; `OPENROUTER_API_KEY`는 롤백용으로 보존)*
- 중복 배포를 방지하려면 Cloudflare 대시보드(`maple-patch-core` → `Settings` → `Builds`)의 기존 Git 연동(Workers Builds)은 연결 해제해 두세요.

### 배포 검증 및 장애 확인 (런북)

- sync가 새 패치를 푸시하면 배포 잡이 **방금 푸시한 커밋 SHA**를 체크아웃·단언한 뒤 빌드하고, 이어서 `verify` 잡이 라이브와 대조합니다 (`npm run verify:live -- --sha <SHA>`로 수동 재확인 가능). 워크플로 성공만으로는 라이브 반영을 보장하지 않습니다.
- "워크플로는 성공인데 라이브가 옛 버전"이면 가장 먼저 `https://maplepatch.yunyun.page/version.json`의 `buildId`와 기대 커밋 SHA를 비교하세요. `BUILD_ID`는 배포 시 체크아웃된 HEAD에서 도출되며, 트리거 커밋 SHA가 찍혀 있었다면 배포 ref 전달(`sync-patches.yml` → `deploy.yml`)을 확인해야 합니다.
- 테섭은 본섭·테섭을 같은 실행에서 확인합니다. 사후 수정 공지 없이 본문 해시만 달라 재분석되면 ingest 요약에 주의 경고가 남습니다 (조회수 등 휘발성 메타가 섞인 전례).
