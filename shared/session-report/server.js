import { randomBytes } from 'node:crypto';
import { basename, dirname, join } from 'node:path';
import { buildHandoff, handoffCommands, rememberCheckpoint, reportText } from './report.mjs';

const stateKey = 'mobile-handoff';
const marker = 'opencodeTeamHandoff';
const reportSession = /^ses_[a-f0-9]{12}handoff[a-f0-9]{16}$/;
const commands = new Map(handoffCommands.flatMap(def => [def.name, ...def.aliases].map(name => [name, def])));
const confirm = 'handoff-confirm';
let busy = false;
class HandoffError extends Error {}

export default {
  id: 'opencode-team.session-report',
  async setup(ctx) {
    const config = process.env.OPENCODE_CONFIG_DIR;
    const profile = config && basename(dirname(config));
    if (!['best', 'free'].includes(profile) || basename(config) !== 'v2' ||
        process.env.XDG_CONFIG_HOME !== join(config, 'xdg-config')) return;
    // Stock runtimes still load the TUI part; only the Team host exposes the
    // native transcript reader and importer together to a server plugin.
    if (!ctx.message?.list || !ctx.session.active || !ctx.experimental?.sessionImport) return;

    // Unlike the remote client, the server plugin's VCS domain is bound to
    // its own Location even when handed a different requested location.
    const client = {
      ...ctx,
      vcs: {
        get: (input, options) => input.location.directory === ctx.location?.directory ? ctx.vcs.get(input, options) : undefined,
        status: (input, options) => input.location.directory === ctx.location?.directory ? ctx.vcs.status(input, options) : undefined,
      },
    };
    async function removeUnchanged(previous) {
      if (!previous || !reportSession.test(previous.id)) return;
      const old = await ctx.session.get({ sessionID: previous.id }).catch(error => {
        if (error?._tag === 'Session.NotFoundError') return undefined;
        throw error;
      });
      if (old?.metadata?.[marker] !== true) return;
      const [messages, children, active] = await Promise.all([
        ctx.message.list({ sessionID: previous.id, limit: 2 }),
        ctx.session.list({ parentID: previous.id, limit: 1 }),
        ctx.session.active(),
      ]);
      // Do not remove a session a user has renamed, used, or extended.
      if (old.title !== previous.title || messages.data.length !== 1 || messages.data[0].id !== previous.message ||
          children.data.length || active[previous.id]) return;
      await ctx.session.remove({ sessionID: previous.id });
    }

    async function run(name, { sessionID, prompt }) {
      if (busy) throw new HandoffError('AI Handoff è occupato; riprova.');
      busy = true;
      try {
        const state = await ctx.storage.get(stateKey) ?? { checkpoints: {} };
        const pending = state.pending;
        const input = (prompt.text ?? '').trim();
        if (prompt.files?.length || prompt.agents?.length || prompt.skills?.length) {
          throw new HandoffError('AI Handoff non accetta allegati o menzioni.');
        }
        if (name === confirm) {
          if (!pending?.checkpoint || (input && input !== pending.id) ||
              (sessionID !== pending.id && (!input || sessionID !== pending.source))) {
            throw new HandoffError('Conferma non valida. Dopo la copia, usa /handoff-confirm nella sessione AI Handoff.');
          }
          await ctx.storage.set(stateKey, {
            ...state,
            checkpoints: rememberCheckpoint(state.checkpoints, pending.root, pending.checkpoint),
            pending: { id: pending.id, message: pending.message, title: pending.title },
          });
          return;
        }
        if (input || reportSession.test(sessionID)) throw new HandoffError('Esegui AI Handoff senza argomenti dalla sessione di lavoro.');
        const def = commands.get(name);
        const { report, checkpoint } = await buildHandoff(client, sessionID, def.scope, { profile, checkpoints: state.checkpoints });
        const source = await ctx.session.get({ sessionID: report.context.session });
        const output = reportText(report, def.json);
        const now = Date.now();
        const suffix = randomBytes(8).toString('hex');
        const id = `ses_${now.toString(16).padStart(12, '0')}handoff${suffix}`;
        const message = `msg_${randomBytes(16).toString('hex')}`;
        const size = Buffer.byteLength(output);
        const title = `AI Handoff · ${def.json ? 'JSON' : 'Markdown'} · ${source.id.slice(-8)}`;
        // A previous cleanup failure retains its receipt and is retried before
        // replacing anything again. Modified reports are left to their owners.
        await removeUnchanged(state.retired);
        await ctx.experimental.sessionImport({
          location: source.location,
          info: {
            id, title,
            projectID: source.projectID, location: source.location, time: { created: now, updated: now },
            cost: 0, tokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } },
            metadata: { [marker]: true }, permissions: [{ action: '*', resource: '*', effect: 'deny' }],
          },
          messages: [{
            id: message, type: 'shell', shellID: `sh_${suffix}`, status: 'exited',
            command: '# AI Handoff — resoconto importato, nessun comando eseguito',
            metadata: { background: true, [marker]: true }, time: { created: now, completed: now },
            output: { output, cursor: size, size, truncated: false },
          }],
        });
        const next = {
          checkpoints: state.checkpoints, pending: { id, message, title, root: source.id, source: sessionID, checkpoint },
        };
        try {
          await ctx.storage.set(stateKey, {
            ...next, ...(pending ? { retired: { id: pending.id, message: pending.message, title: pending.title } } : {}),
          });
        } catch {
          await ctx.session.remove({ sessionID: id });
          throw new HandoffError('AI Handoff: impossibile salvare la conferma in sospeso.');
        }
        if (pending) {
          // The replacement and its confirmation are already durable. Keep
          // the retired reference on transient cleanup failure.
          try {
            await removeUnchanged(pending);
            await ctx.storage.set(stateKey, next);
          } catch {
            throw new HandoffError('AI Handoff pronto; pulizia del report precedente rimandata.');
          }
        }
      } finally {
        busy = false;
      }
    }

    const execute = async (name, input) => {
      try {
        await run(name, input);
      } catch (error) {
        // Native API errors can include the rejected payload. Do not send the
        // report, the transcript, or an internal path to command error logs.
        throw error instanceof HandoffError ? error : new HandoffError('AI Handoff non disponibile; checkpoint invariato.');
      }
    };
    await ctx.command.transform(editor => {
      for (const [name, def] of commands) editor.add({ name, description: def.title, execute: input => execute(name, input) });
      editor.add({ name: confirm, description: 'Conferma la copia del resoconto', execute: input => execute(confirm, input) });
    });
    await ctx.session.hook('prompt', async ({ sessionID, prompt }) => {
      const match = /^\/([a-z-]+)(?:\s+([\s\S]*))?$/.exec(prompt.text.trim());
      const name = match?.[1];
      if (commands.has(name) || name === confirm) {
        // Some clients send slash text as a prompt. Stop before admission so
        // neither the invocation nor the report can become model input.
        await execute(name, { sessionID, prompt: { ...prompt, text: match[2] ?? '' } });
        throw new Error(name === confirm ? 'AI Handoff: copia confermata.' : 'AI Handoff pronto: apri il nuovo report nelle sessioni recenti.');
      }
      if (reportSession.test(sessionID)) throw new Error('AI Handoff: sessione di sola lettura.');
    });
  },
};
