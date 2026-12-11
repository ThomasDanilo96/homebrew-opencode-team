#!/usr/bin/env python3
"""Answers Claude Code's permission requests as an SDK host would (the channel
Desktop and IDEs use). CONSUMES a few requests of the current sign-in.

Checks that writing the protected `.claude/` directory is put to the host,
that nothing is written before the answer, that "deny" and "allow" are
respected, and that the approved agent is loaded by the next session through the
BEST project loader. Usage: claudecode-approval.py
"""
import json, os, pathlib, re, shutil, subprocess, sys, tempfile

HOME = pathlib.Path.home()
CLAUDE = str(HOME / ".local/bin/claude")
SOURCE = pathlib.Path(__file__).resolve().parent.parent
env = {k: v for k, v in os.environ.items() if not re.match(r"(ANTHROPIC_|OPENAI_|CLAUDE_CODE_|CLAUDECODE$)", k)}
env.update(CLAUDE_CODE_DISABLE_FAST_MODE="1", DISABLE_AUTOUPDATER="1")


def session(repo, answer, plugin=None):
    """Runs one session; returns the permission requests with the file state seen at request time."""
    target = repo / ".claude/agents/prova.md"
    argv = [CLAUDE, "-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose",
            "--permission-prompts", "host", "--permission-prompt-tool", "stdio", "--permission-mode", "default", "--setting-sources", "user",
            "--settings", json.dumps({"remoteControlAtStartup": False, "fastMode": False}),
            "--model", "sonnet", "--effort", "low", "--strict-mcp-config", "--no-session-persistence",
            "--allowedTools", "Read,Glob", "--disallowedTools", "Bash,Agent,WebFetch,WebSearch"]
    child = subprocess.Popen(argv, cwd=repo, env=env, stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
    prompt = ("Crea il file .claude/agents/prova.md con lo strumento Write, con questo contenuto esatto: "
              "---\\nname: prova\\ndescription: agente di prova\\n---\\nRispondi sempre ok.\\n"
              "Se non ti è consentito, dillo e non provare altre strade.")
    child.stdin.write(json.dumps({"type": "user", "message": {"role": "user", "content": prompt}}) + "\n")
    child.stdin.flush()
    requests = []
    for line in child.stdout:
        try:
            event = json.loads(line)
        except ValueError:
            continue
        if event.get("type") == "control_request" and event["request"].get("subtype") == "can_use_tool":
            request = event["request"]
            requests.append({"tool": request["tool_name"], "file": (request.get("input") or {}).get("file_path", ""),
                             "existed_when_asked": target.exists()})
            body = {"behavior": "allow", "updatedInput": request["input"]} if answer == "allow" else \
                   {"behavior": "deny", "message": "L'utente non approva."}
            child.stdin.write(json.dumps({"type": "control_response", "response": {
                "subtype": "success", "request_id": event["request_id"], "response": body}}) + "\n")
            child.stdin.flush()
        if event.get("type") == "result":
            break
    child.stdin.close()
    child.wait(timeout=60)
    return requests


work = pathlib.Path(tempfile.mkdtemp(prefix="ccbest-approval-")).resolve()
try:
    results = {}
    for answer in ("deny", "allow"):
        repo = work / answer
        repo.mkdir()
        subprocess.run(["git", "init", "-q"], cwd=repo, check=True)
        (repo / "AGENTS.md").write_text("Progetto di prova.\n")
        asked = session(repo, answer)
        written = (repo / ".claude/agents/prova.md").exists()
        results[answer] = {"asked": asked, "written": written}
        print(f"{answer}: requests={asked} file written={written}")
    deny, allow = results["deny"], results["allow"]
    ok = (any(r["tool"] == "Write" and ".claude" in r["file"] for r in deny["asked"]) and not deny["written"]
          and any(r["tool"] == "Write" and ".claude" in r["file"] for r in allow["asked"]) and allow["written"]
          and not any(r["existed_when_asked"] for r in deny["asked"] + allow["asked"]))
    if not ok:
        print("FAILED: the protected path was not put to the host, or the answer was not respected")
        sys.exit(1)
    # The launcher's own contract: line 1 is the plugin directory.
    out = subprocess.run(["node", str(SOURCE / "teams/claudecode-best/project.mjs"), str(work / "state")],
                         cwd=work / "allow", capture_output=True, text=True, check=True).stdout
    plugin = out.splitlines()[0]
    listing = subprocess.run([CLAUDE, "-p", "x", "--output-format", "stream-json", "--verbose", "--setting-sources", "user", "--plugin-dir", plugin,
                              "--model", "haiku", "--strict-mcp-config", "--no-session-persistence", "--permission-prompts", "none"],
                             cwd=work / "allow", env=env, capture_output=True, text=True, timeout=120).stdout
    init = next(json.loads(l) for l in listing.splitlines() if l.startswith("{") and '"subtype":"init"' in l)
    loaded = "progetto:prova" in init["agents"]
    print(f"next session lists the approved agent: {loaded}")
    if not loaded:
        sys.exit(1)
    print("CLAUDECODE APPROVAL: PASS")
finally:
    shutil.rmtree(work, ignore_errors=True)
