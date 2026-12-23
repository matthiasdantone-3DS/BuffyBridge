# Chiedi a Buffy su Apple Watch (e iPhone)

Si costruisce con l'app **Comandi rapidi (Shortcuts)** di Apple: niente Mac, niente
Xcode. Il comando si crea una volta sull'iPhone, si sincronizza da solo con il Watch
e si lancia dal polso.

## Cosa serve prima

- Il worker BuffyBridge pubblicato su Cloudflare, per esempio
  `https://buffybridge.tuosottodominio.workers.dev`.
- Il valore del segreto `BRIDGE_TOKEN` (quello che hai messo con
  `npx wrangler secret put BRIDGE_TOKEN`). Tienilo in un gestore di password, non in
  un file del repository.

## Creare il comando "Chiedi a Buffy" sull'iPhone

Apri **Comandi rapidi** → **+** (nuovo comando) → rinomina in `Chiedi a Buffy`.
Aggiungi le azioni in quest'ordine (cerca il nome nell'elenco azioni):

1. **Detta testo** (Dictate Text). Il risultato si chiama "Testo dettato".
2. **URL**: incolla

   ```
   https://buffybridge.tuosottodominio.workers.dev/watch
   ```

3. **Ottieni contenuto di URL** (Get Contents of URL):
   - Tocca la freccia per espandere.
   - Metodo: **POST**.
   - Intestazioni (Headers), aggiungi due righe:
     - `Authorization` → `Bearer IL_TUO_BRIDGE_TOKEN`
     - `Content-Type` → `application/json`
   - Corpo della richiesta (Request Body): scegli **JSON** (o "File" → JSON) e aggiungi
     un campo:
     - chiave `text` → valore: la variabile magica **Testo dettato**
     - (facoltativo) chiave `waitMs` → valore `15000`
4. **Ottieni valore dal dizionario** (Get Dictionary Value): valore = chiave `reply`,
   dizionario = **Contenuto di URL** (il risultato dell'azione 3).
5. **Se** (If): "Valore del dizionario ha qualsiasi valore" →
   - **Parla testo** (Speak Text): valore = **Valore del dizionario**.
   - Altrimenti: **Parla testo**: `Sto controllando, chiedimelo tra poco.`

   In alternativa a "Parla testo" puoi usare **Mostra risultato** (Show Result) per
   leggere la risposta sullo schermo. "Parla testo" usa lo speaker dell'orologio o le
   cuffie collegate.
6. (Facoltativo) Per rileggere l'ultima risposta crea un secondo comando
   `Ripeti Buffy` con una sola azione: **Ottieni contenuto di URL** → GET su
   `https://buffybridge.tuosottodominio.workers.dev/repeat` con la stessa intestazione
   `Authorization`, seguito da **Ottieni valore dal dizionario** (chiave `reply`) e
   **Parla testo**. Se la risposta non e pronta, `reply` e vuoto e dici
   "Sto controllando, chiedimelo tra poco."

Tocca il pulsante **Esegui** nell'iPhone per provare: dovrebbe chiedere di dettare,
inviare il testo e leggere la risposta.

## Metterlo sul polso

1. Sull'iPhone, in **Comandi rapidi**, apri il comando → tocca **...** o l'icona
   **(i)** → attiva **Mostra su Apple Watch**. Il comando arriva sul Watch tramite
   iCloud.
2. Sul Watch: apri l'app **Comandi rapidi** e tocca `Chiedi a Buffy`.
   La prima volta il Watch chiede il permesso di usare la rete e il microfono:
   accetta.
3. Per averlo sulla schermata dell'orologio: tieni premuto sul quadrante → **Modifica**
   → scegli la posizione di un quadrante (complicazione) → **Comandi rapidi** →
   scegli `Chiedi a Buffy`. Poi basta un tocco sul quadrante.
4. In alternativa di' a Siri sul Watch: **"Ehi Siri, Chiedi a Buffy"** (Siri esegue
   il comando con quel nome). Su Apple Watch Ultra puoi anche assegnarlo al pulsante
   Azione (Impostazioni → Pulsante azione → Comando rapido).

## Limiti reali da conoscere

- **App watchOS nativa**: richiede un Mac con Xcode, un account Apple Developer
  (a pagamento) e la firma del codice. Non si puo creare ne pubblicare da qui. Il
  comando rapido e la strada senza codice.
- **Rete**: l'azione "Ottieni contenuto di URL" gira sul Watch se il Watch ha rete
  (Wi-Fi, cellulare o iPhone vicino). In un posto senza rete il comando fallisce.
- **Tempi**: se `reply` e vuoto, il comando dice "Sto controllando...". La richiesta
  resta in `bridge/inbox.json`; rilancia il comando o usa `Ripeti Buffy` per sentire
  la risposta quando arriva.
- **Dettatura**: la dettatura dura al massimo circa due minuti; il worker accetta
  al massimo 500 caratteri per domanda (variabile `MAX_CHARS`).
- **Sicurezza**: il comando contiene il token `BRIDGE_TOKEN` in chiaro. Chi usa
  l'iPhone o il Watch puo vederlo. Se lo perdi, cambia il segreto con
  `npx wrangler secret put BRIDGE_TOKEN` e aggiorna il comando. Non condividere il
  comando via iCloud con altre persone.
- **Risposte lunghe**: il worker restituisce al massimo 4000 caratteri; la voce di
  Alexa si ferma a 2500 caratteri.
