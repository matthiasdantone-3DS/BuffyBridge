import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { makeEnv, makeGitHubMock, replyOnWrite, seedFiles, watchRequest } from "./helpers.mjs";

let originalFetch;

beforeEach(() => {
  originalFetch = globalThis.fetch;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test("Watch endpoint needs the token and asks Buffy", async () => {
  const mock = makeGitHubMock(seedFiles, replyOnWrite("Risposta per il Watch."));
  globalThis.fetch = mock.fetchMock;
  const env = makeEnv();

  const noAuth = await worker.fetch(watchRequest({ text: "ciao" }, null), env);
  assert.equal(noAuth.status, 401);

  const badAuth = await worker.fetch(watchRequest({ text: "ciao" }, "wrong-secret"), env);
  assert.equal(badAuth.status, 401);

  const ok = await worker.fetch(watchRequest({ text: "ciao dal Watch" }), env);
  assert.equal(ok.status, 200);
  const body = await ok.json();
  assert.equal(body.ok, true);
  assert.equal(body.status, "ok");
  assert.equal(body.reply, "Risposta per il Watch.");
  const inbox = JSON.parse(mock.files.get("bridge/inbox.json"));
  assert.equal(inbox.text, "ciao dal Watch");
  assert.equal(inbox.from, "watch");
});

test("Watch endpoint returns pending and /repeat returns the late reply", async () => {
  const mock = makeGitHubMock(seedFiles);
  globalThis.fetch = mock.fetchMock;
  const env = makeEnv({ WATCH_WAIT_MS: "80" });

  const ask = await worker.fetch(watchRequest({ text: "domanda" }), env);
  const askBody = await ask.json();
  assert.equal(askBody.ok, true);
  assert.equal(askBody.status, "pending");
  assert.equal(askBody.reply, null);
  assert.equal(askBody.message, "Sto controllando, chiedimelo tra poco.");

  const inbox = JSON.parse(mock.files.get("bridge/inbox.json"));
  mock.files.set(
    "bridge/outbox.json",
    JSON.stringify({ replyTo: inbox.id, text: "Risposta tardiva.", updatedAt: new Date().toISOString() })
  );

  const repeat = await worker.fetch(watchRequest({}, "watch-secret", "GET", "/repeat"), env);
  assert.equal(repeat.status, 200);
  const repeatBody = await repeat.json();
  assert.equal(repeatBody.status, "ok");
  assert.equal(repeatBody.reply, "Risposta tardiva.");
});

test("Watch endpoint validates input and config", async () => {
  const mock = makeGitHubMock(seedFiles);
  globalThis.fetch = mock.fetchMock;

  const empty = await worker.fetch(watchRequest({ text: "   " }), makeEnv());
  assert.equal(empty.status, 400);

  const badJson = await worker.fetch(
    new Request("https://bridge.example/watch", {
      method: "POST",
      headers: { Authorization: "Bearer watch-secret", "Content-Type": "application/json" },
      body: "{nope",
    }),
    makeEnv()
  );
  assert.equal(badJson.status, 400);

  const noConfig = await worker.fetch(watchRequest({ text: "ciao" }), makeEnv({ GITHUB_TOKEN: "" }));
  assert.equal(noConfig.status, 500);
});

test("Repeat needs the token", async () => {
  const res = await worker.fetch(watchRequest({}, null, "GET", "/repeat"), makeEnv());
  assert.equal(res.status, 401);
});
