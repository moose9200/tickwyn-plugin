import type { Register } from 'claude-code'

// Times this session and its current turn from the session's own events, in memory. No files, no network.
export const register: Register = on => {
  let sessionStart: number | null = null
  let turnStart: number | null = null
  let turnEnd: number | null = null

  on('session.start', async ($, e, next) => {
    sessionStart = await $.clock.now()
    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    // Never hold up the prompt over the clock.
    turnStart = await $.clock.now().catch(() => turnStart)
    turnEnd = null
    sessionStart ??= turnStart
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    turnEnd = await $.clock.now()
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    const now = await $.clock.now()
    sessionStart ??= now
    const els = $.ui.resolve(e)
    if (!('Client' in els)) return next(e) // a surface with no Client (mobile) keeps its band as it is
    const { Client } = els
    return (
      <Client
        key="clock"
        module="./clock.tsx"
        props={{ now, sessionStart, turnStart, turnEnd, isWorking: e.props.isWorking }}
      />
    )
  })
}
