# Protocollo del ponte GitHub

Il worker Cloudflare e il watcher di Buffy parlano solo attraverso due file JSON
nel branch `main` di questo repository pubblico:

| File | Chi lo scrive | Chi lo legge |
| --- | --- | --- |
| `bridge/inbox.json` | Worker (domanda di Alexa o dell'Apple Watch) | Watcher / Buffy |
| `bridge/outbox.json` | Watcher / Buffy (risposta) | Worker (Alexa, Watch, `/repeat`) |

## 1. Richiesta: `bridge/inbox.json`

Il worker scrive questo file a ogni domanda. Contiene sempre una richiesta sola:
l'ultima sostituisce la precedente.

```json
{
  "id": "6f1c2c53-8a8e-4b7c-9d0e-2f7a1b3c4d5e",
  "text": "Che tempo fa a Trento?",
  "from": "alexa",
  "createdAt": "2026-12-23T16:40:00.000Z"
}
```

- `id`: UUID univoco della richiesta. Serve per collegare la risposta.
- `text`: testo dettato dall'utente (massimo 500 caratteri, senza caratteri di controllo).
- `from`: `"alexa"` oppure `"watch"`.
- `createdAt`: data e ora UTC in formato ISO 8601.

Il commit lo firma l'identita `BuffyBridge <buffybridge@users.noreply.github.com>`.
Il token GitHub usato dal worker e comunque quello di Matthias.

## 2. Risposta: `bridge/outbox.json`

Quando il watcher vede un nuovo contenuto in `bridge/inbox.json`, Buffy prepara la
risposta e scrive `bridge/outbox.json` con `replyTo` uguale all'`id` della richiesta:

```json
{
  "replyTo": "6f1c2c53-8a8e-4b7c-9d0e-2f7a1b3c4d5e",
  "text": "A Trento ci sono 4 gradi e piove.",
  "updatedAt": "2026-12-23T16:40:03.000Z"
}
```

Regole:

- `replyTo` deve essere esattamente l'`id` dell'ultima richiesta. Il worker ignora
  risposte con un `replyTo` diverso (cosi una risposta vecchia non viene scambiata
  per quella nuova).
- `text` e la risposta da leggere ad alta voce. Massimo consigliato: 4000 caratteri.
  Alexa legge al massimo i primi 2500 caratteri e poi avvisa che la risposta e lunga.
- Si tiene solo l'ultima risposta: il file viene sovrascritto.
- Campi alternativi accettati dal worker: `id` o `requestId` invece di `replyTo`;
  `reply` o `message` invece di `text`. Usa comunque i nomi principali.
- Il watcher non deve rispondere a `"from": "setup"` (richiesta seme iniziale).

## 3. Cosa vede il worker

- Domanda: scrive `inbox.json`, poi rilegge `outbox.json` ogni 700 ms fino al
  tempo massimo (6,5 s per Alexa, 15 s per il Watch, regolabile).
- Se trova una risposta con `replyTo` uguale all'`id`, la restituisce.
- Se il tempo scade, restituisce lo stato `pending` ("Sto controllando, chiedimelo
  tra poco"). La richiesta resta in `inbox.json`; quando Buffy scrive `outbox.json`,
  il comando "ripeti" (Alexa) o `GET /repeat` (Watch) porta la risposta.
- "Ripeti" legge `outbox.json`: se la risposta corrisponde all'ultima richiesta la
  legge, altrimenti dice che sta ancora controllando.

## 4. Esempio di risposta del watcher con curl

Non salvare il token nel repository. Metti il token in una variabile d'ambiente
locale (`GITHUB_TOKEN`), con permesso solo su questo repository e Contents: Read and write.

```bash
# 1. Leggi la richiesta
curl -s -H "Authorization: Bearer $GITHUB_TOKEN" \
  -H "Accept: application/vnd.github+json" \
  https://api.github.com/repos/MatthiasDantone-3DS/BuffyBridge/contents/bridge/inbox.json

# 2. Scrivi la risposta (copia lo SHA restituito dal GET precedente)
BODY=$(printf '{\n  "replyTo": "%s",\n  "text": "%s",\n  "updatedAt": "%s"\n}\n' \
  "$REQUEST_ID" "$REPLY_TEXT" "$(date -u +%Y-%m-%dT%H:%M:%SZ)")
curl -s -X PUT -H "Authorization: Bearer $GITHUB_TOKEN" \
  -H "Accept: application/vnd.github+json" \
  -H "Content-Type: application/json" \
  https://api.github.com/repos/MatthiasDantone-3DS/BuffyBridge/contents/bridge/outbox.json \
  -d "$(jq -n --arg msg "bridge: risposta $REQUEST_ID" --arg content "$(printf '%s' "$BODY" | base64 -w0)" --arg sha "$OUTBOX_SHA" \
        '{message: $msg, content: $content, sha: $sha, branch: "main", committer: {name: "BuffyBridge", email: "buffybridge@users.noreply.github.com"}, author: {name: "BuffyBridge", email: "buffybridge@users.noreply.github.com"}}')"
```

## 5. Nota per il watcher esistente

Il watcher di Matthias deve:

1. Accorgersi dei nuovi commit su `bridge/inbox.json` (non solo delle issue).
2. Passare il testo a Buffy.
3. Scrivere `bridge/outbox.json` con `replyTo` uguale all'`id`.

Se il watcher filtra per autore (per esempio "solo contenuti scritti da fuori"),
tieni presente che il worker firma i commit come `BuffyBridge`. Aggiungi quel nome
al filtro, oppure fai reagire il watcher a qualsiasi nuovo commit su `bridge/inbox.json`.
Se il watcher guarda solo le issue, il ponte a file JSON non funziona finche non
viene adattato (vedi `README.md`, passo 3).
