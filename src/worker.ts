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

const SAFE_ID = /^[a-zA-Z0-9._-]{1,64}$/;
const MIN_SEC = 3;
const MAX_SEC = 120;
const MAX_ITEMS_PER_BEACON = 30;

interface FocusRow {
  item_id: string;
  total_focus_sec: number;
  focus_views: number;
}

async function handleGetFocus(url: URL, env: Env): Promise<Response> {
  const patchId = url.searchParams.get("patchId") ?? "";
  if (!SAFE_ID.test(patchId)) {
    return Response.json({ error: "invalid patchId" }, { status: 400 });
  }

  const { results } = await env.DB.prepare(
    "SELECT item_id, total_focus_sec, focus_views FROM item_focus WHERE patch_id = ?",
  )
    .bind(patchId)
    .all<FocusRow>();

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
      "Cache-Control": "public, max-age=60",
    },
  });
}

async function handlePostFocus(request: Request, env: Env): Promise<Response> {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return new Response("invalid json", { status: 400 });
  }

  if (!payload || typeof payload !== "object") {
    return new Response("invalid payload", { status: 400 });
  }

  const { patchId, items } = payload as {
    patchId?: unknown;
    items?: unknown;
  };

  if (typeof patchId !== "string" || !SAFE_ID.test(patchId)) {
    return new Response("invalid patchId", { status: 400 });
  }

  if (!Array.isArray(items) || items.length === 0) {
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

  const batch: D1PreparedStatementLike[] = [];
  for (const entry of items.slice(0, MAX_ITEMS_PER_BEACON)) {
    if (!entry || typeof entry !== "object") continue;
    const { id, sec } = entry as { id?: unknown; sec?: unknown };
    if (typeof id !== "string" || !SAFE_ID.test(id)) continue;
    const rounded = Math.round(Number(sec));
    if (!Number.isFinite(rounded) || rounded < MIN_SEC) continue;
    const clamped = Math.min(MAX_SEC, rounded);
    batch.push(stmt.bind(patchId, id, clamped));
  }

  if (batch.length > 0) {
    await env.DB.batch(batch);
  }

  return new Response(null, { status: 204 });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/api/focus") {
      if (request.method === "GET") {
        return handleGetFocus(url, env);
      }
      if (request.method === "POST") {
        return handlePostFocus(request, env);
      }
      return new Response("Method Not Allowed", { status: 405 });
    }

    if (url.pathname === "/version.json" && request.method === "GET") {
      const res = await env.ASSETS.fetch(request);
      const headers = new Headers(res.headers);
      headers.set("Cache-Control", "no-store, no-cache, must-revalidate");
      return new Response(res.body, {
        status: res.status,
        statusText: res.statusText,
        headers,
      });
    }

    return env.ASSETS.fetch(request);
  },
};
