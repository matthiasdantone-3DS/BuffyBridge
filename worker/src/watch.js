// Apple Watch / Shortcuts endpoints: POST /watch (ask) and GET|POST /repeat.

import { askBuffy, lastReplyOrPending } from "./bridge.js";
import {
  NO_REPLY_SPEECH,
  PENDING_SPEECH,
  cleanText,
  isBridgeAuthorized,
  json,
  readJson,
} from "./util.js";

export async function handleWatchAsk(request, cfg) {
  if (request.method !== "POST") {
    return json({ ok: false, error: "method_not_allowed" }, 405);
  }
  if (!(await isBridgeAuthorized(request, cfg))) {
    return json({ ok: false, error: "unauthorized" }, 401);
  }
  if (!cfg.token) {
    return json({ ok: false, error: "not_configured" }, 500);
  }

  const payload = await readJson(request);
  if (!payload) {
    return json({ ok: false, error: "bad_json" }, 400);
  }

  const raw = payload.text ?? payload.message ?? payload.prompt ?? payload.frase ?? "";
  const text = cleanText(typeof raw === "string" ? raw : "", cfg.maxChars);
  if (!text) {
    return json({ ok: false, error: "empty_text" }, 400);
  }

  const requestedWait = Number(payload.waitMs ?? payload.wait_ms);
  const waitMs = clamp(Number.isFinite(requestedWait) ? requestedWait : cfg.watchWaitMs, 0, cfg.maxWaitMs);

  try {
    const { id, reply } = await askBuffy(cfg, text, "watch", waitMs);
    if (reply) {
      return json({
        ok: true,
        status: "ok",
        requestId: id,
        reply: reply.text,
        updatedAt: reply.updatedAt,
      });
    }
    return json({
      ok: true,
      status: "pending",
      requestId: id,
      reply: null,
      message: PENDING_SPEECH,
    });
  } catch (err) {
    console.error("watch ask failed:", (err && err.stack) || err);
    return json({ ok: false, error: "bridge_unavailable" }, 502);
  }
}

export async function handleRepeat(request, cfg) {
  if (request.method !== "GET" && request.method !== "POST") {
    return json({ ok: false, error: "method_not_allowed" }, 405);
  }
  if (!(await isBridgeAuthorized(request, cfg))) {
    return json({ ok: false, error: "unauthorized" }, 401);
  }
  if (!cfg.token) {
    return json({ ok: false, error: "not_configured" }, 500);
  }

  try {
    const last = await lastReplyOrPending(cfg);
    if (last.state === "ok") {
      return json({ ok: true, status: "ok", reply: last.text, replyTo: last.replyTo });
    }
    if (last.state === "pending") {
      return json({ ok: true, status: "pending", reply: null, message: PENDING_SPEECH });
    }
    return json({ ok: true, status: "empty", reply: null, message: NO_REPLY_SPEECH });
  } catch (err) {
    console.error("repeat failed:", (err && err.stack) || err);
    return json({ ok: false, error: "bridge_unavailable" }, 502);
  }
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}
