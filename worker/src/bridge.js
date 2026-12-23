// Bridge logic: question in bridge/inbox.json, answer in bridge/outbox.json.

import { ghGetJson, ghPutJson } from "./github.js";
import { cleanText, sleep } from "./util.js";

export async function askBuffy(cfg, text, source, waitMs) {
  const id = crypto.randomUUID();
  const request = {
    id,
    text,
    from: source,
    createdAt: new Date().toISOString(),
  };
  await ghPutJson(cfg, cfg.inboxPath, request, `bridge: richiesta ${id}`);

  const deadline = Date.now() + waitMs;
  for (;;) {
    const outboxFile = await ghGetJson(cfg, cfg.outboxPath);
    const outbox = normalizeOutbox(outboxFile);
    if (outbox && outbox.replyTo === id) {
      return { id, reply: outbox };
    }
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      return { id, reply: null };
    }
    await sleep(Math.min(cfg.pollMs, remaining));
  }
}

export async function lastReplyOrPending(cfg) {
  const [inboxFile, outboxFile] = await Promise.all([
    ghGetJson(cfg, cfg.inboxPath),
    ghGetJson(cfg, cfg.outboxPath),
  ]);
  const inbox = inboxFile && inboxFile.json;
  const outbox = normalizeOutbox(outboxFile);

  const inboxRaw = inbox && (inbox.id ?? inbox.requestId ?? inbox.replyTo);
  const inboxId = inboxRaw === undefined || inboxRaw === null ? null : String(inboxRaw);

  if (outbox) {
    if (!inboxId || outbox.replyTo === inboxId) {
      return { state: "ok", text: outbox.text, replyTo: outbox.replyTo };
    }
    return { state: "pending" };
  }
  if (inboxId) {
    return { state: "pending" };
  }
  return { state: "empty" };
}

function normalizeOutbox(file) {
  if (!file || !file.json || typeof file.json !== "object") return null;
  const j = file.json;
  const replyToRaw = j.replyTo ?? j.requestId ?? j.id;
  const replyTo = replyToRaw === undefined || replyToRaw === null ? null : String(replyToRaw);
  const rawText =
    typeof j.text === "string" ? j.text : typeof j.reply === "string" ? j.reply : typeof j.message === "string" ? j.message : "";
  const text = cleanText(rawText, 4000);
  if (!text) return null;
  return {
    replyTo,
    text,
    updatedAt: j.updatedAt || j.updated_at || null,
  };
}
