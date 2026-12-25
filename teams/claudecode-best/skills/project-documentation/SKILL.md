---
name: project-documentation
description: Create or update a repository's shared technical documentation (AGENTS.md, docs/) in Italian from the real code. Use before delivering a change to a Git repository when AGENTS.md or the docs/ foundation is missing or incomplete, or when the change makes existing documentation wrong or incomplete (behaviour, setup, configuration, contracts, procedures, decisions).
---

# Project documentation

Shared knowledge base for developers and any AI agent (Claude Code,
OpenCode). Documentation follows the software; keep the effort proportional to the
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

1. **Initialize**: `AGENTS.md`, `docs/README.md` or one of `docs/dev/`,
   `docs/processes/`, `docs/brain/` is missing, at the first mandate that
   changes the project. If the project already documents itself
   under other names, link and index what exists instead of rewriting it, and
   add only what is missing from the structure below.
2. **Update**: the change you just made alters something documented, or that
   should be. Edit only the affected sections. Fix stale text you meet that
   concerns this work; do not audit the rest. Before delivering, run
   `node "$CLAUDE_CONFIG_DIR/handoff/docdrift.mjs"` (no model, read-only): it
   lists repository paths the documents cite that no longer exist. Fix those
   that concern your change and name the others in one line.
3. **Audit**, only when the user asks for it: run the drift check from case 2 on
   the whole repository and fix every path it lists, in the page that cites it.
4. **Nothing**: a typo or, if the structure in case 1 already exists, an internal
   refactor or a small fix with no documentable effect. Write nothing and say nothing more about it.

## Initialize

Read just enough to state facts: README and existing docs, `AGENTS.md`,
`CLAUDE.md`, `.claude/`, manifests and lockfiles, entry points, top-level layout,
test and CI configuration, `git remote -v`, current branch and recent log. Use
Serena only when semantic navigation is cheaper than reading. Do not read the
whole codebase.

Create the whole foundation, filled from the real code:

    AGENTS.md
    CLAUDE.md                      first line `@AGENTS.md`
    docs/README.md                 one line per document
    docs/dev/                      architecture.md setup.md conventions.md
                                   testing.md git-workflow.md
    docs/processes/                ticket-lifecycle.md code-review.md release.md
    docs/brain/glossary.md
    docs/brain/decisions/          README.md _modello.md
    .claude/agents/                code-reviewer.md docs-writer.md test-writer.md
    .claude/commands/              start-ticket.md open-pr.md

- State what the repository shows. For what it does not, write one line "Da
  definire: …" saying what is missing. Never invent a procedure, a branch model,
  a command or a tool: if there is no release process, `release.md` says so in
  one line.
- Add when the repository has the subject: `docs/dev/contratti/` (real API,
  schema or format contracts; link the specs, never paraphrase them),
  `docs/processes/operazioni/` (real operations), `docs/brain/domain/` (business
  rules), `.claude/rules/` (rules limited to some paths), and other specialist
  pages the code justifies. `docs/docs-audit/` only when an audit is requested.
- Keep every existing document, agent, command, convention and decision.

## AGENTS.md and CLAUDE.md

- `AGENTS.md` is the single source of shared agent instructions: short, with
  essential commands, conventions, constraints and links into `docs/`.
- `CLAUDE.md` starts with the line `@AGENTS.md` and holds only Claude-specific
  content, even if that is nothing. In an existing one, move shared rules to
  `AGENTS.md` without losing any.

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
- A procedure is written so that its reader never needs to open the source it
  came from: exact command, prerequisites, what fails without them and why. Name
  the origin as a reference, never as required reading ("vedi X" for the command
  itself sends the next reader to rediscover it).
- Commands: write only those defined by the repository. Say "non verificato"
  for a command you did not run, where it matters.
- No secrets, credentials, personal paths, session history or test counts.
- Git workflow as observed: do not assume branch names, GitHub, pull requests or
  a CI system.
- A new or removed document updates `docs/README.md`.

## Agents and commands

Write them for this project, short, with its real commands and branch names:

- `code-reviewer` (tools `Read, Grep, Glob, Bash`): review the current change
  against `docs/dev/conventions.md`, tests, contracts and security; report only
  problems with `file:line`.
- `docs-writer` (adds `Edit, Write`): update the affected documents; no code.
- `test-writer` (adds `Edit, Write`): extend existing tests for the changed
  behaviour; run only those; report defects instead of changing the code.
- `start-ticket`, `open-pr`: the project's own steps. If it has no tickets or
  pull requests, say what it does instead. Neither may push, merge or publish
  without the user's approval.

The BEST CLI loads them as `/progetto:<name>` and `progetto:<name>` agents from
the next session, as plain prompts: `allowed-tools`, hooks, `!` shell lines and
references to files outside the repository are ignored or refused. Use them when
they save work; for trivial changes do it yourself. Never create or change
`.claude/settings.json` on your own: it grants behaviour and permissions. Propose
it to the user if the project needs it.

`.claude/` is a protected path: write it only with the file tools, so that the
user is asked. If that is refused, report which files are missing. Never write
it through the shell or any other way around the prompt.

## Before delivering

Check that links resolve and the index matches the files. State in one or two
lines which documents changed and anything you could not verify.
