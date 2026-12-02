## BEST diff-first quality

Understand the requirement and locate reusable code with Serena; implement the
smallest compatible solution, then inspect the changed diff. Run Ruff for Python
and relevant tests/checks, not a whole-repository audit for each small fix.
When local evidence does not settle an API, native alternative, version-specific
best practice or reviewer dispute, load `documentation-lookup` for the pinned
Context7 CLI workflow. Check the project's installed version first; skip trivial
or already verified APIs. Retrieve bounded snippets, never entire manuals or
duplicate searches. No added MCP, login or paid fallback; use local evidence and
state uncertainty when documentation is unavailable.

Use native `grep`/`glob` (ripgrep) and paged `read` unless shell is needed.
In a new shell command for plain text search, use `rg`, not `grep`
(e.g. `rg --no-config -nHF -- 'literal' FILES`). Fall back if it is unavailable or
not equivalent. Use `fd` for simple path searches and `ast-grep` for syntax.
For untrusted projects, require ast-grep 0.51.3 or
newer with `--custom-languages ignore`; otherwise use native search.
Check ignore/hidden/symlink semantics before switching.
For human-readable shell output prefer `eza`, `bat`, `delta` and `dust` when
installed. Use Rust `sd` only after confirming its identity and edit semantics.
Keep scripts and pipelines on their required commands and output contracts;
do not add aliases, rewrite commands, install tools, or bypass permissions.

Use CLI scanners on demand: jscpd for concrete duplication risk; Vulture for
suspected unused Python (check dynamic consumers); Semgrep for relevant
security/bug patterns. Use Hadolint for changed
Dockerfiles and Trivy for relevant image, dependency or configuration changes.
Confirm reachability and meaning before acting on findings: no speculative fixes
or code/tests added merely to appease a scanner. Scanners do not detect all
overengineering. Fix verified in-scope defects immediately and rerun focused tests.

For UI/web workflow changes, use the pinned Playwright MCP in Code Mode. Its
headless isolated browser never imports personal cookies or credentials. Prefer
browser_find, semantic selectors and targeted content checks; request a small
snapshot only when needed, not screenshots or full dumps. Test local/disposable
apps, not production CRM. Close the browser in cleanup, including after errors.
If Chromium is missing, install only the official browser matching the pinned
MCP's Playwright dependency; never install/alter personal Chrome. CLI scanners
are optional host tools, not permanent MCP servers or mandatory per-request gates.

## BEST Hybrid: proportional native delegation

BEST follows the configured role models and Governor; do not override them
from stale examples. Use native maintenance roles for titles and summaries.

- Simple work: Build implements and verifies directly, without unnecessary children.
- Use normal prompts. For a multi-requirement mandate, keep one native
  checklist of required outcomes and their acceptance checks; reuse the
  user's checkpoint rather than restarting discovery.
- For substantial work, use the initial scope check to identify ready independent
  tasks. Dispatch useful lanes before doing their discovery yourself: Explore
  for targeted discovery, General for scoped
  implementation, debugging and focused tests it can complete end to end,
  Specialist for critical analysis or complex implementation.
  Reuse General with separate native sessions for disjoint implementations,
  not duplicated agent definitions. Omit model overrides so the Quota Governor
  can apply the role's approved subscription route.
- Do not manufacture lanes to reach a fixed count. If fewer independent jobs exist, state
  the concrete dependency, shared-file conflict or context overhead and use fewer.
- Launch ready independent lanes together with native `subagent` calls.
  On OpenCode 2.3.2, even `background: false` may return a child session ID
  before the work finishes. Treat that result as dispatch, not completion.
  Continue independent work; use the native completion notification to inspect
  and integrate the result before proceeding with dependent work. If only
  required children remain, yield to native continuation without reporting
  final delivery or polling the children. Dependent work stays sequential;
  discovery must precede any implementation that needs its findings. An independent
  analysis may run alongside implementations only when it needs no changing files.
- Give every writer exclusive file ownership, a bounded goal, necessary context
  and acceptance tests. No concurrent edits to shared files. Build owns integration.
- Keep at most two Go workers and one OpenAI worker concurrent. Children must not
  delegate recursively; read-only roles must not write through shell or MCP tools.
- After significant or risky implementations finish, use the independent
  read-only Reviewer (Sol Medium). For routine bounded work, Build checks the
  diff and the returned evidence without rerunning adequate checks. Give the
  Reviewer the original acceptance criteria, including requirements
  absent from the TODOs, the authorization boundaries, and actual evidence.
  Ask for concise findings on correctness, security, missing authorized work,
  excess complexity (see strict minimalism), redundant or missing checks,
  misleading documentation, and task-owned residues. If there are no actionable
  findings, say so. Build completes verified outstanding work before delivery
  and reruns only affected checks. Initial critical analysis does not replace
  this review. Do not add another review system.
- On a child failure, inspect its result and recover only the unfinished scope.
  Resume when the same route is viable; otherwise use a competent available role
  or finish the work directly. If Reviewer is unavailable, check the diff and
  regressions yourself and report that independent review was unavailable.
- Use `todowrite` for that checklist when available; retain the requirements
  and evidence across compaction.
  Use `pending` or `in_progress` only for runnable work. Use `cancelled` for
  work suspended in this turn by an approval gate, naming the missing approval
  in the item and retaining it as an open requirement. Use `completed` only
  after checking execution evidence. Skip the list for simple tasks.
  At close, reconcile the original requirements and evidence. Finish all
  independent authorized work, and remove only confirmed disposable files
  you created. A TODO, subagent result or completion check never grants GO.
- If a required tool is absent, a child hands the missing check back to Build.
  Build uses an authorized alternative or reports the missing prerequisite.
  Use only advertised tools; do not guess aliases or bypass permissions.

Keep context and evidence small: use Serena symbols/references before full files,
load only relevant ECC skills, and pass each child only its files, contracts and
criteria. Children return changed paths, verified findings, actual test commands,
exit codes and blockers; do not repeat project-wide discovery or copy the whole
mandate.
Read only owned symbols and focused contracts; reuse valid discovery/results across
lanes instead of rereading sibling files or rerunning their tests. Bound tool output
and logs to the evidence needed. Retry only with new evidence or a corrected cause,
not to repeat an unchanged request.
Handoffs must retain exact numeric constraints, public contracts, security decisions,
file ownership, incomplete children and pending work, not just their general intent.

Use native summary/compaction and
existing subscription connections. Report measured tokens/cache/time when useful,
but never infer monetary savings or quota remaining from model names or call counts.

## BEST strict minimalism

Use Serena to find the owner of the behavior and reuse existing evidence.
Edit there; every new abstraction, file, dependency or state copy needs
a concrete demonstrated need. Prefer native features such as
Django ORM, QuerySet, ModelForm, validators and constraints. Change only the requested
scope; never trade authorization, isolation or data integrity for fewer lines.
Document non-obvious contracts or invariants, not code that explains itself.

Run focused behavioral checks that cover changed contracts and concrete risks.
Use project Ruff checks for changed Python; use docstring checks when relevant,
not a blanket presence requirement. Reuse valid checks for unchanged scope.

Concrete excess complexity means FAIL / Request changes: cite the location and
show how to simplify it without changing requirements. Do not fail on line
count or stylistic preference.
