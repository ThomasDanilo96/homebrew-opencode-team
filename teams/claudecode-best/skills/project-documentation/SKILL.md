---
name: project-documentation
description: Create or update a repository's shared technical documentation (AGENTS.md, docs/) in Italian from the real code. Use before delivering a change to a Git repository when AGENTS.md or docs/README.md is missing, or when the change makes existing documentation wrong or incomplete (behaviour, setup, configuration, contracts, procedures, decisions).
---

# Project documentation

Shared knowledge base for developers and any AI agent (Claude Code, OpenCode,
Codex). Documentation follows the software; keep the effort proportional to the
change.

## Boundaries

- Only the root of the repository you are working in (`git rev-parse
  --show-toplevel`). Not dependencies, vendored code, submodules, other
  repositories or configuration outside it. Outside a Git repository, do nothing.
- A read-only mandate, a question, a review, or "do not modify files" means no
  writes. Mention missing or stale documentation in one line instead.
- Documentation work never authorizes commit, push, deploy, installs or
  destructive commands. Preserve the user's uncommitted work.

## Pick one case

1. **Initialize**: `AGENTS.md` or `docs/README.md` is missing. If the project
   already documents itself under other names, link and index what exists
   instead of rewriting it.
2. **Update**: the change you just made alters something documented, or that
   should be. Edit only the affected sections. Fix stale text you meet that
   concerns this work; do not audit the rest.
3. **Nothing**: internal refactor, typo, small fix with no documentable effect.
   Write nothing and say nothing more about it.

## Initialize

Read just enough to state facts: README and existing docs, `AGENTS.md`,
`CLAUDE.md`, manifests and lockfiles, entry points, top-level layout, test and CI
configuration, `git remote -v`, current branch and recent log. Use Serena only
when semantic navigation is cheaper than reading. Do not read the whole codebase.

Create a file only when you have verified content for it. No empty files, stubs
or "TBD" sections.

| File | Create when |
| --- | --- |
| `AGENTS.md` | always |
| `docs/README.md` | always: one line per document |
| `docs/dev/architecture.md`, `setup.md`, `conventions.md`, `testing.md`, `git-workflow.md` | the repository shows that topic |
| `docs/dev/contratti/` | there are real contracts (API, schema, formats); link authoritative specs, never paraphrase them |
| `docs/processes/ticket-lifecycle.md`, `code-review.md`, `release.md`, `operazioni/` | the procedure actually exists (CI, scripts, documented practice, user statement) |
| `docs/brain/glossary.md`, `domain/` | there are domain terms or business rules |
| `docs/brain/decisions/` | a decision is actually recorded or the user takes one |

Use fewer files for a small project: a short section in `architecture.md` or
`setup.md` beats a page of three lines.

## AGENTS.md and CLAUDE.md

- `AGENTS.md` is the single source of shared agent instructions: short, with
  essential commands, conventions, constraints and links into `docs/`.
- Do not create `CLAUDE.md` unless there are Claude-only directives; Claude Code
  reads `AGENTS.md` when no `CLAUDE.md` exists.
- If a `CLAUDE.md` exists or is needed, make its first line `@AGENTS.md` and keep
  only Claude-specific content. Move shared rules to `AGENTS.md` without losing
  any.

## Decisions

Files `docs/brain/decisions/NNNN-titolo-breve.md`, indexed in that folder's
`README.md`, with these headings; add `_modello.md` with the same headings when
you write the first one.

    Stato: proposta | accettata | sostituita da NNNN
    Data:
    Ticket: (se presente)
    ## Contesto
    ## Decisione
    ## Alternative valutate
    ## Conseguenze
    ## Riferimenti (codice, documenti, test)

`accettata` only when the user or the repository shows it was approved. A replaced
decision stays, pointing to its successor. Do not reconstruct reasons or
alternatives that are not evidenced: write "non documentate".

## Writing rules

- Italian; keep identifiers, commands and paths in their original form.
- One authoritative place per fact or procedure; link instead of copying.
- Every statement verifiable from the repository or the user. Separate what is
  implemented, what was verified locally, and what is known about production.
- Commands: write only those defined by the repository. Say "non verificato"
  for a command you did not run, where it matters.
- No secrets, credentials, personal paths, session history or test counts.
- Git workflow as observed: do not assume branch names, GitHub, pull requests or
  a CI system.
- A new or removed document updates `docs/README.md`.

## Agents and commands

Reuse global roles: independent review of significant or risky changes through
`codex:codex-rescue` read-only (default Sol model); documentation by yourself;
tests by yourself, extending the existing ones (`tdd-workflow` when useful). No
full suites or reviews for trivial changes.

The BEST CLI does not load project `.claude/` files; Desktop does. So put
procedures in `docs/processes/`, and create `.claude/agents/` or
`.claude/commands/` only if the user asks or the project already uses them. Never
create or change `.claude/settings.json` on your own: it grants behaviour and
permissions.

## Before delivering

Check that links resolve and the index matches the files. State in one or two
lines which documents changed and anything you could not verify.
