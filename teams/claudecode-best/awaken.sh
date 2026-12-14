#!/bin/bash
# MONARCH EDITION start screen: about a second of ANSI on the terminal, then exit.
# Called by the launcher only for a new interactive session. No file, no network, no model.
# Usage: awaken.sh <version>
[[ -t 1 ]] || exit 0
ver=$(printf %s "${1:-}" | tr -cd '0-9A-Za-z._+-')
read -r rows cols < <(stty size 2>/dev/null) || true
: "${rows:=24}" "${cols:=80}"
if [[ -n ${NO_COLOR:-} || ${TERM:-dumb} == dumb ]]; then color=0; else color=1; fi
if [[ ${TERM:-} == *256color* || -n ${COLORTERM:-} ]]; then fmt='\e[38;5;%sm' ramp=(54 98 135 183) hi=231 mid=141
else fmt='\e[%sm' ramp=(35 35 95 95) hi=97 mid=95; fi
c() { ((color)) || return 0; if [[ $1 == b ]]; then printf '\e[1m'; else printf "$fmt" "$1"; fi; }
off() { ((color)) && printf '\e[0m'; return 0; }
restore() { ((color)) && printf '\e[0m\e[?25h'; return 0; }
((color)) && { trap restore EXIT; trap 'exit 130' INT TERM HUP; printf '\e[?25l'; }
nap() { ((color)) && sleep "$1"; return 0; }

if ((cols < 60 || rows < 20)); then
  c "$mid"; printf 'MONARCH EDITION'; off; printf ' v%s  ' "$ver"; c "$hi"; printf 'ARISE\n'; off; nap 0.4; exit 0
fi

logo=(
'         ▄█▄         '
'   ▄    ▟███▙    ▄   '
'  ▟█▙  ▟█████▙  ▟█▙  '
' ▟███▙▄███████▄▟███▙ '
' ███████████████████ '
' █▒█▒█▒█▒█▒█▒█▒█▒█▒█ '
'  ▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀  '
)
draw() { local line; for line in "${logo[@]}"; do c "$1"; printf '  %s\n' "$line"; done; off; }
echo
draw "${ramp[0]}"
for stage in 1 2 3; do nap 0.12; ((color)) && printf '\e[%sA' "${#logo[@]}"; draw "${ramp[$stage]}"; done
echo; printf '  '
for letter in A R I S E; do c b; c "$hi"; printf '%s ' "$letter"; off; nap 0.08; done
printf '\n'; nap 0.1
c b; c "$mid"; printf '  M O N A R C H   E D I T I O N'; off; printf '   v%s\n' "$ver"
c "${ramp[1]}"; printf '  %s\n' '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━'; off; nap 0.08
printf '  '; c "$mid"; printf 'ARMY'; off; printf '  Sonnet · Haiku · Opus · Fable · Codex GPT-6.3\n'
printf '        configured here; availability follows your own plans\n'; nap 0.15
printf '\n  '; c "$hi"; printf 'THE SHADOW ARMY AWAITS YOUR COMMAND\n'; off; echo; nap 0.2
