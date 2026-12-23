// BuffyBridge worker entry point (Cloudflare Workers).
// Bridge between Alexa / Apple Watch and Buffy, through JSON files in a GitHub repo.
// No secret is stored in the code: set GITHUB_TOKEN, BRIDGE_TOKEN and ALEXA_SKILL_ID
// with `wrangler secret put`.

import { getConfig } from "./config.js";
import { handleAlexa } from "./alexa.js";
import { handleRepeat, handleWatchAsk } from "./watch.js";
import { json } from "./util.js";

export default {
  async fetch(request, env) {
    try {
      return await handleRequest(request, env || {});
    } catch (err) {
      console.error("buffybridge error:", (err && err.stack) || err);
      return json({ ok: false, error: "internal_error" }, 500);
    }
  },
};

async function handleRequest(request, env) {
  const cfg = getConfig(env);
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";

  if (path === "/health") {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return json({ ok: false, error: "method_not_allowed" }, 405);
    }
    return json({ ok: true, service: "BuffyBridge" });
  }

  if (path === "/alexa") {
    return handleAlexa(request, cfg);
  }

  if (path === "/watch" || path === "/api/ask") {
    return handleWatchAsk(request, cfg);
  }

  if (path === "/repeat" || path === "/watch/repeat" || path === "/api/repeat") {
    return handleRepeat(request, cfg);
  }

  return json({ ok: false, error: "not_found" }, 404);
}
