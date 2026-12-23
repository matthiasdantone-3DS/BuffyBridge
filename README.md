# BuffyBridge

Ponte tra **Alexa / Apple Watch** e **Buffy** (l'assistente dentro Freebuff), costruito
sopra un repository GitHub pubblico. Buffy non ha un'API pubblica: il worker scrive la
domanda in un file JSON del repository, il watcher di Matthias la passa a Buffy, e la
risposta torna in un altro file JSON. Il worker la legge ad alta voce.

```
Alexa / Apple Watch
        │  https
        ▼
Cloudflare Worker  ──scrive──▶  bridge/inbox.json  ──▶  watcher + Buffy
        │                                                     │
        └──legge──  bridge/outbox.json  ◀──scrive──────────────┘
        │
        ▼
voce Alexa / risposta Watch
```

## Contenuto del repository

| Percorso | Cosa contiene |
| --- | --- |
| `worker/src/index.js` | Worker Cloudflare: rotte `/health`, `/alexa`, `/watch`, `/repeat` |
| `worker/src/alexa.js` | Endpoint e logica della skill Alexa |
| `worker/src/watch.js` | Endpoint per Apple Watch / Comandi rapidi e per "ripeti" |
| `worker/src/bridge.js` | Scrittura domanda, attesa risposta, lettura ultima risposta |
| `worker/src/github.js` | Client GitHub Contents API (solo file JSON del ponte) |
| `worker/src/config.js`, `util.js` | Configurazione, limiti, confronto sicuro dei token |
| `worker/wrangler.toml` | Configurazione Worker (nessun segreto dentro) |
| `worker/test/*.test.mjs` | Test automatici con GitHub simulato (`npm test`) |
| `alexa/interaction-model.json` | Modello di interazione italiano (invocazione `buffy`, intenti) |
| `alexa/skill.json` | Manifest della skill per ASK CLI (endpoint da sostituire) |
| `bridge/inbox.json`, `bridge/outbox.json` | Canale del ponte (domanda e risposta) |
| `docs/ALEXA.md` | Passi per creare e provare la skill nella console Amazon |
| `watch/CHIEDIBUFFY.md` | Ricetta passo passo per Comandi rapidi su iPhone e Watch |
| `PROTOCOL.md` | Contratto tra worker e watcher (formato dei file JSON) |

## Endpoint del Worker

Tutti sotto `https://buffybridge.<sottodominio>.workers.dev`.

| Metodo e percorso | A chi serve | Autenticazione | Cosa fa |
| --- | --- | --- | --- |
| `GET /health` | verifica | nessuna | `{"ok":true}` |
| `POST /alexa` | skill Alexa | controllo facoltativo di `ALEXA_SKILL_ID` | Riceve la frase, scrive `inbox.json`, aspetta la risposta, risponde in JSON Alexa |
| `POST /watch` | Apple Watch / Comandi rapidi | `Authorization: Bearer BRIDGE_TOKEN` | Corpo `{"text":"...","waitMs":15000}`; risponde `{"ok":true,"status":"ok","reply":"..."}` oppure `status:"pending"` |
| `GET` o `POST /repeat` | Watch, test | `Authorization: Bearer BRIDGE_TOKEN` | Legge l'ultima risposta da `outbox.json`; se manca dice "Sto controllando..." |

- **Tempo di attesa Alexa**: 6,5 s (`ALEXA_WAIT_MS`). Alexa chiude la richiesta se la
  risposta tarda piu di circa 8 secondi, quindi 6,5 s e un margine sicuro.
- **Tempo di attesa Watch**: 15 s (`WATCH_WAIT_MS`), modificabile con `waitMs` fino
  a 20 s.
- **Risposta non pronta**: Alexa dice "Sto controllando, chiedimelo tra poco." e la
  richiesta resta in `bridge/inbox.json`; poco dopo "ripeti" legge la risposta.
- **Limiti**: 500 caratteri per domanda (`MAX_CHARS`), 4000 per la risposta, 2500
  caratteri letti da Alexa. Dettagli del protocollo in [PROTOCOL.md](PROTOCOL.md).

## Passi manuali per Matthias

### 1. Creare il token GitHub (solo per questo repository)

GitHub → **Settings** → **Developer settings** → **Personal access tokens** →
**Fine-grained tokens** → **Generate new token**.

- Nome `buffybridge-worker`, scadenza a piacere (per esempio 90 giorni).
- **Resource owner**: `MatthiasDantone-3DS`.
- **Repository access**: **Only select repositories** → `BuffyBridge` e nessun altro.
- **Repository permissions** → **Contents**: **Read and write** (Metadata read-only
  viene attivato da solo). Nessun altro permesso.
- Copia il valore (`github_pat_...`): va solo nel segreto `GITHUB_TOKEN` del Worker,
  mai in un file del repository.

### 2. Pubblicare il Worker su Cloudflare

Serve un account Cloudflare gratuito. Nella cartella `worker/`:

```bash
cd worker
npm install
npx wrangler login
npx wrangler secret put GITHUB_TOKEN     # token del passo 1
npx wrangler secret put BRIDGE_TOKEN     # segreto lungo e casuale
npx wrangler secret put ALEXA_SKILL_ID   # ID skill del passo 4 (amzn1.ask.skill...)
npx wrangler deploy
```

Per generare il `BRIDGE_TOKEN`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Al primo deploy Cloudflare puo chiedere di scegliere un sottodominio `workers.dev` e
stampa l'URL del Worker, per esempio `https://buffybridge.tuosottodominio.workers.dev`.
Verifica: `curl https://buffybridge.tuosottodominio.workers.dev/health` → `{"ok":true}`.

I valori `GITHUB_OWNER`, `GITHUB_REPO`, `GITHUB_BRANCH`, `ALEXA_WAIT_MS`,
`WATCH_WAIT_MS`, `POLL_MS`, `MAX_CHARS` stanno in `worker/wrangler.toml` (`[vars]`) e
non sono segreti. I segreti vivono solo in Cloudflare (in locale vanno in
`worker/.dev.vars`, ignorato da git).

Alternativa senza terminale: nella dashboard Cloudflare crea un Worker, incolla i file
di `worker/src/` (rispettando i nomi), poi in **Settings → Variables and Secrets**
aggiungi `GITHUB_TOKEN`, `BRIDGE_TOKEN`, `ALEXA_SKILL_ID` come **Secret** e le
variabili di `[vars]` come testo.

### 3. Collegare il watcher di Buffy (lato Buffy)

Il ponte funziona in due direzioni solo se il watcher reagisce a `bridge/inbox.json` e
scrive `bridge/outbox.json` con `replyTo` uguale all'`id` della richiesta (formato ed
esempio curl in [PROTOCOL.md](PROTOCOL.md)).

- Il watcher deve accorgersi dei nuovi commit su `bridge/inbox.json` (non solo delle
  issue) e rispondere entro 6,5 secondi per la voce immediata; se risponde dopo,
  l'utente usa "ripeti".
- I commit del Worker sono firmati `BuffyBridge <buffybridge@users.noreply.github.com>`:
  se il watcher filtra per autore, aggiungi questo nome.
- Il watcher usa un proprio token GitHub in scrittura, con soli permessi Contents su
  `BuffyBridge`.
- Se il watcher attuale guarda solo issue o non puo scrivere `outbox.json`, va
  adattato: senza questo passo la domanda arriva a Buffy ma la risposta non torna.

### 4. Creare la skill Alexa

Guida completa: [docs/ALEXA.md](docs/ALEXA.md). In breve: developer.amazon.com →
Alexa Skills Kit → Create Skill (nome `Buffy`, lingua italiano, modello Custom,
"Provision your own") → incolla `alexa/interaction-model.json` nel JSON Editor →
Endpoint HTTPS `https://.../alexa` → copia l'ID skill (`amzn1.ask.skill...`) in
`ALEXA_SKILL_ID` → Build → Test (Development). Sul dispositivo Echo serve lo stesso
account Amazon, in italiano: "Alexa, apri Buffy". Non serve pubblicare la skill.

### 5. Apple Watch e iPhone (Comandi rapidi)

Guida completa: [watch/CHIEDIBUFFY.md](watch/CHIEDIBUFFY.md). In breve: su iPhone crea
il comando `Chiedi a Buffy` con **Detta testo** → **URL** `https://.../watch` →
**Ottieni contenuto di URL** (POST, `Authorization: Bearer BRIDGE_TOKEN`, corpo JSON
con `text`) → **Ottieni valore dal dizionario** (`reply`) → **Parla testo**; poi
attiva **Mostra su Apple Watch** ed eventualmente la complicazione del quadrante.
Un'app watchOS nativa richiede Mac con Xcode e account Apple Developer a pagamento e
non si puo pubblicare da qui.

### 6. Verifica rapida con curl

```bash
curl -s -X POST https://buffybridge.tuosottodominio.workers.dev/watch \
  -H "Authorization: Bearer $BRIDGE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"text":"Ciao Buffy","waitMs":5000}'

curl -s https://buffybridge.tuosottodominio.workers.dev/repeat \
  -H "Authorization: Bearer $BRIDGE_TOKEN"
```

Su PowerShell usa `curl.exe`. Se la risposta e `"status":"pending"`, il ponte funziona
ma Buffy non ha risposto in tempo (vedi passo 3).

## Sicurezza

- Nessun token o segreto e scritto nel codice o nel repository: solo segreti Cloudflare
  (`wrangler secret put`) e, in locale, `worker/.dev.vars` (ignorato da git).
- `GITHUB_TOKEN`: fine-grained, solo repository `BuffyBridge`, solo Contents (Read and
  write). Se sospetti una fuga, revocalo da GitHub e creane un altro.
- `BRIDGE_TOKEN`: segreto condiviso tra Worker, Watch e `/repeat`; confrontato in tempo
  costante. Senza token si riceve `401`.
- `ALEXA_SKILL_ID`: se impostato, il Worker accetta solo le richieste della skill Alexa
  di Matthias. Consigliato.
- Input limitato: corpo massimo 16 KB, domanda massima 500 caratteri, risposta massima
  4000, caratteri di controllo rimossi. Risposte con `Cache-Control: no-store`.
- Il repository e pubblico: chiunque puo leggere `bridge/inbox.json` e
  `bridge/outbox.json`. Non scrivere dati privati o segreti nelle domande o risposte.

## Test locali

```bash
cd worker
npm test
```

12 test con un GitHub simulato: salute, intenti Alexa, attesa e stato "pending",
"ripeti", token del Watch, validazione input, troncamento risposte. Nessuna rete e
nessuna credenziale richiesta.
