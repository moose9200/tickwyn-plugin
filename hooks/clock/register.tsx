import type { Register } from 'claude-code'
import { fromHook, hmac, type Times } from './engine.ts'

// Shows this thread's AI working time from the hook timer's own file, so the band, the
// "AI working time" line under each answer and the dashboard all agree. Reads only; writes nothing.
// Where the hook timer has no file (hooks not running), it times the main turns itself.
export const register: Register = on => {
  let sessionId: string | null = null
  let file: string | null = null
  let submittedAt: number | null = null
  // Own clock, used only without the hook's file. shortcut: kept in memory, so it restarts with the app; fine as a fallback.
  let turnStart: number | null = null
  let turnEnd: number | null = null
  let doneMs = 0

  on('session.start', async ($, e, next) => {
    // Pick up the hook's new rows (tool calls, approvals, the end of a turn) every few seconds.
    $.clock.every(5000, () => $.ui.invalidate('ui.render'))
    return next(e)
  })

  // The classic events carry the session id the hook timer keys its file on.
  on('classic.SessionStart', async ($, e, next) => {
    if (typeof e.session_id === 'string' && e.session_id !== sessionId) [sessionId, file] = [e.session_id, null]
    return next(e)
  })

  on('classic.UserPromptSubmit', async ($, e, next) => {
    if (typeof e.session_id === 'string' && e.session_id !== sessionId) [sessionId, file] = [e.session_id, null]
    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    // Never hold up the prompt over the clock.
    const now = await $.clock.now().catch(() => null)
    if (now !== null) {
      submittedAt = now
      // A prompt queued while Claude works joins the running turn rather than restarting it.
      if (turnStart === null || turnEnd !== null) [turnStart, turnEnd] = [now, null]
    }
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    // A subagent finishing is not the end of the main turn.
    if (e.agentId === undefined && turnStart !== null && turnEnd === null) {
      turnEnd = await $.clock.now()
      doneMs += turnEnd - turnStart
    }
    return next(e)
  })

  const own = (now: number, isWorking: boolean): Times => {
    const open = turnStart !== null && turnEnd === null
    const task = turnStart === null ? 0 : (turnEnd ?? now) - turnStart
    // Without the hook's rows an approval wait can't be told apart, so the open turn keeps counting.
    return { task, thread: doneMs + (open ? task : 0), running: open, paused: open && !isWorking }
  }

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    const els = $.ui.resolve(e)
    if (!('Client' in els)) return next(e) // a surface with no Client (mobile) keeps its band as it is
    const { Client } = els
    const findFile = async (): Promise<string | null> => {
      const home = (await $.env.get('USERPROFILE')) || (await $.env.get('HOME'))
      if (!home) return null
      const dir = home + '/.ai-timetrack'
      if (sessionId !== null) {
        const salt = await $.fs.read(dir + '/salt')
        if (salt.length !== 32) return null
        return dir + '/' + (await hmac(salt, 'claude-code:' + sessionId)).slice(0, 32) + '.json'
      }
      // No session id (classic events not delivered): the one thread file whose turn began at this session's last prompt.
      if (submittedAt === null) return null
      const since = submittedAt - 3000
      const names = (await $.fs.list(dir))
        .filter(f => f.kind === 'file' && /^[a-f0-9]{32}\.json$/.test(f.name) && f.mtimeMs >= since)
        .map(f => f.name)
      const hits: string[] = []
      for (const name of names) {
        const rows = (JSON.parse(await $.fs.read(dir + '/' + name)) as { rows?: { at: number; state: string }[] }).rows ?? []
        if (rows.some(r => r.state === 'SUBMITTED' && Math.abs(r.at - (submittedAt ?? 0)) < 3000)) hits.push(dir + '/' + name)
      }
      return hits.length === 1 ? (hits[0] ?? null) : null
    }
    const now = await $.clock.now()
    let times: Times | null = null
    try {
      file ??= await findFile()
      if (file !== null) times = fromHook(await $.fs.read(file), now)
    } catch {
      times = null // no file yet, or caught mid-write: fall back for this draw
    }
    return <Client key="clock" module="./clock.tsx" props={{ now, ...(times ?? own(now, e.props.isWorking)) }} />
  })
}
