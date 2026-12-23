// Shared helpers for BuffyBridge.

export const PENDING_SPEECH = "Sto controllando, chiedimelo tra poco.";
export const NO_REPLY_SPEECH = "Non ho ancora una risposta da leggere. Chiedimi qualcosa.";
export const WELCOME = "Ciao! Sono Buffy. Cosa vuoi chiedermi?";
export const HELP =
  "Puoi dire: chiedi a Buffy una domanda, oppure ripeti per sentire di nuovo l'ultima risposta, oppure chiudi.";
export const GITHUB_ERROR_SPEECH =
  "Non riesco a contattare il ponte GitHub in questo momento. Riprova tra poco.";

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export async function readJson(request) {
  const text = await request.text();
  if (text.length > 16384) return null;
  try {
    const data = JSON.parse(text);
    return data && typeof data === "object" ? data : null;
  } catch {
    return null;
  }
}

export async function isBridgeAuthorized(request, cfg) {
  if (!cfg.bridgeToken) return false;
  const auth = request.headers.get("authorization") || "";
  const match = /^Bearer\s+(.+)$/i.exec(auth.trim());
  const token = match ? match[1].trim() : String(request.headers.get("x-bridge-token") || "").trim();
  return safeEqual(token, cfg.bridgeToken);
}

export async function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || !a || !b) return false;
  const enc = new TextEncoder();
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(a)),
    crypto.subtle.digest("SHA-256", enc.encode(b)),
  ]);
  const va = new Uint8Array(ha);
  const vb = new Uint8Array(hb);
  let diff = 0;
  for (let i = 0; i < va.length; i++) diff |= va[i] ^ vb[i];
  return diff === 0;
}

export function cleanText(value, maxChars) {
  return String(value ?? "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxChars);
}

export function speechText(value, maxChars) {
  const text = cleanText(value, maxChars + 1);
  if (text.length <= maxChars) return text || NO_REPLY_SPEECH;
  return text.slice(0, maxChars).replace(/\s+\S*$/, "") + ". La risposta e troppo lunga, chiedi un riassunto.";
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function encodeBase64Utf8(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

export function decodeBase64Utf8(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}
