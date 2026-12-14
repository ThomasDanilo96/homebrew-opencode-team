# Rilascio

Non esiste una procedura di rilascio automatica da eseguire in locale.
Pubblicazione, tag, rilascio e `claudecode best setup` sul profilo reale
richiedono l'approvazione esplicita dell'utente (vedi `AGENTS.md`).

Elementi osservati nel repository:

- La versione è in `VERSION`; le modifiche si annotano in `CHANGELOG.md` (sezione `Unreleased`) e le note in `docs/releases/`.
- La formula stabile punta all'archivio del tag pubblicato (`Formula/opencode-team.rb`).
- Il workflow `.github/workflows/homebrew-install.yml` parte su tag `v*` e su avvio manuale; i suoi input descrivono le fasi di qualificazione e pubblicazione.
- Rollback e aggiornamento del profilo ClaudeCode BEST: `bash tests/claudecode-rollback.sh <revisione>` (HOME temporanea, rete) e `bash tests/claudecode-controlled-install.sh backup|verify|restore` per il profilo reale, dopo aver chiuso le sessioni BEST.

Sequenza osservata nella 0.3.17 e ripetuta nella 0.3.18 (ogni passo attende il precedente; `R=ThomasDanilo96/homebrew-opencode-team`):

1. Preparazione su un branch di release (un worktree, per non toccare il WIP): `VERSION`, sezione `## X.Y.Z` del `CHANGELOG.md` (le note della release sono quella sezione), `publishedVersion` e `oldSHA` in `tests/packaging.test.mjs` (versione e SHA-256 dell'archivio della release precedente). Prima di pubblicare: `bash tests/guardrail/runner.sh`, `bash tests/claudecode-smoke.sh`, `bash tests/claudecode-rollback.sh <revisione precedente>`, e una scansione della cronologia da pubblicare (segreti, percorsi personali, identificativi di sessione, email).
2. `git push origin <branch>:master` (solo fast-forward).
3. `gh workflow run "Session Guard runtime qualification" --repo $R --ref master`: qualifica i runtime sullo SHA di `master`.
4. `gh workflow run "Homebrew Install" --repo $R --ref master`: staging prima della pubblicazione.
5. Tag `vX.Y.Z` sul commit pubblicato e `git push origin vX.Y.Z`: avvia la validazione dell'archivio ufficiale (fase B).
6. `gh workflow run "Homebrew Install" --repo $R --ref master -f publish_stable_release=true`: crea la release con i tre runtime e `runtime-lock.json`.
7. Promozione della formula: in `Formula/opencode-team.rb` l'URL e lo SHA-256 dell'archivio del tag (`curl -sL .../archive/refs/tags/vX.Y.Z.tar.gz | shasum -a 256`) e, per i tre runtime, gli URL della release e gli SHA-256 di `runtime-lock.json`; commit e push su `master`: il job `clean-install` installa dal tap pubblico, esegue `claudecode-smoke.sh`, `brew test` e `brew audit`.

Il tag è leggero. Dopo la pubblicazione, il checkout locale si riallinea con `git reset --mixed origin/master` e `git restore --source=origin/master --worktree -- . ':!<file del WIP>'`, tenendo i commit locali in un branch di backup che non si pubblica.
