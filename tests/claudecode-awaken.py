#!/usr/bin/env python3
"""MONARCH start screen on a real pseudo-terminal, with a fake claude. No network, no model.
Not part of the sandboxed runner (it needs a pty): python3 tests/claudecode-awaken.py"""
import fcntl, os, pty, re, select, shutil, struct, subprocess, sys, tempfile, termios, time
root = os.path.realpath(os.path.join(os.path.dirname(__file__), '..'))
home = tempfile.mkdtemp(); profile = home + '/.config/claudecode/best'
try:
    for f in ('settings.json', 'CLAUDE.md', 'codex/config.toml', 'no-extra-usage-confirmed'):
        os.makedirs(os.path.dirname(f'{profile}/{f}'), exist_ok=True); open(f'{profile}/{f}', 'w').write('{}')
    os.makedirs(profile + '/fallback'); os.symlink(shutil.which('node'), profile + '/fallback/node')
    os.makedirs(profile + '/bin'); os.makedirs(home + '/.local/bin')
    open(profile + '/bin/codex', 'w').write("#!/bin/bash\necho 'Logged in using ChatGPT'\n")
    open(home + '/.local/bin/claude', 'w').write("""#!/bin/bash
if [[ ${1:-} == auth ]]; then echo '{"loggedIn":true,"authMethod":"claude.ai","apiProvider":"firstParty","subscriptionType":"max"}'; exit; fi
echo "CLAUDE-STARTED $*"
""")
    for f in (profile + '/bin/codex', home + '/.local/bin/claude'): os.chmod(f, 0o700)
    version = open(root + '/VERSION').read().strip()

    def run(args, cols=100, rows=30, env=None):
        e = {'HOME': home, 'PATH': '/usr/bin:/bin', 'TERM': 'xterm-256color', **(env or {})}
        pid, fd = pty.fork()
        if pid == 0:
            fcntl.ioctl(0, termios.TIOCSWINSZ, struct.pack('HHHH', rows, cols, 0, 0))
            os.chdir(home); os.execve('/bin/bash', ['/bin/bash', root + '/bin/claudecode', 'best', *args], e)
        out, start = b'', time.time()
        while time.time() - start < 15:
            if select.select([fd], [], [], 0.2)[0]:
                try: data = os.read(fd, 4096)
                except OSError: break
                if not data: break
                out += data
        return out.decode('utf8', 'replace'), time.time() - start

    ansi = re.compile(r'\x1b\[[0-9;?]*[A-Za-z]')
    shows = lambda text: 'MONARCH' in re.sub(r'\s', '', ansi.sub('', text))

    def check(name, ok):
        print(('ok   ' if ok else 'FAIL ') + name)
        if not ok: sys.exit(1)

    out, secs = run([])
    screen, started = out.split('CLAUDE-STARTED')[0], 'CLAUDE-STARTED' in out
    check('new interactive session: ARISE, title, version, models, closing line',
          all(t in ansi.sub('', screen) for t in ('A R I S E', 'M O N A R C H', 'v' + version, 'Sonnet · Haiku · Opus · Fable', 'THE SHADOW ARMY AWAITS YOUR COMMAND')))
    check('the screen comes before Claude Code and takes under 2 s', started and secs < 2.5)
    check('colours and cursor restored', screen.rstrip().endswith('\x1b[0m\x1b[?25h'))
    check('no alternate screen, no clearing', not re.search(r'\x1b\[(\?1049|2J|3J|H)', screen))
    check('nothing of the screen reaches the Claude arguments', not shows(out.split('CLAUDE-STARTED')[1]))
    for args in (['--continue'], ['-c'], ['--resume', 'x'], ['-r'], ['-p', 'x'], ['--output-format', 'json'], ['agents'], ['--version'], ['auth', 'status']):
        check('no screen for ' + ' '.join(args), not shows(run(args)[0]))
    plain, _ = run([], env={'NO_COLOR': '1'})
    check('NO_COLOR: screen without escape sequences', shows(plain) and '\x1b' not in plain.split('CLAUDE-STARTED')[0])
    check('TERM=dumb: plain screen', '\x1b' not in run([], env={'TERM': 'dumb'})[0].split('CLAUDE-STARTED')[0])
    narrow = run([], cols=40)[0].split('CLAUDE-STARTED')[0]
    check('narrow terminal: one line', shows(narrow) and '█' not in narrow and 'SHADOW' not in narrow)
    check('short terminal: one line', '█' not in run([], rows=12)[0].split('CLAUDE-STARTED')[0])
    piped = subprocess.run(['/bin/bash', root + '/bin/claudecode', 'best'], capture_output=True, text=True, env={'HOME': home, 'PATH': '/usr/bin:/bin'}, cwd=home)
    check('no terminal: no screen', not shows(piped.stdout + piped.stderr) and 'CLAUDE-STARTED' in piped.stdout)
    print('CLAUDECODE AWAKEN: PASS')
finally:
    shutil.rmtree(home, ignore_errors=True)
