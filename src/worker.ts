import { VIEWERSHIP_CONFIG } from "./algorithms/viewership";
import { isSafeId } from "./lib/safeId";

interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  all<T = Record<string, unknown>>(): Promise<{ results?: T[] }>;
}

interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
  batch(statements: D1PreparedStatementLike[]): Promise<unknown[]>;
}

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  DB: D1DatabaseLike;
}

const MIN_SEC = VIEWERSHIP_CONFIG.minFocusSeconds;
const MAX_SEC = VIEWERSHIP_CONFIG.maxFocusSecondsPerSession;
const MAX_ITEMS_PER_BEACON = VIEWERSHIP_CONFIG.maxItemsPerBeacon;
const MAX_BODY_BYTES = VIEWERSHIP_CONFIG.maxBeaconBodyBytes;

interface FocusRow {
  item_id: string;
  total_focus_sec: number;
  focus_views: number;
}

function isAllowedOrigin(origin: string | null): boolean {
  if (!origin) return false;
  if (origin === "https://maplepatch.yunyun.page") return true;
  return /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}

function isAllowedPostOrigin(request: Request): boolean {
  const origin = request.headers.get("Origin");
  if (origin) return isAllowedOrigin(origin);
  const referer = request.headers.get("Referer");
  if (referer) {
    try {
      return isAllowedOrigin(new URL(referer).origin);
    } catch {
      return false;
    }
  }
  return false;
}

// CSP: 인라인 테마 스크립트/Astro 아일랜드 런타임('unsafe-inline'), Pretendard CDN(jsdelivr),
// 공용 앱 스위처(https://yunyun.page/nav.js), 동일 출처 API만 허용하고 나머지는 차단합니다.
// public/_headers의 CSP와 반드시 동일하게 유지하세요 (tests/worker.test.ts에서 동기화 검증).
export const CONTENT_SECURITY_POLICY =
  "default-src 'self'; " +
  "script-src 'self' 'unsafe-inline' https://yunyun.page; " +
  "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://yunyun.page; " +
  "font-src 'self' https://cdn.jsdelivr.net https://yunyun.page data:; " +
  "img-src 'self' data: blob: https:; " +
  "connect-src 'self' https://yunyun.page; " +
  "media-src 'self' data:; " +
  "object-src 'none'; " +
  "base-uri 'self'; " +
  "form-action 'self'; " +
  "frame-ancestors 'self'; " +
  "worker-src 'self'";

function withSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("X-Frame-Options", "SAMEORIGIN");
  headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  );
  headers.set(
    "Strict-Transport-Security",
    "max-age=15552000; includeSubDomains",
  );
  headers.set("Content-Security-Policy", CONTENT_SECURITY_POLICY);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function jsonError(
  message: string,
  status: number,
  extraHeaders?: Record<string, string>,
): Response {
  return Response.json(
    { error: message },
    { status, headers: { ...extraHeaders } },
  );
}

async function handleGetFocus(url: URL, env: Env): Promise<Response> {
  const patchId = url.searchParams.get("patchId") ?? "";
  if (!isSafeId(patchId)) {
    return jsonError("invalid patchId", 400);
  }

  let results: FocusRow[] | undefined;
  try {
    const queryResult = await env.DB.prepare(
      "SELECT item_id, total_focus_sec, focus_views FROM item_focus WHERE patch_id = ?",
    )
      .bind(patchId)
      .all<FocusRow>();
    results = queryResult.results;
  } catch (err) {
    console.error("[worker] D1 GET /api/focus failed:", err);
    return new Response(
      JSON.stringify({ error: "service unavailable", patchId, items: {} }),
      {
        status: 503,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
        },
      },
    );
  }

  const items: Record<string, { focusSeconds: number; focusViews: number }> = {};
  for (const row of results ?? []) {
    items[row.item_id] = {
      focusSeconds: Number(row.total_focus_sec) || 0,
      focusViews: Number(row.focus_views) || 0,
    };
  }

  return new Response(JSON.stringify({ patchId, items }), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=60, stale-while-revalidate=120",
    },
  });
}

async function handlePostFocus(request: Request, env: Env): Promise<Response> {
  if (!isAllowedPostOrigin(request)) {
    return jsonError("forbidden", 403);
  }

  const contentLength = Number(request.headers.get("Content-Length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return jsonError("payload too large", 413);
  }

  const rawText = await request.text();
  const rawBytes = new TextEncoder().encode(rawText).byteLength;
  if (rawBytes > MAX_BODY_BYTES) {
    return jsonError("payload too large", 413);
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawText);
  } catch {
    return jsonError("invalid json", 400);
  }

  if (!payload || typeof payload !== "object") {
    return jsonError("invalid payload", 400);
  }

  const { patchId, items } = payload as {
    patchId?: unknown;
    items?: unknown;
  };

  if (typeof patchId !== "string" || !isSafeId(patchId)) {
    return jsonError("invalid patchId", 400);
  }

  if (!Array.isArray(items)) {
    return jsonError("invalid items", 400);
  }
  if (items.length === 0) {
    return new Response(null, { status: 204 });
  }

  const stmt = env.DB.prepare(
    `INSERT INTO item_focus (patch_id, item_id, total_focus_sec, focus_views, updated_at)
     VALUES (?, ?, ?, 1, datetime('now'))
     ON CONFLICT(patch_id, item_id) DO UPDATE SET
       total_focus_sec = total_focus_sec + excluded.total_focus_sec,
       focus_views = focus_views + 1,
       updated_at = datetime('now')`,
  );

  const seenIds = new Set<string>();
  const batch: D1PreparedStatementLike[] = [];
  for (const entry of items.slice(0, MAX_ITEMS_PER_BEACON)) {
    if (!entry || typeof entry !== "object") continue;
    const { id, sec } = entry as { id?: unknown; sec?: unknown };
    if (typeof id !== "string" || !isSafeId(id)) continue;
    if (seenIds.has(id)) continue;
    seenIds.add(id);
    const rounded = Math.round(Number(sec));
    if (!Number.isFinite(rounded) || rounded < MIN_SEC) continue;
    const clamped = Math.min(MAX_SEC, rounded);
    batch.push(stmt.bind(patchId, id, clamped));
  }

  if (batch.length > 0) {
    try {
      await env.DB.batch(batch);
    } catch (err) {
      console.error("[worker] D1 POST /api/focus failed:", err);
      return jsonError("service unavailable", 503);
    }
  }

  return new Response(null, { status: 204 });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/api/focus") {
      if (request.method === "GET" || request.method === "HEAD") {
        const res = await handleGetFocus(url, env);
        // HEAD는 본문 없이 GET과 동일한 상태·헤더를 반환합니다.
        return withSecurityHeaders(
          request.method === "HEAD"
            ? new Response(null, { status: res.status, headers: res.headers })
            : res,
        );
      }
      if (request.method === "POST") {
        return withSecurityHeaders(await handlePostFocus(request, env));
      }
      return withSecurityHeaders(
        jsonError("method not allowed", 405, { Allow: "GET, HEAD, POST" }),
      );
    }

    if (url.pathname === "/version.json" && request.method === "GET") {
      const res = await env.ASSETS.fetch(request);
      const headers = new Headers(res.headers);
      headers.set("Cache-Control", "no-store, no-cache, must-revalidate");
      return withSecurityHeaders(
        new Response(res.body, {
          status: res.status,
          statusText: res.statusText,
          headers,
        }),
      );
    }

    const assetRes = await env.ASSETS.fetch(request);
    // 해시 파일명(_astro/*)은 배포 시 URL이 바뀌므로 장기 불변 캐시 적용
    if (url.pathname.startsWith("/_astro/")) {
      const headers = new Headers(assetRes.headers);
      headers.set(
        "Cache-Control",
        "public, max-age=31536000, immutable",
      );
      return withSecurityHeaders(
        new Response(assetRes.body, {
          status: assetRes.status,
          statusText: assetRes.statusText,
          headers,
        }),
      );
    }
    return withSecurityHeaders(assetRes);
  },
};
