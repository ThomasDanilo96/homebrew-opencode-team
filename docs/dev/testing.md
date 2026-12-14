# Come testare il repository

## 1. Suite locale isolata

Dalla radice del repository su macOS, usa `bash tests/guardrail/runner.sh`
per la suite locale con mock (non verificato). Evita di avviare direttamente
i singoli test della suite perché richiedono l'ambiente preparato dal runner.

Il runner richiede `/usr/bin/sandbox-exec`. Se manca o non è eseguibile,
esce con codice 70 perché non può garantire l'isolamento a livello di sistema.
Usa una HOME temporanea, impedisce la lettura della HOME reale e blocca
le connessioni TCP e UDP. Prima dei test funzionali esegue i controlli
di isolamento di `tests/test_isolation.py` e si ferma se falliscono.

Il primo argomento seleziona il target. Il runner accetta `all` (predefinito),
`smoke`, `maintenance`, `benchmark`, `profile`, `qualification`, `homebrew`,
`compatibility`, `rollback`, `best-routing`, `best-native`, `packaging`, `quota`
e `claudecode`. Il target `rollback` richiede anche `ARCHIVE MANIFEST`.
Il target `quota` usa mock.

## 2. Solo ClaudeCode BEST

`bash tests/guardrail/runner.sh claudecode` — eseguito da una sessione normale
(durata di pochi secondi): tutti i test passano. Dentro un altro sandbox
(ad esempio un agente Codex con sandbox propria) `sandbox_apply` può rispondere
`Operation not permitted` e i test non partono: non è un fallimento del codice.

Dopo i controlli di isolamento, il runner esegue solo
`tests/best-claude-project.test.mjs` (loader, hook `consolidate` e controllo
`docdrift`). `AGENTS.md` include anche `tests/best-claude-handoff.test.mjs`,
ma il runner lo esegue nel target `best-routing` quando si forniscono `CONFIG`,
`AVAILABILITY` e un file `INSTRUCTIONS` esistente.

## 3. Controllo docdrift in sola lettura

`node teams/claudecode-best/docdrift.mjs [radice]` — non verificato.
Omettendo `radice`, lo script usa la radice Git. Cerca in `AGENTS.md`, `CLAUDE.md` e nei
file Markdown sotto `docs/` i percorsi tra backtick la cui prima cartella
esiste nel repository. Se un percorso manca sia rispetto alla radice sia
rispetto al documento, lo segnala ed esce con codice 1. Altrimenti esce
con codice 0. Non scrive file e non usa rete o modello.

## 4. Prove con rete o modello reale

Non eseguire queste prove senza approvazione.

- **rete** — `bash tests/claudecode-smoke.sh` installa in una HOME temporanea (non verificato).
- **rete** — `bash tests/claudecode-rollback.sh ff4491e` aggiorna, disinstalla e ripristina la versione precedente in una HOME temporanea (non verificato).
- **consuma quota** — `node tests/claudecode-trials.mjs` (non verificato).
- **consuma quota** — `python3 tests/claudecode-approval.py` (non verificato).
- **consuma quota** — `python3 tests/claudecode-interactive.py` usa il profilo installato (non verificato).
- **consuma quota** — `node tests/claudecode-compaction.mjs` (non verificato).

## 5. Cosa non dimostra un PASS locale

Come spiega `tests/README.md`, i mock Ruby della formula non dimostrano che
Homebrew riesca a installare e testare davvero il pacchetto. Il PASS locale
non conferma l'esito della CI remota, il funzionamento del modello,
l'autenticazione o l'esecuzione pianificata delle 04:15.
Le verifiche opzionali dei permessi nativi e delle esportazioni di sessioni
Hybrid reali richiedono evidenze esplicite. Uno skip non equivale a un PASS.
