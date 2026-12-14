# brew-opencode-team

Formula Homebrew con due prodotti separati: OpenCode Team (`bin/opencode-team`,
`shared/`) e ClaudeCode BEST (`bin/claudecode`, `teams/claudecode-best/`).
Indice della documentazione: [docs/README.md](docs/README.md).

## Test

- `bash tests/guardrail/runner.sh`: suite locale isolata (macOS). I test non si
  eseguono direttamente: vedi [tests/README.md](tests/README.md).
- `bash tests/guardrail/runner.sh claudecode`: solo ClaudeCode BEST (esegue solo `tests/best-claude-project.test.mjs`, con loader, hook `consolidate` e controllo `docdrift`; `tests/best-claude-handoff.test.mjs` gira nel target `best-routing`, solo se gli si passa un file di istruzioni: vedi [docs/dev/testing.md](docs/dev/testing.md)).
- `node teams/claudecode-best/docdrift.mjs [radice]`: percorsi citati nei documenti che non esistono più (sola lettura).
- `python3 tests/claudecode-awaken.py`: schermata d'avvio su pty reale con `claude` finto (nessuna rete, nessun modello).
- `node tests/claudecode-native.mjs`: binario Claude Code reale con API simulata.
- `bash tests/claudecode-smoke.sh`: installazione in una HOME temporanea (rete).
- `node tests/claudecode-trials.mjs`: prove con modello reale, **consumano quota**.
- `bash tests/claudecode-rollback.sh ff4491e`: aggiornamento, disinstallazione e ritorno alla versione precedente in una HOME temporanea (rete).
- `python3 tests/claudecode-approval.py`, `python3 tests/claudecode-interactive.py` (usa il profilo installato) e `node tests/claudecode-compaction.mjs`: prove con modello reale, **consumano quota**.
- `bash tests/claudecode-controlled-install.sh backup|verify|restore`: copia e ripristino del profilo reale (chiudere prima le sessioni BEST).

## Vincoli

- Nessuna pubblicazione, tag, rilascio o `claudecode best setup` sul profilo
  reale senza approvazione.
- Non indebolire le protezioni su autenticazione, spesa e permessi del launcher.
- ClaudeCode BEST e OpenCode non condividono configurazione né credenziali.
