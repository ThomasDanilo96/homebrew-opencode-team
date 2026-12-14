#!/usr/bin/env python3
"""MONARCH start screen on a real pseudo-terminal, with a fake claude. No network, no model.
Not part of the sandboxed runner (it needs a pty): python3 tests/claudecode-awaken.py
The look itself is judged on a real terminal (see docs/claudecode-best.md); this checks behaviour."""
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
read -r -n 1 -t 1 typed; echo "TYPED:$typed"
""")
    for f in (profile + '/bin/codex', home + '/.local/bin/claude'): os.chmod(f, 0o700)
    version = open(root + '/VERSION').read().strip()
    ansi = re.compile(r'\x1b\[[0-9;?]*[A-Za-z]')
    text = lambda out: ansi.sub('', out)
    shows = lambda out: 'MONARCH' in re.sub(r'\s', '', text(out))

    def run(args, cols=130, rows=45, env=None, send=None):
        e = {'HOME': home, 'PATH': '/usr/bin:/bin', 'TERM': 'xterm-256color', 'COLORTERM': 'truecolor', **(env or {})}
        pid, fd = pty.fork()
        if pid == 0:
            fcntl.ioctl(0, termios.TIOCSWINSZ, struct.pack('HHHH', rows, cols, 0, 0))
            os.chdir(home); os.execve('/bin/bash', ['/bin/bash', root + '/bin/claudecode', 'best', *args], e)
        out, start, sent = b'', time.time(), False
        while time.time() - start < 20:
            if send and not sent and time.time() - start > send[0]: os.write(fd, send[1].encode()); sent = True
            if select.select([fd], [], [], 0.1)[0]:
                try: data = os.read(fd, 65536)
                except OSError: break
                if not data: break
                out += data
        return out.decode('utf8', 'replace'), time.time() - start

    def check(name, ok):
        print(('ok   ' if ok else 'FAIL ') + name)
        if not ok: sys.exit(1)

    out, secs = run([])
    screen = out.split('CLAUDE-STARTED')[0]
    plain = text(screen)
    army = ['Sonnet 5.5', 'Coordinator', 'Fable 5.2', 'Strategy', 'Opus 5.5', 'Advanced', 'Astra 6.3', 'Development', 'Haiku 5.5', 'Recon',
            'Sol 6.2', 'Implementation', 'Luna 6', 'Tasks', 'configured here']
    check('full screen: title, version, brand, army with roles, closing line',
          all(t in plain for t in ['M   O   N   A   R   C   H', 'E  D  I  T  I  O  N', 'C L A U D E C O D E   B E S T', 'v' + version, 'A W A I T S   Y O U R   C O M M A N D', *army]))
    check('full screen: portrait in half blocks and 24-bit colour', '▀' in screen and '\x1b[38;2;' in screen and '\x1b[48;2;' in screen)
    check('lasts 4 to 7 s and precedes Claude Code', 'CLAUDE-STARTED' in out and 3.5 < secs < 7)
    check('cursor and colours restored', '\x1b[0m\x1b[?25h' in screen)
    check('no alternate screen, no clearing', not re.search(r'\x1b\[(\?1049|2J|3J|H)', screen))
    check('nothing of the screen reaches the Claude arguments', not shows(out.split('CLAUDE-STARTED')[1]))

    skipped, secs = run([], send=(0.8, 'xy'))
    check('a key skips at once and only that key is taken', secs < 3 and 'TYPED:y' in skipped and 'Luna 6' in text(skipped))
    interrupted, secs = run([], send=(0.8, '\x03'))
    check('Ctrl-C skips like a key: terminal restored, Claude Code starts', secs < 3 and interrupted.index('\x1b[?25h') < interrupted.index('CLAUDE-STARTED'))

    check('256 colours: the panel with 256-colour codes, no portrait', (lambda o: 'Sonnet 5.5' in text(o) and '38;5;' in o and ';2;' not in o)(run([], env={'COLORTERM': ''})[0]))
    check('narrow terminal: one line', (lambda o: 'MONARCH EDITION' in text(o) and 'Sonnet' not in o)(run([], cols=40)[0].split('CLAUDE-STARTED')[0]))
    check('short terminal: one line', 'Sonnet' not in run([], rows=20)[0].split('CLAUDE-STARTED')[0])
    quiet, secs = run([], env={'NO_COLOR': '1'})
    check('NO_COLOR: text only, no escape sequences, no pause', 'Sonnet 5.5' in quiet and '\x1b' not in quiet.split('CLAUDE-STARTED')[0] and secs < 2)
    check('TERM=dumb: the same', '\x1b' not in run([], env={'TERM': 'dumb'})[0].split('CLAUDE-STARTED')[0])
    check('BEST_NO_AWAKEN switches it off', not shows(run([], env={'BEST_NO_AWAKEN': '1'})[0]))
    open(profile + '/no-awaken', 'w').close()
    check('a no-awaken file in the profile switches it off', not shows(run([])[0]))
    os.remove(profile + '/no-awaken')
    for args in (['--continue'], ['-c'], ['--resume', 'x'], ['-r'], ['-p', 'x'], ['--output-format', 'json'], ['agents'], ['--version'], ['auth', 'status']):
        check('no screen for ' + ' '.join(args), not shows(run(args, rows=45)[0]))
    piped = subprocess.run(['/bin/bash', root + '/bin/claudecode', 'best'], capture_output=True, text=True, env={'HOME': home, 'PATH': '/usr/bin:/bin'}, cwd=home)
    check('no terminal: no screen', not shows(piped.stdout + piped.stderr) and 'CLAUDE-STARTED' in piped.stdout)
    print('CLAUDECODE AWAKEN: PASS')
finally:
    shutil.rmtree(home, ignore_errors=True)
