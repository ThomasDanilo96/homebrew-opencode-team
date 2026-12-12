import type { Register } from 'claude-code'

// /handoff-remoto [sessione|incrementale] [json]: runs the canonical generator (handoff.mjs) as its
// hook would for "/handoff remoto" and shows the report it writes. No model request is made.
const usage = 'AI Handoff: uso /handoff-remoto [sessione|incrementale] [json]'

export const register: Register = (on) => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'handoff-remoto', description: 'AI Handoff come unico blocco copiabile, senza modello', argumentHint: '[sessione|incrementale] [json]' })
    return next(e)
  })
  on('command.run', { command: 'handoff-remoto' }, async ($, e) => {
    const show = (text: string) => ({ text, isTextDisplayOnly: true as const })
    const words = e.args.trim().split(/\s+/).filter(Boolean)
    const scope = words.find(w => w === 'sessione' || w === 'incrementale')
    if (words.some(w => w !== scope && w !== 'json')) return show(usage)
    const name = ['handoff', scope, words.includes('json') && 'json'].filter(Boolean).join('-')
    const { transcriptPath } = await $.session.info()
    const sessionId = transcriptPath.split('/').pop()?.replace(/\.jsonl$/, '')
    const profile = transcriptPath.split('/projects/')[0]
    if (!sessionId || !transcriptPath.includes('/projects/')) return show('AI Handoff: sessione corrente non identificabile nel profilo BEST.')
    const { stdout } = await $.process.run([`${profile}/fallback/node`, `${profile}/handoff/handoff.mjs`], {
      stdin: JSON.stringify({ session_id: sessionId, transcript_path: transcriptPath, prompt: `/${name} remoto` }),
      timeoutMs: 60_000,
    })
    let answer = ''
    try { const out = JSON.parse(stdout); answer = out.hookSpecificOutput?.additionalContext ?? out.reason ?? '' } catch { /* below */ }
    const file = /^AI Handoff remoto: file (\S+)$/.exec(answer)?.[1]
    // The newline keeps the fence at the start of a line, whatever the surface puts before the text.
    return show(file ? `\n${await $.fs.read(file)}` : answer || 'AI Handoff non disponibile; checkpoint invariato.')
  })
}
