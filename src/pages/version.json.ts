import type { APIRoute } from "astro";
import { BUILD_ID } from "@/lib/buildVersion";

export const GET: APIRoute = () => {
  return new Response(JSON.stringify({ buildId: BUILD_ID }), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
};
