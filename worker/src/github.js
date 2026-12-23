// Minimal GitHub Contents API client (read and write JSON files on one branch).

import { decodeBase64Utf8, encodeBase64Utf8, sleep } from "./util.js";

function ghHeaders(cfg) {
  return {
    Authorization: `Bearer ${cfg.token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "BuffyBridge-Worker",
  };
}

function ghContentsUrl(cfg, path) {
  const encodedPath = path.split("/").filter(Boolean).map(encodeURIComponent).join("/");
  return `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${encodedPath}`;
}

export async function ghGetJson(cfg, path) {
  const url = `${ghContentsUrl(cfg, path)}?ref=${encodeURIComponent(cfg.branch)}&t=${Date.now()}`;
  const res = await fetch(url, { headers: ghHeaders(cfg), cache: "no-store" });
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`github get ${path}: ${res.status}`);
  }
  const data = await res.json();
  if (!data || typeof data.content !== "string") return null;
  const text = decodeBase64Utf8(data.content.replace(/\s+/g, ""));
  let parsed = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = null;
  }
  return { json: parsed, text, sha: data.sha };
}

export async function ghPutJson(cfg, path, value, message) {
  const body = JSON.stringify(value, null, 2) + "\n";
  const url = ghContentsUrl(cfg, path);
  const identity = {
    name: "BuffyBridge",
    email: "buffybridge@users.noreply.github.com",
  };

  for (let attempt = 0; attempt < 3; attempt++) {
    const existing = await ghGetJson(cfg, path);
    const payload = {
      message,
      content: encodeBase64Utf8(body),
      branch: cfg.branch,
      author: identity,
      committer: identity,
    };
    if (existing && existing.sha) payload.sha = existing.sha;

    const res = await fetch(url, {
      method: "PUT",
      headers: { ...ghHeaders(cfg), "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) return;
    if (res.status === 409 || res.status === 422) {
      await sleep(250 * (attempt + 1));
      continue;
    }
    const detail = (await res.text()).slice(0, 200);
    throw new Error(`github put ${path}: ${res.status} ${detail}`);
  }
  throw new Error(`github put ${path}: conflict`);
}
