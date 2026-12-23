import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { alexaRequest, launchRequest, makeEnv, makeGitHubMock, replyOnWrite, seedFiles } from "./helpers.mjs";

let originalFetch;

beforeEach(() => {
  originalFetch = globalThis.fetch;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test("GET /health returns ok", async () => {
  const res = await worker.fetch(new Request("https://bridge.example/health"), makeEnv());
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true, service: "BuffyBridge" });
});

test("Alexa ChiediIntent writes inbox and speaks the matching outbox reply", async () => {
  const mock = makeGitHubMock(seedFiles, replyOnWrite("Ciao Matthias, sono Buffy."));
  globalThis.fetch = mock.fetchMock;

  const res = await worker.fetch(
    alexaRequest("ChiediIntent", { frase: { name: "frase", value: "ciao Buffy" } }),
    makeEnv()
  );
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.response.outputSpeech.text, "Ciao Matthias, sono Buffy.");
  assert.equal(body.response.shouldEndSession, false);
  const inbox = JSON.parse(mock.files.get("bridge/inbox.json"));
  assert.equal(inbox.text, "ciao Buffy");
  assert.equal(inbox.from, "alexa");
  assert.ok(inbox.id);
});

test("Alexa ChiediIntent says pending after the timeout and keeps the request in GitHub", async () => {
  const mock = makeGitHubMock(seedFiles);
  globalThis.fetch = mock.fetchMock;

  const res = await worker.fetch(
    alexaRequest("ChiediIntent", { frase: { name: "frase", value: "che ore sono" } }),
    makeEnv({ ALEXA_WAIT_MS: "80" })
  );
  const body = await res.json();
  assert.equal(body.response.outputSpeech.text, "Sto controllando, chiedimelo tra poco.");
  const inbox = JSON.parse(mock.files.get("bridge/inbox.json"));
  assert.equal(inbox.text, "che ore sono");
  // Ripeti while the reply is missing still says pending.
  const rep = await worker.fetch(alexaRequest("RipetiIntent"), makeEnv({ ALEXA_WAIT_MS: "80" }));
  const repBody = await rep.json();
  assert.equal(repBody.response.outputSpeech.text, "Sto controllando, chiedimelo tra poco.");
});

test("Alexa RipetiIntent reads the reply written later by Buffy", async () => {
  const mock = makeGitHubMock(seedFiles);
  globalThis.fetch = mock.fetchMock;

  // First ask times out.
  await worker.fetch(
    alexaRequest("ChiediIntent", { frase: { name: "frase", value: "domanda lunga" } }),
    makeEnv({ ALEXA_WAIT_MS: "80" })
  );
  const inbox = JSON.parse(mock.files.get("bridge/inbox.json"));
  // Buffy answers later.
  mock.files.set(
    "bridge/outbox.json",
    JSON.stringify({ replyTo: inbox.id, text: "Ecco la risposta di Buffy.", updatedAt: new Date().toISOString() })
  );
  const res = await worker.fetch(alexaRequest("RipetiIntent"), makeEnv());
  const body = await res.json();
  assert.equal(body.response.outputSpeech.text, "Ecco la risposta di Buffy.");
});

test("Alexa rejects a request from another skill when ALEXA_SKILL_ID is set", async () => {
  const mock = makeGitHubMock(seedFiles);
  globalThis.fetch = mock.fetchMock;
  const res = await worker.fetch(
    alexaRequest("ChiediIntent", { frase: { name: "frase", value: "ciao" } }, "amzn1.ask.skill.other"),
    makeEnv()
  );
  assert.equal(res.status, 403);
  assert.equal(mock.calls.length, 0);
});

test("Alexa Launch, Help and Chiudi intents", async () => {
  const mock = makeGitHubMock(seedFiles);
  globalThis.fetch = mock.fetchMock;

  const launch = await worker.fetch(launchRequest(), makeEnv());
  assert.match((await launch.json()).response.outputSpeech.text, /Sono Buffy/);

  const help = await worker.fetch(alexaRequest("AMAZON.HelpIntent"), makeEnv());
  assert.match((await help.json()).response.outputSpeech.text, /chiedi a Buffy/);

  const close = await worker.fetch(alexaRequest("ChiudiIntent"), makeEnv());
  assert.equal((await close.json()).response.shouldEndSession, true);
});

test("Long replies are shortened for Alexa speech", async () => {
  const mock = makeGitHubMock(seedFiles, replyOnWrite("parola ".repeat(400)));
  globalThis.fetch = mock.fetchMock;
  const res = await worker.fetch(
    alexaRequest("ChiediIntent", { frase: { name: "frase", value: "racconta" } }),
    makeEnv()
  );
  const body = await res.json();
  assert.ok(body.response.outputSpeech.text.length <= 2600);
  assert.match(body.response.outputSpeech.text, /troppo lunga/);
});

test("Unknown route returns 404", async () => {
  const res = await worker.fetch(new Request("https://bridge.example/nope"), makeEnv());
  assert.equal(res.status, 404);
});
