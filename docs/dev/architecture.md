# Architettura

Il repository è una formula Homebrew (`Formula/opencode-team.rb`) che installa due
prodotti separati. Non condividono configurazione né credenziali.

| Prodotto | Entry point | Contenuto |
| --- | --- | --- |
| OpenCode Team | `bin/opencode-team` | `shared/`, profili in `teams/best`, `teams/best-free`, `teams/go` |
| ClaudeCode BEST | `bin/claudecode` | `teams/claudecode-best/` |

`VERSION` e `CHANGELOG.md` portano la versione; le note di rilascio sono in `docs/releases/`.

## ClaudeCode BEST (`teams/claudecode-best/`)

`bin/claudecode best` fissa `CLAUDE_CONFIG_DIR` su `~/.config/claudecode/best`
(profilo isolato) e avvia Claude Code nativo. Componenti:

- `setup.sh`: installatore idempotente (`claudecode best setup|uninstall|desktop`); non tocca credenziali né sessioni.
- `CLAUDE.md`: istruzioni del profilo (standard BEST, anche per i subagenti); `orchestration.md`: politica del coordinatore (ruolo, Assignment, scelta degli specialisti, quote), passata dal launcher con `--append-system-prompt-file` e quindi solo alla sessione principale; `settings.json`, `statusline.sh`.
- `project.mjs`: passa al CLI (con `--append-system-prompt`, come testo semplice), `AGENTS.md`, `CLAUDE.md`, i comandi e gli agenti locali (cartella `.claude` del progetto); impostazioni, hook e permessi del progetto non vengono mai caricati.
- `consolidate.mjs`: hook `Stop` che chiede, al massimo una volta per sessione, di documentare un comando di verifica riuscito e non documentato (riconosce il promemoria già dato dal record dell'hook nel transcript); nessuna richiesta al modello.
- `model-guard.mjs`: hook `PostToolUse` sul tool `Agent`: se il modello risolto (`resolvedModel`, presente già al lancio) non è la famiglia richiesta (alias nella chiamata o `model` del file dell'agente) aggiunge un avviso; non blocca, non ritenta, nessuna richiesta al modello.
- `docdrift.mjs`: elenca i percorsi citati nei documenti che non esistono più (sola lettura, nessun modello).
- `handoff.mjs` e `handoff-remoto/`: AI Handoff a zero token (hook `UserPromptExpansion` e plugin remoto).
- `skills/project-documentation`, `agents/scout.md` (Haiku) e `agents/strategist.md` (Fable, sola lettura: `Read, Grep, Glob`) e `agents/builder.md` (Fable, sviluppo: `Read, Grep, Glob, Edit, Write, Bash`); il launcher nega entrambi fuori da Max con `--disallowedTools`.
- `pace.mjs`: hook `SessionStart` e `UserPromptSubmit`: una riga con il ritmo settimanale di Claude dagli snapshot già su disco (nessun modello, nessuna rete); ripetuta solo se cambia o dopo sei ore.

Il manuale utente è `docs/claudecode-best.md`.

## Componenti condivisi

`shared/` contiene quote, routing, manutenzione e report di sessione usati da
OpenCode Team e riusati dall'handoff di ClaudeCode BEST. Una modifica a
`shared/` richiede di eseguire anche la suite completa, non solo `claudecode`
(vedi [testing.md](testing.md)).

## Integrazione continua

`.github/workflows/homebrew-install.yml` (tag `v*`) e
`.github/workflows/session-guard-runtime.yml` (qualificazione del runtime).
Procedura di rilascio: [release](../processes/release.md).
