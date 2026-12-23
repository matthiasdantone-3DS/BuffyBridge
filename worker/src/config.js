// BuffyBridge configuration. No secret is stored here:
// tokens come from Worker secrets (wrangler secret put).

export const LIMITS = {
  alexaWaitMaxMs: 8000,
  maxWaitMs: 20000,
  speechChars: 2500,
  replyChars: 4000,
};

const DEFAULTS = {
  owner: "MatthiasDantone-3DS",
  repo: "BuffyBridge",
  branch: "main",
  inboxPath: "bridge/inbox.json",
  outboxPath: "bridge/outbox.json",
  alexaWaitMs: 6500,
  watchWaitMs: 15000,
  pollMs: 700,
  maxChars: 500,
};

export function getConfig(env) {
  const maxWaitMs = LIMITS.maxWaitMs;
  return {
    token: str(env.GITHUB_TOKEN),
    bridgeToken: str(env.BRIDGE_TOKEN),
    alexaSkillId: str(env.ALEXA_SKILL_ID),
    owner: str(env.GITHUB_OWNER) || DEFAULTS.owner,
    repo: str(env.GITHUB_REPO) || DEFAULTS.repo,
    branch: str(env.GITHUB_BRANCH) || DEFAULTS.branch,
    inboxPath: str(env.INBOX_PATH) || DEFAULTS.inboxPath,
    outboxPath: str(env.OUTBOX_PATH) || DEFAULTS.outboxPath,
    alexaWaitMs: clamp(num(env.ALEXA_WAIT_MS, DEFAULTS.alexaWaitMs), 0, LIMITS.alexaWaitMaxMs),
    watchWaitMs: clamp(num(env.WATCH_WAIT_MS, DEFAULTS.watchWaitMs), 0, maxWaitMs),
    maxWaitMs,
    pollMs: clamp(num(env.POLL_MS, DEFAULTS.pollMs), 50, 5000),
    maxChars: clamp(num(env.MAX_CHARS, DEFAULTS.maxChars), 1, 1000),
    speechChars: LIMITS.speechChars,
    replyChars: LIMITS.replyChars,
  };
}

function str(value) {
  return typeof value === "string" ? value.trim() : "";
}

function num(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}
