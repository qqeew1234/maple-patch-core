// CSP: 인라인 테마 스크립트/Astro 아일랜드 런타임('unsafe-inline'), Pretendard CDN(jsdelivr),
// Cloudflare Web Analytics(RUM) 비콘, 동일 출처 API만 허용하고 나머지는 차단합니다.
// 헤더의 윤윤 허브 로고(https://yunyun.page/*.svg)는 img-src의 https:로 허용됩니다.
// public/_headers의 CSP와 반드시 동일하게 유지하세요 (tests/worker.test.ts에서 동기화 검증).
// 주의: 이 상수는 Worker 엔트리(worker.ts)에서 export하면 안 됩니다.
// workerd는 엔트리 모듈의 모든 export를 핸들러로 취급해 문자열 export에서 기동에 실패합니다.
export const CONTENT_SECURITY_POLICY =
  "default-src 'self'; " +
  "script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com; " +
  "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; " +
  "font-src 'self' https://cdn.jsdelivr.net data:; " +
  "img-src 'self' data: blob: https:; " +
  "connect-src 'self' https://cloudflareinsights.com; " +
  "media-src 'self' data:; " +
  "object-src 'none'; " +
  "base-uri 'self'; " +
  "form-action 'self'; " +
  "frame-ancestors 'self'; " +
  "worker-src 'self'";
