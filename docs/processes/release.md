# Rilascio

Non esiste una procedura di rilascio automatica da eseguire in locale.
Pubblicazione, tag, rilascio e `claudecode best setup` sul profilo reale
richiedono l'approvazione esplicita dell'utente (vedi `AGENTS.md`).

Elementi osservati nel repository:

- La versione è in `VERSION`; le modifiche si annotano in `CHANGELOG.md` (sezione `Unreleased`) e le note in `docs/releases/`.
- La formula stabile punta all'archivio del tag pubblicato (`Formula/opencode-team.rb`).
- Il workflow `.github/workflows/homebrew-install.yml` parte su tag `v*` e su avvio manuale; i suoi input descrivono le fasi di qualificazione e pubblicazione.
- Rollback e aggiornamento del profilo ClaudeCode BEST: `bash tests/claudecode-rollback.sh <revisione>` (HOME temporanea, rete) e `bash tests/claudecode-controlled-install.sh backup|verify|restore` per il profilo reale, dopo aver chiuso le sessioni BEST.

Da definire: sequenza esatta di tag, calcolo dello SHA-256 e aggiornamento del tap, non documentata in un unico punto.
