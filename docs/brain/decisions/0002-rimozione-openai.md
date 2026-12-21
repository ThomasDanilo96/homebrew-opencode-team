Stato: accettata
Data: 2026-12-21
Ticket:

## Contesto

L'utente ha disdetto ChatGPT. Il launcher di ClaudeCode BEST si bloccava senza il login Codex.

## Decisione

- ClaudeCode BEST usa solo l'abbonamento Claude: niente CLI, login, plugin o configurazione Codex. È la Fase 1; le istruzioni di routing del profilo vengono aggiornate a parte.
- Aggiorna la [0001](0001-budget-zero-e-gerarchia.md): Codex non è più un collaboratore. Restano invariati il budget aggiuntivo zero e Claude come coordinatore e responsabile finale.
- La rimozione delle variabili `OPENAI_*` e `CODEX_*` dall'ambiente resta come protezione.
- Il piano Ultra non ha un valore proprio: `claude auth status` riporta `max` (informazione fornita dall'utente, non verificata nel repository).
- OpenCode Team non cambia.

## Alternative valutate

Aggiungere `ultra` ai piani accettati dal launcher: scartata, il CLI non lo riporta.

## Conseguenze

Fino all'aggiornamento di `orchestration.md`, del `CLAUDE.md` del profilo e di `pace.mjs`, le istruzioni citano ancora Codex e la revisione indipendente va affidata a un agente Claude oppure dichiarata non eseguita. La cartella `codex/` del profilo resta: sono dati dell'utente.

## Riferimenti

`bin/claudecode`, `teams/claudecode-best/setup.sh`, `docs/claudecode-best.md`.
