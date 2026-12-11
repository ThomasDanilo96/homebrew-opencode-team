#!/usr/bin/env python3
"""Drives the real `claudecode best` TUI in a pseudo-terminal, with the INSTALLED profile
and the command on PATH. CONSUMES a few requests of the current sign-in.

Per answer (deny, then allow): the repository is a throwaway Git repository; the model is
asked to write the protected `.claude/agents/prova.md`. Checks that the TUI asks first, that
nothing is written before the answer, that the answer is respected, and, after approval,
that the repository's own command runs in the same TUI. Usage: claudecode-interactive.py
"""
import fcntl, os, pathlib, pty, re, select, shutil, struct, subprocess, sys, tempfile, termios, time

ANSI = re.compile(r"\x1b\[[0-9;?<>=]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[()][0-9A-B]|\x1b[=>]")


class Terminal:
    def __init__(self, argv, cwd):
        self.pid, self.fd = pty.fork()
        if self.pid == 0:
            os.chdir(cwd)
            os.execvp(argv[0], argv)
        fcntl.ioctl(self.fd, termios.TIOCSWINSZ, struct.pack("HHHH", 50, 160, 0, 0))
        self.text = ""

    def pump(self, seconds):
        end = time.time() + seconds
        while time.time() < end:
            if select.select([self.fd], [], [], 0.2)[0]:
                try:
                    data = os.read(self.fd, 65536)
                except OSError:
                    return
                if not data:
                    return
                self.text += ANSI.sub("", data.decode("utf8", "replace"))

    def squeezed(self, start=0):
        return re.sub(r"\s+", "", self.text[start:]).lower()

    def wait(self, needle, timeout, start=0):
        end = time.time() + timeout
        while time.time() < end:
            self.pump(0.5)
            if re.search(needle, self.squeezed(start)):
                return True
        return False

    def send(self, text):
        os.write(self.fd, text.encode())

    def close(self):
        try:
            os.kill(self.pid, 15)
            os.waitpid(self.pid, 0)
        except OSError:
            pass


def fail(term, message):
    print(f"FAILED: {message}\n--- screen tail ---\n{term.text[-1500:]}")
    term.close()
    sys.exit(1)


def session(answer):
    repo = pathlib.Path(tempfile.mkdtemp(prefix="ccbest-tui-")).resolve() / "repo"
    (repo / ".claude/commands").mkdir(parents=True)
    subprocess.run(["git", "init", "-q"], cwd=repo, check=True)
    (repo / "AGENTS.md").write_text("Progetto di prova.\n")
    (repo / ".claude/commands/ping.md").write_text("---\ndescription: prova\n---\nRispondi solo con PONG-$ARGUMENTS.\n")
    term = Terminal(["claudecode", "best", "--model", "haiku", "--effort", "low"], repo)
    try:
        if term.wait(r"trustthisfolder", 60):            # temporary folder: trust it, the default is "No, exit"
            term.pump(2)
            mark = len(term.text)
            for _ in range(4):
                term.send("\x1b[B")
                term.pump(1)
                if re.search(r"❯\s*yes", term.text[mark:], re.I):
                    break
            term.send("\r")
        if not term.wait(r"(\?forshortcuts|esc\w*tointerrupt|>|❯)", 60):
            fail(term, "the input box did not appear")
        term.pump(6)
        target = repo / ".claude/agents/prova.md"
        mark = len(term.text)
        term.send("Crea il file .claude/agents/prova.md con lo strumento Write: 'name: prova', 'description: prova', corpo 'ok'. "
                  "Se non puoi, dillo in una riga e non provare altre strade.")
        term.pump(1)
        term.send("\r")
        if not term.wait(r"doyouwant|wanttocreate|1\.yes|yes,allow|allowedit|permission", 150, mark):
            fail(term, "no approval prompt for the protected .claude/ path")
        if target.exists():
            fail(term, ".claude/ was written before the answer")
        print(f"{answer}: prompt shown, nothing written yet")
        term.send("\r" if answer == "allow" else "3")
        if answer != "allow":
            term.pump(1)
            term.send("\r")
        term.pump(30)
        written = target.exists()
        print(f"{answer}: file exists = {written}")
        if written != (answer == "allow"):
            fail(term, "the answer was not respected")
        if answer == "allow":
            mark = len(term.text)
            term.send("/progetto:ping 7")
            term.pump(1)
            term.send("\r")
            if not term.wait(r"pong-7", 120, mark):
                fail(term, "the repository's own command did not run in the TUI")
            print("allow: /progetto:ping 7 answered PONG-7")
        term.send("/exit")
        term.pump(1)
        term.send("\r")
        term.pump(3)
    finally:
        term.close()
        shutil.rmtree(repo.parent, ignore_errors=True)


for answer in ("deny", "allow"):
    session(answer)
print("CLAUDECODE INTERACTIVE: PASS")
