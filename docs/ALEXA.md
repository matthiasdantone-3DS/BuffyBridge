# Skill Alexa "Buffy": creazione e prova

Serve un account Amazon Developer (gratuito), lo stesso account Amazon dei dispositivi
Echo di Matthias, e il Worker gia pubblicato (vedi `README.md`, passo 2).

## 1. Creare la skill

1. Apri <https://developer.amazon.com> e accedi con l'account Amazon dei tuoi Echo.
   Se richiesto, completa il profilo (paese Italia, indirizzo) e accetta i termini.
2. Apri **Alexa Skills Kit** → **Developer Console** → **Create Skill**.
3. Nome: `Buffy`. Lingua principale: **Italiano (IT)**. Modello: **Personalizzato
   (Custom)**. Hosting: **Provision your own (fornito da te)**. Clicca **Create**.

## 2. Modello di interazione

Nella scheda **Build** → **Interaction Model** → **JSON Editor**: cancella il
contenuto, incolla `alexa/interaction-model.json`, poi **Save Model** → **Build Skill**.

L'invocazione e `buffy`. Gli intenti sono:

| Intento | Esempio | Cosa fa |
| --- | --- | --- |
| `ApriIntent` | "Alexa, apri Buffy" poi "iniziamo" | Saluto e invito a chiedere |
| `ChiediIntent` (slot `frase`) | "chiedi a Buffy che ore sono" | Scrive la frase in `bridge/inbox.json`, aspetta e legge la risposta |
| `RipetiIntent` | "ripeti" | Rilegge l'ultima risposta, o dice "Sto controllando..." |
| `ChiudiIntent` | "chiudi" | Chiude la sessione |
| `AMAZON.HelpIntent`, `StopIntent`, `CancelIntent`, `FallbackIntent` | "aiuto", "stop" | Comportamento standard |

Nota: la frase di esempio "Alexa, chiedi a Buffy ..." dipende da come Alexa riconosce
l'invocazione in una frase sola. Se non parte, usa la forma sicura:
"Alexa, apri Buffy" e poi "chiedi ...".

## 3. Endpoint HTTPS

Nella scheda **Build** → **Endpoint** → **HTTPS**:

- Default Region: `https://buffybridge.tuosottodominio.workers.dev/alexa`
  (sostituisci il sottodominio con il tuo).
- Certificato: scegli l'opzione con certificato wildcard / di CA attendibile
  (`*.workers.dev` ha un certificato valido). Se la console rifiuta l'URL, collega un
  dominio tuo al Worker e usa quello.
- **Save Endpoints** → **Build Skill**.

Il file `alexa/skill.json` e un manifest di riferimento per ASK CLI: se usi la console
non serve, compila i campi a mano come sopra. Se usi ASK CLI, sostituisci prima l'URL
`REPLACE-WITH-YOUR-WORKER` in quel file.

## 4. Collegare l'ID skill al Worker

Nella console copia l'ID skill (formato `amzn1.ask.skill....`, visibile in **Build** o
**Overview**). Poi:

```bash
cd worker
npx wrangler secret put ALEXA_SKILL_ID
npx wrangler deploy
```

Da ora il Worker rifiuta le richieste che non arrivano da questa skill (`403`).

## 5. Provare nel simulatore

Scheda **Test**: imposta **Skill testing** su **Development**. Nel simulatore scrivi:

1. `apri Buffy` → "Ciao! Sono Buffy. Cosa vuoi chiedermi?"
2. `chiedi a Buffy che ore sono` → la risposta di Buffy, oppure "Sto controllando,
   chiedimelo tra poco." se il watcher non risponde entro 6,5 secondi.
3. Controlla su GitHub che `bridge/inbox.json` contenga la frase con `from: "alexa"`
   e che il watcher scriva `bridge/outbox.json` con lo stesso `id` in `replyTo`.
4. `ripeti` → rilegge la risposta appena arrivata.
5. `chiudi` → "A dopo!".

## 6. Provare su un dispositivo Echo

- Il dispositivo deve essere registrato allo **stesso account Amazon** usato nella
  console e avere la lingua **italiana**.
- Di': **"Alexa, apri Buffy"**. In modalita di sviluppo la skill funziona su tutti i
  dispositivi di questo account, senza inviare la skill in revisione o pubblicazione.
- Se un Echo non trova la skill: controlla account e lingua nelle impostazioni
  dell'app Alexa; riavvia la skill con "Alexa, apri Buffy".
- Per rendere la skill pubblica per altri utenti servirebbe la revisione di Amazon e
  non e necessaria per uso personale.

## Problemi comuni

| Sintomo | Causa probabile | Rimedio |
| --- | --- | --- |
| Alexa dice che la skill non risponde / errore | URL sbagliato o Worker non pubblicato | Controlla `curl https://.../health` e l'URL in Endpoint |
| "Non riesco a contattare il ponte GitHub" | `GITHUB_TOKEN` mancante, scaduto o senza permessi Contents su `BuffyBridge` | Rifai il token e `npx wrangler secret put GITHUB_TOKEN` |
| "Sto controllando..." sempre | Il watcher non scrive `bridge/outbox.json` con `replyTo` uguale all'`id` | Vedi `PROTOCOL.md` e il passo 3 del README |
| Test nel simulatore ok, Echo no | Account diverso o lingua non italiana | Usa lo stesso account e lingua italiano |
| `403` nei log del Worker | `ALEXA_SKILL_ID` non corrisponde alla skill | Ricopia l'ID skill esatto e ripubblica il Worker |
