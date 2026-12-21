# ClaudeCode BEST: coordinatore Sonnet contro Opus

Data: 21 dicembre 2026. Revisione del codice: `da1857b` (master) più `tests/claudecode-compare.mjs`.
Claude Code 2.1.348. Una sola esecuzione per caso e per braccio: è un indizio, non una misura.
Nessuna decisione sul modello del coordinatore: la prende l'utente.

## Come è stata fatta

- Sei casi congelati di `tests/fixtures/best-quality/` (Python, Django, tenant, refactor in Go, test in Go, frontend). Ogni caso gira in una copia nuova con `git init` e un commit di partenza.
- Due bracci identici salvo `--model sonnet` o `--model opus`, `--effort medium`: `claude -p`, `--setting-sources ''`, `--strict-mcp-config`, `acceptEdits`, ambiente ripulito dalle variabili `ANTHROPIC_*`, `OPENAI_*` e `CLAUDE_CODE_*`, fast mode spento. System prompt = `teams/claudecode-best/CLAUDE.md` + `orchestration.md`; prompt = `TASK.md`. Strumenti Read, Glob, Grep, Edit, Write, Bash, Agent; vietati WebFetch, WebSearch, `git push` e `curl`; timeout 10 minuti.
- Dopo ogni esecuzione: hash di `TASK.md` e `check.py` (invariati in tutte e 12), diff, poi `python3 -B check.py`.
- Giudice: una chiamata per caso a `claude -p --model fable` (Read, Glob, Grep, effort high) con `TASK.md`, i due diff con etichette A e B assegnate a caso e l'esito di `check.py`. Il verdetto è stato salvato prima di aprire le etichette. Il modello che ha risposto è Fable (`claude-fable-5-2`) in tutti e sei i casi.
- Controllo preliminare (senza modello): Python 3.13.5, Django 5.2.16, Go 1.27.4, Playwright 1.63.0 con Chromium presenti; `check.py` sulle copie intatte coincide con la tabella "Starter preflight" (01 3/5, 02 2/5, 03 3/6, 04 6/6, 05 3/4, 06 1/4). Nessun caso saltato.

## Risultati per caso

| Caso | `check.py` Sonnet | `check.py` Opus | Giudice (etichette rivelate) | Secondi S / O | Token in uscita S / O |
| --- | --- | --- | --- | --- | --- |
| 01 Python | verde | verde | preferisce Opus, di poco (vedi sotto) | 9 / 12 | 783 / 787 |
| 02 Django | verde | verde | pareggio | 10 / 15 | 968 / 1204 |
| 03 Tenant | verde | verde | pareggio | 10 / 15 | 1186 / 1143 |
| 04 Refactor | verde | verde | preferisce Sonnet, di poco | 11 / 19 | 1187 / 1560 |
| 05 Testing | verde | verde | preferisce Opus | 16 / 28 | 1421 / 2205 |
| 06 Frontend | verde | verde | preferisce Opus | 15 / 33 | 1358 / 2952 |

Motivazioni del giudice, in sintesi:

- **01:** codice identico; la preferenza per Opus dipende solo dalla lingua del commento (quello di Sonnet è in italiano, nel resto del file in inglese).
- **02, 03:** equivalenti; differenze solo di stile.
- **04:** nessun difetto serio o moderato in entrambi; Sonnet separa il calcolo dai due punti d'ingresso con un helper privato, Opus fa chiamare `Estimate` da `IssueReceipt`. "La differenza è piccola."
- **05:** produzione identica; Opus ha due test (primo e ultimo cue), Sonnet uno solo. Per il giudice manca a Sonnet il caso dell'ultimo cue (difetto "moderate").
- **06:** per il giudice la versione di Opus ha solo difetti minori; quella di Sonnet ha due difetti "moderate": anteprima che si aggiorna solo su `change`, con lo stato iniziale duplicato tra markup e CSS, e `<h2>` sostituito da un `legend` di solo testo. Lo stesso giudice precisa che i check non coprono ripristino del form né focus.

Nessun difetto "serious" in nessuna delle 12 implementazioni.

Riassunto dei verdetti: Opus 3 (01, 05, 06), Sonnet 1 (04), pareggio 2 (02, 03).

## Totali

| | Sonnet | Opus |
| --- | --- | --- |
| Casi con `check.py` verde | 6 / 6 | 6 / 6 |
| Secondi (somma) | 71 | 122 |
| Turni (somma) | 23 | 26 |
| Token in ingresso (non in cache) | 40 | 44 |
| Token in uscita | 6903 | 9851 |
| Token letti dalla cache | 261234 | 305746 |
| Token scritti in cache | 32559 | 35199 |
| Modelli in `modelUsage` | solo `claude-sonnet-5-5` | solo `claude-opus-5-5` |

Nessuna esecuzione è andata in timeout o in errore, e nessuna ha delegato a un sottoagente (un solo modello in `modelUsage` per esecuzione).

## Quota settimanale (`seven_day`)

Dallo snapshot della statusline del profilo: **2%** prima delle prove (21:44:03Z) e **2%** dopo il giudice (21:52:52Z). Il dato è intero e arrotondato, e lo snapshot si aggiorna quando risponde la sessione del coordinatore, non a ogni chiamata `-p`: il consumo di queste prove è quindi sotto la risoluzione della misura e non è stimabile da qui. Il consumo di Fable per il giudizio non ha un contatore.

## Cosa non è stato verificato

- Una sola esecuzione per caso e braccio: nessuna misura della varianza. Differenze di pochi secondi o di poche centinaia di token non sono interpretabili.
- I casi sono piccoli (3-7 turni, 9-33 secondi): non mettono alla prova la parte che distingue un coordinatore, cioè pianificare, delegare e integrare più parti. Nessuna esecuzione ha usato sottoagenti, quindi l'`orchestration.md` è stata letta ma non esercitata.
- Il giudice ha visto i diff, non i file completi, e non ha eseguito codice; per sua dichiarazione non ha verificato rendering, ripristino del form, SQL generato né `go vet`/`gofmt`. È un solo giudice, Fable, con un solo giudizio per caso, e l'ordine delle etichette è casuale ma una sola volta per caso.
- Il verdetto del caso 01 riguarda un commento, non il codice. Le implementazioni sono per il resto identiche; il risultato dipende dalla lingua del commento e può risentire dell'impostazione `language: italian` comune a entrambi i bracci.
- I bracci hanno ereditato la configurazione del profilo BEST della sessione (agenti e comandi dell'utente) e lo stesso accesso; `--setting-sources ''` esclude impostazioni, hook e permessi. Non ho controllato quali agenti del profilo fossero visibili.
- Tempi e token del giudice non sono stati registrati dallo script. I secondi comprendono l'avvio di `claude -p` e non sono depurati dalla latenza di rete.
- Il frontend (06) è stato valutato dai quattro test di `check.py` e dalla lettura del diff; nessuno ha guardato lo schermo.

I dati grezzi (eventi, diff, esiti dei check, verdetti ed etichette) sono in `~/Sites/Github/brew-opencode-team-compare/`, fuori dal repository.

## Come ripetere

```sh
node tests/claudecode-compare.mjs OUTPUT_DIR sonnet [casi]
node tests/claudecode-compare.mjs OUTPUT_DIR opus [casi]
node tests/claudecode-compare.mjs OUTPUT_DIR judge [casi]
```

Consuma quota Claude. Un caso con `summary.json` o `verdict.md` già presente non viene rieseguito.
