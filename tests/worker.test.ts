import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { CONTENT_SECURITY_POLICY } from "@/lib/csp";
import worker from "@/worker";

function createMockEnv(options?: {
  getRows?: Array<{
    item_id: string;
    total_focus_sec: number;
    focus_views: number;
  }>;
  getThrows?: boolean;
  batchThrows?: boolean;
}) {
  const boundCalls: unknown[][] = [];
  const batchMock = vi.fn(async (stmts: unknown[]) => {
    if (options?.batchThrows) {
      throw new Error("D1 batch failure");
    }
    return stmts;
  });

  const prepareMock = vi.fn(() => {
    const stmt = {
      bind: vi.fn((...values: unknown[]) => {
        boundCalls.push(values);
        return stmt;
      }),
      all: async <T = Record<string, unknown>>(): Promise<{ results?: T[] }> => {
        if (options?.getThrows) {
          throw new Error("D1 query failure");
        }
        return { results: (options?.getRows ?? []) as unknown as T[] };
      },
    };
    return stmt;
  });

  const assetsFetch = vi.fn(async (req: Request) => {
    const url = new URL(req.url);
    if (url.pathname === "/version.json") {
      return new Response(JSON.stringify({ buildId: "abc123" }), {
        status: 200,
        headers: { "Content-Type": "application/json; charset=utf-8" },
      });
    }
    return new Response("<html>ok</html>", {
      status: 200,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  });

  return {
    env: {
      ASSETS: { fetch: assetsFetch },
      DB: { prepare: prepareMock, batch: batchMock },
    },
    boundCalls,
    batchMock,
    assetsFetch,
  };
}

describe("Cloudflare Worker (/api/focus, /version.json, security headers)", () => {
  it("returns focus metrics with cache and HSTS security headers on valid GET", async () => {
    const { env } = createMockEnv({
      getRows: [
        { item_id: "item-1", total_focus_sec: 120, focus_views: 5 },
      ],
    });

    const res = await worker.fetch(
      new Request("https://maplepatch.yunyun.page/api/focus?patchId=1.2.421-live"),
      env,
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe(
      "public, max-age=60, stale-while-revalidate=120",
    );
    expect(res.headers.get("Strict-Transport-Security")).toBe(
      "max-age=15552000; includeSubDomains",
    );
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");

    const body = (await res.json()) as {
      patchId: string;
      items: Record<string, { focusSeconds: number; focusViews: number }>;
    };
    expect(body.patchId).toBe("1.2.421-live");
    expect(body.items["item-1"]).toEqual({ focusSeconds: 120, focusViews: 5 });
  });

  it("rejects invalid patchId on GET with 400", async () => {
    const { env } = createMockEnv();
    const res = await worker.fetch(
      new Request("https://maplepatch.yunyun.page/api/focus?patchId=../bad"),
      env,
    );
    expect(res.status).toBe(400);
  });

  it("returns 503 with no-store when D1 fails on GET", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { env } = createMockEnv({ getThrows: true });
    try {
      const res = await worker.fetch(
        new Request("https://maplepatch.yunyun.page/api/focus?patchId=1.2.421-live"),
        env,
      );
      expect(res.status).toBe(503);
      expect(res.headers.get("Cache-Control")).toBe("no-store");
      expect(errorSpy).toHaveBeenCalledTimes(1);
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("rejects POST /api/focus with missing or disallowed Origin/Referer", async () => {
    const { env } = createMockEnv();
    const noOrigin = await worker.fetch(
      new Request("https://maplepatch.yunyun.page/api/focus", {
        method: "POST",
        body: JSON.stringify({ patchId: "1.2.421-live", items: [] }),
      }),
      env,
    );
    expect(noOrigin.status).toBe(403);

    const badOrigin = await worker.fetch(
      new Request("https://maplepatch.yunyun.page/api/focus", {
        method: "POST",
        headers: { Origin: "https://evil.example" },
        body: JSON.stringify({ patchId: "1.2.421-live", items: [] }),
      }),
      env,
    );
    expect(badOrigin.status).toBe(403);
  });

  it("enforces UTF-8 byte length limit (413) even when UTF-16 length is under 4096", async () => {
    const { env } = createMockEnv();
    // 1,600 Korean chars = 4,800 UTF-8 bytes (> 4096), while JS string length is < 1700
    const multibyteBody = JSON.stringify({
      patchId: "1.2.421-live",
      items: [{ id: "가".repeat(1600), sec: 10 }],
    });
    expect(multibyteBody.length).toBeLessThan(4096);

    const res = await worker.fetch(
      new Request("https://maplepatch.yunyun.page/api/focus", {
        method: "POST",
        headers: {
          Origin: "https://maplepatch.yunyun.page",
          "Content-Type": "application/json",
        },
        body: multibyteBody,
      }),
      env,
    );
    expect(res.status).toBe(413);
  });

  it("deduplicates, filters, clamps, and batches valid POST /api/focus items", async () => {
    const { env, boundCalls, batchMock } = createMockEnv();

    const res = await worker.fetch(
      new Request("https://maplepatch.yunyun.page/api/focus", {
        method: "POST",
        headers: {
          Origin: "http://localhost:4321",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          patchId: "1.2.421-live",
          items: [
            { id: "item-a", sec: 1 }, // below minFocusSeconds (3) -> ignored
            { id: "item-b", sec: 500 }, // clamped to 120
            { id: "item-b", sec: 20 }, // duplicate -> ignored
            { id: "bad/id", sec: 10 }, // invalid id -> ignored
          ],
        }),
      }),
      env,
    );

    expect(res.status).toBe(204);
    expect(batchMock).toHaveBeenCalledTimes(1);
    expect(boundCalls).toEqual([["1.2.421-live", "item-b", 120]]);
  });

  it("returns 503 when D1 batch fails on POST", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { env } = createMockEnv({ batchThrows: true });
    try {
      const res = await worker.fetch(
        new Request("https://maplepatch.yunyun.page/api/focus", {
          method: "POST",
          headers: {
            Origin: "https://maplepatch.yunyun.page",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            patchId: "1.2.421-live",
            items: [{ id: "item-a", sec: 10 }],
          }),
        }),
        env,
      );
      expect(res.status).toBe(503);
      expect(errorSpy).toHaveBeenCalledTimes(1);
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("returns 405 with Allow header on unsupported /api/focus methods and no-store on /version.json", async () => {
    const { env } = createMockEnv();

    const methodRes = await worker.fetch(
      new Request("https://maplepatch.yunyun.page/api/focus", {
        method: "DELETE",
      }),
      env,
    );
    expect(methodRes.status).toBe(405);
    expect(methodRes.headers.get("Allow")).toBe("GET, HEAD, POST");
    expect(await methodRes.json()).toEqual({ error: "method not allowed" });

    const verRes = await worker.fetch(
      new Request("https://maplepatch.yunyun.page/version.json"),
      env,
    );
    expect(verRes.status).toBe(200);
    expect(verRes.headers.get("Cache-Control")).toBe(
      "no-store, no-cache, must-revalidate",
    );
    expect(verRes.headers.get("Strict-Transport-Security")).toBe(
      "max-age=15552000; includeSubDomains",
    );
  });

  it("serves a full CSP (not frame-ancestors only) synced with public/_headers", async () => {
    const { env } = createMockEnv();
    const res = await worker.fetch(
      new Request("https://maplepatch.yunyun.page/"),
      env,
    );
    const csp = res.headers.get("Content-Security-Policy");
    expect(csp).toBe(CONTENT_SECURITY_POLICY);
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("connect-src 'self'");
    expect(csp).toContain("frame-ancestors 'self'");

    const headersFile = await readFile(
      path.resolve(process.cwd(), "public/_headers"),
      "utf-8",
    );
    expect(headersFile).toContain(
      `Content-Security-Policy: ${CONTENT_SECURITY_POLICY}`,
    );
  });

  it("caches hashed /_astro/ assets immutably for one year", async () => {
    const { env } = createMockEnv();
    const res = await worker.fetch(
      new Request("https://maplepatch.yunyun.page/_astro/client.abc123.js"),
      env,
    );
    expect(res.headers.get("Cache-Control")).toBe(
      "public, max-age=31536000, immutable",
    );
    expect(res.headers.get("Content-Security-Policy")).toBe(
      CONTENT_SECURITY_POLICY,
    );
  });

  it("answers HEAD /api/focus like GET without a body", async () => {
    const { env } = createMockEnv({
      getRows: [
        { item_id: "item-1", total_focus_sec: 120, focus_views: 5 },
      ],
    });
    const res = await worker.fetch(
      new Request("https://maplepatch.yunyun.page/api/focus?patchId=1.2.421-live", {
        method: "HEAD",
      }),
      env,
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("max-age=60");
    expect(await res.text()).toBe("");
  });

  it("returns JSON errors and rejects non-array items on POST", async () => {
    const { env } = createMockEnv();

    const forbidden = await worker.fetch(
      new Request("https://maplepatch.yunyun.page/api/focus", {
        method: "POST",
        headers: { Origin: "https://evil.example" },
        body: JSON.stringify({ patchId: "1.2.421-live", items: [] }),
      }),
      env,
    );
    expect(forbidden.status).toBe(403);
    expect(await forbidden.json()).toEqual({ error: "forbidden" });

    const badItems = await worker.fetch(
      new Request("https://maplepatch.yunyun.page/api/focus", {
        method: "POST",
        headers: {
          Origin: "https://maplepatch.yunyun.page",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ patchId: "1.2.421-live", items: "nope" }),
      }),
      env,
    );
    expect(badItems.status).toBe(400);
    expect(await badItems.json()).toEqual({ error: "invalid items" });

    const emptyItems = await worker.fetch(
      new Request("https://maplepatch.yunyun.page/api/focus", {
        method: "POST",
        headers: {
          Origin: "https://maplepatch.yunyun.page",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ patchId: "1.2.421-live", items: [] }),
      }),
      env,
    );
    expect(emptyItems.status).toBe(204);
  });
});
