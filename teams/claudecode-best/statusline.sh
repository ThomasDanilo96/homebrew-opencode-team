#!/bin/bash
# Claude Code status line: native stdin JSON plus local git. No network, no inference.
input=$(cat)
IFS=$'\037' read -r session model effort dir pct used size out ms five five_at week week_at < <(
  jq <<<"$input" -r '[
    .session_id, .model.display_name, .effort.level, (.workspace.project_dir // .cwd),
    (.context_window.used_percentage | if . then floor else . end),
    .context_window.total_input_tokens, .context_window.context_window_size,
    .context_window.current_usage.output_tokens, .cost.total_duration_ms,
    (.rate_limits.five_hour.used_percentage | if . then floor else . end), .rate_limits.five_hour.resets_at,
    (.rate_limits.seven_day.used_percentage | if . then floor else . end), .rate_limits.seven_day.resets_at
  ] | map(. // "" | tostring | gsub("[[:cntrl:]]"; "")) | join("\u001f")'
)

# Keep the last quota reading per session: AI Handoff has no other source for it.
if [[ $session =~ ^[A-Za-z0-9-]+$ && -n $five$week ]]; then
  quotas="${CLAUDE_CONFIG_DIR:-$HOME/.config/claudecode/best}/handoff/quota"
  (umask 077; mkdir -p "$quotas" && jq <<<"$input" -c --arg at "$(date -u +%FT%TZ)" '{at: $at} + .rate_limits' >"$quotas/$session.json")
fi

# Tokyo Night foregrounds only, so the terminal keeps its own background.
color() {
  if [[ -n ${NO_COLOR:-} ]]; then return
  elif [[ ${COLORTERM:-} == truecolor || ${COLORTERM:-} == 24bit ]]; then printf '\033[38;2;%sm' "$1"
  else printf '\033[%sm' "$2"
  fi
}
blue=$(color '122;162;247' 34) purple=$(color '187;154;247' 35) cyan=$(color '125;207;255' 36)
green=$(color '158;206;106' 32) yellow=$(color '224;175;104' 33) red=$(color '247;118;142' 31)
dim=$(color '86;95;137' 90) reset=$'\033[0m'
[[ -n ${NO_COLOR:-} ]] && reset=
sep="$dim │ $reset"

level() { if (($1 >= 80)); then printf %s "$red"; elif (($1 >= 60)); then printf %s "$yellow"; else printf %s "$green"; fi; }
tokens() { if (($1 >= 1000000)); then printf '%d.%dM' $(($1 / 1000000)) $(($1 % 1000000 / 100000)); elif (($1 >= 1000)); then printf '%dk' $(($1 / 1000)); else printf %d "$1"; fi; }
span() {
  local s=$(($1 > 0 ? $1 : 0))
  if ((s >= 86400)); then printf '%dg%dh' $((s / 86400)) $((s % 86400 / 3600))
  elif ((s >= 3600)); then printf '%dh%02dm' $((s / 3600)) $((s % 3600 / 60))
  else printf '%dm' $((s / 60))
  fi
}
quota() { # label percentage reset-epoch
  [[ -n $2 ]] || return 0
  printf '%s%s %s%s%%%s' "$sep" "$1" "$(level "$2")" "$2" "$reset"
  [[ -n $3 ]] && printf ' %s↻%s%s' "$dim" "$(span $(($3 - $(date +%s))))" "$reset"
}

line="${purple}◆ $model$reset${effort:+$dim · $reset$cyan$effort$reset}$sep$blue${dir##*/}$reset"
if status=$(git -C "$dir" --no-optional-locks status --porcelain --branch 2>/dev/null); then
  branch=${status%%$'\n'*}
  branch=${branch#\#\# } branch=${branch#No commits yet on } branch=${branch%%...*}
  changes=$(($(printf '%s\n' "$status" | wc -l) - 1))
  line+="${sep}⎇ $branch "
  if ((changes)); then line+="${yellow}●$changes$reset"; else line+="${green}✓$reset"; fi
fi
printf '%s\n' "$line"

if [[ -n $pct ]]; then
  filled=$((pct > 100 ? 10 : pct / 10)) bar=
  for ((i = 0; i < 10; i++)); do if ((i < filled)); then bar+=█; else bar+=░; fi; done
  line="ctx $(level "$pct")$bar $pct%$reset ${dim}auto$reset"
else
  line="ctx ${dim}—$reset"
fi
[[ -n $used ]] && line+="${dim} · $(tokens "$used")$reset"
[[ -n $size ]] && line+="${dim} · max $(tokens "$size")$reset"
[[ -n $out ]] && line+=" ${dim}↓$(tokens "$out")$reset"
[[ -n $ms ]] && line+="${sep}⏱ $(span $((${ms%.*} / 1000)))"
line+=$(quota 5h "$five" "${five_at%.*}")
line+=$(quota 7g "$week" "${week_at%.*}")
printf '%s\n' "$line"
