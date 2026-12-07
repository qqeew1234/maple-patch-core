import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";

const PROD_FOCUS_ORIGIN =
  process.env.DEV_FOCUS_API_ORIGIN || "https://maplepatch.yunyun.page";

/** @returns {import("vite").Plugin} */
function devFocusApiProxy() {
  return {
    name: "dev-focus-api-proxy",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const parsed = new URL(req.url ?? "/", "http://localhost");
        if (parsed.pathname !== "/api/focus") {
          next();
          return;
        }

        if (req.method === "POST") {
          res.statusCode = 204;
          res.end();
          return;
        }

        if (req.method !== "GET" && req.method !== "HEAD") {
          res.statusCode = 405;
          res.setHeader("Allow", "GET, POST");
          res.end("Method Not Allowed");
          return;
        }

        try {
          const upstreamUrl = new URL(
            `${parsed.pathname}${parsed.search}`,
            PROD_FOCUS_ORIGIN,
          );
          const upstream = await fetch(upstreamUrl, {
            method: req.method,
            headers: { Accept: "application/json" },
          });
          res.statusCode = upstream.status;
          res.setHeader(
            "Content-Type",
            upstream.headers.get("content-type") ??
              "application/json; charset=utf-8",
          );
          res.setHeader("Cache-Control", "no-store");
          if (req.method === "HEAD") {
            res.end();
            return;
          }
          const body = await upstream.text();
          res.end(body);
        } catch {
          res.statusCode = 502;
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.setHeader("Cache-Control", "no-store");
          res.end(
            JSON.stringify({ error: "upstream unavailable", items: {} }),
          );
        }
      });
    },
  };
}

export default defineConfig({
  site: "https://maplepatch.yunyun.page",
  output: "static",
  integrations: [react(), sitemap()],
  vite: {
    plugins: [tailwindcss(), devFocusApiProxy()],
  },
});
