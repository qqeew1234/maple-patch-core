import { describe, expect, it } from "vitest";
import { GET } from "@/pages/version.json";
import { BUILD_ID } from "@/lib/buildVersion";

describe("GET /version.json endpoint", () => {
  it("returns the current buildId as no-store JSON", async () => {
    const res = await GET({} as Parameters<typeof GET>[0]);
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const body = (await res.json()) as { buildId: string };
    expect(body.buildId).toBe(BUILD_ID);
    expect(body.buildId.length).toBeGreaterThan(0);
  });
});
