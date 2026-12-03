# 멮패치핵심 (`maple-patch-core`)

메이플스토리 공식 패치노트(본섭·테섭·사후 수정 공지)를 **4-Tier 커뮤니티 가중치 루브릭**과 **6대 함정 탐지 규칙**으로 구조화 요약하는 웹사이트입니다.

## 주요 특징
- **Tier 0~3 역순 재정렬**: 경제 축소·삭제, 오류 수정 속 실질 너프, 논란 밸패를 최상단에 배치
- **밸런스 이중 판정**: 단발 퍼뎀×타수 이론 총딜과 생성시간 단축·즉발화 등 실전 구조를 분리 표시
- **독소 조항 강제 격리**: `메포불가`, `추경미적용`, `기간제`, `염색불가`, `먹튀주의` 등을 카드 하단 경고 배지로 노출
- **BM 누적 천장 총비용 위젯**: 단가가 아닌 풀보상 기준 총비용 자동 산출 및 경매장 비교 안내
- **내 유형만 보기(페르소나 필터)**: 단일월드 / 멀티월드 보돌 / 저스펙·메린이 / 중간스펙 / 고스펙 / 코디 / 직업별 영향도 하이라이트
- **오늘의 메할일 체크리스트**: 브라우저 `localStorage` 자동 저장

## 로컬 개발

```bash
npm install
npm run dev      # Astro 개발 서버
npm run preview  # Cloudflare Workers 로컬 프리뷰 (wrangler dev)
npm test         # Vitest 유닛 테스트
npm run check    # TypeScript / Astro 타입 체크
npm run build    # 정적 빌드 (dist/)
```

## 새 패치 수집 & Gemini 요약

- **본섭(`--server live`)**: `NEXON_OPEN_API_KEY`가 설정되어 있으면 Nexon Open API(`/maplestory/v1/notice-update`)를 우선 사용하고, API 키가 없거나 API 요청에 실패하면 자동으로 공식 홈페이지 HTML 크롤링으로 폴백합니다. (`--crawl`로 크롤링 강제 가능)
- **테섭(`--server test`)**: Nexon Open API에서 테스트월드 공지를 제공하지 않으므로 기존대로 공식 테스트월드 URL 직접 크롤링을 사용합니다.
- **Gemini 모델 자동 라우팅**: 기본 `gemini-3.8-flash`를 사용하며, 이전 버전 Diff가 없고 원문이 `12,000`자 이하(`GEMINI_SHORT_NOTICE_MAX_CHARS`)인 짧은 공지는 자동으로 `gemini-3.5-flash-lite`를 사용합니다. (`--model <모델명>`으로 강제 지정 가능)

```bash
# 본섭 최신 업데이트 자동 수집 (버전·날짜 자동 추출)
npm run ingest -- --latest
# 본섭 특정 공지 ID 또는 URL 지정
npm run ingest -- --notice-id 816
npm run ingest -- --url https://maplestory.nexon.com/news/update/816 --version 1.2.421 --server live
# 테섭(크롤링) 및 본섭-테섭 비교(Diff)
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
  - 수집/분석용: `GEMINI_API_KEY`, `NEXON_OPEN_API_KEY` *(미등록·실패 시 HTML 크롤링 자동 폴백)*
- 중복 배포를 방지하려면 Cloudflare 대시보드(`maple-patch-core` → `Settings` → `Builds`)의 기존 Git 연동(Workers Builds)은 연결 해제해 두세요.
