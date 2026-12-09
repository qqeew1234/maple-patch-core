/**
 * 패치/항목 식별자 단일 검증 유틸.
 * 파일 경로(data/patches/<id>.json), DOM id, D1 키에 모두 쓰이므로
 * 영문·숫자·._- 만 허용하고 길이 1~64로 제한합니다.
 */
export const SAFE_ID_RE = /^[a-zA-Z0-9._-]{1,64}$/;

/** "1.2.421" 같은 클라이언트 버전 표기(영문·숫자·._- 시작 영숫자). */
export const VERSION_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$/;

/** YYYY-MM-DD (20XX년, 유효한 월·일 범위). */
export const ISO_DATE_RE = /^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

export function isSafeId(value: unknown): value is string {
  return (
    typeof value === "string" && SAFE_ID_RE.test(value) && !value.includes("..")
  );
}

/**
 * LLM이 만든 자유 형식 id를 SAFE_ID 형식으로 변환합니다.
 * 허용 불가 문자 연속 구간은 '-'로 치환하고, 결과가 비면 fallback을 반환합니다.
 */
export function sanitizeSafeId(raw: string, fallback = "item"): string {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/\.{2,}/g, ".")
    .slice(0, 64)
    .replace(/^-+|-+$/g, "");
  return cleaned || fallback;
}
