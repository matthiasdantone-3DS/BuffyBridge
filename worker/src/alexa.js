// Alexa custom skill endpoint: JSON in, JSON out.

import { askBuffy, lastReplyOrPending } from "./bridge.js";
import {
  GITHUB_ERROR_SPEECH,
  HELP,
  NO_REPLY_SPEECH,
  PENDING_SPEECH,
  WELCOME,
  cleanText,
  json,
  safeEqual,
  speechText,
} from "./util.js";

export async function handleAlexa(request, cfg) {
  if (request.method !== "POST") {
    return json({ ok: false, error: "method_not_allowed" }, 405);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "bad_json" }, 400);
  }

  // Accept requests only from our skill, when ALEXA_SKILL_ID is set.
  const appId =
    (body && body.context && body.context.System && body.context.System.application && body.context.System.application.applicationId) ||
    (body && body.session && body.session.application && body.session.application.applicationId) ||
    "";
  if (cfg.alexaSkillId && !(await safeEqual(appId, cfg.alexaSkillId))) {
    return json({ ok: false, error: "forbidden" }, 403);
  }

  if (!cfg.token) {
    return alexaResponse({ speech: GITHUB_ERROR_SPEECH, shouldEndSession: true });
  }

  const req = (body && body.request) || {};
  const type = req.type;

  if (type === "LaunchRequest") {
    return alexaResponse({ speech: WELCOME, reprompt: "Cosa vuoi chiedere a Buffy?" });
  }

  if (type === "SessionEndedRequest") {
    return json({ version: "1.0", response: {} });
  }

  if (type === "IntentRequest") {
    const name = (req.intent && req.intent.name) || "";
    const slots = (req.intent && req.intent.slots) || {};

    if (name === "ChiediIntent") {
      const phrase = cleanText((slots.frase && slots.frase.value) || "", cfg.maxChars);
      if (!phrase) {
        return alexaResponse({
          speech: "Cosa vuoi chiedere a Buffy?",
          reprompt: "Cosa vuoi chiedere a Buffy?",
        });
      }
      try {
        const { reply } = await askBuffy(cfg, phrase, "alexa", cfg.alexaWaitMs);
        if (reply) {
          return alexaResponse({
            speech: speechText(reply.text, cfg.speechChars),
            reprompt: "Vuoi chiedere altro a Buffy?",
          });
        }
        return alexaResponse({
          speech: PENDING_SPEECH,
          reprompt: "Puoi dire: ripeti, per sentire la risposta appena arriva.",
        });
      } catch (err) {
        console.error("alexa ask failed:", (err && err.stack) || err);
        return alexaResponse({ speech: GITHUB_ERROR_SPEECH, reprompt: "Vuoi riprovare?" });
      }
    }

    if (name === "ApriIntent") {
      return alexaResponse({ speech: WELCOME, reprompt: "Cosa vuoi chiedere a Buffy?" });
    }

    if (name === "RipetiIntent") {
      try {
        const last = await lastReplyOrPending(cfg);
        if (last.state === "ok") {
          return alexaResponse({
            speech: speechText(last.text, cfg.speechChars),
            reprompt: "Vuoi chiedere altro a Buffy?",
          });
        }
        if (last.state === "pending") {
          return alexaResponse({
            speech: PENDING_SPEECH,
            reprompt: "Puoi dire: ripeti, per sentire la risposta appena arriva.",
          });
        }
        return alexaResponse({
          speech: NO_REPLY_SPEECH,
          reprompt: "Cosa vuoi chiedere a Buffy?",
        });
      } catch (err) {
        console.error("alexa repeat failed:", (err && err.stack) || err);
        return alexaResponse({ speech: GITHUB_ERROR_SPEECH, reprompt: "Vuoi riprovare?" });
      }
    }

    if (name === "ChiudiIntent" || name === "AMAZON.StopIntent" || name === "AMAZON.CancelIntent") {
      return alexaResponse({ speech: "A dopo!", shouldEndSession: true });
    }

    if (name === "AMAZON.HelpIntent") {
      return alexaResponse({ speech: HELP, reprompt: "Cosa vuoi chiedere a Buffy?" });
    }

    return alexaResponse({
      speech: "Non ho capito. " + HELP,
      reprompt: "Cosa vuoi chiedere a Buffy?",
    });
  }

  return alexaResponse({ speech: "Non ho capito.", reprompt: "Cosa vuoi chiedere a Buffy?" });
}

function alexaResponse({ speech, reprompt, shouldEndSession = false }) {
  const response = {
    outputSpeech: { type: "PlainText", text: speech },
    shouldEndSession,
  };
  if (reprompt) {
    response.reprompt = { outputSpeech: { type: "PlainText", text: reprompt } };
  }
  return json({ version: "1.0", response }, 200);
}
