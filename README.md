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

`.env` 파일에 `GEMINI_API_KEY`를 설정한 뒤 실행합니다.

```bash
npm run ingest -- --url https://maplestory.nexon.com/news/update/816 --version 1.2.421 --server live
# 테섭과 비교(Diff)할 경우:
npm run ingest -- --url https://maplestory.nexon.com/news/update/816 --version 1.2.421 --server live --prev 1.2.421-test
```

## 도메인 및 검색엔진(SEO) 설정

- **서비스 도메인**: `https://maplepatch.yunyun.page` ([wrangler.jsonc](wrangler.jsonc)의 `custom_domain: true`, `workers_dev: false`)
- **사이트맵**: `https://maplepatch.yunyun.page/sitemap-index.xml` (구글 서치 콘솔·네이버 서치어드바이저에 등록)

## Git Push 시 Cloudflare Workers 자동 배포 설정

`.github/workflows/deploy.yml`이 `main` 브랜치 푸시 시 자동으로 테스트 → 타입 체크 → 빌드 → Cloudflare Workers 배포를 수행합니다.

GitHub 저장소의 **Settings → Secrets and variables → Actions**에 아래 시크릿을 등록하세요:
1. `CLOUDFLARE_API_TOKEN` — Cloudflare Workers Edit 권한 API 토큰
2. `CLOUDFLARE_ACCOUNT_ID` — Cloudflare 계정 ID
3. *(선택)* `GEMINI_API_KEY` — GitHub Actions에서 `Sync MapleStory Patch Notes` 워크플로우를 직접 실행할 때 필요
