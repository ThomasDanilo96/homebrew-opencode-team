#!/usr/bin/env node
// PostToolUse hook on the Agent tool: tells Claude when the model that started a
// subagent is not the family that was asked for (an alias in the call, else the
// `model` of the agent's own file in the profile). Claude Code runs it at launch
// and exposes `resolvedModel` then; a missing field, an unknown agent or a
// model that is not an alias says nothing. It reports, it never blocks, retries
// or asks a model, and it does not prevent any billing.
import { readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const FAMILY = { fable: 'claude-fable', opus: 'claude-opus', sonnet: 'claude-sonnet', haiku: 'claude-haiku' };

function declared(profile, agent) {
  if (!profile || !/^[\w-]+$/.test(agent ?? '')) return undefined;
  try {
    const head = readFileSync(join(profile, 'agents', `${agent}.md`), 'utf8').split(/^---\s*$/m)[1] ?? '';
    return /^model:\s*(\S+)\s*$/m.exec(head)?.[1];
  } catch { return undefined; }
}

export function discrepancy(event, profile) {
  const input = event?.tool_input ?? {};
  const resolved = event?.tool_response?.resolvedModel;
  const asked = typeof input.model === 'string' ? input.model : declared(profile, input.subagent_type);
  const family = FAMILY[asked];
  if (!family || typeof resolved !== 'string' || !resolved || resolved.startsWith(family)) return '';
  return `Model check: the subagent was asked for "${asked}" but started on ${resolved}. Do not report it as ${asked}: ` +
    'say the request fell back, keep the result as that model\'s, and do not retry for this.';
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  // A failure here must never get in the way of the tool.
  try {
    const context = discrepancy(JSON.parse(readFileSync(0, 'utf8')), process.env.CLAUDE_CONFIG_DIR);
    if (context) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: context } }));
  } catch { /* unreadable payload */ }
}
