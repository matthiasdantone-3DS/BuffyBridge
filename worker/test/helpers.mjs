// Shared helpers for BuffyBridge worker tests (GitHub API is mocked).

export function makeGitHubMock(initial = {}, onWrite = null) {
  const files = new Map(Object.entries(initial));
  const calls = [];
  const fetchMock = async (input, init = {}) => {
    const url = typeof input === "string" ? input : input.url;
    const method = (init.method || "GET").toUpperCase();
    calls.push({ url, method });
    const m = /^https:\/\/api\.github\.com\/repos\/([^/]+)\/([^/]+)\/contents\/(.+?)(\?.*)?$/.exec(url);
    if (!m) throw new Error("unexpected fetch: " + url);
    const path = m[3].split("/").map(decodeURIComponent).join("/");
    if (method === "GET") {
      if (!files.has(path)) return new Response(JSON.stringify({ message: "Not Found" }), { status: 404 });
      const text = files.get(path);
      return new Response(
        JSON.stringify({ sha: "sha-" + path, content: Buffer.from(text, "utf8").toString("base64") }),
        { status: 200 }
      );
    }
    if (method === "PUT") {
      const body = JSON.parse(init.body);
      const text = Buffer.from(body.content, "base64").toString("utf8");
      files.set(path, text);
      if (onWrite) onWrite(path, JSON.parse(text), files);
      return new Response(JSON.stringify({ content: { path } }), { status: 201 });
    }
    throw new Error("unexpected method: " + method);
  };
  return { files, calls, fetchMock };
}

export function makeEnv(extra = {}) {
  return {
    GITHUB_TOKEN: "test-token",
    BRIDGE_TOKEN: "watch-secret",
    ALEXA_SKILL_ID: "amzn1.ask.skill.test",
    GITHUB_OWNER: "MatthiasDantone-3DS",
    GITHUB_REPO: "BuffyBridge",
    GITHUB_BRANCH: "main",
    ALEXA_WAIT_MS: "150",
    WATCH_WAIT_MS: "200",
    POLL_MS: "50",
    MAX_CHARS: "500",
    ...extra,
  };
}

export function alexaRequest(intentName, slots = {}, appId = "amzn1.ask.skill.test") {
  return new Request("https://bridge.example/alexa", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      version: "1.0",
      context: { System: { application: { applicationId: appId } } },
      request: { type: "IntentRequest", intent: { name: intentName, slots } },
    }),
  });
}

export function launchRequest() {
  return new Request("https://bridge.example/alexa", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      version: "1.0",
      context: { System: { application: { applicationId: "amzn1.ask.skill.test" } } },
      request: { type: "LaunchRequest" },
    }),
  });
}

export function watchRequest(body, token = "watch-secret", method = "POST", path = "/watch") {
  const headers = { "Content-Type": "application/json" };
  if (token !== null) headers.Authorization = `Bearer ${token}`;
  return new Request(`https://bridge.example${path}`, {
    method,
    headers,
    body: method === "POST" ? JSON.stringify(body) : undefined,
  });
}

export const seedFiles = {
  "bridge/inbox.json": JSON.stringify({
    id: "seed-0000",
    text: "",
    from: "setup",
    createdAt: "2026-12-23T00:00:00.000Z",
  }),
  "bridge/outbox.json": JSON.stringify({
    replyTo: "seed-0000",
    text: "Ponte BuffyBridge pronto.",
    updatedAt: "2026-12-23T00:00:00.000Z",
  }),
};

export function replyOnWrite(text) {
  return (path, json, files) => {
    if (path === "bridge/inbox.json") {
      files.set(
        "bridge/outbox.json",
        JSON.stringify({ replyTo: json.id, text, updatedAt: new Date().toISOString() })
      );
    }
  };
}
